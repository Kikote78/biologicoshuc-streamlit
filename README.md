# 🛒 Cesta Clara

App móvil para comparar la compra entre supermercados con **precios reales que se actualizan solos cada día**.

- **Buscar**: 40 productos básicos con su precio en cada supermercado.
- **Lista**: tu lista de la compra, guardada en el móvil.
- **Ahorrar**: lo que cuesta tu lista en cada súper, cuánto ahorras y el mejor reparto entre tiendas, con enlace a cada producto.
- Se instala como app (PWA) y funciona sin conexión con los últimos precios descargados.

## Cómo se actualizan los precios

```
GitHub Actions (cada día 05:17 UTC)
  └─ scraper/actualizar_precios.py  → descarga precios de Mercadona y Dia
       └─ web/data/precios.json + historial.json  (commit automático)
            └─ GitHub Pages publica la app con los datos nuevos
La app, al abrirse (o al volver a ella tras 1 h), pide los precios más recientes.
```

**Comparación justa:** para cada producto genérico (p. ej. "Leche entera") se busca en cada tienda la opción
más barata que cumple unos filtros (`scraper/catalogo.json`) y se compara por precio normalizado
(€/L, €/kg o €/unidad) expresado en una cantidad de referencia (1 L, docena, 500 g…).
Así un pack de 6 L no se compara contra una botella suelta.

| Supermercado | Estado |
|---|---|
| Mercadona | ✅ catálogo completo (almacén de Madrid, `wh=mad1`) |
| Dia | ✅ buscador (código postal 28041) |
| Alcampo, Carrefour, Lidl | ❌ sus webs bloquean el acceso automatizado (403/401) |

Si una tienda falla un día, se conservan sus últimos precios y la app lo indica.

## Puesta en marcha (una sola vez)

1. Fusiona esta rama en `main`. GitHub solo ejecuta las tareas programadas en la rama principal.
2. En GitHub: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. En **Actions → "Actualizar precios y publicar app" → Run workflow** para la primera publicación.
4. Abre la URL de Pages en el móvil y usa **Compartir → Añadir a pantalla de inicio** (iPhone)
   o **Instalar app** (Android/Chrome).

## Desarrollo

```bash
python3 scraper/actualizar_precios.py      # descarga precios reales (~4 min)
cd web && python3 -m http.server 8000      # abre http://localhost:8000
node --test tests/*.test.js                # pruebas de la lógica de la app
python3 -m pytest -q tests                 # pruebas de los filtros del scraper
```

Para añadir productos, edita `scraper/catalogo.json`: `incluye` (palabras obligatorias; `a|b` = alternativas),
`excluye`, `empieza` (el nombre debe empezar así), `unidad` (`L`, `kg`, `ud`) y `ref` (cantidad de referencia).
Revisa siempre qué producto elige en cada tienda antes de publicarlo.

## Aviso

Los precios proceden de las webs públicas de cada supermercado y pueden variar según la zona y la hora.
El script hace pocas peticiones y espaciadas, y se identifica en su User-Agent. Antes de un uso comercial,
revisa las condiciones de uso de cada web.
