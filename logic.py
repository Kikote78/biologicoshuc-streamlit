"""Lógica de comparación de precios (sin dependencias de Streamlit)."""
from __future__ import annotations

from itertools import combinations
from pathlib import Path

import pandas as pd

DATA_PATH = Path(__file__).parent / "data" / "precios.csv"
COLUMNAS = ["producto", "categoria", "formato", "supermercado", "precio", "oferta"]


def cargar_precios(path: Path | str = DATA_PATH) -> pd.DataFrame:
    df = pd.read_csv(path)
    faltan = set(COLUMNAS) - set(df.columns)
    if faltan:
        raise ValueError(f"Faltan columnas en el CSV: {sorted(faltan)}")
    df["precio"] = pd.to_numeric(df["precio"], errors="coerce")
    df["oferta"] = df["oferta"].fillna(0).astype(int).astype(bool)
    return df.dropna(subset=["precio"])


def tabla_precios(df: pd.DataFrame) -> pd.DataFrame:
    """Matriz producto x supermercado con el precio unitario."""
    return df.pivot_table(index="producto", columns="supermercado", values="precio", aggfunc="min")


def comparar_cesta(df: pd.DataFrame, lista: dict[str, int]) -> pd.DataFrame:
    """Total de la lista en cada supermercado.

    Devuelve una fila por supermercado con: total (de lo disponible),
    disponibles, faltan (lista de productos) y completa (bool).
    Ordenado: primero las cestas completas, luego por total.
    """
    matriz = tabla_precios(df)
    filas = []
    for sup in matriz.columns:
        total, faltan = 0.0, []
        for prod, cant in lista.items():
            precio = matriz.at[prod, sup] if prod in matriz.index else float("nan")
            if pd.isna(precio):
                faltan.append(prod)
            else:
                total += precio * cant
        filas.append({
            "supermercado": sup,
            "total": round(total, 2),
            "disponibles": len(lista) - len(faltan),
            "faltan": faltan,
            "completa": not faltan,
        })
    res = pd.DataFrame(filas)
    if res.empty:
        return res
    return res.sort_values(["completa", "disponibles", "total"], ascending=[False, False, True]).reset_index(drop=True)


def reparto_optimo(df: pd.DataFrame, lista: dict[str, int], max_tiendas: int = 2) -> dict | None:
    """Mejor reparto de la lista entre como mucho `max_tiendas` supermercados.

    Prueba todas las combinaciones de tiendas (pocas cadenas => fuerza bruta
    exacta) y, dentro de cada combinación, compra cada producto donde sea más
    barato. Solo considera combinaciones que cubren toda la lista.
    Devuelve None si ninguna combinación cubre la lista.
    """
    if not lista:
        return None
    matriz = tabla_precios(df).reindex(list(lista))
    tiendas = list(matriz.columns)
    mejor = None
    for k in range(1, min(max_tiendas, len(tiendas)) + 1):
        for combo in combinations(tiendas, k):
            sub = matriz[list(combo)]
            if sub.isna().all(axis=1).any():
                continue  # algún producto no está en ninguna de estas tiendas
            donde = sub.idxmin(axis=1)
            unit = sub.min(axis=1)
            total = round(sum(unit[p] * c for p, c in lista.items()), 2)
            usadas = sorted(set(donde))
            # empate: preferir menos tiendas
            if mejor is None or total < mejor["total"] - 1e-9 or (
                abs(total - mejor["total"]) < 1e-9 and len(usadas) < len(mejor["tiendas"])
            ):
                detalle = pd.DataFrame({
                    "producto": list(lista),
                    "cantidad": list(lista.values()),
                    "supermercado": [donde[p] for p in lista],
                    "precio_unidad": [unit[p] for p in lista],
                })
                detalle["subtotal"] = (detalle["cantidad"] * detalle["precio_unidad"]).round(2)
                mejor = {"total": total, "tiendas": usadas, "detalle": detalle}
    return mejor
