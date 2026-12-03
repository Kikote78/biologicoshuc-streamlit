from pathlib import Path
import pandas as pd
from streamlit.testing.v1 import AppTest

from logic import cargar_precios, comparar_cesta, reparto_optimo

DF = pd.DataFrame({
    "producto": ["A", "A", "B", "B", "C"],
    "categoria": "x", "formato": "u",
    "supermercado": ["S1", "S2", "S1", "S2", "S2"],
    "precio": [1.0, 2.0, 5.0, 3.0, 4.0],
    "oferta": False,
})


def test_comparar_cesta():
    comp = comparar_cesta(DF, {"A": 2, "B": 1})
    # S1: 2*1 + 5 = 7 ; S2: 2*2 + 3 = 7 -> empate, ambos completos
    assert set(comp["total"]) == {7.0}
    comp = comparar_cesta(DF, {"A": 1, "C": 1})
    assert comp.iloc[0]["supermercado"] == "S2" and comp.iloc[0]["total"] == 6.0
    s1 = comp[comp.supermercado == "S1"].iloc[0]
    assert s1["faltan"] == ["C"] and not s1["completa"]


def test_reparto_optimo():
    # A en S1 (1*2) + B en S2 (3) = 5 < 7
    opt = reparto_optimo(DF, {"A": 2, "B": 1}, 2)
    assert opt["total"] == 5.0 and opt["tiendas"] == ["S1", "S2"]
    # con una sola tienda: 7, y preferimos menos tiendas
    assert reparto_optimo(DF, {"A": 2, "B": 1}, 1)["total"] == 7.0
    # C solo está en S2
    assert reparto_optimo(DF.query("supermercado == 'S1'"), {"C": 1}, 2) is None


def test_csv_de_ejemplo_valido():
    df = cargar_precios()
    assert len(df) > 50 and df["precio"].gt(0).all()
    assert not df.duplicated(["producto", "supermercado"]).any()


def test_flujo_ui():
    at = AppTest.from_file(str(Path(__file__).parents[1] / "app.py")).run()
    assert not at.exception
    at.button(key="add_Leche entera").click().run()
    at.button(key="add_Aceite de oliva virgen extra").click().run()
    assert at.session_state.lista == {"Leche entera": 1, "Aceite de oliva virgen extra": 1}
    assert not at.exception
    textos = " ".join(m.value for m in at.metric)
    # Óptimo: leche DescuentoYa 0,85 + aceite HiperFamilia 8,49 = 9,34
    assert "9,34 €" in textos, textos
