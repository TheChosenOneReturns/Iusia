"""Los topes del haber inicial en cada alternativa y la quita mes a mes (T-195 y T-196)."""

from decimal import Decimal

import pytest
from motor.topes import QuitaDelTope, TopeEnLaLiquidacion

from tests.contrato import ejemplo, errores_contra

FECHAS = {"fecha_reclamo": "2026-03-31", "fecha_liquidacion": "2026-11-30"}
TOPES = ["anios_pc", "pc", "remuneracion_actualizada", "servicios_simultaneos", "haber_maximo"]


def _comparar(cliente, haber_inicial: dict, **otros) -> dict:
    cuerpo = {"haber_inicial": haber_inicial, **FECHAS, **otros}
    respuesta = cliente.post("/v1/comparativo", json=cuerpo)
    assert respuesta.status_code == 200, respuesta.text
    datos = respuesta.json()
    assert errores_contra("ComparativoResultado", datos) == []
    return datos


def _topes(escenario: dict) -> dict[str, dict]:
    topes = escenario["topes_del_haber"]
    assert [t["tope"] for t in topes] == TOPES
    for t in topes:
        assert ("motivo" in t) == (t["situacion"] != "aplicado")
        assert ("base" in t) == (t["situacion"] != "no_rige")
    return {t["tope"]: t for t in topes}


def _caso(**cambios) -> dict:
    """Simulación con 10 años anteriores a julio de 1994 y 32 posteriores."""
    return ejemplo("haber-inicial.solicitud.json") | cambios


def _liquidar(cliente, **cambios) -> dict:
    respuesta = cliente.post(
        "/v1/liquidacion", json=ejemplo("liquidacion-tope.solicitud.json") | cambios
    )
    assert respuesta.status_code == 200, respuesta.text
    datos = respuesta.json()
    assert errores_contra("LiquidacionResultado", datos) == []
    return datos


def test_reproduce_los_ejemplos_dorados(cliente):
    for calculo in ("comparativo", "liquidacion"):
        respuesta = cliente.post(
            f"/v1/{calculo}", json=ejemplo(f"{calculo}-tope.solicitud.json")
        ).json()
        assert respuesta == ejemplo(f"{calculo}-tope.resultado.json")


# --- Los topes del haber inicial --------------------------------------------------------------


def test_el_haber_recortado_en_el_alta_se_ve_aunque_la_quita_mensual_sea_cero(cliente):
    """La quita de cada mes parte del haber ya recortado: sin esto, el comparativo decía 0 %."""
    legal, sin_tope = _comparar(cliente, _caso(promedio_actualizado="9000000.00"))["escenarios"]

    assert legal["tope"]["quita_maxima"] == "0.00"
    maximo = _topes(legal)["haber_maximo"]
    assert maximo["situacion"] == "aplicado"
    assert (maximo["base"], maximo["limite"]) == ("4502031.82", "2988765.82")
    assert (maximo["perdida"], maximo["porcentaje"]) == ("1513266.00", "33.61")
    assert maximo["efecto_en_haber"] == "1513266.00"
    assert maximo["alcanza_umbral"] is True
    assert maximo["periodo"] == "2026-11"

    invalidado = _topes(sin_tope)["haber_maximo"]
    assert invalidado["situacion"] == "invalidado"
    assert invalidado["porcentaje"] == "33.61"
    assert invalidado["efecto_en_haber"] == "0.00"
    assert sin_tope["haber_inicial"] == invalidado["base"]


def test_un_tope_de_la_pc_puede_notarse_solo_sin_el_haber_maximo(cliente):
    legal, sin_tope = _comparar(cliente, _caso(promedio_actualizado="9000000.00"))["escenarios"]
    tapado, a_la_vista = _topes(legal)["pc"], _topes(sin_tope)["pc"]

    assert tapado["situacion"] == "sin_efecto"
    assert "lo fija el haber máximo" in tapado["motivo"]
    assert tapado["efecto_en_haber"] == "0.00"
    assert a_la_vista["situacion"] == "aplicado"
    assert a_la_vista["componente"] == "pc"
    # La PC pierde lo mismo en las dos; cambia lo que eso le hace al haber.
    for campo in ("base", "limite", "perdida", "porcentaje", "periodo"):
        assert tapado[campo] == a_la_vista[campo]
    assert a_la_vista["efecto_en_haber"] == a_la_vista["perdida"]


@pytest.mark.parametrize(
    "nombre",
    [
        "haber-inicial",
        "haber-inicial-detalle",
        "haber-inicial-equivalencia-diferencial",
        "haber-inicial-simultaneos",
        "haber-inicial-topes",
        "haber-inicial-vias",
    ],
)
def test_coincide_con_los_reclamos_posibles_del_haber(cliente, nombre):
    """Es la misma medida en las dos pantallas: un tope no puede tener dos quitas."""
    solicitud = ejemplo(f"{nombre}.solicitud.json")
    haber = cliente.post("/v1/haber-inicial", json=solicitud).json()
    reclamos = {
        c["criterio"].removeprefix("sin_tope_").replace("maximo", "haber_maximo"): c
        for c in haber.get("criterios_judiciales", [])
        if c["criterio"].startswith("sin_tope_")
    }
    topes = _topes(_comparar(cliente, solicitud)["escenarios"][0])

    assert {n for n, t in topes.items() if t["situacion"] == "aplicado"} == set(reclamos)
    for tope, reclamo in reclamos.items():
        assert topes[tope]["porcentaje"] == reclamo["quita"]
        assert topes[tope]["efecto_en_haber"] == reclamo["diferencia"]
        assert topes[tope].get("alcanza_umbral") == reclamo.get("alcanza_umbral")


def test_mas_de_35_anios_antes_de_1994(cliente):
    servicios = [
        {"desde": "1955-07-01", "hasta": "1994-06-30", "tipo": "dependencia", "con_aportes": True},
        {"desde": "1994-07-01", "hasta": "1996-06-30", "tipo": "dependencia", "con_aportes": True},
    ]
    caso = _caso(servicios=servicios, promedio_actualizado="1000000.00")
    caso["afiliado"] = caso["afiliado"] | {"fecha_nacimiento": "1936-05-20"}
    anios = _topes(_comparar(cliente, caso)["escenarios"][0])["anios_pc"]

    # 39 años a 1,5 % son $ 585.000; con el tope, 35 años son $ 525.000.
    assert (anios["base"], anios["limite"]) == ("585000.00", "525000.00")
    assert (anios["perdida"], anios["porcentaje"]) == ("60000.00", "10.26")
    assert anios["situacion"] == "aplicado"
    assert "periodo" not in anios


def test_los_que_no_rigen_dicen_por_que(cliente):
    topes = _topes(_comparar(cliente, _caso())["escenarios"][0])
    assert {t["situacion"] for t in topes.values()} == {"no_rige"}
    assert "el tope es de 35" in topes["anios_pc"]["motivo"]
    assert "0,208 haberes mínimos por año" in topes["pc"]["motivo"]
    for del_promedio in ("remuneracion_actualizada", "servicios_simultaneos"):
        assert "se informó ya calculado" in topes[del_promedio]["motivo"]
    assert "no supera el haber máximo" in topes["haber_maximo"]["motivo"]


def test_sin_pc_no_hay_porcentaje_y_lo_explica(cliente):
    servicios = [
        {"desde": "1994-07-01", "hasta": "2026-10-31", "tipo": "dependencia", "con_aportes": True}
    ]
    topes = _topes(_comparar(cliente, _caso(servicios=servicios))["escenarios"][0])
    for de_la_pc in ("anios_pc", "pc"):
        assert "porcentaje" not in topes[de_la_pc]
        assert "La PC es cero" in topes[de_la_pc]["motivo"]


def test_un_regimen_especial_no_trae_los_topes(cliente):
    resultado = _comparar(cliente, ejemplo("haber-inicial-docente.solicitud.json"))
    assert all("topes_del_haber" not in e for e in resultado["escenarios"])


def test_la_respuesta_del_haber_inicial_no_cambia(cliente):
    haber = cliente.post("/v1/haber-inicial", json=_caso()).json()
    assert "topes" not in haber and "topes_del_haber" not in haber


# --- La quita de cada mes ---------------------------------------------------------------------


def test_la_quita_dice_el_mes_y_los_importes(cliente):
    resultado = _liquidar(cliente)
    tope = resultado["tope"]
    por_mes = {m["periodo"]: m["quita_tope"] for m in resultado["meses"]}

    assert tope["maxima"] == por_mes["2024-03"]
    assert tope["ultima"] == por_mes["2024-07"]
    assert [q["porcentaje"] for q in por_mes.values()] == [
        "18.19",
        "21.01",
        "11.01",
        "11.01",
        "16.66",
        "16.66",
    ]
    # Cruza el umbral, baja y lo vuelve a cruzar: se cuenta, no se aplica por mes.
    assert (tope["meses_con_quita"], tope["meses_sobre_umbral"]) == (6, 4)
    for mes in resultado["meses"]:
        quita = mes["quita_tope"]
        base = max(Decimal(mes["haber_judicial"]), Decimal(mes["piso_legal"]))
        assert Decimal(quita["base"]) == base
        assert Decimal(quita["perdida"]) == base - Decimal(quita["limite"])
        assert mes["haber_reajustado"] == quita["limite"]


def test_si_la_sentencia_invalida_el_tope_la_quita_se_informa_igual(cliente):
    con_tope = _liquidar(cliente)
    invalidado = _liquidar(cliente, tope_declarado_inconstitucional=True)

    assert invalidado["tope"]["aplicado"] is False
    sin_aplicado = {k: v for k, v in con_tope["tope"].items() if k != "aplicado"}
    assert {k: v for k, v in invalidado["tope"].items() if k != "aplicado"} == sin_aplicado
    for mes in invalidado["meses"]:
        assert mes["tope_aplicado"] is False
        assert mes["haber_reajustado"] == mes["quita_tope"]["base"]


def test_los_meses_prescriptos_no_cuentan(cliente):
    """Con el reclamo en junio de 2026 se paga desde junio de 2024: marzo ya no es el mayor."""
    resultado = _liquidar(cliente, fecha_reclamo="2026-06-15")
    prescriptos = [m["periodo"] for m in resultado["meses"] if m["prescripto"]]
    assert prescriptos == ["2024-02", "2024-03", "2024-04", "2024-05"]
    assert resultado["tope"]["maxima"]["periodo"] == "2024-06"
    assert resultado["tope"]["meses_con_quita"] == 2
    # La quita del mes sigue a la vista en su fila.
    assert resultado["meses"][1]["quita_tope"]["porcentaje"] == "21.01"


def test_todo_prescripto_no_tiene_mayor_ni_ultimo_mes(cliente):
    tope = _liquidar(cliente, fecha_reclamo="2026-11-15")["tope"]
    assert tope == {
        "quita_maxima": "0.00",
        "supera_umbral": False,
        "aplicado": False,
        "meses_con_quita": 0,
        "meses_sobre_umbral": 0,
    }


def test_sin_quita_se_informa_el_ultimo_mes_y_no_el_mayor(cliente):
    resultado = _liquidar(cliente, haber_inicial_judicial="24000.00")
    assert "maxima" not in resultado["tope"]
    assert resultado["tope"]["ultima"]["perdida"] == "0.00"
    assert resultado["tope"]["ultima"]["porcentaje"] == "0.00"
    assert all("quita_tope" not in m for m in resultado["meses"])


def test_la_formula_del_paso_da_el_porcentaje_cuando_rige_el_piso_legal(cliente):
    """Antes mostraba la curva de la sentencia: la cuenta daba 45,37 % y el paso decía 48,12 %."""
    solicitud = ejemplo("liquidacion-galleta.solicitud.json") | {
        "haber_inicial_judicial": "200000.00"
    }
    resultado = cliente.post("/v1/liquidacion", json=solicitud).json()
    paso = next(p for p in resultado["trazabilidad"] if p["paso"].startswith("Mayor quita"))
    mes = next(m for m in resultado["meses"] if m["periodo"] == "2024-02")

    assert Decimal(mes["piso_legal"]) > Decimal(mes["haber_judicial"])
    assert paso["valor"] == "48.12"
    assert paso["formula"].endswith("($ 1.371.008,22 − $ 711.345,76) / $ 1.371.008,22")
    assert resultado["tope"]["maxima"]["base"] == mes["piso_legal"]


@pytest.mark.parametrize(
    ("base", "porcentaje", "llega"),
    [("100.00", "0.00", False), ("117.64", "14.99", False), ("117.65", "15.00", True)],
)
def test_el_umbral_se_mira_con_dos_decimales(base, porcentaje, llega):
    quita = QuitaDelTope("2026-11", Decimal(base), Decimal("100.00"))
    assert quita.porcentaje == Decimal(porcentaje)
    assert quita.llega_al_umbral is llega


def test_sin_base_no_hay_porcentaje():
    quita = QuitaDelTope("2026-11", Decimal(0), Decimal("100.00"))
    assert quita.a_contrato() == {
        "periodo": "2026-11",
        "base": "0.00",
        "limite": "100.00",
        "perdida": "0.00",
    }
    assert errores_contra("QuitaDelTope", quita.a_contrato()) == []
    assert not quita.llega_al_umbral


def test_a_igual_quita_el_mayor_es_el_primer_mes():
    quitas = tuple(QuitaDelTope(p, Decimal(120), Decimal(100)) for p in ("2026-09", "2026-10"))
    tope = TopeEnLaLiquidacion(quitas, aplicado=True)
    assert tope.maxima is quitas[0]
    assert tope.a_contrato()["ultima"]["periodo"] == "2026-10"
