"""Piloto E1-09: el motor contra una cuenta hecha aparte.

Los casos y los importes esperados están en `docs/plan-maestro/piloto/`. `control.py` los calcula
sin importar nada del backend. Si una prueba falla, o cambió el motor o cambió una tabla: no
alcanza con regenerar `esperado.json`, hay que explicar la diferencia.
"""

import importlib.util
import json
from pathlib import Path

import pytest

PILOTO = Path(__file__).resolve().parents[2] / "docs" / "plan-maestro" / "piloto"
CASOS = {
    c["id"]: c for c in json.loads((PILOTO / "casos.json").read_text(encoding="utf-8"))["casos"]
}
ESPERADO = json.loads((PILOTO / "esperado.json").read_text(encoding="utf-8"))


def _control():
    ruta = importlib.util.spec_from_file_location("control_piloto", PILOTO / "control.py")
    modulo = importlib.util.module_from_spec(ruta)
    ruta.loader.exec_module(modulo)
    return modulo


control = _control()


def calcular(cliente, ruta: str, solicitud: dict) -> dict:
    respuesta = cliente.post(f"/v1/{ruta}", json=solicitud)
    assert respuesta.status_code == 200, respuesta.text
    return respuesta.json()


def solicitud_haber(caso: dict, criterio: str = "oficial") -> dict:
    solicitud = {
        "periodo_alta": caso["alta"],
        "fecha_cese": caso["cese"],
        "prestacion": caso.get("prestacion", "jubilacion_ordinaria"),
        "criterio_actualizacion": criterio,
        "afiliado": {"sexo": caso["sexo"], "fecha_nacimiento": caso["nacimiento"]},
        "servicios": [{**s, "tipo": "dependencia", "con_aportes": True} for s in caso["servicios"]],
    }
    if hijos := caso.get("hijos"):
        solicitud["afiliado"]["hijos"] = {"nacidos": hijos}
    if "promedio" in caso:
        solicitud["promedio_actualizado"] = caso["promedio"]
    else:
        solicitud["remuneraciones"] = [
            {"periodo": periodo, "monto": tramo["monto"]}
            for tramo in caso["remuneraciones"]
            for periodo in control.rango(tramo["desde"], tramo["hasta"])
        ]
    if caso["calculo"] == "docente":
        solicitud["regimen"] = "docente"
        solicitud["regimen_especial"] = {
            "remuneracion_cargo": caso["remuneracion_cargo"],
            "anios_servicios_regimen": caso["anios_docentes"],
            "anios_frente_a_alumnos": caso["anios_frente_a_alumnos"],
        }
    if caso["calculo"] == "diferencial":
        solicitud["actividad_diferencial"] = "decreto_4257_art2_b"
    return solicitud


def resumen_haber(resultado: dict, claves) -> dict:
    """Los mismos datos que informa el control, leídos de la respuesta de la API."""
    plano = {
        **resultado,
        **resultado["componentes"],
        **resultado.get("regimen_especial", {}),
        **resultado.get("regimen_diferencial", {}),
        "haber_inicial": resultado["haber_inicial"],
        "tope": resultado["tope_aplicado"],
        "bono": resultado.get("bono_previsional", {}).get("monto"),
    }
    return {clave: plano[clave] for clave in claves}


def liquidar(cliente, caso: dict) -> dict:
    cobrado = calcular(
        cliente,
        "movilidad",
        {
            "haber": caso["cobrado_al_alta"],
            "periodo_base": caso["alta"],
            "periodo_hasta": caso["hasta"],
        },
    )
    solicitud = {
        "periodo_alta": caso["alta"],
        "fecha_reclamo": caso["reclamo"],
        "fecha_liquidacion": caso["liquidacion"],
        "haber_inicial_judicial": caso["haber_judicial"],
        "cobrado": [
            {"periodo": caso["alta"], "monto": caso["cobrado_al_alta"]},
            *(
                {"periodo": m["periodo"], "monto": m["haber"]}
                for m in cobrado["meses"]
                if m["periodo"] != caso["alta"]
            ),
        ],
    }
    if "pagos" in caso:
        solicitud |= {"pagos_a_cuenta": caso["pagos"], "aporte_inssjp": "general"}
    resultado = calcular(cliente, "liquidacion", solicitud)
    return {"primer_mes": resultado["prescripcion"]["periodo_desde"], **resultado["totales"]}


def test_son_veinte_recorridos_con_la_distribucion_del_plan():
    grupos = [c["grupo"] for c in CASOS.values()]
    assert {g: grupos.count(g) for g in grupos} == {
        "general": 6,
        "movilidad y liquidación": 5,
        "especiales": 3,
        "datos incompletos": 3,
        "recuperación o conflicto": 3,
    }


def test_el_esperado_es_el_que_da_el_control():
    assert {
        c["id"]: control.texto(r) for c in CASOS.values() if (r := control.esperado(c))
    } == ESPERADO


def test_lo_esperado_coincide_con_lo_que_publico_anses():
    publicados = {i: c["publicado"]["legal"] for i, c in CASOS.items() if "publicado" in c}
    assert publicados
    assert {i: ESPERADO[i]["legal"] for i in publicados} == publicados


@pytest.mark.parametrize(
    "ident", [i for i in ESPERADO if CASOS[i]["calculo"] in ("general", "docente", "diferencial")]
)
def test_haber_inicial(cliente, ident):
    resultado = calcular(cliente, "haber-inicial", solicitud_haber(CASOS[ident]))
    assert resumen_haber(resultado, ESPERADO[ident]) == ESPERADO[ident]
    assert all(r["cumple"] for r in resultado["requisitos"])


def test_comparacion_de_criterios(cliente):
    for criterio, esperado in ESPERADO["G6"].items():
        resultado = calcular(cliente, "haber-inicial", solicitud_haber(CASOS["G6"], criterio))
        assert resumen_haber(resultado, esperado) == esperado


@pytest.mark.parametrize("ident", ["M1", "M2"])
def test_movilidad(cliente, ident):
    caso = CASOS[ident]
    solicitud = {
        "haber": caso["haber"],
        "periodo_base": caso["base"],
        "periodo_hasta": caso["hasta"],
    }
    obtenido = {"legal": calcular(cliente, "movilidad", solicitud)["haber_final"]}
    if "tramo" in caso:
        solicitud["tramos_sentencia"] = [caso["tramo"]]
        obtenido["judicial"] = calcular(cliente, "movilidad", solicitud)["haber_final"]
    assert obtenido == ESPERADO[ident]


@pytest.mark.parametrize("ident", ["M3", "M4"])
def test_liquidacion(cliente, ident):
    assert liquidar(cliente, CASOS[ident]) == ESPERADO[ident]


def test_del_haber_a_la_liquidacion(cliente):
    caso, esperado = CASOS["M5"], ESPERADO["M5"]
    haber = calcular(cliente, "haber-inicial", solicitud_haber(caso))["haber_inicial"]
    movilidad = calcular(
        cliente,
        "movilidad",
        {"haber": haber, "periodo_base": caso["alta"], "periodo_hasta": caso["movilidad_hasta"]},
    )
    juicio = {**caso["liquidacion"], "alta": caso["alta"], "haber_judicial": haber}
    assert {
        "haber_inicial": haber,
        "movilidad": movilidad["haber_final"],
        "liquidacion": liquidar(cliente, juicio),
    } == esperado


def test_pension(cliente):
    caso = CASOS["E3"]
    resultado = calcular(
        cliente,
        "pension",
        {
            "periodo_alta": caso["alta"],
            "fecha_fallecimiento": caso["fallecimiento"],
            "causante": {"situacion": "jubilado", "haber": caso["haber_causante"]},
            "beneficiarios": [
                {
                    "tipo": b["tipo"],
                    **({"fecha_nacimiento": b["nacimiento"]} if "nacimiento" in b else {}),
                }
                for b in caso["beneficiarios"]
            ],
        },
    )
    assert {
        "total_pensiones": resultado["total_pensiones"],
        "partes": [b["haber"] for b in resultado["beneficiarios"]],
    } == ESPERADO["E3"]


def test_la_planilla_del_piloto_de_estudio_es_la_del_caso_g1():
    """E4-08: las personas cargan este archivo y la guía promete el haber del caso."""
    filas = (PILOTO / "estudio-remuneraciones.csv").read_text(encoding="utf-8").split()
    esperadas = [
        f"{periodo};{tramo['monto']}"
        for tramo in CASOS["G1"]["remuneraciones"]
        for periodo in control.rango(tramo["desde"], tramo["hasta"])
    ]
    assert filas == ["periodo;monto", *esperadas]
    entero, centavos = ESPERADO["G1"]["haber_inicial"].split(".")
    haber = f"$ {int(entero):,}".replace(",", ".") + f",{centavos}"
    guia = (PILOTO.parent / "piloto-estudio-e4-08.md").read_text(encoding="utf-8")
    assert haber in guia
