"""T-166 y T-167: servicios diferenciales en las prestaciones que antes los rechazaban."""

from dataclasses import replace
from datetime import date
from decimal import Decimal

import pytest

from motor import calcular_haber_inicial
from motor.criterios import PRORRATEO_DOCENTE_CON_DIFERENCIALES, registrar
from motor.haber_inicial import AVISO_DIFERENCIALES_COMUNES
from motor.prorrateo_docente import (
    AVISO_CON_DIFERENCIALES,
    PASO_EDAD,
    PASO_EQUIVALENTES,
    PASO_EXCEDENTE,
    REQUISITO_PRORRATEO,
    REQUISITO_PRORRATEO_CON_DIFERENCIALES,
)
from motor.tipos import (
    Afiliado,
    DatosRegimenEspecial,
    ErrorDeSolicitud,
    Servicio,
    SolicitudHaberInicial,
)
from tablas import cargar_montos
from tests.contrato import ejemplo, errores_contra

DORADO = "haber-inicial-docente-diferencial"
CESE = date(2026, 10, 31)
MINA = "decreto_4257_art2_b"  # 50 años de edad y 25 de servicios
CARGO = Decimal(1_600_000)


@pytest.fixture(scope="module")
def noviembre():
    return cargar_montos().de("2026-11")


def servicios(*clases: tuple[int, str | None]) -> tuple[Servicio, ...]:
    """Años seguidos hasta el cese, en orden: (años, régimen diferencial o None)."""
    anio, salida = CESE.year - sum(anios for anios, _ in clases), []
    for anios, regimen in clases:
        desde, hasta = date(anio, 11, 1), date(anio + anios, 10, 31)
        salida.append(Servicio(desde, hasta, "dependencia", True, regimen_diferencial=regimen))
        anio += anios
    return tuple(salida)


def caso(tiempos, nacimiento, *, sexo="mujer", actividad=MINA, **cambios):
    return SolicitudHaberInicial(
        periodo_alta="2026-11",
        fecha_cese=CESE,
        prestacion="jubilacion_ordinaria",
        afiliado=Afiliado(sexo=sexo, fecha_nacimiento=nacimiento),
        servicios=tiempos,
        promedio_actualizado=Decimal(1_300_000),
        actividad_diferencial=actividad,
        **cambios,
    )


def docente(tiempos, nacimiento=date(1970, 3, 10), *, anios=12, frente=10, **cambios):
    datos = DatosRegimenEspecial(
        base=CARGO, anios_servicios_regimen=anios, anios_frente_a_alumnos=frente
    )
    return caso(tiempos, nacimiento, regimen="docente", regimen_especial=datos, **cambios)


def pasos(resultado):
    return {p.paso: p for p in resultado.trazabilidad}


def cumplidos(resultado):
    return {r.requisito: r.cumple for r in resultado.requisitos}


TRES_CLASES = servicios((8, None), (10, "tareas_penosas"), (12, None))


# --- Docente ----------------------------------------------------------------------------------


def test_el_ejemplo_dorado_sale_exacto(cliente):
    solicitud = ejemplo(f"{DORADO}.solicitud.json")
    assert errores_contra("HaberInicialSolicitud", solicitud) == []

    cuerpo = cliente.post("/v1/haber-inicial", json=solicitud).json()

    assert errores_contra("HaberInicialResultado", cuerpo) == []
    assert cuerpo == ejemplo(f"{DORADO}.resultado.json")
    assert "regimen_diferencial" not in cuerpo


def test_cada_clase_entra_con_los_limites_de_su_regimen(noviembre):
    with registrar() as usados:
        resultado = calcular_haber_inicial(docente(TRES_CLASES), noviembre)

    # 8 + 12 × 30/25 + 10 × 30/25 = 34,4 años; 60 − 3 × 12/25 − 10 × 10/25 = 54,56 años.
    assert pasos(resultado)[PASO_EQUIVALENTES].valor == "34.33"
    assert pasos(resultado)[PASO_EDAD].valor == "54.50"
    assert PASO_EXCEDENTE not in pasos(resultado)  # lo que pasa de 30 sale de los comunes
    assert cumplidos(resultado)[REQUISITO_PRORRATEO_CON_DIFERENCIALES]
    assert AVISO_CON_DIFERENCIALES in resultado.advertencias
    assert PRORRATEO_DOCENTE_CON_DIFERENCIALES in usados
    assert resultado.haber_inicial == Decimal("1312000.00")


def test_el_mes_justo_de_la_edad(noviembre):
    """54 años y 6 meses al 31/10/2026: nacida hasta el 30/04/1972."""
    justo = calcular_haber_inicial(docente(TRES_CLASES, date(1972, 4, 30)), noviembre)
    un_dia_menos = calcular_haber_inicial(docente(TRES_CLASES, date(1972, 5, 1)), noviembre)

    assert cumplidos(justo)["Edad"] is True
    assert cumplidos(un_dia_menos)["Edad"] is False


def test_lo_que_pasa_de_30_sale_del_regimen_que_exige_mas_edad(noviembre):
    """Sin comunes, 12 docentes y 20 en la mina son 38,4: se descuentan 7 de los docentes."""
    resultado = calcular_haber_inicial(
        docente(servicios((20, "tareas_penosas"), (12, None))), noviembre
    )

    # Quedan 5 docentes y 20 en la mina: 60 − 3 × 5/25 − 10 × 20/25 = 51,4 años.
    assert pasos(resultado)[PASO_EXCEDENTE].valor == "8.33"
    assert "Quedan 5 docentes; 20 de minas subterráneas" in pasos(resultado)[PASO_EXCEDENTE].formula
    assert pasos(resultado)[PASO_EDAD].valor == "51.33"


def test_dos_actividades_diferenciales_y_el_docente(noviembre):
    tiempos = servicios((4, None), (7, "tareas_penosas"), (7, "rural"), (12, None))
    tiempos = (tiempos[0], replace(tiempos[1], actividad_diferencial=MINA), *tiempos[2:])
    resultado = calcular_haber_inicial(docente(tiempos, actividad=None), noviembre)

    # 4 + 14,4 + 8,4 + 8,4 = 35,2 años; sobran 5,2: los 4 comunes y 1 docente (1,2 equivalentes).
    assert pasos(resultado)[PASO_EQUIVALENTES].valor == "35.17"
    # 60 − 3 × 11/25 − 10 × 7/25 − 3 × 7/25 = 55,04 años.
    assert pasos(resultado)[PASO_EDAD].valor == "55.00"


def test_la_construccion_entra_con_su_regla_subsidiaria(noviembre):
    """Aunque haya 144 de los últimos 180 meses: sus requisitos propios son de otra jubilación."""
    tiempos = servicios((12, None), (14, "construccion"))
    resultado = calcular_haber_inicial(docente(tiempos, actividad=None), noviembre)

    # 12 × 30/25 + 14 × 30/25 = 31,2 años; 60 − 3 × 11/25 − 5 × 14/25 = 55,88 años.
    assert pasos(resultado)[PASO_EQUIVALENTES].valor == "31.17"
    assert pasos(resultado)[PASO_EDAD].valor == "55.83"


def test_la_ceguera_no_se_prorratea_y_queda_como_comun(noviembre):
    tiempos = servicios((8, None), (10, "ceguera"), (12, None))
    resultado = calcular_haber_inicial(docente(tiempos, actividad="ley_20888"), noviembre)

    assert REQUISITO_PRORRATEO in cumplidos(resultado)
    assert pasos(resultado)[PASO_EQUIVALENTES].formula.startswith("18 comunes + 12 docentes")
    assert any("cuentan como comunes" in a for a in resultado.advertencias)


def test_con_los_anios_docentes_completos_no_hay_prorrateo(noviembre):
    tiempos = servicios((5, "tareas_penosas"), (25, None))
    resultado = calcular_haber_inicial(docente(tiempos, anios=25), noviembre)

    assert PASO_EQUIVALENTES not in pasos(resultado)
    assert "se exigen 57" in resultado.requisitos[0].detalle


def test_docentes_y_diferenciales_no_pueden_sumar_mas_que_el_total(noviembre):
    with pytest.raises(ErrorDeSolicitud, match="simultáneo cuenta una sola vez") as error:
        calcular_haber_inicial(docente(servicios((22, "tareas_penosas"))), noviembre)
    assert error.value.campo == "regimen_especial.anios_servicios_regimen"


def test_una_fraccion_menor_de_un_anio_es_redondeo(noviembre):
    """12 años docentes informados con 11 años y medio fuera de la mina: no se rechaza."""
    tiempos = servicios((10, "tareas_penosas"), (12, None))
    tiempos = (replace(tiempos[0], hasta=date(2015, 4, 30)), tiempos[1])
    resultado = calcular_haber_inicial(docente(tiempos), noviembre)

    assert pasos(resultado)[PASO_EQUIVALENTES].formula.startswith("12 docentes × 30 / 25 + 10,50")


def test_si_el_docente_no_cumple_la_otra_via_usa_los_limites_diferenciales(noviembre):
    """51 años, 18 en la mina y 7 docentes: no hay prorrateo docente y la minería tampoco llega."""
    tiempos = servicios((18, "tareas_penosas"), (14, None))
    resultado = calcular_haber_inicial(
        docente(tiempos, date(1971, 3, 10), anios=7, frente=7), noviembre
    )
    general = resultado.alternativas[0]

    assert not all(r.cumple for r in resultado.requisitos)
    # 14 + 18 × 30/25 = 35,6 años y 60 − 10 × 18/25 = 52,8 de edad: tiene 55.
    assert (general.prestacion, general.regimen, general.disponible) == (
        "jubilacion_ordinaria",
        "general",
        True,
    )
    assert "52,80" in general.requisitos[0].detalle
    assert "régimen diferencial" in general.notas[1]


# --- Las demás prestaciones -------------------------------------------------------------------

EDAD_AVANZADA = {
    "prestacion": "edad_avanzada",
    "tiempos": servicios((12, "tareas_penosas")),
    "nacimiento": date(1955, 3, 10),
}
LEY_27675 = {
    "prestacion": "jubilacion_ley_27675",
    "tiempos": servicios((22, "tareas_penosas")),
    "nacimiento": date(1974, 3, 10),
    "fecha_solicitud": CESE,
    "fecha_diagnostico": date(2010, 1, 1),
}


@pytest.mark.parametrize("datos", [EDAD_AVANZADA, LEY_27675])
def test_cuentan_como_cualquier_servicio_con_aportes(noviembre, datos):
    datos = dict(datos)
    tiempos, nacimiento = datos.pop("tiempos"), datos.pop("nacimiento")
    solicitud = replace(caso(tiempos, nacimiento, sexo="varon"), **datos)
    comun = replace(
        solicitud,
        servicios=tuple(replace(x, regimen_diferencial=None) for x in tiempos),
        actividad_diferencial=None,
    )

    resultado = calcular_haber_inicial(solicitud, noviembre)
    esperado = calcular_haber_inicial(comun, noviembre)

    assert all(r.cumple for r in resultado.requisitos)
    assert resultado.requisitos == esperado.requisitos
    assert resultado.haber_inicial == esperado.haber_inicial
    assert resultado.regimen_diferencial is None
    assert AVISO_DIFERENCIALES_COMUNES in resultado.advertencias


ESPECIALES = {
    "docente_universitario": DatosRegimenEspecial(
        base=CARGO,
        anios_servicios_regimen=25,
        anios_frente_a_alumnos=25,
        ultimo_cese_en_regimen=True,
    ),
    "investigador": DatosRegimenEspecial(
        base=CARGO,
        anios_servicios_regimen=20,
        anios_continuos_regimen=20,
        ultimo_cese_en_regimen=True,
        ultimos_cinco_anios_en_el_pais=True,
    ),
    "magistrado": DatosRegimenEspecial(
        base=CARGO,
        anios_servicios_regimen=15,
        anios_continuos_regimen=15,
        ultimo_cese_en_regimen=True,
    ),
    "servicio_exterior": DatosRegimenEspecial(
        base=CARGO, anios_servicios_regimen=20, anios_continuos_regimen=20
    ),
}


@pytest.mark.parametrize("regimen", ESPECIALES)
def test_suman_para_los_30_anios_de_los_regimenes_especiales(noviembre, regimen):
    solicitud = caso(
        servicios((11, "tareas_penosas"), (25, None)),
        date(1960, 3, 10),
        sexo="varon",
        regimen=regimen,
        regimen_especial=ESPECIALES[regimen],
    )
    resultado = calcular_haber_inicial(solicitud, noviembre)

    assert all(r.cumple for r in resultado.requisitos), resultado.requisitos
    assert resultado.anios_pap + resultado.anios_pc == 36
    assert AVISO_DIFERENCIALES_COMUNES in resultado.advertencias


def test_la_ordinaria_diferencial_sin_cumplir_ofrece_la_edad_avanzada(noviembre):
    """71 años y 12 en una mina: antes solo se ofrecía la PUAM."""
    solicitud = caso(servicios((12, "tareas_penosas")), date(1955, 3, 10), sexo="varon")
    por = {a.prestacion: a for a in calcular_haber_inicial(solicitud, noviembre).alternativas}

    assert list(por) == ["edad_avanzada", "puam"]
    assert por["edad_avanzada"].disponible


def test_la_edad_avanzada_ofrece_la_ordinaria_con_sus_limites(noviembre):
    """Con 72 años y 25 en la mina se cumple el régimen diferencial, que paga la PBU entera."""
    solicitud = replace(
        caso(servicios((25, "tareas_penosas")), date(1954, 3, 10), sexo="varon"),
        prestacion="edad_avanzada",
    )
    resultado = calcular_haber_inicial(solicitud, noviembre)
    ordinaria = resultado.alternativas[0]

    assert ordinaria.disponible and ordinaria.haber > resultado.haber_inicial
    assert "régimen diferencial" in ordinaria.notas[0]


def test_una_via_no_arrastra_el_criterio_de_un_reclamo_que_no_muestra(noviembre):
    with registrar() as usados:
        calcular_haber_inicial(
            docente(TRES_CLASES, date(1973, 3, 10)),
            noviembre,
        )
    assert "EQUIVALENCIA_DIFERENCIAL_PC_PAP" not in usados


def test_derecho_acepta_diferenciales_en_la_edad_avanzada(cliente):
    cuerpo = cliente.post(
        "/v1/derecho",
        json={
            "fecha_evaluacion": "2026-10-31",
            "prestacion": "edad_avanzada",
            "afiliado": {"sexo": "varon", "fecha_nacimiento": "1955-03-10"},
            "servicios": [
                {
                    "desde": "2014-11-01",
                    "hasta": "2026-10-31",
                    "tipo": "dependencia",
                    "con_aportes": True,
                    "regimen_diferencial": "tareas_penosas",
                }
            ],
            "actividad_diferencial": MINA,
        },
    ).json()

    assert errores_contra("DerechoResultado", cuerpo) == []
    assert cuerpo["estado_derecho"] == "cumple"
    assert AVISO_DIFERENCIALES_COMUNES in cuerpo["advertencias"]
