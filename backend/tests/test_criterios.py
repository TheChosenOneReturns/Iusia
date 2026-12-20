"""Registro de criterios de interpretación y criterios aplicados en cada resultado (B-12)."""

import json
from dataclasses import replace
from datetime import date
from pathlib import Path

import pytest

from api.criterios import aviso_pendientes
from motor import calcular_haber_inicial, criterios
from tablas.criterios import Criterio, cargar_criterios
from tests.contrato import RAIZ_CONTRATOS, ejemplo, errores_contra
from tests.test_motor_regimenes_especiales import (  # noqa: F401 (noviembre es un fixture)
    CARGO,
    UNIVERSITARIO,
    cargo,
    noviembre,
    solicitud,
)

REGISTRO = cargar_criterios()
EJEMPLOS = RAIZ_CONTRATOS / "ejemplos"
AVISO = "todavía no validó un previsionalista"


def _resultados_dorados() -> list[Path]:
    return sorted(EJEMPLOS.glob("*.resultado.json"))


def _valor(ruta: Path) -> dict:
    return json.loads(ruta.read_text(encoding="utf-8"))["value"]


# --- Registro ---------------------------------------------------------------------------------


def test_el_registro_y_el_motor_tienen_los_mismos_criterios():
    assert {c.id for c in REGISTRO} == criterios.IDENTIFICADORES


def test_cada_criterio_pendiente_dice_donde_se_valida():
    for criterio in REGISTRO:
        assert criterio.norma and criterio.descripcion
        if criterio.estado == "pendiente":
            assert criterio.issue is not None, criterio.id


def test_listar_criterios_coincide_con_el_ejemplo(cliente):
    respuesta = cliente.get("/v1/criterios")

    assert respuesta.status_code == 200
    assert respuesta.json() == ejemplo("criterios.json")
    assert errores_contra("RegistroCriterios", respuesta.json()) == []


DICTAMEN = "https://github.com/TheChosenOneReturns/Iusia/issues/15#issuecomment-1"


def test_un_criterio_validado_lleva_fecha_pr_y_el_enlace_a_su_dictamen():
    validado = Criterio(
        "X", "validado", "Nombre", "Qué hace", "Norma", "", None, date(2027, 1, 15), 400, DICTAMEN
    )

    assert validado.a_contrato() == {
        "id": "X",
        "nombre": "Nombre",
        "descripcion": "Qué hace",
        "norma": "Norma",
        "estado": "validado",
        "validado": "2027-01-15",
        "pr": 400,
        "dictamen_url": DICTAMEN,
    }
    assert errores_contra("Criterio", validado.a_contrato()) == []


@pytest.mark.parametrize(
    ("contenido", "mensaje"),
    [
        ("X,pendiente,N,D,No,,,,,\n", "lleva su issue"),
        ("X,validado,N,D,No,,15,,,\n", "lleva la fecha, el PR y el enlace"),
        ("X,validado,N,D,No,,15,2027-01-15,400,\n", "el enlace a su dictamen"),
        ("X,validado,N,D,No,,15,2027-01-15,400,http://x.ar\n", "dictamen_url tiene que ser https"),
        ("X,pendiente,N,D,No,,15,2027-01-15,400,\n", "no lleva fecha, PR ni dictamen"),
        (f"X,pendiente,N,D,No,,15,,,{DICTAMEN}\n", "no lleva fecha, PR ni dictamen"),
        ("x,pendiente,N,D,No,,15,,,\n", "id inválido"),
        ("X,dudoso,N,D,No,,15,,,\n", "estado"),
        ("X,pendiente,N,D,No,,15,,,\nX,pendiente,N,D,No,,15,,,\n", "repetido"),
    ],
)
def test_el_registro_rechaza_filas_incoherentes(tmp_path, contenido, mensaje):
    ruta = tmp_path / "criterios.csv"
    ruta.write_text(
        "id,estado,nombre,descripcion,norma,fuente_url,issue,validado,pr,dictamen_url\n"
        + contenido,
        encoding="utf-8",
    )

    with pytest.raises(Exception, match=mensaje):
        cargar_criterios(ruta)


# --- Recolección en el motor ------------------------------------------------------------------


def test_fuera_de_un_registro_aplicar_no_hace_nada():
    criterios.aplicar(criterios.TASA_PASIVA_BCRA)


def test_un_registro_anidado_suma_sus_criterios_al_de_afuera():
    with criterios.registrar() as afuera:
        criterios.aplicar(criterios.TASA_PASIVA_BCRA)
        with criterios.registrar() as adentro:
            criterios.aplicar(criterios.PAP_DESDE_JULIO_1994)

    assert adentro == {criterios.PAP_DESDE_JULIO_1994}
    assert afuera == {criterios.TASA_PASIVA_BCRA, criterios.PAP_DESDE_JULIO_1994}


def test_el_registro_se_cierra_aunque_el_calculo_falle():
    with pytest.raises(ValueError), criterios.registrar():
        raise ValueError

    with criterios.registrar() as usados:
        pass
    assert usados == set()


# --- Aviso -----------------------------------------------------------------------------------


def test_el_aviso_nombra_los_criterios_pendientes():
    uno, dos, tres = list(REGISTRO)[:3]

    assert aviso_pendientes([uno]) == (
        "Usa un criterio de interpretación que todavía no validó un previsionalista: "
        f"«{uno.nombre}»."
    )
    assert aviso_pendientes([uno, dos, tres]) == (
        "Usa 3 criterios de interpretación que todavía no validó un previsionalista: "
        f"«{uno.nombre}», «{dos.nombre}» y «{tres.nombre}»."
    )


def test_sin_criterios_la_respuesta_trae_la_lista_vacia_y_ningun_aviso(cliente):
    respuesta = cliente.post("/v1/actualizacion", json=ejemplo("actualizacion.solicitud.json"))

    assert respuesta.status_code == 200
    cuerpo = respuesta.json()
    assert cuerpo["criterios"] == []
    assert not any(AVISO in a for a in cuerpo["advertencias"])


def test_la_movilidad_lista_los_criterios_sin_aviso(cliente):
    respuesta = cliente.post("/v1/movilidad", json=ejemplo("movilidad-badaro.solicitud.json"))

    cuerpo = respuesta.json()
    assert [c["id"] for c in cuerpo["criterios"]] == ["BADARO_EN_ENERO", "BADARO_PAUTA_ANSES"]
    assert "advertencias" not in cuerpo


# --- Ejemplos dorados (B-12: «cada criterio usado está en el registro») -----------------------


@pytest.mark.parametrize("ruta", _resultados_dorados(), ids=lambda r: r.name)
def test_cada_ejemplo_dorado_cita_criterios_del_registro_y_pasos_con_norma(ruta):
    valor = _valor(ruta)

    usados = valor.get("criterios", [])
    for criterio in usados:
        assert criterio == REGISTRO.de(criterio["id"]).a_contrato()
    ids = [c["id"] for c in usados]
    assert ids == [c.id for c in REGISTRO.ordenados(set(ids))]
    for paso in valor.get("trazabilidad", []):
        assert paso["norma"].strip(), (ruta.name, paso["paso"])
    pendientes = [REGISTRO.de(i) for i in ids if REGISTRO.de(i).estado == "pendiente"]
    if "advertencias" in valor and pendientes:
        assert valor["advertencias"][-1] == aviso_pendientes(pendientes)


# --- Un caso para cada criterio que los dorados no usan ---------------------------------------


def _haber(**cambios) -> dict:
    return ejemplo("haber-inicial.solicitud.json") | cambios


def _dependencia(desde: str, hasta: str) -> dict:
    return {"desde": desde, "hasta": hasta, "tipo": "dependencia", "con_aportes": True}


def _alta_abril_2024() -> dict:
    """Alta de abril 2024 con el haber mínimo y 32 años con aportes: el 82 % del SMVM
    ($ 181.262,64) supera el mínimo ($ 171.283,31), así que hay suplemento y el bono lo mira."""
    return _haber(
        periodo_alta="2024-04",
        fecha_cese="2024-03-31",
        afiliado={"sexo": "varon", "fecha_nacimiento": "1958-05-20"},
        servicios=[
            _dependencia("1984-07-15", "1994-07-14"),
            _dependencia("2001-11-01", "2024-03-31"),
        ],
        promedio_actualizado="100000.00",
    )


def _rural(*regimenes: str | None, **cambios) -> dict:
    solicitud_rural = ejemplo("haber-inicial-rural.solicitud.json") | cambios
    for servicio, regimen in zip(solicitud_rural["servicios"], regimenes, strict=True):
        servicio.pop("regimen_diferencial", None)
        if regimen:
            servicio["regimen_diferencial"] = regimen
    return solicitud_rural


def _rural_con_moratoria() -> dict:
    solicitud_rural = _rural(None, "rural")
    solicitud_rural["servicios"][0]["moratoria"] = True
    return solicitud_rural


CASOS: dict[str, tuple[str, dict]] = {
    criterios.MONTOS_DEL_ALTA_ANSES_1995_2009: (
        "/v1/haber-inicial",
        _haber(
            periodo_alta="2005-01",
            fecha_cese="2004-12-31",
            afiliado={"sexo": "varon", "fecha_nacimiento": "1939-05-20"},
            servicios=[_dependencia("1970-01-01", "2004-12-31")],
        ),
    ),
    criterios.TOPE_AL_CESE_ANTES_DE_2009: (
        "/v1/haber-inicial",
        {
            k: v
            for k, v in _haber(
                periodo_alta="2004-01",
                fecha_cese="2003-12-31",
                criterio_actualizacion="judicial_isbic",
                afiliado={"sexo": "varon", "fecha_nacimiento": "1938-05-20"},
                servicios=[_dependencia("1970-01-01", "2003-12-31")],
                remuneraciones=[{"periodo": "1995-01", "monto": "4800.00"}],
            ).items()
            if k != "promedio_actualizado"
        },
    ),
    criterios.MINIMO_EN_EDAD_AVANZADA: (
        "/v1/haber-inicial",
        _haber(prestacion="edad_avanzada", promedio_actualizado="100000.00"),
    ),
    criterios.AFILIACION_AUTONOMO: (
        "/v1/haber-inicial",
        _haber(
            prestacion="edad_avanzada",
            servicios=[
                _dependencia("1984-07-15", "1994-07-14"),
                {"desde": "2001-11-01", "hasta": "2026-10-31", "tipo": "autonomo"},
            ],
        ),
    ),
    criterios.SIMULTANEOS_DEPENDENCIA_Y_AUTONOMO: (
        "/v1/haber-inicial",
        _haber(
            servicios=[
                *ejemplo("haber-inicial.solicitud.json")["servicios"],
                {"desde": "2010-01-01", "hasta": "2012-12-31", "tipo": "autonomo"},
            ]
        ),
    ),
    criterios.HIJOS_NO_SON_APORTES_EFECTIVOS: (
        "/v1/haber-inicial",
        _haber(
            afiliado={"sexo": "mujer", "fecha_nacimiento": "1966-05-20", "hijos": {"nacidos": 1}},
            servicios=[_dependencia("1997-11-01", "2026-10-31")],
        ),
    ),
    criterios.BONO_SOBRE_HABER_CON_SUPLEMENTO: ("/v1/haber-inicial", _alta_abril_2024()),
    criterios.INSSJP_SIN_SUPLEMENTO: ("/v1/haber-inicial", _alta_abril_2024()),
    criterios.CEGUERA_EDAD_O_SERVICIOS: (
        "/v1/haber-inicial",
        _rural(None, "ceguera", actividad_diferencial="ley_20888"),
    ),
    criterios.MORATORIA_SIN_TAREAS_DIFERENCIALES: ("/v1/haber-inicial", _rural_con_moratoria()),
    criterios.UNIDAD_DE_PAGO_VENCIDA: (
        "/v1/moratoria",
        ejemplo("moratoria.solicitud.json") | {"fecha_solicitud": "2026-11-30"},
    ),
    criterios.INSSJP_CON_ZONA_AUSTRAL: (
        "/v1/liquidacion",
        ejemplo("liquidacion-zona-austral.solicitud.json") | {"aporte_inssjp": "general"},
    ),
    criterios.INVESTIGADOR_SIN_24_MESES: (
        "/v1/retiro-invalidez",
        ejemplo("retiro-invalidez-docente.solicitud.json")
        | {
            "regimen": "investigador",
            "regimen_especial": {
                "en_funciones": True,
                "cargos": [
                    {
                        "cargo": "Investigador asistente",
                        "desde": "2025-10-01",
                        "hasta": "2026-09-30",
                        "remuneracion": "1300000.00",
                    }
                ],
            },
        },
    ),
}


@pytest.mark.parametrize("criterio", sorted(CASOS))
def test_cada_criterio_aparece_cuando_el_calculo_lo_usa(cliente, criterio):
    ruta, cuerpo = CASOS[criterio]

    respuesta = cliente.post(ruta, json=cuerpo)

    assert respuesta.status_code == 200, respuesta.text
    resultado = respuesta.json()
    assert criterio in [c["id"] for c in resultado["criterios"]]
    assert AVISO in resultado["advertencias"][-1]


def test_el_suplemento_del_caso_de_abril_2024_no_es_cero(cliente):
    resultado = cliente.post("/v1/haber-inicial", json=_alta_abril_2024()).json()

    assert resultado["suplemento_smvm"]["monto"] == "9979.33"


ESPECIALES = {
    criterios.CARGOS_CON_60_MESES: lambda: solicitud(
        "docente_universitario",
        replace(
            UNIVERSITARIO,
            base=None,
            cargos=(
                cargo("Profesor adjunto", "2015-03-01", "2026-10-31", "1000000.00"),
                cargo("Profesor titular", "2023-11-01", "2026-10-31", "1500000.00"),
            ),
        ),
    ),
    criterios.ESPECIAL_MENOS_DE_120_MESES: lambda: solicitud(
        "magistrado",
        replace(
            CARGO,
            base=None,
            cargos=(cargo("Juez de Cámara", "2020-11-01", "2026-10-31", "11000000.00"),),
        ),
    ),
    criterios.SERVICIO_EXTERIOR_DESIGNACION: lambda: solicitud("servicio_exterior"),
}


@pytest.mark.parametrize("criterio", sorted(ESPECIALES))
def test_los_criterios_de_los_regimenes_especiales(noviembre, criterio):  # noqa: F811
    with criterios.registrar() as usados:
        calcular_haber_inicial(ESPECIALES[criterio](), noviembre)

    assert criterio in usados


def test_todos_los_criterios_tienen_un_caso():
    dorados = {c["id"] for ruta in _resultados_dorados() for c in _valor(ruta).get("criterios", [])}

    assert dorados | set(CASOS) | set(ESPECIALES) == criterios.IDENTIFICADORES
