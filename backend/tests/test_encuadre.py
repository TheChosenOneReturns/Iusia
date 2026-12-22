"""T-169 y T-170: los servicios marcados en un régimen y las vías que hacen posibles."""

from copy import deepcopy
from datetime import date
from decimal import Decimal

import pytest

from motor.clases_especiales import datos_de_los_servicios
from motor.tipos import Servicio
from tests.contrato import ejemplo, errores_contra

RUTA = "/v1/encuadre"
D = {"tipo": "dependencia", "con_aportes": True}


def _caso(**cambios) -> dict:
    return deepcopy(ejemplo("encuadre.solicitud.json")) | cambios


def _encuadrar(cliente, solicitud) -> dict:
    respuesta = cliente.post(RUTA, json=solicitud)
    assert respuesta.status_code == 200, respuesta.json()
    cuerpo = respuesta.json()
    assert errores_contra("EncuadreResultado", cuerpo) == []
    return cuerpo


def _vias(cuerpo) -> dict:
    return {v["codigo"]: v for v in cuerpo["vias"]}


def test_el_ejemplo_dorado_sale_exacto(cliente):
    assert errores_contra("EncuadreSolicitud", _caso()) == []
    assert _encuadrar(cliente, _caso()) == ejemplo("encuadre.resultado.json")


JUEZ_QUE_FUE_DOCENTE = {
    "afiliado": {"sexo": "varon", "fecha_nacimiento": "1958-03-10"},
    "servicios": [
        D
        | {
            "desde": "1990-11-01",
            "hasta": "2005-10-31",
            "regimen_especial": "docente",
            "frente_a_alumnos": True,
        },
        D | {"desde": "2005-11-01", "hasta": "2026-10-31", "regimen_especial": "magistrado"},
    ],
    "regimenes": [
        {"regimen": "magistrado", "datos": {"promedio_remuneraciones": "5000000.00"}},
        {"regimen": "docente", "datos": {"remuneracion_cargo": "1600000.00"}},
    ],
    "fecha_solicitud": "2026-10-31",
    "fecha_diagnostico": "2010-01-01",
}


def _juez(**cambios) -> dict:
    caso = _caso(**deepcopy(JUEZ_QUE_FUE_DOCENTE))
    caso.pop("actividad_diferencial")
    return caso | cambios


@pytest.mark.parametrize("caso", [_caso(), _juez()])
def test_la_solicitud_de_cada_via_da_el_mismo_haber(cliente, caso):
    con_solicitud = [v for v in _encuadrar(cliente, caso)["vias"] if "solicitud" in v]

    assert len(con_solicitud) >= 3
    for via in con_solicitud:
        assert errores_contra("HaberInicialSolicitud", via["solicitud"]) == []
        haber = cliente.post("/v1/haber-inicial", json=via["solicitud"]).json()
        assert haber["haber_inicial"] == via["haber"], via["codigo"]
        assert haber["total_mensual"] == via["total_mensual"]
        assert haber["requisitos"] == via["requisitos"]


def test_una_via_por_cada_regimen_marcado(cliente):
    cuerpo = _encuadrar(cliente, _juez())
    vias = _vias(cuerpo)

    assert list(vias) == [
        "magistrado",
        "docente",
        "general",
        "jubilacion_ley_27675",
        "edad_avanzada",
        "puam",
    ]
    assert cuerpo["mayor_haber"] == "magistrado"
    assert "21 años, 21 seguidos" in " ".join(vias["magistrado"]["notas"])
    # Terminó como juez: nadie aclara con qué cargo docente se calcula.
    assert any("último trabajo no fue docente" in n for n in vias["docente"]["notas"])
    assert any("una vía por régimen" in a for a in cuerpo["advertencias"])
    # El diagnóstico es un dato de salud: viaja solo en la vía que lo usa.
    for codigo, via in vias.items():
        con_fecha = "fecha_diagnostico" in via.get("solicitud", {})
        assert con_fecha is (codigo == "jubilacion_ley_27675")


def test_sin_la_base_evalua_los_requisitos_y_dice_que_falta(cliente):
    cuerpo = _encuadrar(cliente, _caso(regimenes=[]))
    docente = _vias(cuerpo)["docente"]

    assert docente["disponible"] is True
    assert "haber" not in docente and "solicitud" not in docente
    assert [f["campo"] for f in docente["faltan"]] == ["remuneracion_cargo"]
    assert cuerpo["mayor_haber"] == "general"
    assert "Falta el haber de la jubilación del régimen docente" in cuerpo["resumen"]


@pytest.mark.parametrize("regimen", ["docente", "docente_universitario"])
def test_un_regimen_docente_sin_servicios_marcados_pide_los_anios(cliente, regimen):
    """Sin base y sin marcas no hay con qué evaluar los requisitos: antes fallaba con un 500."""
    servicios = [D | {"desde": "1990-11-01", "hasta": "2026-10-31"}]
    caso = _caso(servicios=servicios, regimenes=[{"regimen": regimen, "datos": {}}])
    caso.pop("actividad_diferencial")

    respuesta = cliente.post(RUTA, json=caso)

    assert respuesta.status_code == 422
    assert respuesta.json()["detalles"][0]["campo"] == "regimenes.0.datos.anios_servicios_regimen"


def test_un_dato_que_falta_no_se_lee_como_no_cumple(cliente):
    caso = _caso(
        afiliado={"sexo": "mujer", "fecha_nacimiento": "1960-03-10"},
        servicios=[
            D | {"desde": "1990-11-01", "hasta": "2026-10-31", "regimen_especial": "investigador"}
        ],
        regimenes=[],
    )
    caso.pop("actividad_diferencial")

    cuerpo = _encuadrar(cliente, caso)
    investigador = _vias(cuerpo)["investigador"]

    assert investigador["disponible"] is False
    assert [f["campo"] for f in investigador["faltan"]] == [
        "remuneracion_cargo",
        "ultimos_cinco_anios_en_el_pais",
    ]
    assert "Falta un dato para evaluar" in cuerpo["resumen"]

    caso["regimenes"] = [
        {"regimen": "investigador", "datos": {"ultimos_cinco_anios_en_el_pais": True}}
    ]
    assert _vias(_encuadrar(cliente, caso))["investigador"]["disponible"] is True


def test_un_regimen_fuera_de_su_vigencia_no_aplica(cliente):
    """Ley 27.546: los ceses anteriores al 07/04/2020 son del régimen previo."""
    caso = _juez(fecha_cese="2019-10-31", periodo_alta="2019-11", regimenes=[])
    caso.pop("fecha_diagnostico")
    cuerpo = _encuadrar(cliente, caso)

    assert "magistrado" not in _vias(cuerpo)
    assert [n["codigo"] for n in cuerpo["no_aplican"]] == ["magistrado"]
    assert "07/04/2020" in cuerpo["no_aplican"][0]["motivo"]


def test_sin_ninguna_via_lo_dice(cliente):
    cuerpo = _encuadrar(
        cliente, _caso(afiliado={"sexo": "mujer", "fecha_nacimiento": "1980-03-10"})
    )
    assert "mayor_haber" not in cuerpo
    assert cuerpo["resumen"].startswith("Con estos datos no se cumplen los requisitos de ninguna")


def test_la_puam_nunca_es_la_que_mas_paga(cliente):
    """Depende de condiciones que la API no puede comprobar."""
    caso = _caso(
        afiliado={"sexo": "mujer", "fecha_nacimiento": "1958-03-10"},
        servicios=[D | {"desde": "2020-11-01", "hasta": "2026-10-31"}],
        regimenes=[],
    )
    caso.pop("actividad_diferencial")
    cuerpo = _encuadrar(cliente, caso)

    assert _vias(cuerpo)["puam"]["disponible"] is True
    assert "mayor_haber" not in cuerpo
    assert cuerpo["resumen"].endswith("Queda la PUAM, a confirmar.")


def test_las_clases_cuentan_cada_mes(cliente):
    cuerpo = _encuadrar(cliente, _caso())
    assert cuerpo["meses_con_aportes"] == 360
    assert cuerpo["clases"] == [
        {"clase": "especial", "regimen": "docente", "meses": 144},
        {"clase": "diferencial", "regimen": "tareas_penosas", "meses": 120},
        {"clase": "comun", "meses": 96},
    ]


# --- Los años que salen de los servicios --------------------------------------------------------


def _servicio(desde, hasta, regimen="docente", **otros) -> Servicio:
    return Servicio(
        date.fromisoformat(desde),
        date.fromisoformat(hasta),
        "dependencia",
        regimen_especial=regimen,
        **otros,
    )


def test_los_anios_docentes_van_enteros_y_cada_dia_una_vez():
    datos = datos_de_los_servicios(
        (
            _servicio("2000-01-01", "2010-06-30", frente_a_alumnos=True),
            _servicio("2008-01-01", "2012-12-31", escuela_desfavorable=True),
        ),
        "docente",
    )
    # 13 años sin repetir 2008 a mediados de 2010; 10 y medio frente a alumnos; 5 en la escuela.
    assert datos == {
        "anios_servicios_regimen": 13,
        "anios_frente_a_alumnos": 10,
        "anios_escuelas_desfavorables": 5,
    }


def test_los_anios_seguidos_se_cortan_con_un_dia_de_interrupcion():
    seguidos = (
        _servicio("2000-01-01", "2005-12-31", "magistrado"),
        _servicio("2006-01-01", "2012-12-31", "magistrado"),
    )
    cortados = (seguidos[0], _servicio("2006-01-02", "2013-01-01", "magistrado"))

    assert datos_de_los_servicios(seguidos, "magistrado")["anios_continuos_regimen"] == 13
    datos = datos_de_los_servicios(cortados, "magistrado")
    assert datos["anios_servicios_regimen"] == 13 and datos["anios_continuos_regimen"] == 7


def test_el_ultimo_cese_mira_todos_los_servicios_con_aportes():
    juez = _servicio("2000-01-01", "2012-12-31", "magistrado")
    despues = Servicio(date(2013, 1, 1), date(2014, 12, 31), "dependencia", True)
    sin_aportes = Servicio(date(2013, 1, 1), date(2014, 12, 31), "dependencia", False)

    assert datos_de_los_servicios((juez,), "magistrado")["ultimo_cese_en_regimen"] is True
    assert datos_de_los_servicios((juez, despues), "magistrado")["ultimo_cese_en_regimen"] is False
    assert (
        datos_de_los_servicios((juez, sin_aportes), "magistrado")["ultimo_cese_en_regimen"] is True
    )


def test_el_haber_inicial_completa_lo_que_no_se_declara(cliente):
    """La misma solicitud, con los años declarados o contados de los servicios marcados."""
    via = _vias(_encuadrar(cliente, _caso()))["docente"]["solicitud"]
    contada = deepcopy(via)
    contada["regimen_especial"] = {"remuneracion_cargo": "1600000.00"}
    menos = deepcopy(via)
    menos["regimen_especial"]["anios_servicios_regimen"] = 11

    declarados, contados, otros = (
        cliente.post("/v1/haber-inicial", json=s).json() for s in (via, contada, menos)
    )

    assert contados == declarados
    # Lo declarado tiene prioridad sobre lo contado.
    assert "11 docentes" in otros["requisitos"][2]["detalle"]


def test_en_el_regimen_general_la_marca_no_cambia_nada(cliente):
    marcada = _vias(_encuadrar(cliente, _caso()))["general"]["solicitud"]
    sin_marca = deepcopy(marcada)
    for servicio in sin_marca["servicios"]:
        servicio.pop("regimen_especial", None)
        servicio.pop("frente_a_alumnos", None)

    assert (
        cliente.post("/v1/haber-inicial", json=marcada).json()
        == cliente.post("/v1/haber-inicial", json=sin_marca).json()
    )


def test_el_mayor_haber_es_el_de_la_via_que_mas_paga(cliente):
    """Con un cargo bajo, el suplemento es cero y el docente empata con el general."""
    caso = _caso(regimenes=[{"regimen": "docente", "datos": {"remuneracion_cargo": "100000.00"}}])
    cuerpo = _encuadrar(cliente, caso)
    haberes = {v["codigo"]: Decimal(v["haber"]) for v in cuerpo["vias"] if v["disponible"]}

    assert haberes["docente"] == haberes["general"] == max(haberes.values())
    assert haberes[cuerpo["mayor_haber"]] == max(haberes.values())
