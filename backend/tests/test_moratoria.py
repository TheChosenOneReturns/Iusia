"""Planificador de moratoria y servicios con régimen de moratoria (T-40, contrato T-39)."""

import copy

import pytest

from tests.contrato import ejemplo, errores_contra, sin_criterios


def _plan(cliente, solicitud):
    respuesta = cliente.post("/v1/moratoria", json=solicitud)
    assert respuesta.status_code == 200, respuesta.text
    resultado = respuesta.json()
    assert errores_contra("MoratoriaResultado", resultado) == []
    return resultado


def _opcion(resultado, regimen):
    return next(o for o in resultado["opciones"] if o["regimen"] == regimen)


def test_reproduce_el_ejemplo_dorado(cliente):
    solicitud = ejemplo("moratoria.solicitud.json")
    assert errores_contra("MoratoriaSolicitud", solicitud) == []

    assert _plan(cliente, solicitud) == ejemplo("moratoria.resultado.json")


def test_el_plan_usa_la_ley_24476_y_completa_con_la_unidad_de_pago(cliente):
    resultado = _plan(cliente, ejemplo("moratoria.solicitud.json"))

    assert (resultado["meses_con_aportes"], resultado["meses_faltantes"]) == (183, 177)
    ley = _opcion(resultado, "ley_24476")
    assert ley["meses_a_regularizar"] == 90
    assert "deuda" not in ley  # sin los valores oficiales de la categoría mínima a junio de 1994
    unidad = _opcion(resultado, "ley_27705_unidad_pago")
    assert unidad["tramos"] == [{"desde": "2001-10", "hasta": "2008-12", "meses": 87}]
    # 29 % de la base imponible mínima de 06/2024 ($ 69.694,36), por 87 meses, en 120 cuotas.
    assert (unidad["valor_unidad"], unidad["deuda"], unidad["cuota"]) == (
        "20211.36",
        "1758388.32",
        "14653.24",
    )
    assert unidad["cuota_sobre_haber"] == "7.10"
    assert resultado["meses_faltantes_tras_el_plan"] == 0


def test_la_unidad_de_pago_vencio_el_23_de_marzo_de_2025(cliente):
    solicitud = ejemplo("moratoria.solicitud.json") | {"fecha_solicitud": "2025-03-24"}

    resultado = _plan(cliente, solicitud)

    unidad = _opcion(resultado, "ley_27705_unidad_pago")
    assert unidad["disponible"] is False
    assert "Decreto 534/2025" in unidad["motivo"]
    assert "valor_unidad" not in unidad and unidad["tramos"] == []
    assert resultado["meses_faltantes_tras_el_plan"] == 87
    assert any("PUAM" in aviso for aviso in resultado["advertencias"])
    abierta = _plan(
        cliente, ejemplo("moratoria.solicitud.json") | {"fecha_solicitud": "2025-03-23"}
    )
    assert _opcion(abierta, "ley_27705_unidad_pago")["disponible"] is True


def test_ucap_para_quien_esta_en_actividad_dentro_de_la_ventana_de_edad(cliente):
    solicitud = {
        "fecha_solicitud": "2026-06-10",
        "afiliado": {"sexo": "mujer", "fecha_nacimiento": "1972-03-01"},
        "servicios": [
            {"desde": "2000-01-01", "hasta": "2026-05-31", "tipo": "dependencia"},
        ],
    }

    resultado = _plan(cliente, solicitud)

    ucap = _opcion(resultado, "ley_27705_ucap")
    assert ucap["disponible"] is True
    # Desde los 18 años (03/1990) hasta antes del primer servicio (12/1999).
    assert ucap["meses_disponibles"] == 118
    assert resultado["meses_faltantes"] == 43
    assert ucap["tramos"] == [{"desde": "1996-06", "hasta": "1999-12", "meses": 43}]
    assert "cuotas" not in ucap and "valor_unidad" in ucap
    assert _opcion(resultado, "ley_24476")["disponible"] is False
    assert any("al contado" in aviso for aviso in resultado["advertencias"])


def test_con_30_anios_no_hace_falta_moratoria(cliente):
    solicitud = ejemplo("moratoria.solicitud.json") | {
        "servicios": [{"desde": "1990-01-01", "hasta": "2024-05-31", "tipo": "dependencia"}],
    }

    resultado = _plan(cliente, solicitud)

    assert resultado["meses_faltantes"] == 0
    assert resultado["servicios_propuestos"] == []
    assert "no hace falta moratoria" in sin_criterios(resultado)["advertencias"][-1]


def test_los_meses_registrados_sin_aportes_no_se_ofrecen(cliente):
    solicitud = copy.deepcopy(ejemplo("moratoria.solicitud.json"))
    solicitud["servicios"].append(
        {"desde": "1991-01-01", "hasta": "1993-09-30", "tipo": "dependencia", "con_aportes": False}
    )

    resultado = _plan(cliente, solicitud)

    assert _opcion(resultado, "ley_24476")["meses_disponibles"] == 57


def test_el_haber_cuenta_la_moratoria_para_el_requisito_pero_no_para_pc_ni_pap(cliente):
    base = ejemplo("haber-inicial.solicitud.json")
    corta = base | {"servicios": [base["servicios"][1]]}  # 25 años: no alcanza
    propuestos = [
        {
            "desde": "1984-07-15",
            "hasta": "1994-07-14",
            "tipo": "autonomo",
            "moratoria": True,
            "regimen_moratoria": "ley_27705",
        }
    ]

    sin = cliente.post("/v1/haber-inicial", json=corta).json()
    con = cliente.post(
        "/v1/haber-inicial", json=corta | {"servicios": corta["servicios"] + propuestos}
    )

    assert con.status_code == 200, con.text
    requisito = next(
        r for r in con.json()["requisitos"] if r["requisito"] == "Servicios con aportes"
    )
    assert requisito["cumple"] is True
    assert sin["anios_computados"] == con.json()["anios_computados"]
    assert sin["componentes"] == con.json()["componentes"]


@pytest.mark.parametrize(
    "cambio",
    [
        {"fecha_solicitud": "1950-01-01"},
        {"cuotas": 0},
        {"cuotas": 121},
        {"haber_estimado": "0.00"},
        {
            "servicios": [
                {
                    "desde": "2000-01-01",
                    "hasta": "2001-01-01",
                    "tipo": "dependencia",
                    "regimen_moratoria": "ley_27705",
                }
            ]
        },
    ],
)
def test_solicitud_invalida(cliente, cambio):
    respuesta = cliente.post("/v1/moratoria", json=ejemplo("moratoria.solicitud.json") | cambio)

    assert respuesta.status_code == 422
    assert respuesta.json()["codigo"] == "SOLICITUD_INVALIDA"
