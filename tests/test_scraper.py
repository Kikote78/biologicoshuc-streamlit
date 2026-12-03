import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scraper"))
import actualizar_precios as a  # noqa: E402

LECHE = {"id": "leche", "unidad": "L", "ref": 1, "incluye": ["leche", "entera"], "excluye": ["lactosa", "chocolate"]}


def test_coincide_filtros():
    assert a.coincide("Leche entera Hacendado", LECHE)
    assert a.coincide("LÉCHE ENTÉRA brick", LECHE)  # tildes y mayúsculas
    assert not a.coincide("Leche entera sin lactosa", LECHE)
    assert not a.coincide("Batido de chocolate con leche entera", LECHE)
    assert not a.coincide("Leche semidesnatada", LECHE)


def test_alternativas_y_empieza():
    it = {"incluye": ["espagueti|spaghetti"], "excluye": []}
    assert a.coincide("Spaghetti Hacendado", it) and a.coincide("Espaguetis Gallo", it)
    m = {"empieza": "mantequilla", "incluye": ["mantequilla"], "excluye": []}
    assert a.coincide("Mantequilla con sal", m)
    assert not a.coincide("Palomitas sabor mantequilla", m)


def test_unidades():
    assert a.a_unidad_base(2.625, "dz") == (2.625 / 12, "ud")
    assert a.a_unidad_base(0.5, "100 g") == (5.0, "kg")
    assert a.a_unidad_base(0.96, "LITRO") == (0.96, "L")
    assert a.a_unidad_base(1, "furgoneta") is None


def test_mejor_opcion_normaliza_y_filtra_unidad():
    cands = [
        {"nombre": "pack 6", "precio": 5.76, "precio_base": 0.96, "unidad": "L", "formato": "", "oferta": False, "url": None},
        {"nombre": "1 L", "precio": 0.99, "precio_base": 0.99, "unidad": "L", "formato": "", "oferta": False, "url": None},
        {"nombre": "raro", "precio": 0.1, "precio_base": 0.1, "unidad": "kg", "formato": "", "oferta": False, "url": None},
    ]
    op = a.mejor_opcion(LECHE, cands)
    assert op["producto"] == "pack 6" and op["precio"] == 0.96 and op["precio_envase"] == 5.76
    assert a.mejor_opcion(LECHE, []) is None
