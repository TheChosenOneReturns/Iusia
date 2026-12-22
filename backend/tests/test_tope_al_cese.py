"""Tope a la remuneración ya actualizada (T-151 a T-153): Res. SSS 3/2021 art. 4, ap. 4 y 5."""

from datetime import date
from decimal import Decimal

import pytest

from motor import criterios
from motor.actualizacion import norma_tope_al_cese
from tests.contrato import ejemplo, errores_contra

BASE_11_2026 = Decimal("4861685.38")
"""10,94584 haberes mínimos de noviembre de 2026 (Res. ANSES 304/2026)."""


def solicitud(remuneraciones, **cambios):
    base = ejemplo("haber-inicial-detalle.solicitud.json")
    return base | {"remuneraciones": remuneraciones} | cambios


def mes(periodo, monto, tipo="dependencia"):
    return {"periodo": periodo, "monto": monto, "tipo": tipo}


def haber(cliente, cuerpo):
    respuesta = cliente.post("/v1/haber-inicial", json=cuerpo)
    assert respuesta.status_code == 200, respuesta.text
    assert errores_contra("HaberInicialResultado", respuesta.json()) == []
    return respuesta.json()


def reclamo(resultado):
    return next(
        (
            c
            for c in resultado.get("criterios_judiciales", [])
            if c["criterio"] == "sin_tope_remuneracion_actualizada"
        ),
        None,
    )


def test_la_actualizada_no_pasa_la_base_del_cese(cliente):
    """2024-03 topeada por su mes y actualizada: más que la base de 11/2026."""
    r = haber(cliente, solicitud([mes("2024-03", "9000000.00"), mes("2026-10", "1000000.00")]))
    detalle = r["detalle_promedio"]
    marzo, octubre = detalle["meses"]

    assert Decimal(detalle["tope_al_cese"]) == BASE_11_2026
    assert detalle["meses_con_tope_al_cese"] == 1
    producto = Decimal(marzo["tomada"]) * Decimal(marzo["coeficiente"])
    assert marzo["topeada"] and producto > BASE_11_2026
    assert abs(Decimal(marzo["actualizada_sin_tope"]) - producto) <= Decimal("0.01")
    assert Decimal(marzo["actualizada"]) == BASE_11_2026
    assert "actualizada_sin_tope" not in octubre
    promedio = (BASE_11_2026 + Decimal("1000000") * Decimal(octubre["coeficiente"])) / 2
    assert abs(Decimal(r["promedio_actualizado"]) - promedio) <= Decimal("0.01")


def test_el_paso_dice_cuantos_meses_y_con_que_norma(cliente):
    r = haber(cliente, solicitud([mes("2024-03", "9000000.00"), mes("2026-10", "1000000.00")]))
    paso = r["trazabilidad"][0]

    assert (
        "en 1 mes la remuneración actualizada se limitó a la base imponible máxima del cese "
        "($ 4.861.685,38)"
    ) in paso["formula"]
    assert paso["norma"].endswith("Res. SSS 3/2021 art. 4 (ap. 4 y 5)")
    assert paso["norma"].count("Res. SSS 3/2021") == 1


def test_sin_meses_por_encima_no_cambia_nada(cliente):
    r = haber(cliente, solicitud([mes("2026-09", "1000000.00"), mes("2026-10", "1000000.00")]))

    assert r["detalle_promedio"]["meses_con_tope_al_cese"] == 0
    assert "se limitó" not in r["trazabilidad"][0]["formula"]
    assert reclamo(r) is None


def test_el_reclamo_es_el_haber_sin_ese_tope_y_con_el_de_cada_mes(cliente):
    r = haber(cliente, solicitud([mes("2024-03", "9000000.00"), mes("2026-10", "1000000.00")]))
    marzo, octubre = r["detalle_promedio"]["meses"]
    promedio = (Decimal(marzo["actualizada_sin_tope"]) + Decimal(octubre["actualizada"])) / 2
    anios = r["anios_computados"]
    # PBU + 0,015 × años × promedio sin el segundo tope; no llega a los demás topes.
    esperado = Decimal(r["componentes"]["pbu"]) + Decimal("0.015") * promedio * (
        anios["pc"] + anios["pap"]
    )
    criterio = reclamo(r)

    assert abs(Decimal(criterio["haber"]) - esperado) <= Decimal("0.02")
    assert Decimal(criterio["diferencia"]) == Decimal(criterio["haber"]) - Decimal(
        r["haber_inicial"]
    )
    assert criterio["respaldo"] == "camara_federal"
    assert "Scataglini" in criterio["precedente"] and "Torre" in criterio["en_contra"]
    assert criterio["alcanza_umbral"] is (Decimal(criterio["quita"]) > 15)


def test_la_quita_puede_pasar_el_umbral_de_torre(cliente):
    """Diez años en el tope hasta 2023: el promedio pierde más de un cuarto."""
    meses = [mes(f"{a}-{m:02}", "99999999.00") for a in range(2014, 2024) for m in range(1, 13)]
    servicios = [
        {"desde": "2012-01-01", "hasta": "2026-10-31", "tipo": "dependencia", "con_aportes": True}
    ]
    r = haber(cliente, solicitud(meses, servicios=servicios))
    criterio = reclamo(r)

    assert Decimal(r["promedio_actualizado"]) == BASE_11_2026
    assert r["detalle_promedio"]["meses_con_tope_al_cese"] == 120
    assert Decimal(criterio["quita"]) > 15 and criterio["alcanza_umbral"] is True
    assert "lo supera." in criterio["en_contra"]


def test_si_el_haber_ya_esta_en_el_maximo_no_hay_reclamo(cliente):
    meses = [mes(f"{a}-{m:02}", "99999999.00") for a in range(2014, 2024) for m in range(1, 13)]
    servicios = [
        {"desde": "1975-01-01", "hasta": "2026-10-31", "tipo": "dependencia", "con_aportes": True}
    ]
    r = haber(cliente, solicitud(meses, servicios=servicios))

    assert r["tope_aplicado"] == "maximo"
    assert reclamo(r) is None


def test_antes_de_febrero_de_1994_no_rige(cliente):
    """ISBIC de 1988 a 2003: una remuneración enorme de 1993 no tiene ningún tope."""
    cuerpo = solicitud(
        [mes("1993-01", "20000.00"), mes("1994-02", "20000.00")],
        periodo_alta="2004-01",
        fecha_cese="2003-12-31",
        criterio_actualizacion="judicial_isbic",
        afiliado={"sexo": "varon", "fecha_nacimiento": "1938-05-20"},
        servicios=[{"desde": "1970-01-01", "hasta": "2003-12-31", "tipo": "dependencia"}],
    )
    enero, febrero = haber(cliente, cuerpo)["detalle_promedio"]["meses"]

    assert Decimal(enero["actualizada"]) >= Decimal("20000.00")
    assert "actualizada_sin_tope" not in enero
    assert Decimal(febrero["actualizada"]) <= Decimal("4800.00")  # 60 MOPRE


@pytest.mark.parametrize(
    ("cese", "norma"),
    [
        (date(2026, 10, 31), "Res. SSS 3/2021 art. 4 (ap. 4 y 5)"),
        (date(2021, 2, 28), "Res. SSS 3/2021 art. 4 (ap. 4 y 5)"),
        (date(2021, 2, 27), "Res. SSS 6/2009 art. 14 (ap. 2 y 3)"),
        (date(2009, 2, 28), "Res. SSS 6/2009 art. 14 (ap. 2 y 3)"),
        (date(2009, 2, 27), "Decreto 679/95 art. 24 (ap. 3)"),
    ],
)
def test_la_norma_depende_del_cese(cese, norma):
    assert norma_tope_al_cese(cese) == norma


def test_el_tope_es_el_del_mes_en_que_adquiere_el_derecho(cliente):
    """Un cese el 31/08 adquiere el derecho en septiembre; el 30/08, todavía en agosto."""
    remuneraciones = [mes("2024-03", "9000000.00")]
    topes = {
        dia: haber(
            cliente, solicitud(remuneraciones, fecha_cese=f"2026-08-{dia}", periodo_alta="2026-09")
        )["detalle_promedio"]["tope_al_cese"]
        for dia in (30, 31)
    }
    bases = {
        m: cliente.get(f"/v1/montos/2026-{m}").json()["base_imponible_maxima"] for m in ("08", "09")
    }

    assert topes == {30: bases["08"], 31: bases["09"]}


def test_en_el_retiro_el_tope_alcanza_a_la_suma_con_la_renta(cliente):
    """Ap. 9: las mismas pautas para el ingreso base. Dependencia y autónomo del mismo mes."""
    cuerpo = ejemplo("retiro-invalidez.solicitud.json") | {
        "remuneraciones": [
            mes("2026-09", "4000000.00"),
            mes("2026-09", "3000000.00", "autonomo"),
            mes("2026-08", "100000.00", "autonomo"),
        ]
    }
    r = cliente.post("/v1/retiro-invalidez", json=cuerpo).json()
    base = Decimal(cliente.get("/v1/montos/2026-10").json()["base_imponible_maxima"])
    paso = r["trazabilidad"][0]

    # Invalidez el 30/09/2026: rige la base de octubre.
    assert abs(Decimal(r["ingreso_base"]) - (base + 100000) / 2) <= Decimal("0.01")
    assert "en 1 mes lo actualizado se limitó" in paso["formula"]
    assert "sin ese tope, $ 3.5" in paso["formula"]
    assert paso["norma"].endswith("Res. SSS 3/2021 art. 4 (ap. 4 y 5)")


def test_antes_de_2009_es_un_criterio_por_validar(cliente):
    cuerpo = solicitud(
        [mes("1995-01", "4800.00"), mes("2003-12", "4800.00")],
        periodo_alta="2004-01",
        fecha_cese="2003-12-31",
        criterio_actualizacion="judicial_isbic",
        afiliado={"sexo": "varon", "fecha_nacimiento": "1938-05-20"},
        servicios=[{"desde": "1970-01-01", "hasta": "2003-12-31", "tipo": "dependencia"}],
    )
    usados = {c["id"] for c in haber(cliente, cuerpo)["criterios"]}

    assert criterios.TOPE_AL_CESE_ANTES_DE_2009 in usados


def test_un_cese_anterior_a_los_topes_se_sigue_calculando(cliente):
    """La base imponible máxima nace en 02/1994: pedir la de 01/1994 daba un 404 de más."""
    cuerpo = ejemplo("retiro-invalidez.solicitud.json") | {
        "fecha_invalidez": "1993-12-31",
        "periodo_alta": "1995-04",
        "criterio_actualizacion": "judicial_isbic",
        "remuneraciones": [mes(f"1993-{n:02d}", "1000.00") for n in range(1, 13)],
    }
    respuesta = cliente.post("/v1/retiro-invalidez", json=cuerpo)

    assert respuesta.status_code == 200, respuesta.text
    assert "se limitó" not in respuesta.json()["trazabilidad"][0]["formula"]
