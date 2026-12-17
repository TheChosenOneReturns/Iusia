"""Catálogo ampliado de tareas penosas (T-122): la tabla de actividades por decreto, los límites por
sexo, la modalidad del camionero y la declaración de insalubridad posterior a los servicios."""

import csv
from dataclasses import replace
from datetime import date
from decimal import Decimal
from typing import get_args

import pytest

from motor import (
    Afiliado,
    ErrorDeSolicitud,
    Servicio,
    SolicitudHaberInicial,
    calcular_haber_inicial,
    criterios,
)
from motor.regimenes_diferenciales import (
    _CATALOGO,
    AVISO_INSALUBRIDAD,
    CATALOGO,
    URL_RES_434_2002,
    _de_tabla,
)
from motor.tipos import ActividadDiferencial, DeclaracionInsalubridad, RequisitosDiferenciales
from tablas import cargar_montos
from tablas.actividades_diferenciales import (
    COLUMNAS,
    cargar_actividades_diferenciales,
    tabla_actividades_diferenciales,
)
from tablas.montos import ErrorDeTabla
from tests.contrato import ejemplo, errores_contra

CESE = date(2026, 10, 31)
VARON_57 = Afiliado("varon", date(1969, 4, 15))
MUJER_54 = Afiliado("mujer", date(1972, 3, 20))
DECLARACION = DeclaracionInsalubridad(date(2010, 3, 1), "Res. ST 45/2010 (ficticia)")


def servicio(desde, hasta, regimen=None, tipo="dependencia", declaracion=None):
    return Servicio(
        date(*desde), date(*hasta), tipo, True, regimen, declaracion_insalubridad=declaracion
    )


COMUN_12 = servicio((1999, 11, 1), (2011, 10, 31))
PENOSAS_15 = servicio((2011, 11, 1), (2026, 10, 31), "tareas_penosas")


@pytest.fixture(scope="module")
def noviembre():
    return cargar_montos().de("2026-11")


def calcular(noviembre, *servicios, afiliado=VARON_57, **otros):
    solicitud = SolicitudHaberInicial(
        periodo_alta="2026-11",
        fecha_cese=CESE,
        prestacion="jubilacion_ordinaria",
        afiliado=afiliado,
        servicios=servicios,
        promedio_actualizado=Decimal("1000000.00"),
    )
    return calcular_haber_inicial(replace(solicitud, **otros), noviembre)


def diferencial(resultado) -> dict:
    return resultado.a_contrato()["regimen_diferencial"]


def paso(resultado, nombre):
    return next(p for p in resultado.trazabilidad if p.paso == nombre)


# --- La tabla -----------------------------------------------------------------------------------


def test_la_tabla_trae_19_actividades_del_tipo_en_el_orden_del_contrato():
    filas = tabla_actividades_diferenciales()
    codigos = [a.codigo for a in _CATALOGO]
    inicio = codigos.index("decreto_4257_art4") + 1

    assert len(filas) == 19
    assert codigos[inicio : inicio + 19] == [f.codigo for f in filas]
    assert codigos == list(get_args(ActividadDiferencial))
    assert all(CATALOGO[f.codigo].regimen == "tareas_penosas" for f in filas)
    assert all(CATALOGO[f.codigo].metodo == "prorrateo" for f in filas)


def _escribir(ruta, filas, columnas=COLUMNAS):
    with open(ruta, "w", encoding="utf-8", newline="") as archivo:
        escritor = csv.writer(archivo)
        escritor.writerow(columnas)
        escritor.writerows(filas)
    return ruta


FILA = {
    "codigo": "decreto_182_74",
    "actividad": "Forja y fragua",
    "edad_varon": "50",
    "edad_mujer": "50",
    "anios_varon": "25",
    "anios_mujer": "25",
    "sexos": "",
    "modalidad": "dependencia",
    "norma": "Decreto 182/74",
    "norma_prorrateo": "Decreto 182/74 art. 2",
    "fuente_url": "https://www.argentina.gob.ar/normativa/nacional/norma-170998/texto",
    "contribucion": "",
    "contribucion_norma": "",
    "contribucion_url": "",
}


def test_una_fila_valida_se_carga(tmp_path):
    (fila,) = cargar_actividades_diferenciales(_escribir(tmp_path / "a.csv", [FILA.values()]))

    assert (fila.codigo, fila.edad_varon, fila.anios_mujer, fila.sexos) == (
        "decreto_182_74",
        50,
        25,
        None,
    )


def test_las_columnas_tienen_que_ser_exactas(tmp_path):
    ruta = _escribir(tmp_path / "a.csv", [], COLUMNAS[:-1])

    with pytest.raises(ErrorDeTabla, match="columnas"):
        cargar_actividades_diferenciales(ruta)


@pytest.mark.parametrize(
    ("cambio", "mensaje"),
    [
        ({"sexos": "otro"}, "sexos"),
        ({"sexos": "mujer|varon"}, "sexos"),
        ({"modalidad": "cualquiera"}, "modalidad"),
        ({"edad_varon": "70"}, "edad_varon"),
        ({"edad_mujer": "cincuenta"}, "edad_mujer"),
        ({"anios_varon": "0"}, "anios_varon"),
        ({"norma_prorrateo": " "}, "norma_prorrateo"),
        ({"fuente_url": "http://ejemplo"}, "https"),
        ({"contribucion": "2 puntos"}, "contribución"),
        (
            {"contribucion": "2", "contribucion_norma": "Decreto", "contribucion_url": "ftp://x"},
            "contribución",
        ),
    ],
)
def test_una_fila_incoherente_no_se_carga(tmp_path, cambio, mensaje):
    ruta = _escribir(tmp_path / "a.csv", [(FILA | cambio).values()])

    with pytest.raises(ErrorDeTabla, match=mensaje):
        cargar_actividades_diferenciales(ruta)


def test_un_codigo_repetido_no_se_carga(tmp_path):
    ruta = _escribir(tmp_path / "a.csv", [FILA.values(), FILA.values()])

    with pytest.raises(ErrorDeTabla, match="repetidos"):
        cargar_actividades_diferenciales(ruta)


def test_un_codigo_que_no_esta_en_el_contrato_no_entra_al_catalogo(tmp_path):
    ruta = _escribir(tmp_path / "a.csv", [(FILA | {"codigo": "decreto_5912_72"}).values()])
    filas = cargar_actividades_diferenciales(ruta)

    with pytest.raises(ValueError, match="ActividadDiferencial"):
        _de_tabla(filas[0], filas)


# --- El catálogo --------------------------------------------------------------------------------


def test_cada_actividad_de_la_tabla_cumple_el_contrato_y_cita_su_contribucion():
    for fila in tabla_actividades_diferenciales():
        actividad = CATALOGO[fila.codigo].a_contrato()
        assert errores_contra("ActividadDiferencialDetalle", actividad) == []
        assert actividad["reglas"][0]["norma"] == fila.norma
        assert any(r["norma"] == fila.norma_prorrateo for r in actividad["reglas"])
        if fila.contribucion:
            assert actividad["contribucion_adicional"]["regla"] == fila.contribucion
    contribuciones = {
        c: a.contribucion.norma for c, a in CATALOGO.items() if a.contribucion is not None
    }
    assert contribuciones["decreto_4257_art2_b"].startswith("Decreto 4257/68 art. 9")
    assert contribuciones["ley_26494"] == "Ley 26.494 art. 2"
    assert contribuciones["ley_26727"] == "Ley 26.727 art. 80"
    assert contribuciones["ley_20740_autonomo"] == "Ley 20.740"


def test_la_prueba_solo_donde_la_norma_la_dice():
    con_prueba = {c: [r.norma for r in a.prueba] for c, a in CATALOGO.items() if a.prueba}

    assert {c for c in con_prueba if c.startswith("decreto_4257")} == {
        f"decreto_4257_art{a}_{i}" for a, incisos in ((1, "abcdef"), (2, "ab")) for i in incisos
    } | {"decreto_4257_art3", "decreto_4257_art4"}
    assert con_prueba["decreto_4257_art3"][1] == "Decreto 4257/68 art. 3"  # las horas de la ANAC
    assert con_prueba["decreto_4257_art1_f"][1].startswith("Res. MTEySS 434/2002")
    assert con_prueba["ley_26494"] == ["Res. SSS 18/2009"]
    assert con_prueba["decreto_2136_74"] == ["Res. MTEySS 897/2015"]
    assert con_prueba["ley_20475_autonomo"] == ["Ley 20.475 art. 1"]
    assert "ley_26727" not in con_prueba


# --- Límites de cada actividad --------------------------------------------------------------------


def test_el_petrolero_prorratea_con_su_decreto(noviembre):
    resultado = calcular(noviembre, COMUN_12, PENOSAS_15, actividad_diferencial="decreto_2136_74")

    assert diferencial(resultado)["anios_equivalentes"] == "30.00"  # 12 + 15 × 30 / 25
    assert diferencial(resultado)["edad_exigida"] == "56.00"  # 65 − 15 × 15 / 25
    edad = paso(resultado, "Edad exigida (prorrateo)")
    assert edad.norma == "Ley 24.241 art. 19 · Decreto 2136/74 art. 2"
    assert edad.fuente_url == "https://www.argentina.gob.ar/normativa/nacional/norma-170905/texto"


def test_el_personal_embarcado_cita_el_prorrateo_al_que_remite(noviembre):
    resultado = calcular(noviembre, COMUN_12, PENOSAS_15, actividad_diferencial="decreto_6730_68")

    assert paso(resultado, "Edad exigida (prorrateo)").norma == (
        "Ley 24.241 art. 19 · Decreto 6730/68 art. 4, que remite al Decreto 55.211/35 art. 65"
    )


def test_la_mujer_de_la_carne_necesita_27_anios(noviembre):
    """Decreto 3555/72: varón 55 y 30; mujer 50 y 27."""
    solo_carne = servicio((1999, 11, 1), (2026, 10, 31), "tareas_penosas")  # 27 años
    mujer_50 = Afiliado("mujer", date(1976, 4, 15))

    mujer = calcular(
        noviembre, solo_carne, afiliado=mujer_50, actividad_diferencial="decreto_3555_72"
    )
    varon = calcular(noviembre, solo_carne, actividad_diferencial="decreto_3555_72")

    assert (diferencial(mujer)["edad_regimen"], diferencial(mujer)["anios_regimen"]) == (50, 27)
    assert all(r.cumple for r in mujer.requisitos)
    assert (diferencial(varon)["edad_regimen"], diferencial(varon)["anios_regimen"]) == (55, 30)


def test_la_telefonista_es_solo_para_mujeres(noviembre):
    with pytest.raises(ErrorDeSolicitud, match="solo para mujeres"):
        calcular(noviembre, COMUN_12, PENOSAS_15, actividad_diferencial="decreto_4645_72")

    resultado = calcular(
        noviembre,
        COMUN_12,
        PENOSAS_15,
        afiliado=MUJER_54,
        actividad_diferencial="decreto_4645_72",
    )
    assert (diferencial(resultado)["edad_regimen"], diferencial(resultado)["anios_regimen"]) == (
        50,
        25,
    )


def test_el_camionero_autonomo_prorratea_con_60_anios_y_30(noviembre):
    autonomo_20 = servicio((2006, 11, 1), (2026, 10, 31), "tareas_penosas", "autonomo")
    comun_10 = servicio((1996, 11, 1), (2006, 10, 31))
    varon_62 = Afiliado("varon", date(1964, 6, 10))

    resultado = calcular(
        noviembre,
        comun_10,
        autonomo_20,
        afiliado=varon_62,
        actividad_diferencial="ley_20740_autonomo",
    )

    assert diferencial(resultado)["anios_equivalentes"] == "30.00"  # 10 + 20 × 30 / 30
    assert diferencial(resultado)["edad_exigida"] == "61.67"  # 65 − 5 × 20 / 30


@pytest.mark.parametrize(
    ("actividad", "tipo", "sugerida"),
    [
        ("ley_20740_autonomo", "dependencia", "ley_20740_dependencia"),
        ("ley_20740_dependencia", "autonomo", "ley_20740_autonomo"),
    ],
)
def test_el_camionero_con_la_otra_modalidad_sugiere_la_hermana(
    noviembre, actividad, tipo, sugerida
):
    with pytest.raises(ErrorDeSolicitud, match=f"corresponde {sugerida}"):
        calcular(
            noviembre,
            COMUN_12,
            replace(PENOSAS_15, tipo=tipo),
            actividad_diferencial=actividad,
        )


def test_otra_actividad_de_la_tabla_como_autonomo_no_sugiere_al_camionero(noviembre):
    with pytest.raises(ErrorDeSolicitud, match="esos servicios son comunes"):
        calcular(
            noviembre,
            COMUN_12,
            replace(PENOSAS_15, tipo="autonomo"),
            actividad_diferencial="decreto_2136_74",
        )


# --- Declaración de insalubridad posterior --------------------------------------------------------


INSALUBRE_26 = servicio((2000, 11, 1), (2026, 10, 31), "tareas_penosas", declaracion=DECLARACION)
COMUN_4 = servicio((1996, 11, 1), (2000, 10, 31))


def test_los_meses_anteriores_a_la_declaracion_se_computan_con_aviso_y_criterio(noviembre):
    with criterios.registrar() as usados:
        resultado = calcular(
            noviembre,
            COMUN_4,
            INSALUBRE_26,
            afiliado=MUJER_54,
            actividad_diferencial="decreto_4257_art1_f",
        )

    anteriores = paso(resultado, "Servicios anteriores a la declaración de insalubridad")
    assert anteriores.valor == "112 meses"  # 11/2000 a 02/2010
    assert "01/03/2010 (Res. ST 45/2010 (ficticia))" in anteriores.formula
    assert anteriores.fuente_url == URL_RES_434_2002
    assert AVISO_INSALUBRIDAD.format(meses="112 meses") in resultado.advertencias
    assert criterios.INSALUBRIDAD_ANTERIOR_A_LA_DECLARACION in usados
    assert diferencial(resultado)["meses_en_regimen"] == 312  # los 26 años cuentan


def test_sin_meses_anteriores_la_declaracion_no_cambia_nada(noviembre):
    sin = calcular(
        noviembre,
        COMUN_4,
        replace(INSALUBRE_26, declaracion_insalubridad=None),
        afiliado=MUJER_54,
        actividad_diferencial="decreto_4257_art1_f",
    )
    previa = replace(DECLARACION, fecha=date(2000, 11, 1))
    con = calcular(
        noviembre,
        COMUN_4,
        replace(INSALUBRE_26, declaracion_insalubridad=previa),
        afiliado=MUJER_54,
        actividad_diferencial="decreto_4257_art1_f",
    )

    assert con == sin


def test_un_mes_anterior_se_informa_en_singular(noviembre):
    previa = replace(DECLARACION, fecha=date(2000, 12, 1))
    resultado = calcular(
        noviembre,
        COMUN_4,
        replace(INSALUBRE_26, declaracion_insalubridad=previa),
        afiliado=MUJER_54,
        actividad_diferencial="decreto_4257_art1_f",
    )

    assert paso(resultado, "Servicios anteriores a la declaración de insalubridad").valor == "1 mes"


def test_la_declaracion_vale_con_requisitos_declarados(noviembre):
    resultado = calcular(
        noviembre,
        COMUN_4,
        INSALUBRE_26,
        afiliado=MUJER_54,
        requisitos_diferenciales=RequisitosDiferenciales(edad=52, anios_servicios=30),
    )

    assert paso(resultado, "Servicios anteriores a la declaración de insalubridad")


def test_la_declaracion_no_va_con_una_actividad_que_no_la_necesita(noviembre):
    with pytest.raises(ErrorDeSolicitud, match="no depende de una declaración"):
        calcular(
            noviembre,
            COMUN_4,
            INSALUBRE_26,
            afiliado=MUJER_54,
            actividad_diferencial="decreto_2136_74",
        )


def test_la_declaracion_solo_va_en_tareas_penosas(noviembre):
    rural = replace(INSALUBRE_26, regimen_diferencial="rural")

    with pytest.raises(ErrorDeSolicitud, match="solo va en servicios"):
        calcular(noviembre, COMUN_4, rural, afiliado=MUJER_54)


# --- La API -------------------------------------------------------------------------------------


def _insalubre(**cambios_del_servicio) -> dict:
    solicitud = ejemplo("haber-inicial-insalubre.solicitud.json")
    solicitud["servicios"][1] |= cambios_del_servicio
    return solicitud


@pytest.mark.parametrize(
    ("solicitud", "mensaje"),
    [
        (_insalubre(regimen_diferencial="rural"), "solo va con regimen_diferencial"),
        (
            _insalubre(declaracion_insalubridad={"fecha": "2010-03-01", "norma": ""}),
            "at least 1 character",
        ),
        (
            _insalubre(declaracion_insalubridad={"fecha": "2010-03-01"}),
            "Field required",
        ),
        (
            ejemplo("haber-inicial-insalubre.solicitud.json")
            | {"actividad_diferencial": "decreto_937_74"},
            "no depende de una declaración",
        ),
        (
            ejemplo("haber-inicial-petrolero.solicitud.json")
            | {"afiliado": {"sexo": "varon", "fecha_nacimiento": "1969-04-15"}}
            | {"actividad_diferencial": "decreto_4645_72"},
            "solo para mujeres",
        ),
    ],
)
def test_la_api_rechaza_las_solicitudes_incoherentes(cliente, solicitud, mensaje):
    respuesta = cliente.post("/v1/haber-inicial", json=solicitud)

    assert respuesta.status_code == 422
    assert mensaje in respuesta.text
    assert errores_contra("Error", respuesta.json()) == []
