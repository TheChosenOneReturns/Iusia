"""Reclamos posibles en el retiro por invalidez y la pensión (T-160 a T-162).

«Lohle» (CSJN, 15/10/2015) es de una pensión: el causante trabajaba en dos empleos y, unos años,
también como autónomo, y los aportes de cada trabajo se habían hecho por separado.
"""

import csv
from decimal import Decimal
from pathlib import Path

import pytest

from tests.contrato import ejemplo, errores_contra

DATOS = Path(__file__).parents[1] / "data"
LOHLE, SCATAGLINI, RAPISARDA = (
    "sin_tope_servicios_simultaneos",
    "sin_tope_remuneracion_actualizada",
    "sin_tope_maximo",
)


def _indices():
    with open(DATOS / "indice_remuneraciones.csv", encoding="utf-8", newline="") as archivo:
        return {f["periodo"]: Decimal(f["indice"]) for f in csv.DictReader(archivo)}


INDICE = _indices()


def meses(cantidad=12):
    """Los últimos meses hasta 09/2026, que es el de la invalidez de los ejemplos."""
    fin = 2026 * 12 + 8
    return [f"{n // 12:04d}-{n % 12 + 1:02d}" for n in range(fin - cantidad + 1, fin + 1)]


def empleo(importe, cantidad=12):
    """Remuneraciones que, actualizadas a la invalidez (30/09/2026), dan siempre `importe`."""
    return [
        {
            "periodo": p,
            "tipo": "dependencia",
            "monto": f"{Decimal(importe) * INDICE[p] / INDICE['2026-10']:.2f}",
        }
        for p in meses(cantidad)
    ]


def rentas(importe, cantidad=12):
    return [{"periodo": p, "tipo": "autonomo", "monto": f"{importe}.00"} for p in meses(cantidad)]


def retiro(cliente, remuneraciones, **cambios):
    cuerpo = ejemplo("retiro-invalidez.solicitud.json") | {"remuneraciones": remuneraciones}
    respuesta = cliente.post("/v1/retiro-invalidez", json=cuerpo | cambios)
    assert respuesta.status_code == 200, respuesta.text
    assert errores_contra("RetiroInvalidezResultado", respuesta.json()) == []
    return respuesta.json()


def pension(cliente, causante, **cambios):
    cuerpo = ejemplo("pension-en-actividad.solicitud.json")
    cuerpo = cuerpo | {"causante": causante} | cambios
    respuesta = cliente.post("/v1/pension", json=cuerpo)
    assert respuesta.status_code == 200, respuesta.text
    assert errores_contra("PensionResultado", respuesta.json()) == []
    return respuesta.json()


def en_actividad(remuneraciones):
    return {
        "situacion": "en_actividad",
        "condicion_aportante": "regular",
        "remuneraciones": remuneraciones,
    }


def reclamos(resultado):
    return {c["criterio"]: c for c in resultado.get("criterios_judiciales", [])}


def cerca(a, b, margen="0.10"):
    return abs(Decimal(a) - Decimal(b)) <= Decimal(margen)


# --- Retiro ------------------------------------------------------------------------------------


def test_dos_empleos_que_juntos_pasan_la_base(cliente):
    """Cada uno por debajo, la suma por encima: es el caso de «Lohle»."""
    dos = empleo(3000000) + empleo(2500000)
    resultado = retiro(cliente, dos, condicion_aportante="irregular_con_derecho")
    lohle = reclamos(resultado)[LOHLE]

    # Con el 70 % los dos importes llegan al haber máximo; con el 50 % se ve la diferencia.
    assert cerca(lohle["haber"], "2750000.00")
    assert LOHLE not in reclamos(retiro(cliente, dos))
    assert lohle["precedente"].startswith("CSJN, «Lohle")
    assert "En 12 meses hubo más de un trabajo a la vez" in lohle["descripcion"]
    assert lohle["norma"] == "Ley 24.241 arts. 9, 25 y 97 · Res. SSS 3/2021 art. 4 (ap. 7)"
    assert Decimal(lohle["haber"]) - Decimal(resultado["haber_inicial"]) == Decimal(
        lohle["diferencia"]
    )


def test_dependencia_y_autonomo_a_la_vez(cliente):
    resultado = retiro(cliente, empleo(1500000) + rentas(1000000))
    assert reclamos(resultado) == {}

    resultado = retiro(
        cliente,
        empleo(4000000, 12) + rentas(1500000, 6),
        condicion_aportante="irregular_con_derecho",
    )
    lohle = reclamos(resultado)[LOHLE]
    base = Decimal(cliente.get("/v1/montos/2026-10").json()["base_imponible_maxima"])
    del_calculo = Decimal("0.5") * (6 * 4000000 + 6 * base) / 12
    sin_la_suma = Decimal("0.5") * (6 * 4000000 + 6 * 5500000) / 12

    assert cerca(resultado["haber_inicial"], del_calculo)
    assert cerca(lohle["haber"], sin_la_suma)
    assert "En 6 meses" in lohle["descripcion"]


def test_un_solo_empleo_por_encima_da_el_otro_reclamo(cliente):
    """El ejemplo del contrato: un mes que, actualizado, pasa la base de la invalidez."""
    resultado = retiro(cliente, ejemplo("retiro-invalidez.solicitud.json")["remuneraciones"])
    reclamo = reclamos(resultado)

    assert set(reclamo) == {SCATAGLINI}
    # El paso del ingreso base ya decía cuánto daba sin ese tope: $ 2.283.962,89 × 70 %.
    assert reclamo[SCATAGLINI]["haber"] == "1598774.02"
    assert "máxima de la invalidez" in reclamo[SCATAGLINI]["descripcion"]
    assert reclamo[SCATAGLINI]["respaldo"] == "camara_federal"


def test_cada_reclamo_quita_un_solo_tope(cliente):
    """Con renta de autónomo, el tope de la suma sigue: «Scataglini» solo no cambia nada."""
    resultado = retiro(
        cliente,
        empleo(5500000) + rentas(500000),
        condicion_aportante="irregular_con_derecho",
    )

    assert set(reclamos(resultado)) == {LOHLE}


def test_el_haber_maximo_es_un_reclamo_aparte(cliente):
    resultado = retiro(cliente, [], ingreso_base="6000000.00")
    maximo = reclamos(resultado)

    assert set(maximo) == {RAPISARDA}  # en simulación no hay meses que mirar
    assert maximo[RAPISARDA]["haber"] == "4200000.00"
    assert resultado["tope_aplicado"] == "maximo"


def test_en_un_regimen_especial_no_hay_reclamos(cliente):
    resultado = cliente.post(
        "/v1/retiro-invalidez", json=ejemplo("retiro-invalidez-docente.solicitud.json")
    ).json()

    assert "criterios_judiciales" not in resultado


# --- Pensión -----------------------------------------------------------------------------------


def test_la_pension_de_un_causante_con_dos_empleos(cliente):
    """El caso de «Lohle»: el reclamo va sobre la pensión del grupo."""
    resultado = pension(cliente, en_actividad(empleo(3000000) + empleo(2500000)))
    lohle = reclamos(resultado)[LOHLE]
    porcentaje = min(Decimal(resultado["porcentaje_legal_total"]), Decimal(100)) / 100

    assert cerca(lohle["haber"], Decimal("0.7") * 5500000 * porcentaje)
    assert Decimal(lohle["diferencia"]) == Decimal(lohle["haber"]) - Decimal(
        resultado["total_pensiones"]
    )


def test_el_tope_al_cese_nombra_el_fallecimiento(cliente):
    remuneraciones = ejemplo("retiro-invalidez.solicitud.json")["remuneraciones"]
    reclamo = reclamos(pension(cliente, en_actividad(remuneraciones)))[SCATAGLINI]

    assert "máxima del fallecimiento" in reclamo["descripcion"]


def test_la_pension_de_un_jubilado_solo_cuestiona_el_haber_maximo(cliente):
    resultado = pension(cliente, {"situacion": "jubilado", "haber": "5000000.00"})
    porcentaje = min(Decimal(resultado["porcentaje_legal_total"]), Decimal(100)) / 100

    assert set(reclamos(resultado)) == {RAPISARDA}
    assert Decimal(reclamos(resultado)[RAPISARDA]["haber"]) == 5000000 * porcentaje
    assert reclamos(pension(cliente, {"situacion": "jubilado", "haber": "900000.00"})) == {}


def test_sin_beneficiarios_con_derecho_no_hay_nada_que_reclamar(cliente):
    cuerpo = ejemplo("pension-en-actividad.solicitud.json")
    beneficiario = cuerpo["beneficiarios"][0] | {"anios_convivencia": 1}
    resultado = pension(
        cliente,
        en_actividad(empleo(3000000) + empleo(2500000)),
        beneficiarios=[beneficiario],
    )

    assert resultado["total_pensiones"] == "0.00"
    assert "criterios_judiciales" not in resultado


@pytest.mark.parametrize(
    "ruta", ["retiro-invalidez", "pension-en-actividad", "pension-simultaneos"]
)
def test_los_ejemplos_del_contrato(cliente, ruta):
    camino = "/v1/pension" if ruta.startswith("pension") else "/v1/retiro-invalidez"
    cuerpo = cliente.post(camino, json=ejemplo(f"{ruta}.solicitud.json")).json()

    assert cuerpo == ejemplo(f"{ruta}.resultado.json")
