"""T-188: el reclamo por los haberes de dos regímenes especiales simultáneos (Res. SSS 33/2009)."""

from copy import deepcopy
from decimal import ROUND_HALF_UP, Decimal

import pytest

from motor.analisis_haber import NOTA_ART_10_BIS
from motor.integracion import NOTA_LEY_24016, NOTA_ULTIMO_CESE
from tests.contrato import ejemplo, errores_contra

RUTA = "/v1/encuadre"
DORADO = "encuadre-dos-regimenes"
MAXIMO = Decimal("2988765.82")
CARGOS = {
    "docente": {"remuneracion_cargo": "1600000.00"},
    "investigador": {
        "remuneracion_cargo": "3000000.00",
        "ultimos_cinco_anios_en_el_pais": True,
    },
    "docente_universitario": {"remuneracion_cargo": "1200000.00"},
    "magistrado": {"promedio_remuneraciones": "4000000.00"},
}


def _servicio(desde: str, hasta: str, regimen: str) -> dict:
    servicio = {
        "desde": desde,
        "hasta": hasta,
        "tipo": "dependencia",
        "con_aportes": True,
        "regimen_especial": regimen,
    }
    if regimen.startswith("docente"):
        servicio["frente_a_alumnos"] = True
    return servicio


def _caso(*servicios: tuple[str, str, str], **cambios) -> dict:
    caso = deepcopy(ejemplo(f"{DORADO}.solicitud.json"))
    caso["servicios"] = [_servicio(*s) for s in servicios]
    regimenes = dict.fromkeys(s[2] for s in servicios)
    caso["regimenes"] = [{"regimen": r, "datos": CARGOS[r]} for r in regimenes]
    return caso | cambios


def _encuadrar(cliente, caso: dict) -> dict:
    respuesta = cliente.post(RUTA, json=caso)
    assert respuesta.status_code == 200, respuesta.text
    assert errores_contra("EncuadreResultado", respuesta.json()) == []
    return respuesta.json()


INVESTIGADOR = ("1990-11-01", "2026-10-31", "investigador")
UNIVERSITARIO = ("2000-03-01", "2026-02-28", "docente_universitario")


def test_el_ejemplo_sale_exacto(cliente):
    resultado = _encuadrar(cliente, ejemplo(f"{DORADO}.solicitud.json"))

    assert resultado == ejemplo(f"{DORADO}.resultado.json")


def test_es_la_suma_de_los_dos_haberes_menos_la_deduccion(cliente):
    integracion = _encuadrar(cliente, _caso(INVESTIGADOR, UNIVERSITARIO))["integracion"]
    suma = Decimal(3_000_000) * Decimal("0.85") + Decimal(1_200_000) * Decimal("0.82")
    deduccion = ((suma - MAXIMO) * Decimal("0.15")).quantize(Decimal("0.01"), ROUND_HALF_UP)

    assert Decimal(integracion["suma"]) == suma
    assert Decimal(integracion["deduccion"]) == deduccion
    assert Decimal(integracion["haber"]) == suma - deduccion
    assert integracion["meses_simultaneos"] == 26 * 12


def test_no_cambia_ninguna_via(cliente):
    """Las vías son las mismas que con los servicios sucesivos: el reclamo va aparte."""
    resultado = _encuadrar(cliente, _caso(INVESTIGADOR, UNIVERSITARIO))

    assert resultado["mayor_haber"] == "investigador"
    via = next(v for v in resultado["vias"] if v["codigo"] == "investigador")
    assert via["haber"] == "2550000.00"


def test_sin_pasar_el_haber_maximo_no_hay_deduccion(cliente):
    caso = _caso(INVESTIGADOR, UNIVERSITARIO)
    caso["regimenes"][0]["datos"] = CARGOS["investigador"] | {"remuneracion_cargo": "2000000.00"}
    integracion = _encuadrar(cliente, caso)["integracion"]

    assert integracion["deduccion"] == "0.00"
    assert integracion["haber"] == "2684000.00"
    assert not any("descartó la deducción" in n for n in integracion["notas"])


@pytest.mark.parametrize(
    "servicios",
    [
        # Sucesivos: primero la universidad y después la investigación.
        (("1985-03-01", "2010-02-28", "docente_universitario"), ("2010-03-01", *INVESTIGADOR[1:])),
        # 20 años universitarios: no llega a 25.
        (INVESTIGADOR, ("2006-03-01", "2026-02-28", "docente_universitario")),
        # 10 años de investigador: no llega a 15 continuos.
        (("2016-11-01", *INVESTIGADOR[1:]), ("1996-03-01", "2026-02-28", "docente_universitario")),
        # Dos regímenes, pero ninguno es el universitario.
        (INVESTIGADOR, ("1995-03-01", "2026-02-28", "docente")),
        # Un solo régimen.
        (UNIVERSITARIO,),
    ],
)
def test_cuando_no_corresponde_no_viene(cliente, servicios):
    assert "integracion" not in _encuadrar(cliente, _caso(*servicios))


def test_sin_la_base_de_un_regimen_no_viene(cliente):
    caso = _caso(INVESTIGADOR, UNIVERSITARIO)
    del caso["regimenes"][1]

    assert "integracion" not in _encuadrar(cliente, caso)


@pytest.mark.parametrize("hasta, disponible", [("2026-02-28", False), ("2026-10-31", True)])
def test_el_reclamo_no_dispensa_el_cese_en_la_via_universitaria(cliente, hasta, disponible):
    servicio = ("2000-03-01", hasta, "docente_universitario")
    resultado = _encuadrar(cliente, _caso(INVESTIGADOR, servicio))
    via = next(v for v in resultado["vias"] if v["codigo"] == "docente_universitario")
    notas = resultado["integracion"]["notas"]

    assert via["disponible"] is disponible
    assert (NOTA_ULTIMO_CESE in notas) is not disponible
    assert resultado["mayor_haber"] == "investigador"
    assert any("Falta verificar qué criterio aplica ANSES" in n for n in notas)
    assert all("DP 54/15" not in n for n in notas)


def test_con_un_docente_avisa_que_no_hay_fallos_de_ese_regimen(cliente):
    integracion = _encuadrar(
        cliente, _caso(("1990-11-01", "2026-10-31", "docente"), UNIVERSITARIO)
    )["integracion"]

    assert [r["regimen"] for r in integracion["regimenes"]] == ["docente", "docente_universitario"]
    assert NOTA_LEY_24016 in integracion["notas"]
    assert any("No se encontró ninguno" in n for n in integracion["notas"])


def test_con_tres_regimenes_toma_el_que_mas_paga(cliente):
    integracion = _encuadrar(
        cliente, _caso(("1990-11-01", "2026-10-31", "docente"), INVESTIGADOR, UNIVERSITARIO)
    )["integracion"]

    assert integracion["regimenes"][0] == {
        "regimen": "investigador",
        "haber_regimen": "2550000.00",
    }


def test_el_magistrado_a_prorrata_no_se_integra(cliente):
    """8 años en el cargo: su haber no es el 82 % entero (Ley 24.018 art. 10 bis)."""
    servicios = [("2018-11-01", "2026-10-31", "magistrado"), UNIVERSITARIO]
    caso = _caso(*servicios)
    caso["servicios"].append(
        {"desde": "1990-11-01", "hasta": "2018-10-31", "tipo": "dependencia", "con_aportes": True}
    )

    assert "integracion" not in _encuadrar(cliente, caso)


def test_la_nota_del_magistrado_ya_no_dice_que_falta_calcularlo():
    assert "todavía" not in NOTA_ART_10_BIS
