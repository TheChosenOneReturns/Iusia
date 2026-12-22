"""Bonificación por zona austral (Ley 19.485 art. 1, T-67 y T-68)."""

from decimal import Decimal

import pytest

from motor.zona_austral import AVISO_ZONA_AUSTRAL, bonificacion_zona_austral
from tablas.montos import ErrorDeTabla
from tablas.zona_austral import ZONAS, cargar_zona_austral, tabla_zona_austral
from tests.contrato import ejemplo, errores_contra

# --- Tabla ------------------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("zona", "periodo", "coeficiente"),
    [
        ("chubut", "1995-04", "1.20"),  # texto original, desde marzo 1972
        ("la_pampa", "2004-11", "1"),  # la Ley 25.955 rige desde el 30/11/2004
        ("la_pampa", "2004-12", "1.20"),  # primer mes completo
        ("carmen_de_patagones", "2008-09", "1.20"),
        ("carmen_de_patagones", "2008-10", "1.40"),  # Decreto 1472/2008 art. 15
        ("tierra_del_fuego", "2026-11", "1.40"),
    ],
)
def test_coeficiente_de_cada_periodo(zona, periodo, coeficiente):
    assert tabla_zona_austral().coeficiente(zona, periodo)[0] == Decimal(coeficiente)


def test_hoy_alcanza_a_las_siete_zonas_del_contrato():
    assert tabla_zona_austral().vigente("2026-11").zonas == frozenset(ZONAS)


def test_cada_fila_cita_su_norma_y_una_fuente_oficial():
    for fila in tabla_zona_austral():
        assert fila.norma.startswith("Ley 19.485 art. 1")
        assert fila.fuente_url.startswith("https://servicios.infoleg.gob.ar/")


def test_una_zona_desconocida_rompe_la_tabla(tmp_path):
    ruta = tmp_path / "zona_austral.csv"
    ruta.write_text(
        "periodo,coeficiente,zonas,norma,fuente_url,nota\n"
        "2008-10,1.40,chubut|mendoza,Ley 19.485 art. 1,https://servicios.infoleg.gob.ar/x,\n",
        encoding="utf-8",
    )
    with pytest.raises(ErrorDeTabla, match="mendoza"):
        cargar_zona_austral(ruta)


# --- Motor ------------------------------------------------------------------------------------


def test_la_bonificacion_es_el_40_por_ciento_del_haber():
    bonificacion = bonificacion_zona_austral("chubut", "2026-11", Decimal("668780.36"))

    assert bonificacion.monto == Decimal("267512.14")
    assert bonificacion.formula == "$ 668.780,36 × 0,40 = $ 267.512,14"


def test_con_suplemento_se_calcula_sobre_el_haber_mas_el_suplemento():
    # Res. SSS 25-E/2017, anexo punto 5: el 82 % del SMVM se incrementa antes en el porcentaje
    # de la zona.
    bonificacion = bonificacion_zona_austral(
        "neuquen", "2019-03", Decimal("7000.00"), Decimal("660.42")
    )

    assert bonificacion.base == Decimal("7660.42")
    assert bonificacion.monto == Decimal("3064.17")
    assert bonificacion.norma.endswith("Res. SSS 25-E/2017 anexo punto 5")


def test_una_zona_que_todavia_no_la_tenia_informa_cero_y_desde_cuando():
    bonificacion = bonificacion_zona_austral("la_pampa", "2000-05", Decimal("500.00"))

    assert (bonificacion.coeficiente, bonificacion.monto) == (Decimal(1), Decimal(0))
    assert bonificacion.formula == (
        "La Pampa tiene la bonificación desde 12/2004: en 05/2000, todavía no."
    )


# --- API --------------------------------------------------------------------------------------


def test_haber_inicial_con_zona_austral_reproduce_el_ejemplo_dorado(cliente):
    respuesta = cliente.post(
        "/v1/haber-inicial", json=ejemplo("haber-inicial-zona-austral.solicitud.json")
    )

    assert respuesta.status_code == 200
    assert respuesta.json() == ejemplo("haber-inicial-zona-austral.resultado.json")
    assert errores_contra("HaberInicialResultado", respuesta.json()) == []


def test_la_bonificacion_suma_al_total_pero_no_cambia_el_haber_ni_el_bono(cliente):
    solicitud = ejemplo("haber-inicial.solicitud.json")
    sin_zona = cliente.post("/v1/haber-inicial", json=solicitud).json()
    con_zona = ejemplo("haber-inicial-zona-austral.resultado.json")

    assert "bonificacion_zona_austral" not in sin_zona
    assert con_zona["haber_inicial"] == sin_zona["haber_inicial"]
    assert con_zona["bono_previsional"] == sin_zona["bono_previsional"]
    assert Decimal(con_zona["total_mensual"]) == Decimal(sin_zona["total_mensual"]) + Decimal(
        con_zona["bonificacion_zona_austral"]["monto"]
    )
    assert AVISO_ZONA_AUSTRAL in con_zona["advertencias"]


def test_movilidad_con_zona_austral_reproduce_el_ejemplo_dorado(cliente):
    respuesta = cliente.post("/v1/movilidad", json=ejemplo("movilidad-zona-austral.solicitud.json"))

    assert respuesta.status_code == 200
    assert respuesta.json() == ejemplo("movilidad-zona-austral.resultado.json")
    assert errores_contra("MovilidadResultado", respuesta.json()) == []


def test_movilidad_informa_la_bonificacion_con_el_coeficiente_de_cada_mes(cliente):
    respuesta = cliente.post(
        "/v1/movilidad",
        json={
            "haber": "1000.00",
            "periodo_base": "2008-08",
            "periodo_hasta": "2008-10",
            "zona_austral": "santa_cruz",
        },
    )

    meses = {mes["periodo"]: mes for mes in respuesta.json()["meses"]}
    assert Decimal(meses["2008-09"]["bonificacion_zona_austral"]) == (
        Decimal(meses["2008-09"]["haber"]) * Decimal("0.20")
    ).quantize(Decimal("0.01"))
    assert Decimal(meses["2008-10"]["bonificacion_zona_austral"]) == (
        Decimal(meses["2008-10"]["haber"]) * Decimal("0.40")
    ).quantize(Decimal("0.01"))


def test_una_zona_fuera_del_contrato_es_422(cliente):
    solicitud = ejemplo("haber-inicial-zona-austral.solicitud.json") | {"zona_austral": "mendoza"}

    respuesta = cliente.post("/v1/haber-inicial", json=solicitud)

    assert respuesta.status_code == 422
    assert respuesta.json()["codigo"] == "SOLICITUD_INVALIDA"
