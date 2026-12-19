"""Vías de acceso, neto estimado, tasa de sustitución y reclamos del primer haber (T-82 y T-83)."""

import pytest

from tests.contrato import ejemplo, errores_contra


def _haber(cliente, solicitud):
    respuesta = cliente.post("/v1/haber-inicial", json=solicitud)
    assert respuesta.status_code == 200, respuesta.text
    cuerpo = respuesta.json()
    assert errores_contra("HaberInicialResultado", cuerpo) == []
    return cuerpo


def _dorado(**cambios):
    return ejemplo("haber-inicial.solicitud.json") | cambios


def _alternativa(cuerpo, prestacion):
    return next(a for a in cuerpo["alternativas"] if a["prestacion"] == prestacion)


@pytest.mark.parametrize("nombre", ["haber-inicial-vias", "haber-inicial-topes"])
def test_reproduce_los_ejemplos_dorados(cliente, nombre):
    cuerpo = _haber(cliente, ejemplo(f"{nombre}.solicitud.json"))

    assert cuerpo == ejemplo(f"{nombre}.resultado.json")


# --- Tasa de sustitución y neto ---------------------------------------------------------------


def test_tasa_de_sustitucion_y_neto_del_caso_dorado(cliente):
    cuerpo = _haber(cliente, _dorado())

    # 1.253.182,22 / 2.000.000 = 62,659 %.
    assert cuerpo["tasa_sustitucion"] == "62.66"
    neto = cuerpo["neto_estimado"]
    # 3 % × 444.158,46 + 6 % × 809.023,76 = 13.324,75 + 48.541,43.
    assert neto["aporte_inssjp"] == "61866.18"
    assert neto["neto"] == "1191316.04"
    assert neto["total_mensual"] == cuerpo["total_mensual"]
    assert neto["advertencias"] == []


def test_el_haber_minimo_aporta_el_3_por_ciento(cliente):
    cuerpo = _haber(cliente, _dorado(promedio_actualizado="100000.00"))

    assert cuerpo["haber_inicial"] == "444158.46"
    assert cuerpo["neto_estimado"]["aporte_inssjp"] == "13324.75"
    assert "6 %" not in cuerpo["neto_estimado"]["formula"]


def test_la_bonificacion_por_zona_austral_aporta_y_el_bono_no(cliente):
    cuerpo = _haber(cliente, ejemplo("haber-inicial-zona-austral.solicitud.json"))
    neto = cuerpo["neto_estimado"]
    zona = cuerpo["bonificacion_zona_austral"]["monto"]

    assert neto["base_aporte"] == f"{float(cuerpo['haber_inicial']) + float(zona):.2f}"
    assert "bonificación por zona austral" in neto["formula"]


def test_avisa_ganancias_por_encima_de_8_haberes_minimos(cliente):
    cuerpo = _haber(cliente, _dorado(promedio_actualizado="6000000.00"))

    assert cuerpo["haber_inicial"] == "2988765.82"
    assert cuerpo["neto_estimado"]["advertencias"] == []

    especial = _haber(cliente, ejemplo("haber-inicial-magistrado.solicitud.json"))
    assert any("Ganancias" in a for a in especial["neto_estimado"]["advertencias"])


def test_avisa_que_no_descuenta_la_cuota_de_la_moratoria(cliente):
    solicitud = _dorado()
    solicitud["servicios"] = [
        {**solicitud["servicios"][0], "moratoria": True},
        solicitud["servicios"][1],
    ]

    cuerpo = _haber(cliente, solicitud)

    assert any("moratoria" in a for a in cuerpo["neto_estimado"]["advertencias"])


# --- Vías de acceso ---------------------------------------------------------------------------


def test_sin_otras_vias_si_se_cumple_la_ordinaria(cliente):
    assert "alternativas" not in _haber(cliente, _dorado())


def test_la_puam_es_el_80_por_ciento_del_minimo(cliente):
    cuerpo = _haber(cliente, ejemplo("haber-inicial-vias.solicitud.json"))
    puam = _alternativa(cuerpo, "puam")

    assert puam["haber"] == "355326.77"
    assert puam["disponible"] is True
    assert any("pensión" in n for n in puam["notas"])
    assert any("Residencia" in a for a in puam["a_confirmar"])


def test_la_puam_pide_65_anios_a_la_fecha_de_solicitud(cliente):
    solicitud = ejemplo("haber-inicial-vias.solicitud.json")
    solicitud["afiliado"] = {"sexo": "mujer", "fecha_nacimiento": "1961-12-01"}

    cuerpo = _haber(cliente, solicitud)
    assert _alternativa(cuerpo, "puam")["disponible"] is False

    cuerpo = _haber(cliente, solicitud | {"fecha_solicitud": "2026-12-01"})
    edad = _alternativa(cuerpo, "puam")["requisitos"][0]
    assert edad["cumple"] is True
    assert "65 años al 01/12/2026" in edad["detalle"]


def test_la_puam_es_incompatible_con_otra_prestacion(cliente):
    solicitud = ejemplo("haber-inicial-vias.solicitud.json") | {"otras_prestaciones": "30000.00"}

    puam = _alternativa(_haber(cliente, solicitud), "puam")

    assert puam["disponible"] is False
    assert "art. 13 inc. 2" in puam["requisitos"][1]["detalle"]
    assert any("art. 13 inc. 4" in condicion for condicion in puam["a_confirmar"])


def test_sin_puam_antes_de_julio_2016(cliente):
    solicitud = ejemplo("haber-inicial-vias.solicitud.json") | {
        "periodo_alta": "2016-03",
        "fecha_cese": "2016-02-29",
        "servicios": [{"desde": "2004-01-01", "hasta": "2016-02-29", "tipo": "dependencia"}],
        "promedio_actualizado": "20000.00",
    }

    puam = _alternativa(_haber(cliente, solicitud), "puam")

    assert "haber" not in puam
    assert puam["disponible"] is False


def test_con_la_edad_avanzada_pedida_ofrece_la_ordinaria(cliente):
    solicitud = _dorado(prestacion="edad_avanzada")
    solicitud["afiliado"] = {"sexo": "varon", "fecha_nacimiento": "1955-04-12"}

    cuerpo = _haber(cliente, solicitud)

    ordinaria = _alternativa(cuerpo, "jubilacion_ordinaria")
    assert ordinaria["disponible"] is True
    # La ordinaria paga la PBU completa: 0,30 × 203.182,22 = 60.954,67 más.
    assert ordinaria["haber"] == "1253182.22"
    assert cuerpo["haber_inicial"] == "1192227.55"
    assert [a["prestacion"] for a in cuerpo["alternativas"]] == ["jubilacion_ordinaria"]


def test_sin_edad_avanzada_en_un_regimen_especial(cliente):
    solicitud = ejemplo("haber-inicial-docente.solicitud.json")
    solicitud["afiliado"] = {**solicitud["afiliado"], "fecha_nacimiento": "1980-01-01"}

    cuerpo = _haber(cliente, solicitud)

    assert [a["prestacion"] for a in cuerpo["alternativas"]] == ["puam"]


def test_edad_avanzada_de_autonomos_pide_5_anios_de_afiliacion(cliente):
    solicitud = ejemplo("haber-inicial-vias.solicitud.json") | {
        "prestacion": "edad_avanzada",
        "servicios": [
            {"desde": "2008-01-01", "hasta": "2022-12-31", "tipo": "dependencia"},
            {"desde": "2023-01-01", "hasta": "2026-10-31", "tipo": "autonomo"},
        ],
    }

    cuerpo = _haber(cliente, solicitud)

    [afiliacion] = [r for r in cuerpo["requisitos"] if r["requisito"].startswith("Afiliación")]
    assert afiliacion["cumple"] is False
    assert afiliacion["detalle"].startswith("3 años desde el primer servicio como autónomo")


# --- Reclamos ---------------------------------------------------------------------------------


def test_sin_reclamos_si_no_se_aplica_ningun_tope(cliente):
    assert "criterios_judiciales" not in _haber(cliente, _dorado())


def test_rapisarda_debajo_del_umbral(cliente):
    cuerpo = _haber(cliente, _dorado(promedio_actualizado="6000000.00"))

    [criterio] = cuerpo["criterios_judiciales"]
    assert criterio["criterio"] == "sin_tope_maximo"
    # (3.353.182,22 − 2.988.765,82) / 3.353.182,22 = 10,87 %.
    assert criterio["haber"] == "3353182.22"
    assert criterio["diferencia"] == "364416.40"
    assert criterio["quita"] == "10.87"
    assert criterio["alcanza_umbral"] is False


def test_barrios_con_mas_de_35_anios_antes_de_1994(cliente):
    solicitud = _dorado(
        servicios=[
            {"desde": "1950-01-01", "hasta": "1994-06-30", "tipo": "dependencia"},
            {"desde": "2001-11-01", "hasta": "2026-10-31", "tipo": "dependencia"},
        ],
        afiliado={"sexo": "varon", "fecha_nacimiento": "1931-05-20"},
    )

    cuerpo = _haber(cliente, solicitud)

    [criterio] = cuerpo["criterios_judiciales"]
    assert criterio["criterio"] == "sin_tope_anios_pc"
    # PC con 44 años: 0,015 × 44 × 2.000.000 = 1.320.000 en lugar de 1.050.000.
    assert criterio["haber"] == "2273182.22"
    assert criterio["diferencia"] == "270000.00"
    assert criterio["quita"] == "20.45"
    assert "Barrios" in criterio["precedente"]
    assert "alcanza_umbral" not in criterio


def test_argento_con_el_tope_de_la_pc(cliente):
    solicitud = _dorado(
        promedio_actualizado="7000000.00",
        servicios=[
            {"desde": "1989-07-01", "hasta": "1994-06-30", "tipo": "dependencia"},
            {
                "desde": "1994-07-01",
                "hasta": "2026-10-31",
                "tipo": "dependencia",
                "con_aportes": False,
            },
        ],
    )

    cuerpo = _haber(cliente, solicitud)

    # Tope del art. 26: 0,208 × 444.158,46 × 5 = 461.924,80, contra 0,015 × 5 × 7.000.000 = 525.000.
    assert cuerpo["componentes"]["pc"] == "461924.80"
    [criterio] = cuerpo["criterios_judiciales"]
    assert criterio["criterio"] == "sin_tope_pc"
    assert criterio["haber"] == "728182.22"
    assert criterio["diferencia"] == "63075.20"
    assert criterio["quita"] == "12.01"


def test_un_tope_que_no_cambia_el_haber_no_es_reclamo(cliente):
    """Con el máximo aplicado, sacar el tope de la PC deja el haber en el máximo: solo Rapisarda."""
    cuerpo = _haber(cliente, ejemplo("haber-inicial-topes.solicitud.json"))

    assert [c["criterio"] for c in cuerpo["criterios_judiciales"]] == ["sin_tope_maximo"]


def test_sin_reclamos_en_un_regimen_especial(cliente):
    cuerpo = _haber(cliente, ejemplo("haber-inicial-docente-deduccion.solicitud.json"))

    assert "criterios_judiciales" not in cuerpo
