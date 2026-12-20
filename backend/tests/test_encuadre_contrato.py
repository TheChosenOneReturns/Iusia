"""El contrato de T-169: los ejemplos del encuadre cumplen el esquema y su aritmética cierra."""

from datetime import date
from decimal import Decimal

from motor.servicios import duracion
from tests.contrato import contrato, ejemplo, errores_contra

SOLICITUD = ejemplo("encuadre.solicitud.json")
RESULTADO = ejemplo("encuadre.resultado.json")


def test_los_ejemplos_cumplen_el_esquema():
    assert errores_contra("EncuadreSolicitud", SOLICITUD) == []
    assert errores_contra("EncuadreResultado", RESULTADO) == []
    for via in RESULTADO["vias"]:
        if "solicitud" in via:
            assert errores_contra("HaberInicialSolicitud", via["solicitud"]) == []


def test_las_clases_suman_todos_los_meses_con_aportes():
    dias = sum(
        duracion(date.fromisoformat(s["desde"]), date.fromisoformat(s["hasta"])).total_dias
        for s in SOLICITUD["servicios"]
    )

    assert RESULTADO["meses_con_aportes"] == dias // 30
    assert sum(clase["meses"] for clase in RESULTADO["clases"]) == dias // 30


def test_mayor_haber_es_el_mas_alto_entre_las_vias_disponibles():
    disponibles = [v for v in RESULTADO["vias"] if v["disponible"] and v["codigo"] != "puam"]
    mayor = max(disponibles, key=lambda via: Decimal(via["haber"]))

    assert RESULTADO["mayor_haber"] == mayor["codigo"] == "docente"
    assert Decimal(mayor["haber"]) == Decimal("1600000.00") * Decimal("0.82")


def test_las_marcas_de_un_servicio_son_opcionales():
    servicio = contrato()["components"]["schemas"]["Servicio"]

    for campo in ("regimen_especial", "frente_a_alumnos", "escuela_desfavorable"):
        assert campo in servicio["properties"]
        assert campo not in servicio["required"]
