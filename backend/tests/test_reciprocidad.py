"""T-173: servicios en otra caja. Quién otorga el beneficio y qué parte paga ANSES."""

from dataclasses import replace
from datetime import date
from decimal import Decimal

import pytest

from motor import calcular_haber_inicial
from motor.criterios import CAJA_OTORGANTE_POR_TIEMPO, PRORRATA_CAJA_PROFESIONAL, registrar
from motor.reciprocidad import AVISO_MORATORIA, AVISO_SOLO_ANSES, REQUISITO_CAJA
from motor.tipos import Afiliado, ErrorDeSolicitud, Servicio, SolicitudHaberInicial
from tablas import cargar_montos
from tablas.garantias import cargar_bonos, cargar_smvm
from tests.contrato import ejemplo, errores_contra

RUTA = "/v1/haber-inicial"
CESE = date(2026, 10, 31)
PROMEDIO = Decimal(1_300_000)


@pytest.fixture(scope="module")
def noviembre():
    return cargar_montos().de("2026-11")


def servicios(*tramos) -> tuple[Servicio, ...]:
    """Años seguidos hasta el cese, en orden: (años, caja[, nombre])."""
    anio, salida = CESE.year - sum(t[0] for t in tramos), []
    for anios, caja, *nombre in tramos:
        tipo = "autonomo" if caja == "profesional" else "dependencia"
        salida.append(
            Servicio(
                date(anio, 11, 1),
                date(anio + anios, 10, 31),
                tipo,
                caja=caja,
                caja_nombre=nombre[0] if nombre else None,
            )
        )
        anio += anios
    return tuple(salida)


def caso(*tramos, nacimiento=date(1960, 3, 10), **cambios) -> SolicitudHaberInicial:
    return SolicitudHaberInicial(
        **{
            "periodo_alta": "2026-11",
            "fecha_cese": CESE,
            "prestacion": "jubilacion_ordinaria",
            "afiliado": Afiliado(sexo="varon", fecha_nacimiento=nacimiento),
            "servicios": servicios(*tramos),
            "promedio_actualizado": PROMEDIO,
        }
        | cambios
    )


def requisitos(resultado) -> dict[str, bool]:
    return {r.requisito: r.cumple for r in resultado.requisitos}


def solo_anses(s: SolicitudHaberInicial) -> SolicitudHaberInicial:
    """El mismo caso, con todos los servicios como si fueran de ANSES."""
    return replace(
        s, servicios=tuple(replace(x, caja="anses", caja_nombre=None) for x in s.servicios)
    )


# --- Los ejemplos del contrato ------------------------------------------------------------------


@pytest.mark.parametrize("nombre", ["caja-provincial", "caja-profesional"])
def test_los_ejemplos_salen_exactos(cliente, nombre):
    respuesta = cliente.post(RUTA, json=ejemplo(f"haber-inicial-{nombre}.solicitud.json"))

    assert respuesta.status_code == 200
    assert respuesta.json() == ejemplo(f"haber-inicial-{nombre}.resultado.json")
    assert errores_contra("HaberInicialResultado", respuesta.json()) == []


def test_sin_otra_caja_no_hay_reparto(noviembre):
    resultado = calcular_haber_inicial(caso((32, "anses")), noviembre)

    assert resultado.reciprocidad is None
    assert "reciprocidad" not in resultado.a_contrato()
    assert REQUISITO_CAJA not in requisitos(resultado)


# --- Caja provincial o municipal (Decreto-Ley 9316/46) ------------------------------------------


def test_otorga_anses_y_computa_todo_como_propio(noviembre):
    s = caso((12, "provincial"), (20, "anses"))
    with registrar() as usados:
        resultado = calcular_haber_inicial(s, noviembre)

    assert resultado.haber_inicial == calcular_haber_inicial(solo_anses(s), noviembre).haber_inicial
    assert resultado.reciprocidad.otorga == "anses"
    assert requisitos(resultado)[REQUISITO_CAJA]
    assert CAJA_OTORGANTE_POR_TIEMPO in usados


def test_otorga_la_provincia_y_el_haber_queda_como_referencia(noviembre):
    resultado = calcular_haber_inicial(caso((20, "provincial", "Caja X"), (12, "anses")), noviembre)

    assert resultado.reciprocidad.otorga == "otra_caja"
    assert requisitos(resultado) == {
        "Edad": True,
        "Servicios con aportes": True,
        REQUISITO_CAJA: False,
    }
    assert "«Caja X»: tiene 20 años con aportes, contra 12 años en ANSES" in (
        resultado.reciprocidad.explicacion
    )
    assert resultado.alternativas == ()


def test_con_el_mismo_tiempo_elige_el_afiliado(noviembre):
    resultado = calcular_haber_inicial(caso((16, "provincial"), (16, "anses")), noviembre)

    assert resultado.reciprocidad.otorga == "a_opcion"
    assert all(c.puede_otorgar for c in resultado.reciprocidad.cajas)
    assert resultado.cumple_requisitos


def test_iguales_en_anios_enteros_avisa_que_se_puede_discutir(noviembre):
    """Decide el tiempo exacto, pero el art. 168 habla de «cantidad de años»."""
    s = caso((15, "provincial"), (16, "anses"))
    primero = replace(s.servicios[0], desde=date(1995, 5, 1))
    resultado = calcular_haber_inicial(replace(s, servicios=(primero, s.servicios[1])), noviembre)
    assert resultado.reciprocidad.otorga == "anses"
    assert not any("empatan" in a for a in resultado.advertencias)

    mas_largo = replace(s.servicios[0], desde=date(1994, 5, 1))
    resultado = calcular_haber_inicial(replace(s, servicios=(mas_largo, s.servicios[1])), noviembre)
    assert resultado.reciprocidad.otorga == "otra_caja"
    assert any("empatan" in a for a in resultado.advertencias)


def test_dos_provincias_no_se_suman(noviembre):
    """Otorga la caja con más años: 12 en ANSES ganan a 10 y 10 en dos provincias."""
    tramos = ((10, "provincial", "Caja A"), (10, "provincial", "Caja B"), (12, "anses"))
    dos = calcular_haber_inicial(caso(*tramos), noviembre)
    una = calcular_haber_inicial(caso(*((a, c) for a, c, *_ in tramos)), noviembre)

    assert (dos.reciprocidad.otorga, len(dos.reciprocidad.cajas)) == ("anses", 3)
    assert (una.reciprocidad.otorga, len(una.reciprocidad.cajas)) == ("otra_caja", 2)


def test_el_nombre_de_la_caja_no_distingue_mayusculas_ni_espacios(noviembre):
    s = caso((10, "provincial", "Caja  A"), (10, "provincial", "caja a"), (12, "anses"))

    assert len(calcular_haber_inicial(s, noviembre).reciprocidad.cajas) == 2


def test_un_mes_en_dos_cajas_cuenta_en_las_dos_y_una_vez_en_el_total(noviembre):
    """Decreto-Ley 9316/46 art. 2: el tiempo simultáneo no se acumula."""
    s = caso((32, "anses"))
    a_la_vez = Servicio(date(2016, 11, 1), CESE, "dependencia", caja="provincial")
    resultado = calcular_haber_inicial(replace(s, servicios=(*s.servicios, a_la_vez)), noviembre)

    assert [c.dias // 30 for c in resultado.reciprocidad.cajas] == [384, 120]
    assert resultado.anios_pap == 32


def test_la_ley_27705_no_decide_la_caja_y_la_24476_si(noviembre):
    s = caso((16, "provincial"), (10, "anses"), (7, "anses"))
    con = lambda regimen: calcular_haber_inicial(  # noqa: E731
        replace(
            s,
            servicios=(
                s.servicios[0],
                replace(s.servicios[1], moratoria=True, regimen_moratoria=regimen),
                s.servicios[2],
            ),
        ),
        noviembre,
    )

    assert con("ley_24476").reciprocidad.otorga == "anses"
    assert AVISO_MORATORIA not in con("ley_24476").advertencias
    assert con("ley_27705").reciprocidad.otorga == "otra_caja"
    assert AVISO_MORATORIA in con("ley_27705").advertencias


def test_sin_aportes_en_la_otra_caja_no_cambia_nada(noviembre):
    s = caso((2, "provincial"), (32, "anses"))
    sin = replace(s, servicios=(replace(s.servicios[0], con_aportes=False), s.servicios[1]))

    assert calcular_haber_inicial(sin, noviembre).reciprocidad is None


# --- Caja profesional (Res. SSS 363/81) ---------------------------------------------------------


@pytest.mark.parametrize("anses, otra", [(20, 12), (10, 20), (5, 25), (29, 1), (3, 35), (25, 25)])
def test_la_parte_de_anses_es_su_haber_teorico_por_la_proporcion(noviembre, anses, otra):
    """Arts. 5 y 7: el haber con todos los años como propios, por el tiempo de ANSES sobre el
    total. Todos los años son posteriores a 1994 o caben en los 35 de la PC."""
    s = caso((otra, "profesional"), (anses, "anses"))
    with registrar() as usados:
        resultado = calcular_haber_inicial(s, noviembre)
    como_propios = replace(s, servicios=servicios((anses + otra, "anses")))
    teorico = calcular_haber_inicial(como_propios, noviembre).haber_sin_topes

    assert resultado.reciprocidad.sistema == "resolucion_363"
    assert abs(resultado.haber_inicial - teorico * anses / (anses + otra)) <= Decimal("0.02")
    assert PRORRATA_CAJA_PROFESIONAL in usados


def test_la_parte_de_anses_no_tiene_haber_minimo_bono_ni_suplemento(noviembre):
    resultado = calcular_haber_inicial(
        caso((25, "profesional"), (5, "anses")),
        noviembre,
        smvm=cargar_smvm().vigente("2026-11"),
        bono=cargar_bonos().de("2026-11"),
    )

    assert resultado.haber_inicial < noviembre.haber_minimo
    assert resultado.tope_aplicado == "ninguno"
    assert resultado.suplemento_smvm is None and resultado.bono_previsional is None
    assert resultado.criterios_judiciales == ()
    assert AVISO_SOLO_ANSES in resultado.advertencias


def test_el_haber_maximo_va_en_proporcion(noviembre):
    s = caso((12, "profesional"), (20, "anses"), promedio_actualizado=Decimal(12_000_000))
    resultado = calcular_haber_inicial(s, noviembre)

    assert resultado.tope_aplicado == "maximo"
    esperado = noviembre.haber_maximo * 20 / 32
    assert abs(resultado.haber_inicial - esperado) <= Decimal("0.01")
    assert resultado.criterios_judiciales == ()


def test_si_los_anios_de_anses_alcanzan_paga_el_haber_completo(noviembre):
    """Art. 13: sin el convenio, cada caja acuerda su beneficio."""
    resultado = calcular_haber_inicial(caso((8, "profesional"), (30, "anses")), noviembre)
    sola = calcular_haber_inicial(caso((30, "anses")), noviembre)

    assert resultado.reciprocidad.sistema == "sin_convenio"
    assert resultado.haber_inicial == sola.haber_inicial
    assert resultado.cumple_requisitos


def test_sin_la_edad_tampoco_alcanzan_los_anios_de_anses(noviembre):
    """Con 30 años en ANSES y sin la edad no se cumple ninguna de las dos: rige el convenio."""
    s = caso((8, "profesional"), (30, "anses"), nacimiento=date(1964, 3, 10))
    with registrar() as usados:
        resultado = calcular_haber_inicial(s, noviembre)

    assert resultado.reciprocidad.sistema == "resolucion_363"
    assert not resultado.cumple_requisitos
    assert PRORRATA_CAJA_PROFESIONAL in usados


def test_con_una_provincia_y_una_profesion_cada_una_paga_lo_suyo(noviembre):
    """La caja profesional hace regir la Res. 363/81 para todas (Decreto-Ley 9316/46 excluido)."""
    s = caso((10, "profesional"), (8, "provincial"), (12, "anses"))
    resultado = calcular_haber_inicial(s, noviembre)

    assert resultado.reciprocidad.sistema == "resolucion_363"
    assert resultado.reciprocidad.prorrata.porcentaje == Decimal("40.00")
    assert resultado.anios_pc + resultado.anios_pap == 12
    assert REQUISITO_CAJA not in requisitos(resultado)


def test_con_una_provincia_y_una_profesion_que_no_hace_falta(noviembre):
    s = caso((5, "profesional"), (12, "provincial"), (20, "anses"))
    resultado = calcular_haber_inicial(s, noviembre)

    assert resultado.reciprocidad.sistema == "decreto_ley_9316"
    assert resultado.reciprocidad.otorga == "anses"
    assert resultado.anios_pap == 32


@pytest.mark.parametrize(
    "anses, otra, pueden, otorga",
    [
        (20, 12, [True, True], "a_opcion"),
        (9, 21, [False, True], "otra_caja"),
        (21, 9, [True, False], "anses"),
    ],
)
def test_puede_otorgar_la_caja_con_diez_anios(noviembre, anses, otra, pueden, otorga):
    """Art. 3. Otorgue quien otorgue, ANSES paga su parte."""
    resultado = calcular_haber_inicial(caso((otra, "profesional"), (anses, "anses")), noviembre)

    assert [c.puede_otorgar for c in resultado.reciprocidad.cajas] == pueden
    assert resultado.reciprocidad.otorga == otorga
    assert resultado.cumple_requisitos


def test_la_edad_avanzada_no_cuenta_la_caja_profesional(noviembre):
    """Art. 1: el convenio es para la jubilación ordinaria y la invalidez."""
    s = caso(
        (5, "profesional"),
        (8, "anses"),
        nacimiento=date(1955, 3, 10),
        prestacion="edad_avanzada",
    )
    resultado = calcular_haber_inicial(s, noviembre)

    assert resultado.reciprocidad.sistema == "sin_convenio"
    assert not requisitos(resultado)["Servicios con aportes"]


def test_la_ordinaria_como_alternativa_si_cuenta_la_caja_profesional(noviembre):
    """Pedida la edad avanzada, que no la cuenta, la ordinaria se evalúa con el convenio."""
    tramos = ((12, "profesional"), (20, "anses"))
    ordinaria = calcular_haber_inicial(caso(*tramos), noviembre)
    avanzada = calcular_haber_inicial(caso(*tramos, prestacion="edad_avanzada"), noviembre)
    alternativa = next(a for a in avanzada.alternativas if a.prestacion == "jubilacion_ordinaria")

    assert not avanzada.cumple_requisitos
    assert alternativa.disponible
    assert alternativa.haber == ordinaria.haber_inicial


# --- Las demás operaciones ----------------------------------------------------------------------

ANSES = {"desde": "2014-11-01", "hasta": "2026-10-31", "tipo": "dependencia"}
PROVINCIA = {
    "desde": "1994-11-01",
    "hasta": "2014-10-31",
    "tipo": "dependencia",
    "caja": "provincial",
    "caja_nombre": "Caja X",
}
PROFESION = PROVINCIA | {"tipo": "autonomo", "caja": "profesional"}
COMUN = {
    "periodo_alta": "2026-11",
    "fecha_cese": "2026-10-31",
    "afiliado": {"sexo": "varon", "fecha_nacimiento": "1960-03-10"},
    "promedio_actualizado": "1300000.00",
}


def _derecho(cliente, *servicios_, **cambios) -> dict:
    cuerpo = {
        "fecha_evaluacion": "2026-10-31",
        "afiliado": COMUN["afiliado"],
        "servicios": list(servicios_),
    } | cambios
    respuesta = cliente.post("/v1/derecho", json=cuerpo)
    assert respuesta.status_code == 200, respuesta.text
    assert errores_contra("DerechoResultado", respuesta.json()) == []
    return respuesta.json()


def test_derecho_dice_que_otorga_la_otra_caja(cliente):
    cuerpo = _derecho(cliente, PROVINCIA, ANSES)

    assert (cuerpo["estado_derecho"], cuerpo["tiene_derecho"]) == ("sin_derecho", False)
    assert cuerpo["resumen"].startswith("ANSES no otorga la jubilación ordinaria. Otorga la caja")
    assert cuerpo["requisitos"][-1] == {
        "requisito": REQUISITO_CAJA,
        "cumple": False,
        "detalle": cuerpo["resumen"].removeprefix("ANSES no otorga la jubilación ordinaria. "),
    }
    assert not cuerpo["puede_analizar_moratoria"]


def test_derecho_con_una_caja_profesional_suma_los_anios(cliente):
    cuerpo = _derecho(cliente, PROFESION, ANSES)

    assert cuerpo["estado_derecho"] == "cumple"
    assert AVISO_SOLO_ANSES in cuerpo["advertencias"]


def test_derecho_ofrece_la_ordinaria_con_los_anios_de_la_caja_profesional(cliente):
    cuerpo = _derecho(cliente, PROFESION, ANSES, prestacion="edad_avanzada")

    assert cuerpo["estado_derecho"] == "solo_alternativa"
    assert cuerpo["via_recomendada"] == "jubilacion_ordinaria"


@pytest.mark.parametrize("otra, haberes", [(PROVINCIA, False), (PROFESION, True)])
def test_encuadre_evalua_la_caja_en_cada_via(cliente, otra, haberes):
    respuesta = cliente.post("/v1/encuadre", json=COMUN | {"servicios": [otra, ANSES]})
    cuerpo = respuesta.json()

    assert respuesta.status_code == 200, respuesta.text
    assert errores_contra("EncuadreResultado", cuerpo) == []
    assert ("mayor_haber" in cuerpo) is haberes
    for via in cuerpo["vias"]:
        if "solicitud" in via:
            otro = cliente.post(RUTA, json=via["solicitud"]).json()
            assert (via["haber"], via["requisitos"]) == (otro["haber_inicial"], otro["requisitos"])
    if not haberes:
        assert cuerpo["resumen"].startswith("ANSES no otorga ninguna jubilación")


def test_encuadre_de_un_regimen_especial_sin_base_tambien_mira_la_caja(cliente):
    docente = PROVINCIA | {"regimen_especial": "docente", "frente_a_alumnos": True}
    cuerpo = cliente.post("/v1/encuadre", json=COMUN | {"servicios": [docente, ANSES]}).json()
    via = next(v for v in cuerpo["vias"] if v["codigo"] == "docente")

    assert "haber" not in via and not via["disponible"]
    assert via["requisitos"][-1]["requisito"] == REQUISITO_CAJA


def test_el_comparativo_explica_la_caja(cliente):
    haber = COMUN | {"prestacion": "jubilacion_ordinaria", "servicios": [PROFESION, ANSES]}
    cuerpo = cliente.post("/v1/comparativo", json={"haber_inicial": haber}).json()

    assert any(a.startswith("Cada caja paga su parte") for a in cuerpo["advertencias"])
    assert (
        cuerpo["escenarios"][0]["haber_inicial"]
        == (cliente.post(RUTA, json=haber).json()["haber_inicial"])
    )


# --- Lo que se rechaza --------------------------------------------------------------------------


@pytest.mark.parametrize(
    "cambio, campo",
    [
        ({"caja": "anses"}, "caja_nombre"),
        ({"moratoria": True}, "caja"),
        ({"caja": "profesional"}, "caja"),
        (
            {"caja": "profesional", "tipo": "autonomo", "regimen_diferencial": "rural"},
            "caja",
        ),
        ({"caja_nombre": ""}, "caja_nombre"),
        ({"caja": "extranjera"}, "caja"),
    ],
)
def test_un_servicio_incoherente_con_su_caja(cliente, cambio, campo):
    cuerpo = COMUN | {
        "prestacion": "jubilacion_ordinaria",
        "servicios": [ANSES, PROVINCIA | cambio],
    }
    respuesta = cliente.post(RUTA, json=cuerpo)

    assert respuesta.status_code == 422
    assert respuesta.json()["detalles"][0]["campo"] == f"servicios.1.{campo}"


def test_sin_ningun_servicio_en_anses(noviembre):
    with pytest.raises(ErrorDeSolicitud, match="Ningún servicio con aportes es de ANSES") as error:
        calcular_haber_inicial(caso((32, "provincial")), noviembre)
    assert error.value.campo == "servicios"


def test_un_servicio_al_reves_se_senala_en_su_lugar(noviembre):
    s = caso((12, "profesional"), (20, "anses"))
    al_reves = replace(s.servicios[0], hasta=date(1990, 1, 1))
    with pytest.raises(ErrorDeSolicitud) as error:
        calcular_haber_inicial(replace(s, servicios=(al_reves, s.servicios[1])), noviembre)
    assert error.value.campo == "servicios.0.hasta"
