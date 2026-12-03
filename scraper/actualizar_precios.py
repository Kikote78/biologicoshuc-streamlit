"""Descarga precios reales de supermercados y genera web/data/precios.json.

Uso:  python scraper/actualizar_precios.py
Lo ejecuta a diario el workflow .github/workflows/actualizar-precios.yml.

Cada producto del catálogo (scraper/catalogo.json) es un producto *genérico*
("Leche entera"). En cada supermercado se busca la opción más barata que
cumple los filtros, comparando por precio normalizado (€/L, €/kg o €/ud), y
se expresa en la cantidad de referencia del catálogo (p. ej. 1 L de leche).
"""
from __future__ import annotations

import json
import os
import re
import sys
import time
import unicodedata
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import quote
from urllib.request import Request, urlopen

RAIZ = Path(__file__).resolve().parents[1]
CATALOGO = RAIZ / "scraper" / "catalogo.json"
SALIDA = RAIZ / "web" / "data" / "precios.json"
HISTORIAL = RAIZ / "web" / "data" / "historial.json"
DIAS_HISTORIAL = 120

UA = "Mozilla/5.0 (compatible; CestaClaraBot/1.0; comparador de precios personal)"
PAUSA = 0.35  # segundos entre peticiones: ser respetuosos con los servidores


# ---------------------------------------------------------------- utilidades
def normalizar(texto: str) -> str:
    t = unicodedata.normalize("NFKD", texto.lower())
    return "".join(c for c in t if not unicodedata.combining(c))


def coincide(nombre: str, item: dict) -> bool:
    """¿El nombre del producto de la tienda encaja con el producto genérico?"""
    n = normalizar(nombre).strip()
    empieza = item.get("empieza")
    if empieza and not any(n.startswith(normalizar(a)) for a in empieza.split("|")):
        return False
    for tok in item["incluye"]:  # "a|b" = cualquiera de las alternativas
        if not any(re.search(r"\b" + re.escape(normalizar(a)), n) for a in tok.split("|")):
            return False
    for tok in item.get("excluye", []):
        if re.search(r"\b" + re.escape(normalizar(tok)) + r"(s|es)?\b", n):
            return False
    return True


def get_json(url: str, intentos: int = 3):
    for i in range(intentos):
        try:
            req = Request(url, headers={"User-Agent": UA, "Accept": "application/json"})
            with urlopen(req, timeout=30) as r:
                return json.load(r)
        except Exception as e:  # noqa: BLE001
            if i == intentos - 1:
                raise
            print(f"  reintento {url}: {e}", file=sys.stderr)
            time.sleep(2 * (i + 1))
    return None


def a_unidad_base(precio_ref: float, formato: str) -> tuple[float, str] | None:
    """Convierte un precio de referencia a €/L, €/kg o €/ud."""
    f = normalizar(formato or "").strip().replace(".", "")
    tabla = {
        "l": (1, "L"), "litro": (1, "L"), "kg": (1, "kg"), "kilo": (1, "kg"),
        "ud": (1, "ud"), "unidad": (1, "ud"), "docena": (1 / 12, "ud"), "dc": (1 / 12, "ud"), "dz": (1 / 12, "ud"),
        "100 ml": (10, "L"), "100ml": (10, "L"), "100 g": (10, "kg"), "100g": (10, "kg"),
        "lavado": (1, "ud"), "lv": (1, "ud"), "lavados": (1, "ud"), "dosis": (1, "ud"), "rollo": (1, "ud"),
    }
    if f not in tabla:
        return None
    mult, unidad = tabla[f]
    return precio_ref * mult, unidad


# ----------------------------------------------------------------- Mercadona
class Mercadona:
    nombre = "Mercadona"
    base = "https://tienda.mercadona.es/api"

    def __init__(self, almacen: str = "mad1"):
        self.almacen = almacen
        self._catalogo: list[dict] | None = None

    def _url(self, ruta: str) -> str:
        return f"{self.base}/{ruta}?lang=es&wh={self.almacen}"

    def catalogo(self) -> list[dict]:
        if self._catalogo is not None:
            return self._catalogo
        cache = os.environ.get("MERCADONA_CACHE")  # solo para desarrollo
        if cache and Path(cache).exists():
            self._catalogo = json.loads(Path(cache).read_text(encoding="utf-8"))
            return self._catalogo
        productos: dict[str, dict] = {}
        raiz = get_json(self._url("categories/"))
        ids = [c["id"] for grupo in raiz["results"] for c in grupo.get("categories", [])]
        print(f"Mercadona: {len(ids)} categorías")
        for cid in ids:
            time.sleep(PAUSA)
            try:
                cat = get_json(self._url(f"categories/{cid}/"))
            except Exception as e:  # noqa: BLE001
                print(f"  categoría {cid} falló: {e}", file=sys.stderr)
                continue
            for sub in cat.get("categories", []):
                for p in sub.get("products", []):
                    productos[p["id"]] = p
        self._catalogo = list(productos.values())
        if cache:
            Path(cache).write_text(json.dumps(self._catalogo, ensure_ascii=False), encoding="utf-8")
        print(f"Mercadona: {len(self._catalogo)} productos")
        return self._catalogo

    def candidatos(self, item: dict) -> list[dict]:
        out = []
        for p in self.catalogo():
            nombre = p.get("display_name", "")
            if not coincide(nombre, item):
                continue
            pi = p.get("price_instructions") or {}
            try:
                precio = float(pi["unit_price"])
                ref = float(pi["reference_price"])
            except (KeyError, TypeError, ValueError):
                continue
            conv = a_unidad_base(ref, pi.get("reference_format", ""))
            if not conv:
                continue
            tam = pi.get("unit_size")
            formato = f"{p.get('packaging') or ''} {tam:g} {pi.get('size_format') or ''}".strip() if tam else (p.get("packaging") or "")
            prev = (pi.get("previous_unit_price") or "").strip()
            out.append({
                "nombre": nombre, "precio": precio, "precio_base": conv[0], "unidad": conv[1],
                "formato": formato, "oferta": bool(pi.get("price_decreased")) or bool(prev and float(prev) > precio),
                "url": p.get("share_url"),
            })
        return out


# ----------------------------------------------------------------------- Dia
class Dia:
    nombre = "Dia"
    base = "https://www.dia.es"

    def candidatos(self, item: dict) -> list[dict]:
        out = []
        for pagina in (1, 2):
            time.sleep(PAUSA)
            d = get_json(f"{self.base}/api/v1/search-back/search/reduced?q={quote(item['buscar'])}&page={pagina}")
            items = d.get("search_items") or []
            for p in items:
                nombre = p.get("display_name", "")
                if not coincide(nombre, item):
                    continue
                pr = p.get("prices") or {}
                try:
                    precio = float(pr["price"])
                    ref = float(pr["price_per_unit"])
                except (KeyError, TypeError, ValueError):
                    continue
                conv = a_unidad_base(ref, pr.get("measure_unit", ""))
                if not conv:
                    continue
                out.append({
                    "nombre": nombre, "precio": precio, "precio_base": conv[0], "unidad": conv[1],
                    "formato": "", "oferta": bool(pr.get("is_promo_price")) or (pr.get("discount_percentage") or 0) > 0,
                    "url": self.base + p["url"] if p.get("url") else None,
                })
            pag = d.get("pagination") or {}
            if pagina >= (pag.get("total_pages") or 1):
                break
        return out


TIENDAS = [Mercadona(), Dia()]


# ------------------------------------------------------------------ proceso
def mejor_opcion(item: dict, candidatos: list[dict]) -> dict | None:
    validos = [c for c in candidatos if c["unidad"] == item["unidad"] and c["precio_base"] > 0]
    if not validos:
        return None
    c = min(validos, key=lambda x: x["precio_base"])
    return {
        "precio": round(c["precio_base"] * item["ref"], 2),  # normalizado a la cantidad de referencia
        "precio_base": round(c["precio_base"], 3),
        "producto": c["nombre"],
        "precio_envase": round(c["precio"], 2),
        "formato": c["formato"],
        "oferta": c["oferta"],
        "url": c["url"],
    }


def etiqueta_ref(item: dict) -> str:
    u, r = item["unidad"], item["ref"]
    if u == "ud":
        return "docena" if r == 12 and item["id"] == "huevos" else f"{r:g} uds"
    if u == "kg" and r < 1:
        return f"{r * 1000:g} g"
    if u == "L" and r < 1:
        return f"{r * 1000:g} ml"
    return f"{r:g} {u}"


def main() -> int:
    catalogo = json.loads(CATALOGO.read_text(encoding="utf-8"))
    previo = json.loads(SALIDA.read_text(encoding="utf-8")) if SALIDA.exists() else {}
    previo_por_id = {p["id"]: p for p in previo.get("productos", [])}
    ahora = datetime.now(timezone.utc).isoformat(timespec="seconds")

    productos = [{
        "id": it["id"], "nombre": it["nombre"], "categoria": it["categoria"], "emoji": it.get("emoji", "🛒"),
        "unidad": it["unidad"], "ref": it["ref"], "ref_txt": etiqueta_ref(it), "precios": {},
    } for it in catalogo]

    # TIENDAS=Mercadona,Dia limita qué tiendas se descargan; las demás conservan sus datos y su estado.
    elegidas = {t.strip().lower() for t in os.environ.get("TIENDAS", "").split(",") if t.strip()}
    estado_tiendas, fallidas = {}, []
    for tienda in TIENDAS:
        if elegidas and tienda.nombre.lower() not in elegidas:
            if tienda.nombre in previo.get("tiendas", {}):
                estado_tiendas[tienda.nombre] = previo["tiendas"][tienda.nombre]
            for prod in productos:
                anterior = previo_por_id.get(prod["id"], {}).get("precios", {}).get(tienda.nombre)
                if anterior:
                    prod["precios"][tienda.nombre] = anterior
            continue
        ok = 0
        try:
            for it, prod in zip(catalogo, productos):
                op = mejor_opcion(it, tienda.candidatos(it))
                if op:
                    prod["precios"][tienda.nombre] = op
                    ok += 1
            estado_tiendas[tienda.nombre] = {"actualizado": ahora, "productos": ok, "ok": True}
            print(f"{tienda.nombre}: {ok}/{len(catalogo)} productos encontrados")
        except Exception as e:  # noqa: BLE001  — si una tienda falla, conservamos sus datos previos
            print(f"{tienda.nombre} FALLÓ: {e}. Se conservan los precios anteriores.", file=sys.stderr)
            fallidas.append(tienda.nombre)
            prev_estado = previo.get("tiendas", {}).get(tienda.nombre, {})
            estado_tiendas[tienda.nombre] = {**prev_estado, "ok": False, "error": str(e)[:200]}
            for prod in productos:
                anterior = previo_por_id.get(prod["id"], {}).get("precios", {}).get(tienda.nombre)
                if anterior:
                    prod["precios"][tienda.nombre] = anterior

    if not any(p["precios"] for p in productos):
        print("Ningún precio descargado: no se sobrescriben los datos.", file=sys.stderr)
        return 1

    SALIDA.parent.mkdir(parents=True, exist_ok=True)
    SALIDA.write_text(json.dumps({
        "actualizado": max((v.get("actualizado", "") for v in estado_tiendas.values()), default=ahora), "tiendas": estado_tiendas,
        "nota": "Precios normalizados a la cantidad de referencia de cada producto (opción más barata que cumple los filtros).",
        "productos": productos,
    }, ensure_ascii=False, indent=1), encoding="utf-8")

    # Historial diario (para las mini-gráficas de evolución)
    hist = json.loads(HISTORIAL.read_text(encoding="utf-8")) if HISTORIAL.exists() else {}
    hoy = ahora[:10]
    for p in productos:
        for t, v in p["precios"].items():
            serie = [x for x in hist.setdefault(p["id"], {}).setdefault(t, []) if x[0] != hoy]
            serie.append([hoy, v["precio"]])
            hist[p["id"]][t] = serie[-DIAS_HISTORIAL:]
    HISTORIAL.write_text(json.dumps(hist, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"OK → {SALIDA.relative_to(RAIZ)}")
    if fallidas:
        print(f"Tiendas con error: {', '.join(fallidas)}", file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())
