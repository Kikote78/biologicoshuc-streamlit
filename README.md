# 🛒 Cesta Clara

Comparador de precios de supermercado hecho con Streamlit.

## Qué hace
- **Buscar**: encuentra productos y ve su precio en cada supermercado (🏷️ = oferta).
- **Mi lista**: añade productos y ajusta cantidades.
- **Comparar**: total de tu lista en cada súper, cuál es el más barato y qué falta en cada uno.
- **Ahorro máximo**: calcula el mejor reparto de la compra entre como mucho *N* tiendas
  (búsqueda exacta entre todas las combinaciones) y descarga la lista agrupada por tienda.

## Ejecutar
```bash
pip install -r requirements.txt
streamlit run app.py
```

## Datos
`data/precios.csv` contiene **precios y supermercados ficticios de ejemplo**.
Sustitúyelo (o súbelo desde la barra lateral) con tus datos reales usando las columnas:

`producto, categoria, formato, supermercado, precio, oferta` (oferta = 0/1)

## Tests
```bash
pip install pytest && python -m pytest -q
```
