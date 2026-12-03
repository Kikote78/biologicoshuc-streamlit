"""Cesta Clara — comparador de precios de supermercado (Streamlit)."""
import pandas as pd
import streamlit as st

from logic import cargar_precios, comparar_cesta, reparto_optimo, tabla_precios

st.set_page_config(page_title="Cesta Clara", page_icon="🛒", layout="wide")

if "lista" not in st.session_state:
    st.session_state.lista = {}  # producto -> cantidad


@st.cache_data
def datos(archivo=None):
    return cargar_precios(archivo) if archivo is not None else cargar_precios()


def eur(x: float) -> str:
    return f"{x:,.2f} €".replace(",", "X").replace(".", ",").replace("X", ".")


# ---------- Barra lateral ----------
with st.sidebar:
    st.title("🛒 Cesta Clara")
    st.caption("Compara tu compra entre supermercados y paga menos.")
    subido = st.file_uploader("Cargar tus propios precios (CSV)", type="csv",
                              help="Columnas: producto, categoria, formato, supermercado, precio, oferta")
    try:
        df = datos(subido)
    except ValueError as e:
        st.error(str(e))
        st.stop()
    if subido is None:
        st.info("Mostrando **precios de ejemplo** (ficticios).", icon="ℹ️")
    supers = sorted(df["supermercado"].unique())
    activos = st.multiselect("Supermercados", supers, default=supers)
    df = df[df["supermercado"].isin(activos)]

    st.divider()
    n = sum(st.session_state.lista.values())
    st.metric("Productos en tu lista", n)
    if st.session_state.lista and st.button("Vaciar lista", use_container_width=True):
        st.session_state.lista = {}
        st.rerun()

tab_buscar, tab_lista, tab_comparar = st.tabs(["🔍 Buscar", "📝 Mi lista", "💶 Comparar"])

# ---------- Buscar ----------
with tab_buscar:
    c1, c2 = st.columns([3, 1])
    q = c1.text_input("Buscar producto", placeholder="leche, aceite, pan…")
    cats = ["Todas"] + sorted(df["categoria"].unique())
    cat = c2.selectbox("Categoría", cats)

    vista = df
    if q:
        vista = vista[vista["producto"].str.contains(q, case=False, regex=False)]
    if cat != "Todas":
        vista = vista[vista["categoria"] == cat]

    if vista.empty:
        st.warning("No hay productos que coincidan.")
    for prod, g in vista.groupby("producto"):
        g = g.sort_values("precio")
        barato = g.iloc[0]
        with st.container(border=True):
            a, b, c = st.columns([4, 5, 2])
            a.markdown(f"**{prod}**  \n{barato['categoria']} · {barato['formato']}")
            a.markdown(f"Desde **{eur(barato['precio'])}** en *{barato['supermercado']}*")
            chips = " · ".join(
                f"{r.supermercado}: {eur(r.precio)}{' 🏷️' if r.oferta else ''}" for r in g.itertuples()
            )
            b.caption(chips)
            if g["precio"].max() > barato["precio"]:
                b.caption(f"Diferencia máx.: {eur(g['precio'].max() - barato['precio'])}")
            cant = st.session_state.lista.get(prod, 0)
            if c.button("➕ Añadir" if not cant else f"➕ ({cant})", key=f"add_{prod}", use_container_width=True):
                st.session_state.lista[prod] = cant + 1
                st.toast(f"{prod} añadido a tu lista")
                st.rerun()

# ---------- Mi lista ----------
with tab_lista:
    if not st.session_state.lista:
        st.info("Tu lista está vacía. Añade productos desde **Buscar**.")
    else:
        tabla = pd.DataFrame(
            [{"producto": p, "cantidad": c} for p, c in st.session_state.lista.items()]
        )
        editada = st.data_editor(
            tabla, hide_index=True, use_container_width=True, num_rows="dynamic",
            column_config={
                "producto": st.column_config.SelectboxColumn("Producto", options=sorted(df["producto"].unique()), required=True),
                "cantidad": st.column_config.NumberColumn("Cantidad", min_value=0, max_value=99, step=1, required=True),
            },
            key="editor_lista",
        )
        nueva = {}
        for r in editada.dropna().itertuples():
            if int(r.cantidad) > 0:
                nueva[r.producto] = nueva.get(r.producto, 0) + int(r.cantidad)
        if nueva != st.session_state.lista:
            st.session_state.lista = nueva
            st.rerun()
        st.caption("Pon la cantidad a 0 para quitar un producto.")

# ---------- Comparar ----------
with tab_comparar:
    lista = st.session_state.lista
    if not lista:
        st.info("Añade productos a tu lista para comparar.")
    elif df.empty:
        st.warning("Selecciona al menos un supermercado.")
    else:
        comp = comparar_cesta(df, lista)
        completas = comp[comp["completa"]]

        st.subheader("Tu cesta en cada supermercado")
        if not completas.empty:
            mejor, peor = completas.iloc[0], completas.iloc[-1]
            m1, m2, m3 = st.columns(3)
            m1.metric(f"Más barato: {mejor['supermercado']}", eur(mejor["total"]))
            m2.metric(f"Más caro: {peor['supermercado']}", eur(peor["total"]))
            m3.metric("Ahorro eligiendo bien", eur(peor["total"] - mejor["total"]))
        else:
            st.warning("Ningún supermercado tiene todos tus productos. Mira el reparto óptimo abajo.")

        if not completas.empty:
            st.caption("Gráfico: solo supermercados que tienen toda tu lista.")
            st.bar_chart(completas.set_index("supermercado")["total"], horizontal=True,
                         y_label="", x_label="Total (€)", color="#16a34a")
        mostrar = comp.assign(
            total=comp["total"].map(eur),
            faltan=comp["faltan"].map(lambda f: ", ".join(f) or "—"),
            disponibles=comp["disponibles"].astype(str) + f"/{len(lista)}",
        ).drop(columns="completa")
        st.dataframe(mostrar, hide_index=True, use_container_width=True)

        st.divider()
        st.subheader("🧠 Ahorro máximo repartiendo la compra")
        k = st.slider("¿En cuántas tiendas como mucho quieres comprar?", 1, max(1, len(activos)), min(2, len(activos)))
        opt = reparto_optimo(df, lista, k)
        if opt is None:
            st.error("Con ese límite de tiendas no se pueden conseguir todos los productos.")
        else:
            base = completas.iloc[0]["total"] if not completas.empty else None
            c1, c2 = st.columns(2)
            c1.metric("Total óptimo", eur(opt["total"]),
                      f"-{eur(base - opt['total'])} vs. una sola tienda" if base and base > opt["total"] else None)
            c2.markdown("**Tiendas a visitar**  \n" + "  \n".join(f"🏬 {t}" for t in opt["tiendas"]))
            for sup, g in opt["detalle"].groupby("supermercado"):
                with st.expander(f"🏬 {sup} — {eur(g['subtotal'].sum())}", expanded=True):
                    st.dataframe(
                        g.drop(columns="supermercado").assign(
                            precio_unidad=g["precio_unidad"].map(eur), subtotal=g["subtotal"].map(eur)),
                        hide_index=True, use_container_width=True)
            texto = "\n".join(
                f"[{r.supermercado}] {r.cantidad} x {r.producto}" for r in opt["detalle"].itertuples()
            )
            st.download_button("⬇️ Descargar lista de compra", texto, "lista_compra.txt")

        with st.expander("Ver tabla completa de precios"):
            st.dataframe(tabla_precios(df).reindex(list(lista)), use_container_width=True)
