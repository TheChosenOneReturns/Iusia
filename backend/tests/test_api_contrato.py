"""Tests de contrato: la API real contra contracts/openapi.yaml y contracts/ejemplos/."""

from datetime import date, timedelta
from decimal import ROUND_HALF_DOWN, ROUND_HALF_UP, Decimal

import pytest

from motor.pension import AVISO_CONCURRENCIA
from motor.servicios import duracion
from tests.contrato import contrato, ejemplo, errores_contra, sin_criterios

METODOS = {"get", "post", "put", "patch", "delete"}


def _operaciones(documento: dict) -> set[tuple[str, str, str]]:
    return {
        (path, metodo, operacion.get("operationId"))
        for path, operaciones in documento["paths"].items()
        for metodo, operacion in operaciones.items()
        if metodo in METODOS
    }


def test_cada_operacion_del_contrato_esta_implementada(app):
    # El OpenAPI que genera FastAPI lista todas las rutas, incluidas las de routers anidados.
    implementadas = _operaciones(app.openapi())

    assert _operaciones(contrato()) - implementadas == set()


def test_cada_calculo_del_contrato_pide_la_sesion():
    """La seguridad vacía es la del servidor de demostración (T-225)."""
    calculos = [
        (ruta, operacion)
        for ruta, metodos in contrato()["paths"].items()
        for operacion in metodos.values()
        if "calculos" in operacion.get("tags", ())
    ]
    assert len(calculos) >= 14
    for ruta, operacion in calculos:
        assert operacion["security"] == [{"sesion": []}, {}], ruta
        assert operacion["responses"]["401"] == {"$ref": "#/components/responses/SinSesion"}, ruta


# --- Montos -----------------------------------------------------------------------------------


def test_montos_de_noviembre_2026_coinciden_con_el_ejemplo(cliente):
    respuesta = cliente.get("/v1/montos/2026-11")

    assert respuesta.status_code == 200
    assert respuesta.json() == ejemplo("montos-2026-11.json")
    assert errores_contra("Montos", respuesta.json()) == []


def test_montos_de_julio_2024_ya_tienen_movilidad(cliente):
    cuerpo = cliente.get("/v1/montos/2024-07").json()

    assert cuerpo["movilidad"] == "4.18"
    assert cuerpo["ipc_referencia"] == "2024-05"
    assert cuerpo["bono_previsional"]["norma"] == "Decreto 552/2024 art. 1"
    assert cuerpo["smvm"]["monto"] == "254231.91"  # Res. CNEPYSMVM 13/2024
    assert cuerpo["normas"]["puam"] == {
        "norma": "Res. ANSES 320/2024",
        "fuente_url": cuerpo["fuente_url"],
        "vigente_desde": "2024-07",
    }
    assert errores_contra("Montos", cuerpo) == []


# --- Montos de cualquier mes desde 1995 (T-94) ------------------------------------------------

EJEMPLOS_MONTOS = ("montos-2026-11.json", "montos-2020-04.json", "montos-2005-09.json")


@pytest.mark.parametrize("nombre", EJEMPLOS_MONTOS)
def test_ejemplos_de_montos_cumplen_el_contrato(nombre):
    montos = ejemplo(nombre)

    assert errores_contra("Montos", montos) == []
    # Una norma por cada monto que viene, y ninguna de más.
    conceptos = {"haber_minimo", "haber_maximo", "pbu", "puam", "base_imponible_minima"}
    conceptos |= {"base_imponible_maxima"}
    assert set(montos["normas"]) == conceptos & set(montos)
    assert all(n["vigente_desde"] <= montos["periodo"] for n in montos["normas"].values())


def test_montos_de_noviembre_2026_citan_la_resolucion_mensual():
    montos = ejemplo("montos-2026-11.json")

    cita = {
        "norma": "Res. ANSES 304/2026",
        "fuente_url": montos["fuente_url"],
        "vigente_desde": "2026-11",
    }
    assert set(map(str, montos["normas"].values())) == {str(cita)}


def test_montos_de_abril_2020_traen_la_puam_como_80_por_ciento_del_minimo():
    montos = ejemplo("montos-2020-04.json")

    # La Res. ANSES 76/2020 rige de marzo a mayo 2020; abril no tiene movilidad mensual.
    assert "movilidad" not in montos and "ipc_referencia" not in montos
    assert montos["normas"]["haber_minimo"]["vigente_desde"] == "2020-03"
    # Ley 27.260 art. 14: 80 % del haber mínimo, redondeado al centavo.
    puam = (Decimal(montos["haber_minimo"]) * Decimal("0.80")).quantize(
        Decimal("0.01"), rounding=ROUND_HALF_UP
    )
    assert montos["puam"] == f"{puam}" == "12713.19"
    assert montos["normas"]["puam"]["norma"] == "Ley 27.260 art. 14: 80 % del haber mínimo"
    assert montos["bono_previsional"]["monto"] == "3000.00"  # Decreto 309/2020


def test_montos_de_septiembre_2005_citan_una_norma_por_monto():
    montos = ejemplo("montos-2005-09.json")
    normas = montos["normas"]

    assert "puam" not in montos  # la PUAM rige desde 2016-07
    assert normas["haber_minimo"]["vigente_desde"] == "2005-07"  # Decreto 748/2005
    assert normas["haber_maximo"]["vigente_desde"] == "1995-04"  # Ley 24.463 art. 9 inc. 3
    assert "LEY_C_024463" in normas["haber_maximo"]["fuente_url"]
    assert normas["pbu"]["vigente_desde"] == "1997-04"  # 2,5 MOPRE de $ 80
    assert Decimal(montos["pbu"]) == Decimal("2.5") * 80
    assert normas["base_imponible_maxima"]["vigente_desde"] == "2000-01"
    assert Decimal(montos["base_imponible_maxima"]) == 60 * 80  # 60 MOPRE
    assert "Decreto 1273/2005" in montos["notas"][0]


def test_montos_de_un_periodo_sin_datos(cliente):
    respuesta = cliente.get("/v1/montos/2030-01")

    assert respuesta.status_code == 404
    assert respuesta.json()["codigo"] == "SIN_DATOS"
    assert errores_contra("Error", respuesta.json()) == []


def test_montos_con_periodo_invalido(cliente):
    respuesta = cliente.get("/v1/montos/2026-13")

    assert respuesta.status_code == 422
    assert respuesta.json()["codigo"] == "SOLICITUD_INVALIDA"


# --- Haber inicial ----------------------------------------------------------------------------


def test_haber_inicial_del_ejemplo_dorado(cliente):
    respuesta = cliente.post("/v1/haber-inicial", json=ejemplo("haber-inicial.solicitud.json"))

    assert respuesta.status_code == 200
    assert respuesta.json() == ejemplo("haber-inicial.resultado.json")
    assert errores_contra("HaberInicialResultado", respuesta.json()) == []


def test_un_servicio_simultaneo_no_suma_anios(cliente):
    """#96, caso de la revisión del PR #93: un segundo empleo en 2020 no agrega años ni haber."""
    solicitud = ejemplo("haber-inicial-rural.solicitud.json")
    for servicio in solicitud["servicios"]:
        servicio.pop("regimen_diferencial", None)
    solicitud["servicios"].append(
        {"desde": "2020-01-01", "hasta": "2020-12-31", "tipo": "dependencia", "con_aportes": True}
    )

    cuerpo = cliente.post("/v1/haber-inicial", json=solicitud).json()

    assert cuerpo["anios_computados"]["total"] == 27
    assert cuerpo["haber_inicial"] == "608182.22"


def test_la_pap_conserva_todos_sus_anios_aunque_el_total_pase_de_35(cliente):
    """#179: 10 años de PC y 30 de PAP; el tope de 35 años es solo de la PC."""
    solicitud = ejemplo("haber-inicial.solicitud.json")
    solicitud["servicios"][1]["desde"] = "1996-11-01"  # 30 años desde el corte

    respuesta = cliente.post("/v1/haber-inicial", json=solicitud)

    assert respuesta.status_code == 200
    cuerpo = respuesta.json()
    assert cuerpo["anios_computados"] == {"pc": 10, "pap": 30, "total": 40}
    assert cuerpo["componentes"]["pap"] == "900000.00"
    assert errores_contra("HaberInicialResultado", cuerpo) == []


def test_haber_inicial_con_historia_laboral_usa_los_coeficientes_oficiales(cliente):
    solicitud = ejemplo("haber-inicial.solicitud.json")
    del solicitud["promedio_actualizado"]
    solicitud["remuneraciones"] = [
        {"periodo": "2026-06", "monto": "1800000.00"},
        {"periodo": "2026-10", "monto": "2000000.00"},
    ]

    respuesta = cliente.post("/v1/haber-inicial", json=solicitud)

    assert respuesta.status_code == 200
    cuerpo = respuesta.json()
    assert errores_contra("HaberInicialResultado", cuerpo) == []
    # Junio se actualiza al índice de noviembre; octubre ya está en el trimestre del cese.
    junio = Decimal("1800000.00") * Decimal("236370.027667255") / Decimal("219071.157285627")
    promedio = ((junio + Decimal("2000000.00")) / 2).quantize(Decimal("0.01"))
    assert cuerpo["promedio_actualizado"] == str(promedio)
    paso = next(p for p in cuerpo["trazabilidad"] if p["paso"].startswith("Promedio"))
    assert "Disposición SSSS 10/2026" in paso["fuente"]


def test_haber_inicial_con_cese_anterior_a_2009_pide_el_modo_simulacion(cliente):
    solicitud = ejemplo("haber-inicial.solicitud.json") | {"fecha_cese": "2008-12-31"}
    del solicitud["promedio_actualizado"]
    solicitud["remuneraciones"] = [{"periodo": "2008-12", "monto": "2000.00"}]

    respuesta = cliente.post("/v1/haber-inicial", json=solicitud)

    assert respuesta.status_code == 404
    assert respuesta.json()["codigo"] == "SIN_DATOS"
    assert "Usá el promedio ya actualizado" in respuesta.json()["mensaje"]


def caso_cese_2015(criterio: str) -> dict:
    solicitud = ejemplo("haber-inicial.solicitud.json") | {
        "periodo_alta": "2015-09",
        "fecha_cese": "2015-08-31",
        "criterio_actualizacion": criterio,
        "afiliado": {"sexo": "varon", "fecha_nacimiento": "1950-03-15"},
    }
    solicitud["servicios"] = [
        {"desde": "1980-01-01", "hasta": "1994-07-14", "tipo": "dependencia", "con_aportes": True},
        {"desde": "1994-07-15", "hasta": "2015-08-31", "tipo": "dependencia", "con_aportes": True},
    ]
    del solicitud["promedio_actualizado"]
    solicitud["remuneraciones"] = [
        {"periodo": f"{anio}-{mes:02d}", "monto": "2000.00"}
        for anio in range(2005, 2016)
        for mes in range(1, 13)
        if "2005-09" <= f"{anio}-{mes:02d}" <= "2015-08"
    ]
    return solicitud


def test_cese_de_2015_criterio_oficial_y_judicial(cliente):
    oficial = cliente.post("/v1/haber-inicial", json=caso_cese_2015("oficial"))
    judicial = cliente.post("/v1/haber-inicial", json=caso_cese_2015("judicial_isbic"))

    assert oficial.status_code == judicial.status_code == 200
    for cuerpo in (oficial.json(), judicial.json()):
        assert errores_contra("HaberInicialResultado", cuerpo) == []
    # El ISBIC actualiza más los sueldos de 2005 a 2009 que el índice oficial.
    assert Decimal(judicial.json()["promedio_actualizado"]) > Decimal(
        oficial.json()["promedio_actualizado"]
    )
    paso = next(p for p in judicial.json()["trazabilidad"] if p["paso"].startswith("Promedio"))
    assert "Ley 26.417 art. 2" in paso["norma"]
    assert "ISBIC" in paso["norma"]


def caso_elliff(criterio: str) -> dict:
    """Cese en junio 2005 (afiliado ficticio): el caso típico de Elliff y Blanco."""
    solicitud = ejemplo("haber-inicial.solicitud.json") | {
        "periodo_alta": "2005-07",
        "fecha_cese": "2005-06-30",
        "criterio_actualizacion": criterio,
        "afiliado": {"sexo": "varon", "fecha_nacimiento": "1940-03-15"},
    }
    solicitud["servicios"] = [
        {"desde": "1970-01-01", "hasta": "1994-07-14", "tipo": "dependencia", "con_aportes": True},
        {"desde": "1994-07-15", "hasta": "2005-06-30", "tipo": "dependencia", "con_aportes": True},
    ]
    del solicitud["promedio_actualizado"]
    solicitud["remuneraciones"] = [
        {"periodo": f"{anio}-{mes:02d}", "monto": "1500.00"}
        for anio in range(1995, 2006)
        for mes in range(1, 13)
        if "1995-07" <= f"{anio}-{mes:02d}" <= "2005-06"
    ]
    return solicitud


def test_caso_elliff_con_criterio_judicial(cliente):
    respuesta = cliente.post("/v1/haber-inicial", json=caso_elliff("judicial_isbic"))

    assert respuesta.status_code == 200
    cuerpo = respuesta.json()
    assert errores_contra("HaberInicialResultado", cuerpo) == []
    assert cuerpo["componentes"]["pbu"] == "200.00"  # 2,5 MOPRE
    assert cuerpo["haber_minimo"] == "350.00"  # Decreto 748/2005
    assert any("liquidaba ANSES" in a for a in cuerpo["advertencias"])
    paso = next(p for p in cuerpo["trazabilidad"] if p["paso"].startswith("Prestación Básica"))
    assert "MOPRE" in paso["norma"]


def test_caso_elliff_con_criterio_oficial_pide_los_coeficientes_de_1995(cliente):
    respuesta = cliente.post("/v1/haber-inicial", json=caso_elliff("oficial"))

    assert respuesta.status_code == 404
    assert "140/95" in respuesta.json()["mensaje"]


def test_haber_inicial_simulado_con_alta_de_2000(cliente):
    solicitud = ejemplo("haber-inicial.solicitud.json") | {
        "periodo_alta": "2000-06",
        "fecha_cese": "2000-05-31",
        "afiliado": {"sexo": "varon", "fecha_nacimiento": "1935-03-15"},
        "promedio_actualizado": "1200.00",
    }
    solicitud["servicios"] = [
        {"desde": "1965-06-01", "hasta": "2000-05-31", "tipo": "dependencia", "con_aportes": True},
    ]

    respuesta = cliente.post("/v1/haber-inicial", json=solicitud)

    assert respuesta.status_code == 200
    cuerpo = respuesta.json()
    assert (cuerpo["componentes"]["pbu"], cuerpo["haber_minimo"]) == ("200.00", "150.00")
    assert cuerpo["haber_maximo"] == "3100.00"  # Ley 24.463 art. 9 inc. 3


def test_haber_inicial_con_cese_de_2018_y_sueldos_de_2008(cliente):
    solicitud = ejemplo("haber-inicial.solicitud.json") | {
        "periodo_alta": "2018-06",
        "fecha_cese": "2018-05-31",
        "afiliado": {"sexo": "varon", "fecha_nacimiento": "1953-03-15"},
    }
    solicitud["servicios"] = [
        {"desde": "1984-07-15", "hasta": "1994-07-14", "tipo": "dependencia", "con_aportes": True},
        {"desde": "1995-06-01", "hasta": "2018-05-31", "tipo": "dependencia", "con_aportes": True},
    ]
    del solicitud["promedio_actualizado"]
    solicitud["remuneraciones"] = [
        {"periodo": f"2008-{mes:02d}", "monto": "9000.00"} for mes in range(6, 13)
    ]

    respuesta = cliente.post("/v1/haber-inicial", json=solicitud)

    assert respuesta.status_code == 200
    cuerpo = respuesta.json()
    assert errores_contra("HaberInicialResultado", cuerpo) == []
    paso = next(p for p in cuerpo["trazabilidad"] if p["paso"].startswith("Promedio"))
    assert "7 meses topeados" in paso["formula"]  # $ 9.000 > $ 7.256 y $ 7.800 (Decreto 279/2008)


def test_haber_inicial_con_cese_de_2020_usa_el_indice_de_la_ley_27426(cliente):
    solicitud = ejemplo("haber-inicial.solicitud.json") | {
        "periodo_alta": "2020-06",
        "fecha_cese": "2020-05-31",
        "afiliado": {"sexo": "varon", "fecha_nacimiento": "1955-03-15"},
    }
    solicitud["servicios"] = [
        {"desde": "1984-07-15", "hasta": "1994-07-14", "tipo": "dependencia", "con_aportes": True},
        {"desde": "1995-06-01", "hasta": "2020-05-31", "tipo": "dependencia", "con_aportes": True},
    ]
    del solicitud["promedio_actualizado"]
    solicitud["remuneraciones"] = [
        {"periodo": f"2019-{mes:02d}", "monto": "60000.00"} for mes in range(6, 13)
    ]

    respuesta = cliente.post("/v1/haber-inicial", json=solicitud)

    assert respuesta.status_code == 200
    cuerpo = respuesta.json()
    assert errores_contra("HaberInicialResultado", cuerpo) == []
    paso = next(p for p in cuerpo["trazabilidad"] if p["paso"].startswith("Promedio"))
    assert "Res. SSS 2-E/2018" in paso["norma"]
    assert "índice de 2020-06" in paso["formula"]


def test_haber_inicial_rechaza_campos_que_no_estan_en_el_contrato(cliente):
    solicitud = ejemplo("haber-inicial.solicitud.json") | {"campo_extra": 1}

    respuesta = cliente.post("/v1/haber-inicial", json=solicitud)

    assert respuesta.status_code == 422
    assert errores_contra("Error", respuesta.json()) == []


@pytest.mark.parametrize("periodo_alta", ["2030-01", "1995-03"])
def test_haber_inicial_sin_montos_del_periodo_de_alta(cliente, periodo_alta):
    solicitud = ejemplo("haber-inicial.solicitud.json") | {"periodo_alta": periodo_alta}

    respuesta = cliente.post("/v1/haber-inicial", json=solicitud)

    assert respuesta.status_code == 404
    assert respuesta.json()["codigo"] == "SIN_DATOS"


def alta_de_agosto_2022(**cambios) -> dict:
    """El caso del ejemplo dorado, con cese el 31/07/2022 (afiliado ficticio nacido en 1957)."""
    solicitud = ejemplo("haber-inicial.solicitud.json") | {
        "periodo_alta": "2022-08",
        "fecha_cese": "2022-07-31",
        "afiliado": {"sexo": "varon", "fecha_nacimiento": "1957-03-15"},
    }
    solicitud["servicios"] = [
        {"desde": "1984-07-15", "hasta": "1994-07-14", "tipo": "dependencia", "con_aportes": True},
        {"desde": "1997-08-01", "hasta": "2022-07-31", "tipo": "dependencia", "con_aportes": True},
    ]
    return solicitud | cambios


def test_haber_inicial_simulado_con_alta_de_2022_usa_los_montos_historicos(cliente):
    respuesta = cliente.post(
        "/v1/haber-inicial", json=alta_de_agosto_2022(promedio_actualizado="300000.00")
    )

    assert respuesta.status_code == 200
    cuerpo = respuesta.json()
    assert errores_contra("HaberInicialResultado", cuerpo) == []
    assert cuerpo["componentes"]["pbu"] == "17165.96"  # Res. ANSES 133/2022, desde junio 2022
    assert cuerpo["haber_minimo"] == "37524.96"
    paso = next(p for p in cuerpo["trazabilidad"] if p["paso"].startswith("Prestación Básica"))
    assert (
        paso["fuente_url"]
        == "https://www.boletinoficial.gob.ar/detalleAviso/primera/263139/20220524"
    )


def test_haber_inicial_con_historia_laboral_y_alta_de_2022(cliente):
    solicitud = alta_de_agosto_2022()
    del solicitud["promedio_actualizado"]
    solicitud["remuneraciones"] = [
        {"periodo": f"2022-0{mes}", "monto": "250000.00"} for mes in range(1, 8)
    ]

    respuesta = cliente.post("/v1/haber-inicial", json=solicitud)

    assert respuesta.status_code == 200
    cuerpo = respuesta.json()
    assert errores_contra("HaberInicialResultado", cuerpo) == []
    paso = next(p for p in cuerpo["trazabilidad"] if p["paso"].startswith("Promedio"))
    assert "índice de 2022-08" in paso["formula"]


def test_haber_inicial_con_servicio_incoherente(cliente):
    solicitud = ejemplo("haber-inicial.solicitud.json")
    solicitud["servicios"] = [{"desde": "2000-01-02", "hasta": "2000-01-01", "tipo": "dependencia"}]

    respuesta = cliente.post("/v1/haber-inicial", json=solicitud)

    assert respuesta.status_code == 422
    assert respuesta.json()["codigo"] == "SOLICITUD_INVALIDA"


# --- Regímenes especiales ---------------------------------------------------------------------


SOLICITUD_DOCENTE = "haber-inicial-docente.solicitud.json"
RESULTADO_DOCENTE = "haber-inicial-docente.resultado.json"


def test_ejemplos_de_regimen_docente_cumplen_el_contrato():
    assert errores_contra("HaberInicialSolicitud", ejemplo(SOLICITUD_DOCENTE)) == []
    assert errores_contra("HaberInicialResultado", ejemplo(RESULTADO_DOCENTE)) == []


def test_ejemplo_de_regimen_docente_es_coherente():
    """H = H_gen + S, con S = máx(0, 0,82 × cargo − H_gen), y el haber general es PBU + PC + PAP."""
    resultado = ejemplo("haber-inicial-docente.resultado.json")
    regimen = resultado["regimen_especial"]
    componentes = sum(Decimal(v) for v in resultado["componentes"].values())
    haber_regimen = (Decimal(regimen["porcentaje"]) / 100 * Decimal(regimen["base"])).quantize(
        Decimal("0.01")
    )
    haber_general = Decimal(regimen["haber_general"])
    suplemento = max(Decimal("0.00"), haber_regimen - haber_general)

    assert regimen["haber_general"] == str(componentes)
    assert regimen["haber_regimen"] == str(haber_regimen)
    assert regimen["suplemento"] == str(suplemento)
    assert resultado["haber_sin_topes"] == str(haber_general + suplemento)
    assert resultado["haber_inicial"] == resultado["haber_sin_topes"]


def test_ejemplo_de_regimen_docente_parte_del_haber_general_real(cliente):
    """El haber general del ejemplo es el que da hoy el backend para la solicitud sin régimen."""
    solicitud = ejemplo("haber-inicial-docente.solicitud.json")
    del solicitud["regimen"], solicitud["regimen_especial"]
    resultado = ejemplo("haber-inicial-docente.resultado.json")

    cuerpo = cliente.post("/v1/haber-inicial", json=solicitud).json()

    assert cuerpo["haber_sin_topes"] == resultado["regimen_especial"]["haber_general"]
    assert cuerpo["componentes"] == resultado["componentes"]
    assert cuerpo["anios_computados"] == resultado["anios_computados"]


def test_regimen_docente_reproduce_el_ejemplo_dorado(cliente):
    respuesta = cliente.post("/v1/haber-inicial", json=ejemplo(SOLICITUD_DOCENTE))

    assert respuesta.status_code == 200
    assert respuesta.json() == ejemplo(RESULTADO_DOCENTE)


def test_regimen_general_explicito_sigue_igual(cliente):
    solicitud = ejemplo("haber-inicial.solicitud.json") | {"regimen": "general"}

    respuesta = cliente.post("/v1/haber-inicial", json=solicitud)

    assert respuesta.status_code == 200
    assert respuesta.json() == ejemplo("haber-inicial.resultado.json")


@pytest.mark.parametrize(
    "cambio",
    [
        {"regimen": "notario"},
        {"regimen": "general"},
        {"regimen_especial": None, "regimen": "docente"},
        {"prestacion": "edad_avanzada"},
        {"regimen": "magistrado"},
        {"regimen_especial": {"remuneracion_cargo": "1600000.00", "anios_servicios_regimen": 27}},
        {"regimen_especial": {"remuneracion_cargo": "1600000.00", "otro": 1}},
        {
            "regimen": "docente_universitario",
            "regimen_especial": {
                "remuneracion_cargo": "1600000.00",
                "anios_servicios_regimen": 27,
                "anios_frente_a_alumnos": 18,
            },
        },
        {
            "regimen": "investigador",
            "regimen_especial": {
                "remuneracion_cargo": "1600000.00",
                "promedio_remuneraciones": "1600000.00",
            },
        },
        {
            "regimen_especial": {
                "remuneracion_cargo": "1600000.00",
                "anios_servicios_regimen": 25,
                "anios_frente_a_alumnos": 26,
            },
        },
    ],
)
def test_regimen_especial_rechaza_solicitudes_incoherentes(cliente, cambio):
    solicitud = ejemplo("haber-inicial-docente.solicitud.json") | cambio
    solicitud = {k: v for k, v in solicitud.items() if v is not None}

    respuesta = cliente.post("/v1/haber-inicial", json=solicitud)

    assert respuesta.status_code == 422
    assert respuesta.json()["codigo"] == "SOLICITUD_INVALIDA"


@pytest.mark.parametrize(
    ("regimen", "especial"),
    [
        ("investigador", {"remuneracion_cargo": "2000000.00"}),
        ("magistrado", {"promedio_remuneraciones": "5000000.00", "anios_servicios_regimen": 15}),
        ("servicio_exterior", {"promedio_remuneraciones": "4000000.00"}),
        (
            "docente_universitario",
            {
                "remuneracion_cargo": "1800000.00",
                "anios_servicios_regimen": 25,
                "anios_frente_a_alumnos": 12,
                "ultimo_cese_en_regimen": True,
            },
        ),
    ],
)
def test_otros_regimenes_cumplen_el_contrato(cliente, regimen, especial):
    solicitud = ejemplo("haber-inicial-docente.solicitud.json") | {
        "regimen": regimen,
        "regimen_especial": especial,
    }

    respuesta = cliente.post("/v1/haber-inicial", json=solicitud)

    assert errores_contra("HaberInicialSolicitud", solicitud) == []
    assert respuesta.status_code == 200
    cuerpo = respuesta.json()
    assert errores_contra("HaberInicialResultado", cuerpo) == []
    assert cuerpo["regimen_especial"]["regimen"] == regimen
    assert cuerpo["regimen_especial"]["porcentaje"] == ("85" if regimen == "investigador" else "82")
    base = especial.get("remuneracion_cargo") or especial["promedio_remuneraciones"]
    assert cuerpo["regimen_especial"]["base"] == base


# --- Regímenes especiales: deducción, límite, cargos, simultaneidad y título (T-50, #88) --------

CENTAVO = Decimal("0.01")
EJEMPLOS_ESPECIALES = (
    "haber-inicial-docente-deduccion",
    "haber-inicial-docente-titulo",
    "haber-inicial-magistrado",
    "haber-inicial-universitaria-simultanea",
)


def _redondear(valor: Decimal) -> Decimal:
    return valor.quantize(CENTAVO, rounding=ROUND_HALF_UP)


def _meses_del_cargo(cargo: dict) -> list[int]:
    desde, hasta = date.fromisoformat(cargo["desde"]), date.fromisoformat(cargo["hasta"])
    return list(range(desde.year * 12 + desde.month - 1, hasta.year * 12 + hasta.month))


@pytest.mark.parametrize("nombre", EJEMPLOS_ESPECIALES)
def test_ejemplos_de_regimenes_especiales_cumplen_el_contrato(nombre):
    assert errores_contra("HaberInicialSolicitud", ejemplo(f"{nombre}.solicitud.json")) == []
    assert errores_contra("HaberInicialResultado", ejemplo(f"{nombre}.resultado.json")) == []


def test_ejemplo_docente_con_deduccion_es_coherente():
    """Suma de cargos al cese, 82 %, y 15 % del excedente sobre el máximo (Res. SSS 6/2009)."""
    solicitud = ejemplo("haber-inicial-docente-deduccion.solicitud.json")
    resultado = ejemplo("haber-inicial-docente-deduccion.resultado.json")
    especial = resultado["regimen_especial"]
    cargos = solicitud["regimen_especial"]["cargos"]
    base = sum(Decimal(c["remuneracion"]) for c in cargos if c["hasta"] == solicitud["fecha_cese"])
    haber_regimen = _redondear(Decimal("0.82") * base)
    total = Decimal(especial["haber_general"]) + Decimal(especial["suplemento"])
    deduccion = _redondear(Decimal("0.15") * (total - Decimal(resultado["haber_maximo"])))

    assert especial["base"] == f"{base:.2f}" == "4000000.00"
    assert especial["haber_regimen"] == f"{haber_regimen}" == "3280000.00"
    assert resultado["haber_sin_topes"] == f"{total}" == especial["haber_regimen"]
    assert especial["deduccion"] == f"{deduccion}" == "43685.13"
    assert especial["escala_deduccion"] == "res_sss_6_2009"
    assert resultado["haber_inicial"] == f"{total - deduccion}" == "3236314.87"
    assert resultado["tope_aplicado"] == "ninguno"
    assert Decimal(resultado["haber_inicial"]) > Decimal(resultado["haber_maximo"])


def test_ejemplo_docente_con_titulo_excluye_la_deduccion():
    solicitud = ejemplo("haber-inicial-docente-titulo.solicitud.json")
    resultado = ejemplo("haber-inicial-docente-titulo.resultado.json")
    sin_titulo = ejemplo("haber-inicial-docente-deduccion.resultado.json")
    titulo = solicitud["regimen_especial"]["titulo_ejecucion"]
    pasos = {p["paso"]: p for p in resultado["trazabilidad"]}

    assert date.fromisoformat(titulo["fecha_firmeza"]) >= date.fromisoformat(
        titulo["fecha_sentencia"]
    )
    assert resultado["regimen_especial"]["titulo_ejecucion"] == titulo["alcance"]
    assert resultado["regimen_especial"]["deduccion"] == "0.00"
    assert resultado["haber_inicial"] == resultado["haber_sin_topes"] == "3280000.00"
    assert resultado["haber_sin_topes"] == sin_titulo["haber_sin_topes"]
    assert pasos["Título de ejecución"]["norma"] == f"{titulo['tribunal']} · {titulo['autos']}"
    assert pasos["Título de ejecución"]["fuente"] == titulo["fuente"]
    assert pasos["Deducción del art. 9 ap. 2 de la Ley 24.463"]["valor"] == "0.00"


def test_ejemplo_magistrado_promedia_120_meses_por_cargo():
    """Cada mes vale el salario de su cargo al cese (Ley 27.546 art. 17 inc. b); límite al 82 %."""
    solicitud = ejemplo("haber-inicial-magistrado.solicitud.json")
    resultado = ejemplo("haber-inicial-magistrado.resultado.json")
    especial = resultado["regimen_especial"]
    cargos = solicitud["regimen_especial"]["cargos"]
    por_mes = {m: Decimal(c["remuneracion"]) for c in cargos for m in _meses_del_cargo(c)}
    ultimos = sorted(por_mes, reverse=True)[:120]
    base = _redondear(sum(por_mes[m] for m in ultimos) / len(ultimos))
    al_cese = sum(
        Decimal(c["remuneracion"]) for c in cargos if c["hasta"] == solicitud["fecha_cese"]
    )
    limite = _redondear(al_cese * Decimal("0.82"))
    haber_regimen = min(_redondear(Decimal("0.82") * base), limite)

    assert len(ultimos) == 120
    assert especial["base"] == f"{base}" == "10200000.00"
    assert especial["limite"] == f"{limite}" == "9020000.00"
    assert especial["haber_regimen"] == f"{haber_regimen}" == "8364000.00"
    assert "deduccion" not in especial
    assert resultado["haber_inicial"] == especial["haber_regimen"]
    assert Decimal(resultado["haber_inicial"]) > Decimal(resultado["haber_maximo"])
    assert [r["cumple"] for r in resultado["requisitos"]] == [True] * 4


def test_ejemplo_universitaria_simultanea_suma_el_adicional():
    """mín(años × 2,7333 % × 82 %; 82 %) del mejor cargo, sumado al haber general (Ley 26.508 art. 1
    inc. b, Res. SSS 33/2009)."""
    solicitud = ejemplo("haber-inicial-universitaria-simultanea.solicitud.json")
    resultado = ejemplo("haber-inicial-universitaria-simultanea.resultado.json")
    especial = resultado["regimen_especial"]
    entrada = solicitud["regimen_especial"]["simultaneidad"]
    (periodo,) = entrada["periodos"]
    anios = duracion(
        date.fromisoformat(periodo["desde"]), date.fromisoformat(periodo["hasta"])
    ).anios
    porcentaje = min(Decimal("2.7333") * 82 / 100 * anios, Decimal(82)).normalize()
    adicional = _redondear(porcentaje / 100 * Decimal(entrada["mejor_cargo"]["remuneracion"]))
    componentes = sum(Decimal(v) for v in resultado["componentes"].values())

    assert especial["metodo"] == "simultaneidad"
    assert especial["simultaneidad"] == {
        "anios": anios,
        "porcentaje": f"{porcentaje}",
        "remuneracion_mejor_cargo": entrada["mejor_cargo"]["remuneracion"],
        "adicional": f"{adicional}",
    }
    assert (anios, f"{adicional}") == (27, "423606.83")
    assert especial["suplemento"] == especial["haber_regimen"] == f"{adicional}"
    assert especial["haber_general"] == f"{componentes}"
    assert resultado["haber_inicial"] == f"{componentes + adicional}" == "1436789.05"
    assert especial["deduccion"] == "0.00"
    # Revisión de antigravity en #170: el adicional va con la jubilación ordinaria del régimen
    # general.
    assert [r["requisito"] for r in resultado["requisitos"]] == [
        "Edad",
        "Servicios con aportes",
        "Servicios docentes universitarios",
        "Servicios frente a alumnos",
        "Dedicación simultánea de hasta 20 horas",
        "Mejor cargo con 60 meses continuos",
    ]
    # Issue #88: se aplica la lectura de la Ley 26.508 (2,7333 % del 82 %) y no queda otra en juego.
    assert not any("lectura literal" in a for a in resultado["advertencias"])


@pytest.mark.parametrize("nombre", EJEMPLOS_ESPECIALES)
def test_regimenes_especiales_reproducen_el_ejemplo_dorado(cliente, nombre):
    respuesta = cliente.post("/v1/haber-inicial", json=ejemplo(f"{nombre}.solicitud.json"))

    assert respuesta.status_code == 200
    assert respuesta.json() == ejemplo(f"{nombre}.resultado.json")


def test_magistrado_con_promedio_y_remuneracion_del_cargo_aplica_el_limite(cliente):
    solicitud = ejemplo(SOLICITUD_DOCENTE) | {
        "regimen": "magistrado",
        "regimen_especial": {
            "promedio_remuneraciones": "1600000.00",
            "remuneracion_cargo": "1500000.00",
            "anios_servicios_regimen": 15,
            "ultimo_cese_en_regimen": True,
        },
    }

    respuesta = cliente.post("/v1/haber-inicial", json=solicitud)

    assert errores_contra("HaberInicialSolicitud", solicitud) == []
    assert respuesta.status_code == 200
    cuerpo = respuesta.json()
    assert errores_contra("HaberInicialResultado", cuerpo) == []
    especial = cuerpo["regimen_especial"]
    assert (especial["base"], especial["limite"]) == ("1600000.00", "1230000.00")
    assert especial["haber_regimen"] == cuerpo["haber_inicial"] == "1230000.00"
    assert "deduccion" not in especial


def test_investigador_con_los_datos_de_sus_requisitos(cliente):
    solicitud = ejemplo(SOLICITUD_DOCENTE) | {
        "regimen": "investigador",
        "regimen_especial": {
            "remuneracion_cargo": "2000000.00",
            "anios_servicios_regimen": 19,
            "anios_continuos_regimen": 16,
            "ultimos_cinco_anios_en_el_pais": True,
            "ultimo_cese_en_regimen": True,
        },
    }

    respuesta = cliente.post("/v1/haber-inicial", json=solicitud)

    assert errores_contra("HaberInicialSolicitud", solicitud) == []
    assert respuesta.status_code == 200
    cuerpo = respuesta.json()
    assert errores_contra("HaberInicialResultado", cuerpo) == []
    assert [r["requisito"] for r in cuerpo["requisitos"]] == [
        "Edad",
        "Servicios con aportes",
        "Servicios en investigación",
        "Últimos 5 años en el país",
        "Cese en la investigación",
    ]
    assert cuerpo["regimen_especial"]["escala_deduccion"] == "res_sss_6_2009"


def _con(**cambios):
    """Cambia campos de un objeto anidado del régimen especial del ejemplo."""
    return lambda previo: previo | cambios


@pytest.mark.parametrize(
    ("nombre", "cambios"),
    [
        ("haber-inicial-magistrado", {"promedio_remuneraciones": "10200000.00"}),
        ("haber-inicial-docente-deduccion", {"remuneracion_cargo": "4000000.00"}),
        ("haber-inicial-docente-deduccion", {"promedio_remuneraciones": "4000000.00"}),
        ("haber-inicial-docente-deduccion", {"cargos": []}),
        ("haber-inicial-docente-deduccion", {"anios_continuos_regimen": 10}),
        ("haber-inicial-magistrado", {"ultimos_cinco_anios_en_el_pais": True}),
        ("haber-inicial-magistrado", {"anios_continuos_regimen": 13}),
        ("haber-inicial-docente-titulo", {"titulo_ejecucion": _con(alcance=[])}),
        (
            "haber-inicial-docente-titulo",
            {"titulo_ejecucion": _con(fecha_firmeza="2026-05-14")},
        ),
        ("haber-inicial-docente-titulo", {"titulo_ejecucion": _con(alcance=["otro"])}),
        (
            "haber-inicial-universitaria-simultanea",
            {"simultaneidad": _con(horas_semanales=0)},
        ),
        ("haber-inicial-universitaria-simultanea", {"simultaneidad": _con(periodos=[])}),
        ("haber-inicial-universitaria-simultanea", {"remuneracion_cargo": "700000.00"}),
    ],
)
def test_regimen_especial_con_campos_nuevos_incoherentes_es_422(cliente, nombre, cambios):
    solicitud = ejemplo(f"{nombre}.solicitud.json")
    especial = solicitud["regimen_especial"]
    for campo, valor in cambios.items():
        especial[campo] = valor(especial[campo]) if callable(valor) else valor

    respuesta = cliente.post("/v1/haber-inicial", json=solicitud)

    assert respuesta.status_code == 422
    assert respuesta.json()["codigo"] == "SOLICITUD_INVALIDA"


@pytest.mark.parametrize("regimen", ["magistrado", "servicio_exterior"])
@pytest.mark.parametrize("remuneracion", ["0.00", "-1.00"])
def test_limite_con_remuneracion_del_cargo_que_no_supera_cero_es_422(
    cliente, regimen, remuneracion
):
    solicitud = ejemplo(SOLICITUD_DOCENTE) | {
        "regimen": regimen,
        "regimen_especial": {
            "promedio_remuneraciones": "1600000.00",
            "remuneracion_cargo": remuneracion,
        },
    }

    respuesta = cliente.post("/v1/haber-inicial", json=solicitud)

    assert respuesta.status_code == 422
    assert "cargo al cese tiene que ser mayor que cero" in respuesta.text


def test_titulo_sin_deduccion_en_magistrado_es_422(cliente):
    solicitud = ejemplo("haber-inicial-magistrado.solicitud.json")
    titulo = ejemplo("haber-inicial-docente-titulo.solicitud.json")["regimen_especial"]
    solicitud["regimen_especial"]["titulo_ejecucion"] = titulo["titulo_ejecucion"]

    respuesta = cliente.post("/v1/haber-inicial", json=solicitud)

    assert respuesta.status_code == 422
    assert "no tiene la deducción" in respuesta.text


# --- Regímenes diferenciales ------------------------------------------------------------------


SOLICITUD_RURAL = "haber-inicial-rural.solicitud.json"
RESULTADO_RURAL = "haber-inicial-rural.resultado.json"


def test_ejemplos_de_regimen_rural_cumplen_el_contrato():
    assert errores_contra("HaberInicialSolicitud", ejemplo(SOLICITUD_RURAL)) == []
    assert errores_contra("HaberInicialResultado", ejemplo(RESULTADO_RURAL)) == []


def test_ejemplo_rural_es_coherente():
    """Prorrateo del informe: cada año rural vale 30 / 25 = 1,2 años comunes; la edad baja igual."""
    solicitud, resultado = ejemplo(SOLICITUD_RURAL), ejemplo(RESULTADO_RURAL)
    diferencial = resultado["regimen_diferencial"]
    meses = {"comun": 0, "rural": 0}
    for s in solicitud["servicios"]:
        d = duracion(date.fromisoformat(s["desde"]), date.fromisoformat(s["hasta"]))
        meses[s.get("regimen_diferencial", "comun")] += d.anios * 12 + d.meses
    n_gen, n_dif = diferencial["anios_generales"], diferencial["anios_regimen"]
    e_gen, e_dif = diferencial["edad_general"], diferencial["edad_regimen"]
    anios_en_regimen = Decimal(meses["rural"]) / 12

    equivalentes = (meses["comun"] + Decimal(meses["rural"]) * n_gen / n_dif) / 12
    edad = e_gen - (e_gen - e_dif) * min(Decimal(1), anios_en_regimen / n_dif)

    assert (diferencial["meses_comunes"], diferencial["meses_en_regimen"]) == (144, 180)
    assert (e_gen, n_gen, e_dif, n_dif) == (65, 30, 57, 25)  # varón; Ley 26.727 art. 78
    assert diferencial["anios_equivalentes"] == f"{equivalentes:.2f}" == "30.00"
    assert diferencial["edad_exigida"] == f"{edad:.2f}" == "60.20"
    assert [r["cumple"] for r in resultado["requisitos"]] == [True, True]


def test_ejemplo_rural_parte_del_haber_general_real(cliente):
    """El haber sigue las reglas generales: es el que da hoy el backend sin marcar los servicios."""
    solicitud = ejemplo(SOLICITUD_RURAL)
    for servicio in solicitud["servicios"]:
        servicio.pop("regimen_diferencial", None)
    resultado = ejemplo(RESULTADO_RURAL)

    cuerpo = cliente.post("/v1/haber-inicial", json=solicitud).json()

    for campo in ("haber_inicial", "haber_sin_topes", "componentes", "anios_computados"):
        assert cuerpo[campo] == resultado[campo]


def test_regimen_rural_reproduce_el_ejemplo_dorado(cliente):
    respuesta = cliente.post("/v1/haber-inicial", json=ejemplo(SOLICITUD_RURAL))

    assert respuesta.status_code == 200
    assert respuesta.json() == ejemplo(RESULTADO_RURAL)


def _con_servicios(*regimenes, servicios_extra: dict | None = None, **cambios) -> dict:
    """El ejemplo rural con el régimen de cada servicio; `servicios_extra` va en los marcados."""
    solicitud = ejemplo(SOLICITUD_RURAL) | cambios
    for servicio, regimen in zip(solicitud["servicios"], regimenes, strict=True):
        servicio.pop("regimen_diferencial", None)
        if regimen:
            servicio["regimen_diferencial"] = regimen
            servicio |= servicios_extra or {}
    return solicitud


@pytest.mark.parametrize(
    "solicitud",
    [
        _con_servicios("ceguera", "rural", actividad_diferencial="ley_20888"),
        _con_servicios(None, "rural", requisitos_diferenciales={"edad": 55, "anios_servicios": 25}),
        _con_servicios(None, "tareas_penosas"),
        _con_servicios(None, None, requisitos_diferenciales={"edad": 55, "anios_servicios": 25}),
        _con_servicios(
            None, "ceguera", requisitos_diferenciales={"edad": 66, "anios_servicios": 20}
        ),
        _con_servicios(
            None, "ceguera", requisitos_diferenciales={"edad": 45, "anios_servicios": 31}
        ),
        _con_servicios(None, "ceguera", requisitos_diferenciales={"edad": 45}),
        _con_servicios(None, "minero"),
        # Revisión de antigravity en #169: moratoria marcada rural y servicios de otra modalidad.
        _con_servicios(None, "rural", servicios_extra={"moratoria": True}),
        _con_servicios(
            None,
            "rural",
            servicios_extra={"moratoria": True, "regimen_moratoria": "ley_27705"},
        ),
        _con_servicios(None, "rural", servicios_extra={"tipo": "autonomo"}),
        _con_servicios(
            "discapacidad",
            "discapacidad",
            actividad_diferencial="ley_20475_dependencia",
            servicios_extra={"tipo": "autonomo"},
        ),
        _con_servicios(None, "rural", fecha_solicitud="1960-01-01"),
    ],
)
def test_regimen_diferencial_rechaza_solicitudes_incoherentes(cliente, solicitud):
    respuesta = cliente.post("/v1/haber-inicial", json=solicitud)

    assert respuesta.status_code == 422
    assert respuesta.json()["codigo"] == "SOLICITUD_INVALIDA"


@pytest.mark.parametrize(
    "solicitud",
    [
        _con_servicios("construccion", "construccion"),
        _con_servicios(None, "rural"),
        _con_servicios(
            None, "tareas_penosas", requisitos_diferenciales={"edad": 55, "anios_servicios": 25}
        ),
        _con_servicios(
            "discapacidad", None, requisitos_diferenciales={"edad": 45, "anios_servicios": 20}
        ),
    ],
)
def test_otros_diferenciales_cumplen_el_contrato(cliente, solicitud):
    respuesta = cliente.post("/v1/haber-inicial", json=solicitud)

    assert errores_contra("HaberInicialSolicitud", solicitud) == []
    assert respuesta.status_code == 200
    assert errores_contra("HaberInicialResultado", respuesta.json()) == []
    regimen = next(
        s["regimen_diferencial"] for s in solicitud["servicios"] if s.get("regimen_diferencial")
    )
    assert respuesta.json()["regimen_diferencial"]["regimen"] == regimen


# --- Catálogo de regímenes diferenciales (#94) ------------------------------------------------

SOLICITUD_CONSTRUCCION = "haber-inicial-construccion.solicitud.json"
RESULTADO_CONSTRUCCION = "haber-inicial-construccion.resultado.json"
SOLICITUD_TAREAS_PENOSAS = "haber-inicial-tareas-penosas.solicitud.json"
RESULTADO_TAREAS_PENOSAS = "haber-inicial-tareas-penosas.resultado.json"
CATALOGO_DIFERENCIALES = "regimenes-diferenciales.json"
DORADOS_DEL_CATALOGO = [
    "haber-inicial-construccion",
    "haber-inicial-tareas-penosas",
    "haber-inicial-petrolero",
    "haber-inicial-camionero-autonomo",
    "haber-inicial-insalubre",
    "haber-inicial-equivalencia-diferencial",
]


@pytest.mark.parametrize("nombre", DORADOS_DEL_CATALOGO)
def test_ejemplos_de_diferenciales_del_catalogo_cumplen_el_contrato(nombre):
    assert errores_contra("HaberInicialSolicitud", ejemplo(f"{nombre}.solicitud.json")) == []
    assert errores_contra("HaberInicialResultado", ejemplo(f"{nombre}.resultado.json")) == []


def _meses_por_clase(solicitud: dict, desde_ventana: date) -> tuple[dict[str, int], int]:
    """Meses de cada clase de servicio y meses diferenciales desde el inicio de la ventana."""
    meses: dict[str, int] = {}
    en_ventana = 0
    for s in solicitud["servicios"]:
        desde, hasta = date.fromisoformat(s["desde"]), date.fromisoformat(s["hasta"])
        clase = s.get("regimen_diferencial", "comun")
        d = duracion(desde, hasta)
        meses[clase] = meses.get(clase, 0) + d.anios * 12 + d.meses
        if clase != "comun" and hasta >= desde_ventana:
            d = duracion(max(desde, desde_ventana), hasta)
            en_ventana += d.anios * 12 + d.meses
    return meses, en_ventana


def test_ejemplo_de_construccion_es_coherente():
    """Ley 26.494 art. 1: 144 de los 180 meses calendario previos al cese. Sin ellos, la regla
    subsidiaria de la Res. SSS 18/2009 (ap. 4, Res. SSS 37/2009): prorrateo con 55 años y 25."""
    solicitud, resultado = ejemplo(SOLICITUD_CONSTRUCCION), ejemplo(RESULTADO_CONSTRUCCION)
    diferencial = resultado["regimen_diferencial"]
    cese = date.fromisoformat(solicitud["fecha_cese"])
    desde_ventana = date(cese.year - 15, cese.month, cese.day) + timedelta(days=1)
    meses, en_ventana = _meses_por_clase(solicitud, desde_ventana)
    construccion = Decimal(meses["construccion"])
    equivalentes = (meses["comun"] + construccion * 30 / 25) / 12
    edad = 65 - (65 - 55) * min(Decimal(1), construccion / 12 / 25)

    assert desde_ventana == date(2011, 11, 1)
    assert (diferencial["meses_ventana"], diferencial["meses_en_ventana"]) == (180, en_ventana)
    assert diferencial["fin_ventana"] == solicitud["fecha_cese"]  # sin fecha_solicitud
    assert en_ventana == 108 < 144
    assert diferencial["metodo"] == "prorrateo_subsidiario"
    assert (diferencial["meses_comunes"], diferencial["meses_en_regimen"]) == (216, 144)
    assert diferencial["anios_equivalentes"] == f"{equivalentes:.2f}" == "32.40"
    assert diferencial["edad_exigida"] == f"{edad:.2f}" == "60.20"
    assert [r["cumple"] for r in resultado["requisitos"]] == [True, True]
    pasos = {p["paso"]: p for p in resultado["trazabilidad"]}
    assert pasos["Servicios en la construcción"]["valor"] == "108 de 180 meses"
    assert pasos["Edad exigida (prorrateo)"]["norma"].endswith("sustituido por la Res. SSS 37/2009")
    # El haber sigue las reglas generales: 30 años de PAP al 1,5 % de $ 1.000.000.
    assert resultado["componentes"]["pap"] == "450000.00"
    assert resultado["haber_inicial"] == "653182.22"


def test_ejemplo_de_tareas_penosas_es_coherente():
    """Decreto 4257/68 art. 2 inc. b): 50 años y 25 de servicios, con prorrateo (art. 7). Sin el
    prorrateo, el régimen general: 2 años de edad excedente por 1 de servicios (art. 19)."""
    solicitud, resultado = ejemplo(SOLICITUD_TAREAS_PENOSAS), ejemplo(RESULTADO_TAREAS_PENOSAS)
    diferencial = resultado["regimen_diferencial"]
    cese = date.fromisoformat(solicitud["fecha_cese"])
    nacimiento = date.fromisoformat(solicitud["afiliado"]["fecha_nacimiento"])
    meses, _ = _meses_por_clase(solicitud, cese)
    equivalentes = (meses["comun"] + Decimal(meses["tareas_penosas"]) * 30 / 25) / 12
    anios = (meses["comun"] + meses["tareas_penosas"]) // 12
    edad = (
        cese.year - nacimiento.year - ((cese.month, cese.day) < (nacimiento.month, nacimiento.day))
    )
    compensacion = min((edad - 65) // 2, 30 - anios)

    assert diferencial["actividad"] == solicitud["actividad_diferencial"] == "decreto_4257_art2_b"
    assert (diferencial["edad_regimen"], diferencial["anios_regimen"]) == (50, 25)
    assert diferencial["anios_equivalentes"] == f"{equivalentes:.2f}" == "29.40"
    assert diferencial["requisitos_aplicados"] == "regimen_general"
    assert (edad, anios, compensacion) == (71, 27, 3)
    assert [(r["requisito"], r["cumple"], r["detalle"]) for r in resultado["requisitos"]] == [
        ("Edad", True, f"{edad} años al cese; se exigen 65 (varón)."),
        (
            "Servicios con aportes",
            True,
            f"{anios} años + {compensacion} por exceso de edad; se exigen 30.",
        ),
    ]
    pasos = {p["paso"]: p for p in resultado["trazabilidad"]}
    assert pasos["Requisitos del régimen general"]["norma"] == "Ley 24.241 art. 19"
    assert resultado["haber_inicial"] == "608182.22"


def test_catalogo_de_diferenciales_es_coherente():
    catalogo = ejemplo(CATALOGO_DIFERENCIALES)
    actividades = {a["codigo"]: a for a in catalogo["actividades"]}
    limites = {
        codigo: (a["edad_varon"], a["edad_mujer"], a["anios_servicios"])
        for codigo, a in actividades.items()
    }

    assert errores_contra("CatalogoRegimenesDiferenciales", catalogo) == []
    assert list(actividades) == contrato()["components"]["schemas"]["ActividadDiferencial"]["enum"]
    for actividad in catalogo["actividades"]:
        assert actividad["fuente_url"].startswith("https://www.argentina.gob.ar/normativa/")
        assert "Ley 24.241 art. 19" in actividad["reglas"][-1]["norma"]
        assert any(r["norma"].startswith("Ley 27.705 arts. 7 y 17") for r in actividad["reglas"])
    modalidades = {codigo: a["modalidad"] for codigo, a in actividades.items()}
    assert modalidades.pop("ley_20475_autonomo") == "autonomo"
    assert modalidades.pop("ley_20740_autonomo") == "autonomo"  # Ley 20.740 art. 2
    assert modalidades.pop("ley_20888") == "cualquiera"  # trámite de ANSES
    assert set(modalidades.values()) == {"dependencia"}
    assert "art. 82" in actividades["ley_26727"]["reglas"][-1]["norma"]
    assert limites["ley_26494"] == (55, 55, 25)  # Ley 26.494 art. 1: 300 meses
    assert limites["ley_26727"] == (57, 57, 25)  # Ley 26.727 art. 78
    assert {limites[f"decreto_4257_art1_{i}"] for i in "abcdef"} == {(55, 52, 30)}
    assert {limites[f"decreto_4257_art2_{i}"] for i in "ab"} == {(50, 50, 25)}
    assert limites["decreto_4257_art3"] == (50, 50, 30)  # aeronavegantes
    assert limites["decreto_4257_art4"] == (55, 55, 30)  # Antártida
    assert {c for c, a in actividades.items() if "bonificacion_horas_vuelo" in a} == {
        "decreto_4257_art3"
    }
    assert [
        c["horas_por_anio"] for c in actividades["decreto_4257_art3"]["bonificacion_horas_vuelo"]
    ] == [400, 600, 620, 775, 1000]
    assert limites["ley_20475_dependencia"] == (45, 45, 20)  # Ley 20.475 art. 2
    assert limites["ley_20475_autonomo"] == (50, 50, 20)
    assert limites["ley_20888"] == (45, 45, 20)  # Ley 20.888 art. 1
    assert limites["decreto_2136_74"] == (50, 50, 25)  # petroleros
    assert limites["ley_20740_autonomo"] == (60, 60, 30)
    assert actividades["decreto_3555_72"]["anios_servicios_mujer"] == 27
    assert actividades["decreto_4645_72"]["sexos"] == ["mujer"]
    for codigo, actividad in actividades.items():
        assert ("anios_servicios_mujer" in actividad) == (
            codigo in ("decreto_3555_72", "decreto_8746_72", "decreto_2371_73")
        )
        assert ("sexos" in actividad) == (codigo == "decreto_4645_72")
    sin_contribucion = {c for c, a in actividades.items() if "contribucion_adicional" not in a}
    assert sin_contribucion == {
        "decreto_6730_68",  # la norma no la prevé
        "decreto_14_87",  # no verificada
        "ley_20475_dependencia",
        "ley_20475_autonomo",
        "ley_20888",
    }
    normas = [r["norma"] for r in actividades["ley_26494"]["reglas"]]
    assert "Ley 26.494 art. 3" in normas
    assert "Res. SSS 18/2009 anexo ap. 4, sustituido por la Res. SSS 37/2009" in normas


def test_fecha_solicitud_y_compensacion_rural_cumplen_el_contrato():
    """Segunda revisión de antigravity (#168): la ventana puede terminar en la solicitud y el
    prorrateo rural informa los años que compensa el exceso de edad."""
    solicitud = ejemplo(SOLICITUD_CONSTRUCCION) | {"fecha_solicitud": "2021-10-31"}
    resultado = ejemplo(RESULTADO_RURAL)
    resultado["regimen_diferencial"] |= {"anios_equivalentes": "29.00", "anios_compensados": 1}
    negativo = ejemplo(RESULTADO_RURAL)
    negativo["regimen_diferencial"]["anios_compensados"] = -1

    assert errores_contra("HaberInicialSolicitud", solicitud) == []
    assert errores_contra("HaberInicialSolicitud", solicitud | {"fecha_solicitud": "2021-10"})
    assert errores_contra("HaberInicialResultado", resultado) == []
    assert errores_contra("HaberInicialResultado", negativo)


def test_catalogo_de_diferenciales_reproduce_el_ejemplo(cliente):
    respuesta = cliente.get("/v1/regimenes-diferenciales")

    assert respuesta.status_code == 200
    assert respuesta.json() == ejemplo(CATALOGO_DIFERENCIALES)


@pytest.mark.parametrize("nombre", DORADOS_DEL_CATALOGO)
def test_diferenciales_del_catalogo_reproducen_el_ejemplo_dorado(cliente, nombre):
    respuesta = cliente.post("/v1/haber-inicial", json=ejemplo(f"{nombre}.solicitud.json"))

    assert respuesta.status_code == 200
    assert respuesta.json() == ejemplo(f"{nombre}.resultado.json")


def test_la_api_compensa_los_anios_rurales_y_usa_la_ventana_de_la_solicitud(cliente):
    rural = _con_servicios(None, "rural")
    rural["servicios"][0]["desde"] = "2000-11-01"  # 11 años comunes: 29 equivalentes
    rural["afiliado"]["fecha_nacimiento"] = "1963-04-15"
    construccion = ejemplo(SOLICITUD_CONSTRUCCION) | {"fecha_solicitud": "2021-10-31"}

    con_compensacion = cliente.post("/v1/haber-inicial", json=rural).json()
    con_solicitud = cliente.post("/v1/haber-inicial", json=construccion).json()

    assert con_compensacion["regimen_diferencial"]["anios_compensados"] == 1
    assert [r["cumple"] for r in con_compensacion["requisitos"]] == [True, True]
    assert errores_contra("HaberInicialResultado", con_compensacion) == []
    assert con_solicitud["regimen_diferencial"]["fin_ventana"] == "2021-10-31"
    assert con_solicitud["regimen_diferencial"]["metodo"] == "requisitos_propios"
    assert errores_contra("HaberInicialResultado", con_solicitud) == []


@pytest.mark.parametrize(
    "solicitud",
    [
        _con_servicios(None, "tareas_penosas", actividad_diferencial="decreto_4257_art1_c"),
        _con_servicios(
            "discapacidad", "discapacidad", actividad_diferencial="ley_20475_dependencia"
        ),
        _con_servicios(None, "ceguera", actividad_diferencial="ley_20888"),
        _con_servicios("construccion", "construccion", actividad_diferencial="ley_26494"),
    ],
)
def test_actividades_del_catalogo_cumplen_el_contrato(cliente, solicitud):
    respuesta = cliente.post("/v1/haber-inicial", json=solicitud)

    assert errores_contra("HaberInicialSolicitud", solicitud) == []
    assert respuesta.status_code == 200
    diferencial = respuesta.json()["regimen_diferencial"]
    assert diferencial["actividad"] == solicitud["actividad_diferencial"]
    assert errores_contra("HaberInicialResultado", respuesta.json()) == []


@pytest.mark.parametrize(
    ("solicitud", "mensaje"),
    [
        (_con_servicios(None, None, actividad_diferencial="ley_20888"), "solo va con servicios"),
        (
            _con_servicios(None, "rural", actividad_diferencial="ley_20888"),
            "es del régimen de ceguera",
        ),
        (
            _con_servicios(
                None,
                "ceguera",
                actividad_diferencial="ley_20888",
                requisitos_diferenciales={"edad": 45, "anios_servicios": 20},
            ),
            "salen de su norma",
        ),
        (_con_servicios(None, "tareas_penosas"), "exige elegir la actividad"),
    ],
)
def test_actividad_diferencial_incoherente_es_422(cliente, solicitud, mensaje):
    respuesta = cliente.post("/v1/haber-inicial", json=solicitud)

    assert respuesta.status_code == 422
    assert mensaje in respuesta.json()["mensaje"]


def test_actividad_que_no_esta_en_el_catalogo_es_422(cliente):
    solicitud = _con_servicios(None, "tareas_penosas", actividad_diferencial="decreto_4257_art8")

    assert cliente.post("/v1/haber-inicial", json=solicitud).status_code == 422


# --- Retiro por invalidez ---------------------------------------------------------------------


def test_ejemplo_de_retiro_por_invalidez_es_coherente():
    """El ejemplo cumple el esquema y su haber es el 70 % del IB, redondeado al centavo."""
    solicitud = ejemplo("retiro-invalidez.solicitud.json")
    resultado = ejemplo("retiro-invalidez.resultado.json")

    assert errores_contra("RetiroInvalidezSolicitud", solicitud) == []
    assert errores_contra("RetiroInvalidezResultado", resultado) == []
    assert len(solicitud["remuneraciones"]) == resultado["meses_computados"] == 60
    haber = (Decimal(resultado["ingreso_base"]) * Decimal("0.70")).quantize(Decimal("0.01"))
    assert resultado["haber_sin_topes"] == resultado["haber_inicial"] == str(haber)


def test_retiro_por_invalidez_del_ejemplo_dorado(cliente):
    solicitud = ejemplo("retiro-invalidez.solicitud.json")

    respuesta = cliente.post("/v1/retiro-invalidez", json=solicitud)

    assert respuesta.status_code == 200
    assert respuesta.json() == ejemplo("retiro-invalidez.resultado.json")


def test_retiro_por_invalidez_en_modo_simulacion(cliente):
    solicitud = ejemplo("retiro-invalidez.solicitud.json") | {
        "condicion_aportante": "irregular_con_derecho",
        "ingreso_base": "1000000.00",
    }
    del solicitud["remuneraciones"]

    respuesta = cliente.post("/v1/retiro-invalidez", json=solicitud)

    assert respuesta.status_code == 200
    cuerpo = respuesta.json()
    assert errores_contra("RetiroInvalidezResultado", cuerpo) == []
    assert (cuerpo["porcentaje_aplicado"], cuerpo["haber_inicial"]) == ("50", "500000.00")
    assert "meses_computados" not in cuerpo


def test_retiro_por_invalidez_con_criterio_judicial_y_sueldos_posteriores_a_2009(cliente):
    """Con todos los meses después de 02/2009, el ISBIC no interviene y el IB es el mismo."""
    solicitud = ejemplo("retiro-invalidez.solicitud.json") | {
        "criterio_actualizacion": "judicial_isbic"
    }

    cuerpo = cliente.post("/v1/retiro-invalidez", json=solicitud).json()

    assert cuerpo["ingreso_base"] == ejemplo("retiro-invalidez.resultado.json")["ingreso_base"]
    assert "ISBIC" in cuerpo["trazabilidad"][0]["norma"]


def test_retiro_por_invalidez_sin_remuneraciones_en_los_60_meses(cliente):
    solicitud = ejemplo("retiro-invalidez.solicitud.json") | {
        "remuneraciones": [{"periodo": "2015-01", "monto": "1000.00"}]
    }

    respuesta = cliente.post("/v1/retiro-invalidez", json=solicitud)

    assert respuesta.status_code == 422
    assert "2021-10 y 2026-09" in respuesta.json()["mensaje"]


def test_retiro_por_invalidez_con_invalidez_posterior_al_indice_cargado(cliente):
    solicitud = ejemplo("retiro-invalidez.solicitud.json") | {"fecha_invalidez": "2027-06-30"}

    respuesta = cliente.post("/v1/retiro-invalidez", json=solicitud)

    assert respuesta.status_code == 404
    assert respuesta.json()["codigo"] == "SIN_DATOS"


@pytest.mark.parametrize(
    "cambio",
    [
        {"remuneraciones": []},
        {"porcentaje_incapacidad": "120"},
        {"condicion_aportante": "irregular"},
        {"prestacion": "retiro_invalidez"},
    ],
)
def test_retiro_por_invalidez_rechaza_solicitudes_invalidas(cliente, cambio):
    solicitud = ejemplo("retiro-invalidez.solicitud.json") | cambio

    respuesta = cliente.post("/v1/retiro-invalidez", json=solicitud)

    assert respuesta.status_code == 422
    assert respuesta.json()["codigo"] == "SOLICITUD_INVALIDA"


def test_retiro_por_invalidez_sin_fecha_de_invalidez(cliente):
    solicitud = ejemplo("retiro-invalidez.solicitud.json")
    del solicitud["fecha_invalidez"]

    respuesta = cliente.post("/v1/retiro-invalidez", json=solicitud)

    assert respuesta.status_code == 422
    assert any(d["campo"] == "fecha_invalidez" for d in respuesta.json()["detalles"])


def test_ejemplo_de_retiro_con_otra_prestacion_es_coherente():
    """Concurrencia (T-44): el bono suma la otra prestación y queda en cero."""
    solicitud = ejemplo("retiro-invalidez-bono.solicitud.json")
    resultado = ejemplo("retiro-invalidez-bono.resultado.json")

    assert errores_contra("RetiroInvalidezSolicitud", solicitud) == []
    assert errores_contra("RetiroInvalidezResultado", resultado) == []
    bono, suplemento = resultado["bono_previsional"], resultado["suplemento_smvm"]
    h = (
        Decimal(resultado["haber_inicial"])
        + Decimal(suplemento["monto"])
        + Decimal(solicitud["otras_prestaciones"])
    )
    assert bono["haber_considerado"] == str(h) == "761414.50"
    minimo, maximo = Decimal(resultado["haber_minimo"]), Decimal(bono["maximo"])
    assert bono["monto"] == str(
        max(Decimal(0), min(maximo, minimo + maximo - h)).quantize(Decimal("0.01"))
    )
    assert resultado["total_mensual"] == resultado["haber_inicial"]


def test_retiro_con_otra_prestacion_reproduce_el_ejemplo(cliente):
    respuesta = cliente.post(
        "/v1/retiro-invalidez", json=ejemplo("retiro-invalidez-bono.solicitud.json")
    )

    assert respuesta.status_code == 200
    assert respuesta.json() == ejemplo("retiro-invalidez-bono.resultado.json")


def test_haber_inicial_con_otra_prestacion_reproduce_el_ejemplo(cliente):
    respuesta = cliente.post(
        "/v1/haber-inicial", json=ejemplo("haber-inicial-otra-prestacion.solicitud.json")
    )

    assert respuesta.status_code == 200
    assert respuesta.json() == ejemplo("haber-inicial-otra-prestacion.resultado.json")


@pytest.mark.parametrize(
    ("ruta", "nombre"),
    [
        ("/v1/haber-inicial", "haber-inicial-otra-prestacion.solicitud.json"),
        ("/v1/retiro-invalidez", "retiro-invalidez-bono.solicitud.json"),
    ],
)
def test_otras_prestaciones_negativas_son_422(cliente, ruta, nombre):
    solicitud = ejemplo(nombre) | {"otras_prestaciones": "-1.00"}

    respuesta = cliente.post(ruta, json=solicitud)

    assert respuesta.status_code == 422
    cuerpo = respuesta.json()
    assert cuerpo["codigo"] == "SOLICITUD_INVALIDA"
    assert any(d["campo"] == "otras_prestaciones" for d in cuerpo["detalles"])


def test_ejemplo_de_haber_inicial_con_otra_prestacion_es_coherente():
    """Concurrencia (T-44): el haber al mínimo más la pensión reducen el bono a $ 40.000."""
    solicitud = ejemplo("haber-inicial-otra-prestacion.solicitud.json")
    resultado = ejemplo("haber-inicial-otra-prestacion.resultado.json")

    assert errores_contra("HaberInicialSolicitud", solicitud) == []
    assert errores_contra("HaberInicialResultado", resultado) == []
    bono, suplemento = resultado["bono_previsional"], resultado["suplemento_smvm"]
    h = (
        Decimal(resultado["haber_inicial"])
        + Decimal(suplemento["monto"])
        + Decimal(solicitud["otras_prestaciones"])
    )
    minimo, maximo = Decimal(resultado["haber_minimo"]), Decimal(bono["maximo"])
    monto = max(Decimal(0), min(maximo, minimo + maximo - h)).quantize(Decimal("0.01"))
    assert resultado["haber_inicial"] == resultado["haber_minimo"]
    assert bono["haber_considerado"] == str(h) == "474158.46"
    assert bono["monto"] == str(monto) == "40000.00"
    total = Decimal(resultado["haber_inicial"]) + Decimal(suplemento["monto"]) + monto
    assert resultado["total_mensual"] == str(total)


def test_otras_prestaciones_va_en_la_solicitud_y_no_en_el_regimen_especial():
    solicitud = ejemplo(SOLICITUD_DOCENTE)
    con_otras = solicitud | {"otras_prestaciones": "250000.00"}
    anidada = solicitud | {
        "regimen_especial": solicitud["regimen_especial"] | {"otras_prestaciones": "250000.00"}
    }

    assert errores_contra("HaberInicialSolicitud", con_otras) == []
    assert errores_contra("HaberInicialSolicitud", anidada) != []


@pytest.mark.parametrize(
    ("esquema", "nombre"),
    [
        ("HaberInicialSolicitud", "haber-inicial-otra-prestacion.solicitud.json"),
        ("RetiroInvalidezSolicitud", "retiro-invalidez-bono.solicitud.json"),
    ],
)
def test_otras_prestaciones_no_admite_importes_negativos(esquema, nombre):
    solicitud = ejemplo(nombre)

    assert errores_contra(esquema, solicitud | {"otras_prestaciones": "0.00"}) == []
    assert errores_contra(esquema, solicitud | {"otras_prestaciones": "-1.00"}) != []


# --- Pensión por fallecimiento ----------------------------------------------------------------


@pytest.mark.parametrize("nombre", ["pension", "pension-en-actividad", "pension-bono"])
def test_ejemplos_de_pension_cumplen_el_contrato(nombre):
    solicitud = ejemplo(f"{nombre}.solicitud.json")
    resultado = ejemplo(f"{nombre}.resultado.json")

    assert errores_contra("PensionSolicitud", solicitud) == []
    assert errores_contra("PensionResultado", resultado) == []
    assert len(resultado["beneficiarios"]) == len(solicitud["beneficiarios"])
    total = sum(Decimal(b["haber"]) for b in resultado["beneficiarios"])
    assert resultado["total_pensiones"] == str(total)


def test_ejemplo_de_pension_con_prorrata_es_coherente():
    """Cada parte es su porcentaje legal × 100 / 110 × haber base, a menos de un centavo.

    Las partes suman exactamente el haber base (el 100 %): el centavo que deja el redondeo va a la
    parte con mayor resto (#162).
    """
    resultado = ejemplo("pension.resultado.json")
    base = Decimal(resultado["haber_base"])
    total = Decimal(resultado["porcentaje_legal_total"])

    assert resultado["prorrata_aplicada"] is True
    for beneficiario in resultado["beneficiarios"]:
        parte = base * Decimal(beneficiario["porcentaje_legal"]) / total
        assert abs(Decimal(beneficiario["haber"]) - parte) < Decimal("0.01")
    suma = sum(Decimal(b["haber"]) for b in resultado["beneficiarios"])
    assert suma == base == Decimal(resultado["total_pensiones"])


def test_ejemplo_de_pension_con_bono_es_coherente():
    """El grupo es un único titular para el bono (T-44); cada parte lleva su proporción."""
    resultado = ejemplo("pension-bono.resultado.json")
    total, bono = Decimal(resultado["total_pensiones"]), resultado["bono_previsional"]

    assert bono["haber_considerado"] == str(total)
    assert bono["monto"] == str(
        Decimal(resultado["haber_minimo"]) + Decimal(bono["maximo"]) - total
    )
    partes = [Decimal(b["bono_previsional"]) for b in resultado["beneficiarios"]]
    assert sum(partes) == Decimal(bono["monto"])  # el reparto no pierde centavos
    for beneficiario, parte in zip(resultado["beneficiarios"], partes, strict=True):
        proporcion = Decimal(bono["monto"]) * Decimal(beneficiario["haber"]) / total
        assert abs(parte - proporcion) < Decimal("0.01")
    assert resultado["total_mensual"] == str(total + Decimal(bono["monto"]))


@pytest.mark.parametrize("nombre", ["pension", "pension-bono"])
def test_pension_con_varios_beneficiarios_advierte_la_concurrencia(nombre):
    """El bono va sobre la pensión del grupo: no suma otras prestaciones de cada uno (#110)."""
    resultado = ejemplo(f"{nombre}.resultado.json")

    assert sum(b["tiene_derecho"] for b in resultado["beneficiarios"]) >= 2
    assert sin_criterios(resultado)["advertencias"][-1] == AVISO_CONCURRENCIA


def test_pension_admite_otras_prestaciones_no_negativas():
    """Concurrencia del único beneficiario con derecho, por ejemplo su jubilación propia."""
    solicitud = ejemplo("pension-en-actividad.solicitud.json")

    assert errores_contra("PensionSolicitud", solicitud | {"otras_prestaciones": "250000.00"}) == []
    assert errores_contra("PensionSolicitud", solicitud | {"otras_prestaciones": "-1.00"}) != []


def test_pension_con_otras_prestaciones_y_varios_beneficiarios_responde_422(cliente):
    solicitud = ejemplo("pension-bono.solicitud.json") | {"otras_prestaciones": "30000.00"}

    respuesta = cliente.post("/v1/pension", json=solicitud)

    assert respuesta.status_code == 422
    assert respuesta.json()["codigo"] == "SOLICITUD_INVALIDA"


def test_pension_con_otras_prestaciones_de_un_solo_beneficiario(cliente):
    solicitud = ejemplo("pension-bono.solicitud.json")
    solicitud = solicitud | {
        "beneficiarios": solicitud["beneficiarios"][:1],
        "otras_prestaciones": "30000.00",
    }

    respuesta = cliente.post("/v1/pension", json=solicitud)

    assert respuesta.status_code == 200
    cuerpo = respuesta.json()
    bono = cuerpo["bono_previsional"]
    assert Decimal(bono["haber_considerado"]) == Decimal(cuerpo["total_pensiones"]) + 30000
    assert AVISO_CONCURRENCIA not in cuerpo["advertencias"]
    assert errores_contra("PensionResultado", cuerpo) == []


@pytest.mark.parametrize(
    ("nacimiento", "via"), [("1966-05-20", "computo_por_hijos"), ("1964-05-20", "aportes")]
)
def test_haber_inicial_informa_la_via_por_hijos(cliente, nacimiento, via):
    """29 años con aportes más uno por hijos; con 62 años, el exceso de edad los compensa."""
    solicitud = ejemplo("haber-inicial.solicitud.json")
    solicitud["afiliado"] = {
        "sexo": "mujer",
        "fecha_nacimiento": nacimiento,
        "hijos": {"nacidos": 1},
    }
    solicitud["servicios"] = [{"desde": "1997-11-01", "hasta": "2026-10-31", "tipo": "dependencia"}]

    respuesta = cliente.post("/v1/haber-inicial", json=solicitud)

    assert respuesta.status_code == 200
    assert respuesta.json()["suplemento_smvm"]["via_acceso"] == via


def test_via_de_acceso_distingue_el_computo_por_hijos():
    """29 años con aportes más uno por hijos no son 30 años efectivos (#110)."""
    ejemplo_haber = ejemplo("haber-inicial.resultado.json")["suplemento_smvm"]

    for via in ("aportes", "computo_por_hijos", "moratoria", "sin_requisitos"):
        suplemento = ejemplo_haber | {"via_acceso": via}
        assert errores_contra("SuplementoSmvm", suplemento) == []
    assert errores_contra("SuplementoSmvm", ejemplo_haber | {"via_acceso": "hijos"}) != []


def test_pension_rechaza_accedio_sin_moratoria_en_actividad(cliente):
    solicitud = ejemplo("pension-en-actividad.solicitud.json")
    solicitud["causante"]["accedio_sin_moratoria"] = True

    respuesta = cliente.post("/v1/pension", json=solicitud)

    assert respuesta.status_code == 422


def test_ejemplo_de_pension_en_actividad_usa_la_prestacion_de_referencia():
    """Art. 98 ap. 2: el 70 % del mismo IB del retiro, sin topes."""
    resultado = ejemplo("pension-en-actividad.resultado.json")
    retiro = ejemplo("retiro-invalidez.resultado.json")

    assert resultado["ingreso_base"] == retiro["ingreso_base"]
    assert resultado["haber_base"] == retiro["haber_sin_topes"]


@pytest.mark.parametrize("nombre", ["pension", "pension-en-actividad", "pension-bono"])
def test_pension_de_los_ejemplos_dorados(cliente, nombre):
    respuesta = cliente.post("/v1/pension", json=ejemplo(f"{nombre}.solicitud.json"))

    assert respuesta.status_code == 200
    assert respuesta.json() == ejemplo(f"{nombre}.resultado.json")


def test_pension_en_actividad_con_remuneraciones_usa_el_ib_del_retiro(cliente):
    """Con las remuneraciones del ejemplo del retiro y la misma fecha, el IB es el mismo."""
    retiro = ejemplo("retiro-invalidez.solicitud.json")
    solicitud = ejemplo("pension-en-actividad.solicitud.json")
    solicitud["causante"] = {
        "situacion": "en_actividad",
        "condicion_aportante": "regular",
        "remuneraciones": retiro["remuneraciones"],
    }

    cuerpo = cliente.post("/v1/pension", json=solicitud).json()

    assert cuerpo["ingreso_base"] == ejemplo("retiro-invalidez.resultado.json")["ingreso_base"]
    assert cuerpo["meses_computados"] == 60
    assert cuerpo["haber_base"] == "1585741.86"
    assert "actualizadas al fallecimiento" in cuerpo["trazabilidad"][0]["formula"]


@pytest.mark.parametrize(
    "causante",
    [
        {"situacion": "jubilado"},
        {"situacion": "jubilado", "haber": "1000.00", "ingreso_base": "1000.00"},
        {"situacion": "en_actividad", "haber": "1000.00"},
    ],
)
def test_pension_con_causante_incoherente(cliente, causante):
    solicitud = ejemplo("pension.solicitud.json") | {"causante": causante}

    respuesta = cliente.post("/v1/pension", json=solicitud)

    assert respuesta.status_code == 422


def test_pension_con_dos_parejas(cliente):
    solicitud = ejemplo("pension.solicitud.json")
    solicitud["beneficiarios"].append({"tipo": "conviviente", "anios_convivencia": 6})

    respuesta = cliente.post("/v1/pension", json=solicitud)

    assert respuesta.status_code == 422
    assert "más de un cónyuge" in respuesta.json()["mensaje"]


def test_pension_en_actividad_con_fallecimiento_posterior_al_indice(cliente):
    solicitud = ejemplo("pension-en-actividad.solicitud.json") | {
        "fecha_fallecimiento": "2027-06-30"
    }
    solicitud["causante"] = {
        "situacion": "en_actividad",
        "condicion_aportante": "regular",
        "remuneraciones": [{"periodo": "2027-05", "monto": "1000000.00"}],
    }

    respuesta = cliente.post("/v1/pension", json=solicitud)

    assert respuesta.status_code == 404
    assert respuesta.json()["codigo"] == "SIN_DATOS"


@pytest.mark.parametrize(
    "cambio",
    [
        {"beneficiarios": []},
        {"causante": {"situacion": "fallecido"}},
        {"beneficiarios": [{"tipo": "hijo", "edad": 10}]},
    ],
)
def test_pension_rechaza_solicitudes_invalidas(cliente, cambio):
    solicitud = ejemplo("pension.solicitud.json") | cambio

    respuesta = cliente.post("/v1/pension", json=solicitud)

    assert respuesta.status_code == 422
    assert respuesta.json()["codigo"] == "SOLICITUD_INVALIDA"


# --- Movilidad --------------------------------------------------------------------------------


def test_movilidad_del_ejemplo_dorado(cliente):
    respuesta = cliente.post("/v1/movilidad", json=ejemplo("movilidad.solicitud.json"))

    assert respuesta.status_code == 200
    assert respuesta.json() == ejemplo("movilidad.resultado.json")
    assert errores_contra("MovilidadResultado", respuesta.json()) == []


def test_movilidad_reproduce_el_haber_minimo_oficial_de_2026(cliente):
    """El mínimo de diciembre 2025, reajustado 11 meses, da el mínimo oficial de noviembre 2026."""
    solicitud = {"haber": "340879.59", "periodo_base": "2025-12", "periodo_hasta": "2026-11"}

    cuerpo = cliente.post("/v1/movilidad", json=solicitud).json()

    assert cuerpo["haber_final"] == "444158.46"
    assert [m["periodo"] for m in cuerpo["meses"]][0] == "2026-01"
    assert len(cuerpo["meses"]) == 11


@pytest.mark.parametrize(("haber", "base"), [("770.66", "2009-03"), ("7660.42", "2018-03")])
def test_movilidad_historica_cumple_el_contrato(cliente, haber, base):
    solicitud = {"haber": haber, "periodo_base": base, "periodo_hasta": "2026-11"}

    respuesta = cliente.post("/v1/movilidad", json=solicitud)

    assert respuesta.status_code == 200
    assert respuesta.json()["haber_final"] == "444158.46"
    assert errores_contra("MovilidadResultado", respuesta.json()) == []


def test_tramo_de_sentencia_ley_27426_como_en_galleta(cliente):
    solicitud = {
        "haber": "50000.00",
        "periodo_base": "2020-12",
        "periodo_hasta": "2024-07",
        "tramos_sentencia": [{"desde": "2021-01", "hasta": "2024-06", "formula": "ley_27426"}],
    }

    respuesta = cliente.post("/v1/movilidad", json=solicitud)

    assert respuesta.status_code == 200
    assert errores_contra("MovilidadResultado", respuesta.json()) == []
    assert respuesta.json()["meses"][2]["formula"] == "ley_27426"


@pytest.mark.parametrize(
    ("base", "hasta", "estado"),
    [("2026-11", "2026-10", 422), ("1995-01", "1995-06", 404), ("2026-10", "2027-03", 404)],
)
def test_movilidad_fuera_de_rango(cliente, base, hasta, estado):
    solicitud = {"haber": "1000000.00", "periodo_base": base, "periodo_hasta": hasta}

    respuesta = cliente.post("/v1/movilidad", json=solicitud)

    assert respuesta.status_code == estado
    assert errores_contra("Error", respuesta.json()) == []


SOLICITUD_BADARO = "movilidad-badaro.solicitud.json"
RESULTADO_BADARO = "movilidad-badaro.resultado.json"


def test_ejemplos_de_badaro_cumplen_el_contrato():
    assert errores_contra("MovilidadSolicitud", ejemplo(SOLICITUD_BADARO)) == []
    assert errores_contra("MovilidadResultado", ejemplo(RESULTADO_BADARO)) == []


def test_ejemplo_badaro_es_coherente():
    """Pauta de ANSES (Prev-24-25/10): la variación anual del índice de salarios va en enero."""
    resultado = ejemplo(RESULTADO_BADARO)
    meses = {m["periodo"]: m for m in resultado["meses"]}
    redondear = lambda monto: monto.quantize(Decimal("0.01"))  # noqa: E731
    base = Decimal(resultado["haber_base"])

    enero_2006 = redondear(base * Decimal("158.4") / Decimal("131.7"))
    con_badaro_2006 = redondear(enero_2006 * Decimal("188.3") / Decimal("158.4"))
    enero_2007 = redondear(con_badaro_2006 * Decimal("1.13"))  # Ley 26.198 art. 45

    assert meses["2006-01"]["haber"] == f"{enero_2006}" == "1804.10"
    assert {m["haber"] for p, m in meses.items() if "2006-02" <= p <= "2006-12"} == {"1804.10"}
    assert "Decreto 764/2006" in meses["2006-06"]["norma"]  # el 11 % no se suma
    assert meses["2007-01"]["formula"] == "ley_24463"  # el tramo termina en 2006-12
    assert meses["2007-01"]["haber"] == resultado["haber_final"] == f"{enero_2007}" == "2423.45"
    assert len(resultado["meses"]) == 13


def test_movilidad_badaro_del_ejemplo_dorado(cliente):
    respuesta = cliente.post("/v1/movilidad", json=ejemplo(SOLICITUD_BADARO))

    assert respuesta.status_code == 200
    assert respuesta.json() == ejemplo(RESULTADO_BADARO)


@pytest.mark.parametrize(("desde", "hasta"), [("2001-06", "2006-12"), ("2002-01", "2007-06")])
def test_tramo_badaro_fuera_de_2002_2006_es_invalido(cliente, desde, hasta):
    solicitud = ejemplo(SOLICITUD_BADARO)
    solicitud["tramos_sentencia"] = [{"desde": desde, "hasta": hasta, "formula": "badaro"}]

    respuesta = cliente.post("/v1/movilidad", json=solicitud)

    assert respuesta.status_code == 422
    assert errores_contra("Error", respuesta.json()) == []


def test_movilidad_desde_abril_1995_cumple_el_contrato(cliente):
    solicitud = {"haber": "3100.00", "periodo_base": "1995-04", "periodo_hasta": "2009-03"}

    respuesta = cliente.post("/v1/movilidad", json=solicitud)

    assert respuesta.status_code == 200
    assert respuesta.json()["haber_final"] == "5646.07"  # máximo de la Res. ANSES 135/2009
    assert errores_contra("MovilidadResultado", respuesta.json()) == []


# --- Bono previsional y suplemento del 82 % del SMVM (T-24) -----------------------------------

BONO, MINIMO, SMVM = Decimal("70000.00"), Decimal("444158.46"), Decimal("398800.00")
SOLICITUD_MINIMO = "movilidad-haber-minimo.solicitud.json"
RESULTADO_MINIMO = "movilidad-haber-minimo.resultado.json"


def test_ejemplos_con_bono_cumplen_el_contrato():
    assert errores_contra("Montos", ejemplo("montos-2026-11.json")) == []
    assert errores_contra("MovilidadSolicitud", ejemplo(SOLICITUD_MINIMO)) == []
    assert errores_contra("MovilidadResultado", ejemplo(RESULTADO_MINIMO)) == []
    for nombre in ("haber-inicial", "haber-inicial-docente", "haber-inicial-rural"):
        assert errores_contra("HaberInicialResultado", ejemplo(f"{nombre}.resultado.json")) == []


def test_montos_de_noviembre_2026_traen_bono_y_smvm():
    montos = ejemplo("montos-2026-11.json")

    assert montos["bono_previsional"]["monto"] == f"{BONO}"  # Decreto 1296/2026 art. 1
    assert montos["smvm"]["monto"] == f"{SMVM}"  # Res. CNEPYSMVM 4/2026 art. 1 inc. c
    assert montos["haber_minimo"] == f"{MINIMO}"


@pytest.mark.parametrize(
    ("nombre", "meses", "aplica"),
    [
        ("haber-inicial", 420, True),
        ("haber-inicial-docente", 368, True),
        # 27 años en régimen diferencial: la Res. SSS 25-E/2017 art. 2 inc. c) lo cubre.
        ("haber-inicial-rural", 324, True),
    ],
)
def test_bono_y_suplemento_de_los_haberes_iniciales_son_coherentes(nombre, meses, aplica):
    resultado = ejemplo(f"{nombre}.resultado.json")
    haber = Decimal(resultado["haber_inicial"])
    suplemento, bono = resultado["suplemento_smvm"], resultado["bono_previsional"]
    piso = (SMVM * Decimal("0.82")).quantize(Decimal("0.01"))

    assert (suplemento["meses_aportes_efectivos"], suplemento["aplica"]) == (meses, aplica)
    assert suplemento["via_acceso"] == "aportes"
    assert suplemento["piso"] == f"{piso}" == "327016.00"
    assert Decimal(suplemento["monto"]) == (max(Decimal(0), piso - haber) if aplica else 0)
    con_suplemento = haber + Decimal(suplemento["monto"])
    assert bono["haber_considerado"] == f"{con_suplemento}"
    assert Decimal(bono["monto"]) == max(Decimal(0), min(BONO, MINIMO + BONO - con_suplemento))
    total = con_suplemento + Decimal(bono["monto"])
    assert resultado["total_mensual"] == f"{total}"


def test_el_haber_minimo_cobra_el_bono_completo():
    mes = ejemplo(RESULTADO_MINIMO)["meses"][0]

    assert mes["haber"] == f"{MINIMO}"
    assert mes["bono_previsional"] == f"{BONO}"  # Decreto 1296/2026 art. 3
    assert mes["suplemento_smvm"] == "0.00"  # 82 % del SMVM ($ 327.016,00) < mínimo


def test_movilidad_del_haber_minimo_con_bono_del_ejemplo_dorado(cliente):
    respuesta = cliente.post("/v1/movilidad", json=ejemplo(SOLICITUD_MINIMO))

    assert respuesta.status_code == 200
    assert respuesta.json() == ejemplo(RESULTADO_MINIMO)


def test_el_backend_acepta_servicios_por_moratoria(cliente):
    solicitud = ejemplo("haber-inicial.solicitud.json")
    solicitud["servicios"][0]["moratoria"] = True

    respuesta = cliente.post("/v1/haber-inicial", json=solicitud)

    assert respuesta.status_code == 200
    cuerpo, dorado = respuesta.json(), ejemplo("haber-inicial.resultado.json")
    # Los 10 años por moratoria cuentan para el haber y el requisito, pero sin ellos quedan 25
    # años: accede por moratoria y no tiene el suplemento (Res. SSS 25-E/2017).
    assert cuerpo["haber_inicial"] == dorado["haber_inicial"]
    suplemento = cuerpo["suplemento_smvm"]
    assert suplemento["meses_aportes_efectivos"] == 300
    assert (suplemento["aplica"], suplemento["via_acceso"]) == (False, "moratoria")
    assert suplemento["formula"].startswith("Cumple los requisitos solo con los meses de moratoria")


ALTA_2018 = {
    "prestacion": "jubilacion_ordinaria",
    "afiliado": {"sexo": "varon", "fecha_nacimiento": "1952-05-20"},
    "promedio_actualizado": "5000.00",
}


def servicios_hasta(cese: str) -> list[dict]:
    return [
        {"desde": "1982-07-15", "hasta": "1994-07-14", "tipo": "dependencia"},
        {"desde": "1994-07-15", "hasta": cese, "tipo": "dependencia"},
    ]


def test_un_alta_de_enero_2018_con_el_minimo_cobra_el_suplemento(cliente):
    """82 % de $ 9.500 (Res. CNEPYSMVM 3-E/2017) − el mínimo de $ 7.246,64 = $ 543,36."""
    solicitud = ALTA_2018 | {
        "periodo_alta": "2018-01",
        "fecha_cese": "2017-12-31",
        "servicios": servicios_hasta("2017-12-31"),
    }

    cuerpo = cliente.post("/v1/haber-inicial", json=solicitud).json()

    assert cuerpo["haber_inicial"] == "7246.64"
    assert cuerpo["suplemento_smvm"]["monto"] == "543.36"
    assert cuerpo["total_mensual"] == "7790.00"
    assert errores_contra("HaberInicialResultado", cuerpo) == []


def test_un_alta_anterior_a_enero_2018_no_tiene_suplemento(cliente):
    """Res. SSS 25-E/2017 art. 1: rige desde el 01/01/2018, aunque el SMVM esté cargado."""
    solicitud = ALTA_2018 | {
        "periodo_alta": "2017-12",
        "fecha_cese": "2017-11-30",
        "servicios": servicios_hasta("2017-11-30"),
    }

    cuerpo = cliente.post("/v1/haber-inicial", json=solicitud).json()

    assert "suplemento_smvm" not in cuerpo
    assert cuerpo["total_mensual"] == cuerpo["haber_inicial"]


# --- Liquidación ------------------------------------------------------------------------------


def test_liquidacion_del_ejemplo_cumple_el_contrato(cliente):
    respuesta = cliente.post("/v1/liquidacion", json=ejemplo("liquidacion.solicitud.json"))

    assert respuesta.status_code == 200
    cuerpo = respuesta.json()
    assert errores_contra("LiquidacionResultado", cuerpo) == []
    # El ejemplo del contrato es ilustrativo; con la tasa pasiva real del BCRA:
    assert cuerpo["meses"][0]["coeficiente_interes"] == "1.031071"
    assert cuerpo["totales"] == {
        "capital": "100000.00",
        "intereses": "3107.10",
        "total": "103107.10",
    }


def test_liquidacion_con_tramo_de_sentencia_y_tope(cliente):
    solicitud = {
        "periodo_alta": "2024-06",
        "fecha_reclamo": "2025-02-01",
        "fecha_liquidacion": "2026-11-30",
        "haber_inicial_judicial": "1700000.00",
        "tramos_sentencia": [{"desde": "2024-07", "hasta": "2024-12", "formula": "dnu_274_2024"}],
        "cobrado": [
            {"periodo": "2024-06", "monto": "1300000.00"},
            {"periodo": "2024-07", "monto": "1350000.00"},
        ],
    }

    respuesta = cliente.post("/v1/liquidacion", json=solicitud)

    assert respuesta.status_code == 200
    cuerpo = respuesta.json()
    assert errores_contra("LiquidacionResultado", cuerpo) == []
    assert [m["tope_aplicado"] for m in cuerpo["meses"]] == [True, True]
    assert cuerpo["tope"]["aplicado"] is True


def test_liquidacion_sin_tasa_para_la_fecha(cliente):
    solicitud = ejemplo("liquidacion.solicitud.json") | {"fecha_liquidacion": "2030-01-31"}

    respuesta = cliente.post("/v1/liquidacion", json=solicitud)

    assert respuesta.status_code == 404
    assert respuesta.json()["codigo"] == "SIN_DATOS"
    assert errores_contra("Error", respuesta.json()) == []


def test_liquidacion_invalida(cliente):
    respuesta = cliente.post("/v1/liquidacion", json={"periodo_alta": "2026-09"})

    assert respuesta.status_code == 422


# --- Movilidad y liquidación judicial (#105, T-46) ----------------------------------------------

EJEMPLOS_LIQUIDACION_JUDICIAL = [
    ("liquidacion-badaro.solicitud.json", "LiquidacionSolicitud"),
    ("liquidacion-badaro.resultado.json", "LiquidacionResultado"),
    ("liquidacion-galleta.solicitud.json", "LiquidacionSolicitud"),
    ("liquidacion-galleta.resultado.json", "LiquidacionResultado"),
    ("liquidacion-ley-27426.solicitud.json", "LiquidacionSolicitud"),
    ("liquidacion-ley-27426.resultado.json", "LiquidacionResultado"),
    ("movilidad-titulo.solicitud.json", "MovilidadSolicitud"),
    ("movilidad-titulo.resultado.json", "MovilidadResultado"),
]


@pytest.mark.parametrize(("nombre", "esquema"), EJEMPLOS_LIQUIDACION_JUDICIAL)
def test_ejemplos_de_la_liquidacion_judicial_cumplen_el_contrato(nombre, esquema):
    assert errores_contra(esquema, ejemplo(nombre)) == []


@pytest.mark.parametrize(("subsidios", "valido"), [("0.00", True), ("-1.00", False)])
def test_los_subsidios_cobrados_no_admiten_importes_negativos(subsidios, valido):
    solicitud = ejemplo("liquidacion-galleta.solicitud.json")
    solicitud["cobrado"][0] = solicitud["cobrado"][0] | {"subsidios": subsidios}

    assert (errores_contra("LiquidacionSolicitud", solicitud) == []) is valido


def _centavos(monto: Decimal) -> Decimal:
    return monto.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def _pasos(resultado: dict) -> dict:
    return {p["paso"]: p for p in resultado["trazabilidad"]}


def test_ejemplo_de_badaro_con_el_indice_del_indec_es_coherente():
    """88,57 %: índice exacto del INDEC de diciembre 2001 (99,87) a diciembre 2006 (188,32)."""
    solicitud = ejemplo("liquidacion-badaro.solicitud.json")
    resultado = ejemplo("liquidacion-badaro.resultado.json")
    meses = {m["periodo"]: m for m in resultado["meses"]}
    indec = [Decimal(v) for v in ("99.87", "107.45", "120.42", "131.65", "158.39", "188.32")]

    haber = Decimal(solicitud["haber_inicial_judicial"])
    for inicial, final in zip(indec[:4], indec[1:5], strict=True):  # eneros 2003 a 2006
        haber = _centavos(haber * final / inicial)
    assert meses["2006-01"]["haber_judicial"] == f"{haber}" == "1268.78"
    enero_2007 = _centavos(_centavos(haber * indec[5] / indec[4]) * Decimal("1.13"))  # Ley 26.198
    assert meses["2007-01"]["haber_judicial"] == f"{enero_2007}" == "1704.64"

    # Lo cobrado lleva los aumentos generales; la curva de la sentencia no los suma.
    cobrado = {c["periodo"]: Decimal(c["monto"]) for c in solicitud["cobrado"]}
    assert cobrado["2006-01"] == Decimal("880.00")  # $ 800 + 10 % del Decreto 1199/2004
    assert cobrado["2006-06"] == _centavos(Decimal("880.00") * Decimal("1.11"))  # Decreto 764/2006
    aumentos = _pasos(resultado)["Aumentos generales que reemplaza la sentencia"]
    assert "Decreto 1199/2004" in aumentos["formula"]
    assert "Decreto 764/2006" in aumentos["formula"]

    # Junio y diciembre: diferencia del mes + 50 % de aguinaldo; en diciembre, menos el pago.
    mensual = Decimal("1268.78") - Decimal("976.80")
    con_aguinaldo = mensual + _centavos(mensual / 2)
    pago = solicitud["pagos_reconocidos"][0]
    assert meses["2006-06"]["diferencia"] == f"{con_aguinaldo}"
    assert "pago_reconocido" not in meses["2006-06"]
    assert meses["2006-12"]["pago_reconocido"] == pago["monto"] == "150.00"
    assert meses["2006-12"]["diferencia"] == f"{con_aguinaldo - Decimal(pago['monto'])}" == "287.97"
    assert _pasos(resultado)["Pagos ya reconocidos"]["valor"] == "150.00"

    assert _pasos(resultado)["Variación de Badaro"]["valor"] == "88.57"
    assert f"{(indec[5] / indec[0] - 1) * 100:.2f}" == "88.57"
    capital = sum(Decimal(m["diferencia"]) for m in resultado["meses"])
    assert resultado["totales"]["capital"] == f"{capital}"


def _diferencia_esperada(mes: dict, cobrado: dict, periodo: str, abarcado: bool) -> Decimal:
    """Rehace la diferencia del mes: ordinaria − suplemento + aguinaldo − subsidios (#105, #110)."""
    ordinaria = max(Decimal(0), Decimal(mes["haber_reajustado"]) - Decimal(cobrado["monto"]))
    aguinaldo = _centavos(ordinaria / 2) if periodo[5:] in ("06", "12") else Decimal(0)
    diferencia = ordinaria - min(Decimal(cobrado.get("suplemento", "0")), ordinaria) + aguinaldo
    if abarcado:
        diferencia -= min(Decimal(cobrado.get("subsidios", "0")), diferencia)
    return diferencia


def test_ejemplo_galleta_con_el_alcance_del_titulo_es_coherente():
    """Ley 27.426 de enero 2021 a junio 2024: la curva queda debajo del piso legal en cada mes."""
    solicitud = ejemplo("liquidacion-galleta.solicitud.json")
    resultado = ejemplo("liquidacion-galleta.resultado.json")
    meses = {m["periodo"]: m for m in resultado["meses"]}
    cobrado = {c["periodo"]: c for c in solicitud["cobrado"]}

    assert solicitud["tramos_sentencia"] == [
        {"desde": "2021-01", "hasta": "2024-06", "formula": "ley_27426"}
    ]
    # Marzo 2024 con el inicio del título: $ 216.787,81 contra un piso de $ 220.405,22.
    assert (meses["2024-03"]["haber_judicial"], meses["2024-03"]["piso_legal"]) == (
        "216787.81",
        "220405.22",
    )
    for periodo, mes in meses.items():
        assert Decimal(mes["haber_judicial"]) < Decimal(mes["piso_legal"]), periodo
        assert mes["haber_reajustado"] == mes["piso_legal"], periodo
        en_tramo = periodo <= "2024-06"
        assert (
            mes["diferencia"] == f"{_diferencia_esperada(mes, cobrado[periodo], periodo, en_tramo)}"
        )

    # Febrero: el suplemento cobrado (82 % del SMVM de $ 180.000 − el haber) se descuenta del mes.
    assert cobrado["2024-02"]["suplemento"] == f"{Decimal('147600.00') - Decimal('132470.97')}"
    assert meses["2024-02"]["descuento_suplemento"] == "15129.03"
    # Julio está fuera del tramo: el subsidio se informa y no se descuenta.
    assert meses["2024-07"]["subsidios"] == "15431.40"
    assert meses["2024-07"]["descuento_subsidios"] == "0.00"
    assert any("fuera de los tramos de la sentencia" in a for a in resultado["advertencias"])
    assert _pasos(resultado)["Meses en que rige el piso legal"]["valor"] == (
        "2024-02, 2024-03, 2024-04, 2024-05, 2024-06, 2024-07"
    )
    capital = sum(Decimal(m["diferencia"]) for m in resultado["meses"] if not m["prescripto"])
    assert resultado["totales"]["capital"] == f"{capital}"


def test_ejemplo_sintetico_con_la_curva_judicial_es_coherente():
    """Tramo desde 2020-01 (no es Galleta): la curva gobierna salvo en abril y mayo 2024."""
    solicitud = ejemplo("liquidacion-ley-27426.solicitud.json")
    resultado = ejemplo("liquidacion-ley-27426.resultado.json")
    meses = {m["periodo"]: m for m in resultado["meses"]}
    cobrado = {c["periodo"]: c for c in solicitud["cobrado"]}

    debajo = [
        p for p, m in meses.items() if Decimal(m["haber_judicial"]) < Decimal(m["piso_legal"])
    ]
    assert debajo == ["2024-04", "2024-05"]
    assert _pasos(resultado)["Meses en que rige el piso legal"]["valor"] == "2024-04, 2024-05"
    # Abril 2024: la Ley 27.426 no ajusta; la legal suma el 27,40 % del DNU 274/2024 (art. 4).
    assert meses["2024-04"]["haber_judicial"] == meses["2024-03"]["haber_judicial"]
    piso_abril = _centavos(Decimal(meses["2024-03"]["piso_legal"]) * Decimal("1.2740"))
    assert meses["2024-04"]["piso_legal"] == f"{piso_abril}"

    for periodo, mes in meses.items():
        a_pagar = max(Decimal(mes["haber_judicial"]), Decimal(mes["piso_legal"]))
        assert mes["haber_reajustado"] == f"{a_pagar}", periodo
        en_tramo = periodo <= solicitud["tramos_sentencia"][0]["hasta"]
        assert mes["descuento_subsidios"] == (cobrado[periodo]["subsidios"] if en_tramo else "0.00")
        assert (
            mes["diferencia"] == f"{_diferencia_esperada(mes, cobrado[periodo], periodo, en_tramo)}"
        )

    # Sin el piso, abril 2024 habría pagado la curva judicial menos lo cobrado.
    sin_piso = Decimal(meses["2024-04"]["haber_judicial"]) - Decimal(cobrado["2024-04"]["monto"])
    con_piso = Decimal(meses["2024-04"]["haber_reajustado"]) - Decimal(cobrado["2024-04"]["monto"])
    assert con_piso > sin_piso


@pytest.mark.parametrize(("suplemento", "valido"), [("0.00", True), ("-1.00", False)])
def test_el_suplemento_cobrado_va_aparte_y_sin_negativos(suplemento, valido):
    solicitud = ejemplo("liquidacion-galleta.solicitud.json")
    solicitud["cobrado"][0] = solicitud["cobrado"][0] | {"suplemento": suplemento}

    assert (errores_contra("LiquidacionSolicitud", solicitud) == []) is valido


def test_ejemplo_de_la_regla_del_titulo_es_coherente():
    """Antes de abril 1995, la regla de la sentencia con su norma y su fuente."""
    solicitud = ejemplo("movilidad-titulo.solicitud.json")
    resultado = ejemplo("movilidad-titulo.resultado.json")
    tramo = solicitud["tramos_sentencia"][0]
    meses = {m["periodo"]: m for m in resultado["meses"]}

    ajuste = 1 + Decimal(tramo["ajustes"][0]["porcentaje"]) / 100
    abril = _centavos(Decimal(solicitud["haber"]) * ajuste)
    assert meses["1994-04"]["haber"] == f"{abril}" == resultado["haber_final"] == "464.76"
    del_titulo = [m for p, m in meses.items() if p < "1995-04"]
    assert {m["formula"] for m in del_titulo} == {"titulo"}
    assert all(tramo["norma"] in m["norma"] and m["fuente"] == tramo["fuente"] for m in del_titulo)
    assert {m["formula"] for p, m in meses.items() if p >= "1995-04"} == {"ley_24463"}
    assert len(resultado["meses"]) == 18


@pytest.mark.parametrize(
    ("ruta", "nombre", "esquema"),
    [
        ("/v1/liquidacion", "liquidacion-badaro", "LiquidacionResultado"),
        ("/v1/liquidacion", "liquidacion-galleta", "LiquidacionResultado"),
        ("/v1/liquidacion", "liquidacion-ley-27426", "LiquidacionResultado"),
        ("/v1/liquidacion", "liquidacion-pagos", "LiquidacionResultado"),
        ("/v1/movilidad", "movilidad-titulo", "MovilidadResultado"),
    ],
)
def test_la_liquidacion_judicial_reproduce_el_ejemplo_dorado(cliente, ruta, nombre, esquema):
    respuesta = cliente.post(ruta, json=ejemplo(f"{nombre}.solicitud.json"))

    assert respuesta.status_code == 200
    assert respuesta.json() == ejemplo(f"{nombre}.resultado.json")
    assert errores_contra(esquema, respuesta.json()) == []


def test_liquidacion_con_suplemento_negativo_responde_422(cliente):
    solicitud = ejemplo("liquidacion-galleta.solicitud.json")
    solicitud["cobrado"][0]["suplemento"] = "-1.00"

    respuesta = cliente.post("/v1/liquidacion", json=solicitud)

    assert respuesta.status_code == 422
    assert any(d["campo"].endswith("suplemento") for d in respuesta.json()["detalles"])


def test_movilidad_antes_de_abril_1995_sin_tramo_titulo(cliente):
    solicitud = ejemplo("movilidad-titulo.solicitud.json") | {"tramos_sentencia": []}

    respuesta = cliente.post("/v1/movilidad", json=solicitud)

    assert respuesta.status_code == 404
    assert "regla del título" in respuesta.json()["mensaje"]
    assert errores_contra("Error", respuesta.json()) == []


def _tramo_titulo(**cambios) -> dict:
    return ejemplo("movilidad-titulo.solicitud.json")["tramos_sentencia"][0] | cambios


@pytest.mark.parametrize(
    "tramo",
    [
        _tramo_titulo(fuente=None),
        _tramo_titulo(ajustes=[{"periodo": "1995-04", "porcentaje": "3.28"}]),
        _tramo_titulo(ajustes=[{"periodo": "1994-04", "porcentaje": "-1"}]),
        {"desde": "2021-01", "hasta": "2024-06", "formula": "ley_27426", "indice_badaro": "indec"},
        {"desde": "2021-01", "hasta": "2024-06", "formula": "ley_27426", "norma": "Regla"},
        {"desde": "2002-01", "hasta": "2006-12", "formula": "badaro", "indice_badaro": "exacto"},
    ],
)
def test_tramos_de_la_sentencia_invalidos(cliente, tramo):
    tramo = {k: v for k, v in tramo.items() if v is not None}
    solicitud = ejemplo("movilidad-titulo.solicitud.json") | {"tramos_sentencia": [tramo]}

    respuesta = cliente.post("/v1/movilidad", json=solicitud)

    assert respuesta.status_code == 422
    assert errores_contra("Error", respuesta.json()) == []


@pytest.mark.parametrize(
    "cambios",
    [
        {
            "pagos_reconocidos": [
                {"periodo": "2006-12", "monto": "1.00", "concepto": "Uno"},
                {"periodo": "2006-12", "monto": "2.00", "concepto": "Otro"},
            ]
        },
        {"pagos_reconocidos": [{"periodo": "2008-01", "monto": "1.00", "concepto": "Fuera"}]},
        {"pagos_reconocidos": [{"periodo": "2006-12", "monto": "1.00", "concepto": ""}]},
    ],
)
def test_pagos_reconocidos_invalidos(cliente, cambios):
    solicitud = ejemplo("liquidacion-badaro.solicitud.json") | cambios

    respuesta = cliente.post("/v1/liquidacion", json=solicitud)

    assert respuesta.status_code == 422
    assert errores_contra("Error", respuesta.json()) == []


def test_liquidacion_con_cobrado_desde_2003_toma_el_maximo_de_la_ley_24463(cliente):
    solicitud = ejemplo("liquidacion-badaro.solicitud.json")
    solicitud["fecha_reclamo"] = "2005-01-15"
    solicitud["cobrado"] = [
        {"periodo": f"2003-{mes:02d}", "monto": "800.00"} for mes in range(1, 13)
    ]
    solicitud["pagos_reconocidos"] = []

    respuesta = cliente.post("/v1/liquidacion", json=solicitud)

    assert respuesta.status_code == 200
    assert respuesta.json()["tope"]["aplicado"] is False
    assert errores_contra("LiquidacionResultado", respuesta.json()) == []


def test_indice_ipc_con_rango(cliente):
    respuesta = cliente.get("/v1/indices/ipc", params={"desde": "2026-08", "hasta": "2026-09"})

    assert respuesta.status_code == 200
    cuerpo = respuesta.json()
    assert errores_contra("SerieDeIndice", cuerpo) == []
    assert [p["periodo"] for p in cuerpo["puntos"]] == ["2026-08", "2026-09"]
    assert cuerpo["puntos"][1]["variacion_mensual"] == "1.93"  # movilidad de noviembre 2026


def test_indice_ripte_toma_septiembre_2026_de_la_sss(cliente):
    cuerpo = cliente.get(
        "/v1/indices/ripte", params={"desde": "2026-09", "hasta": "2026-09"}
    ).json()

    assert cuerpo["puntos"] == [
        {"periodo": "2026-09", "valor": "2022244.09", "variacion_mensual": "2.00"}
    ]


def test_indice_tasa_pasiva_mensual(cliente):
    cuerpo = cliente.get("/v1/indices/tasa_pasiva_bcra", params={"desde": "2026-11"}).json()

    assert errores_contra("SerieDeIndice", cuerpo) == []
    assert cuerpo["puntos"][0]["periodo"] == "2026-11"
    assert cuerpo["puntos"][0]["valor"] == "28194.8218"  # 100 + acumulado al 30/11/2026
    assert "14.290" in cuerpo["fuente"]


def test_indice_isbic_solo_meses_definitivos(cliente):
    """El ISBIC del criterio de Elliff y Blanco: de 1988-01 a 2015-08, sin los provisorios."""
    cuerpo = cliente.get("/v1/indices/isbic").json()

    assert errores_contra("SerieDeIndice", cuerpo) == []
    assert cuerpo["unidad"] == "índice base 1988 = 100"
    assert cuerpo["fuente_url"].endswith("indice_isbic.pdf")
    assert cuerpo["puntos"][0] == {"periodo": "1988-01", "valor": "40.336"}
    assert cuerpo["puntos"][-1]["periodo"] == "2015-08"
    assert len(cuerpo["puntos"]) == 332


def test_indice_isbic_con_rango_y_variacion(cliente):
    cuerpo = cliente.get(
        "/v1/indices/isbic", params={"desde": "1988-02", "hasta": "1988-02"}
    ).json()

    # 42.335 / 40.336 - 1 = 4,956 %, redondeado mitad hacia arriba.
    assert cuerpo["puntos"] == [
        {"periodo": "1988-02", "valor": "42.335", "variacion_mensual": "4.96"}
    ]


def test_indice_remuneraciones_reproduce_el_ejemplo(cliente):
    respuesta = cliente.get(
        "/v1/indices/remuneraciones", params={"desde": "2026-08", "hasta": "2027-02"}
    )

    assert respuesta.status_code == 200
    assert respuesta.json() == ejemplo("indice-remuneraciones.json")
    assert errores_contra("SerieDeIndice", respuesta.json()) == []


def test_indice_remuneraciones_solo_meses_desde_1970(cliente, app):
    """La tabla del haber inicial, sin los valores anuales de 1950 a 1969."""
    indice = app.state.fuente_actualizacion.indice
    cuerpo = cliente.get("/v1/indices/remuneraciones").json()

    assert errores_contra("SerieDeIndice", cuerpo) == []
    assert cuerpo["puntos"][0] == {
        "periodo": "1970-01",
        "valor": format(indice.mensuales["1970-01"], "f"),
    }
    assert [p["periodo"] for p in cuerpo["puntos"]] == list(indice.mensuales)
    assert cuerpo["puntos"][-1]["periodo"] == indice.ultimo_periodo
    assert "Disposición SSSS 15/2026" in cuerpo["fuente"]
    respuesta = cliente.get("/v1/indices/remuneraciones", params={"hasta": "1969-12"})
    assert respuesta.status_code == 404


def test_indice_de_salarios_reproduce_el_ejemplo(cliente):
    respuesta = cliente.get(
        "/v1/indices/salarios_indec_2001", params={"desde": "2006-09", "hasta": "2006-12"}
    )

    assert respuesta.json() == ejemplo("indice-salarios-2001.json")
    assert errores_contra("SerieDeIndice", respuesta.json()) == []


def test_cada_serie_de_salarios_dice_donde_se_corta(cliente):
    actual = cliente.get("/v1/indices/salarios_indec").json()
    anterior = cliente.get("/v1/indices/salarios_indec_2001").json()

    assert errores_contra("SerieDeIndice", actual) == []
    assert actual["puntos"][0] == {"periodo": "2016-10", "valor": "100"}
    assert (anterior["puntos"][0]["periodo"], anterior["puntos"][-1]["periodo"]) == (
        "2001-10",
        "2015-10",
    )
    assert "Hasta octubre de 2015 está la serie anterior" in actual["nota"]
    assert "reservas" not in actual["nota"]
    assert "pide tomar con reservas" in anterior["nota"]


@pytest.mark.parametrize("serie", ["ipc", "ripte", "isbic", "tasa_pasiva_bcra", "remuneraciones"])
def test_las_demas_series_no_traen_nota(cliente, serie):
    assert "nota" not in cliente.get(f"/v1/indices/{serie}").json()


def test_indice_sin_datos_en_el_rango(cliente):
    assert cliente.get("/v1/indices/ipc", params={"desde": "2030-01"}).status_code == 404
    assert cliente.get("/v1/indices/isbic", params={"desde": "2016-01"}).status_code == 404
    salarios = cliente.get("/v1/indices/salarios_indec", params={"hasta": "2016-09"})
    assert salarios.status_code == 404


def test_indice_con_rango_invertido(cliente):
    respuesta = cliente.get("/v1/indices/ipc", params={"desde": "2026-09", "hasta": "2026-01"})

    assert respuesta.status_code == 422


def test_indice_inexistente(cliente):
    assert cliente.get("/v1/indices/dolar").status_code == 422


# --- Pagos a cuenta y aporte al INSSJP en la liquidación (T-73) --------------------------------


@pytest.mark.parametrize(
    ("nombre", "esquema"),
    [
        ("liquidacion-pagos.solicitud.json", "LiquidacionSolicitud"),
        ("liquidacion-pagos.resultado.json", "LiquidacionResultado"),
    ],
)
def test_ejemplos_de_pagos_a_cuenta_cumplen_el_contrato(nombre, esquema):
    assert errores_contra(esquema, ejemplo(nombre)) == []


def test_pagos_a_cuenta_admite_hasta_quince_pagos():
    solicitud = ejemplo("liquidacion-pagos.solicitud.json")
    pago = {"fecha": "2026-11-01", "monto": "1000.00"}
    assert errores_contra("LiquidacionSolicitud", solicitud | {"pagos_a_cuenta": [pago] * 15}) == []
    assert errores_contra("LiquidacionSolicitud", solicitud | {"pagos_a_cuenta": [pago] * 16})
    assert errores_contra("LiquidacionSolicitud", solicitud | {"aporte_inssjp": "pami"})


def test_ejemplo_de_pagos_a_cuenta_y_aporte_es_coherente():
    """Intereses primero (art. 903) y el aporte al INSSJP como el 6 % de cada diferencia."""
    solicitud = ejemplo("liquidacion-pagos.solicitud.json")
    resultado = ejemplo("liquidacion-pagos.resultado.json")
    totales, imputacion = resultado["totales"], resultado["imputacion_pagos"]

    # Lo cobrado es el haber mínimo de cada mes: toda la diferencia pasa el mínimo y paga el 6 %.
    for mes in resultado["meses"]:
        esperado = _centavos(Decimal(mes["diferencia"]) * Decimal("0.06"))
        assert mes["aporte_inssjp"] == f"{esperado}", mes["periodo"]
    aportes = sum(Decimal(m["aporte_inssjp"]) for m in resultado["meses"])
    assert totales["aporte_inssjp"] == f"{aportes}" == "85124.00"

    # Sin los pagos, los totales son los de siempre.
    assert Decimal(totales["total"]) == Decimal(totales["capital"]) + Decimal(totales["intereses"])

    capital = Decimal(totales["capital"])
    for pago, pedido in zip(imputacion["pagos"], solicitud["pagos_a_cuenta"], strict=True):
        assert (pago["fecha"], pago["monto"]) == (pedido["fecha"], pedido["monto"])
        monto = Decimal(pago["monto"])
        a_intereses = min(monto, Decimal(pago["intereses_a_la_fecha"]))
        assert pago["a_intereses"] == f"{a_intereses}"
        assert Decimal(pago["a_capital"]) == monto - a_intereses
        capital -= Decimal(pago["a_capital"])
        assert pago["capital_pendiente"] == f"{capital}"
    assert imputacion["capital_pendiente"] == f"{capital}"
    pagado = sum(Decimal(p["monto"]) for p in solicitud["pagos_a_cuenta"])
    assert totales["pagos_a_cuenta"] == f"{pagado}" == "650000.00"

    pagados = sum(Decimal(p["a_intereses"]) for p in imputacion["pagos"])
    devengados = pagados + Decimal(imputacion["intereses_pendientes"])
    assert imputacion["intereses_devengados"] == f"{devengados}"
    # Pagar antes corta los intereses del capital cancelado.
    assert devengados < Decimal(totales["intereses"])

    saldo = capital + Decimal(imputacion["intereses_pendientes"])
    assert imputacion["saldo"] == totales["saldo"] == f"{saldo}" == "873858.46"
    assert totales["neto"] == f"{saldo - aportes}" == "788734.46"
    pasos = _pasos(resultado)
    assert pasos["Neto a cobrar"]["valor"] == totales["neto"]
    assert "Ley 19.032 art. 8 inc. a" in pasos["Aporte al INSSJP"]["norma"]
    assert "903" in pasos["Pagos a cuenta"]["norma"]


# --- Sesión, estudio y casos (T-33) -----------------------------------------------------------


@pytest.mark.parametrize(
    "nombre",
    [
        "casos.json",
        "caso.json",
        "caso-borrador.json",
        "caso-archivado.json",
    ],
)
def test_ejemplos_de_casos_cumplen_el_contrato(nombre):
    esquema = "ListaCasos" if nombre == "casos.json" else "Caso"
    assert errores_contra(esquema, ejemplo(nombre)) == []


@pytest.mark.parametrize(
    ("nombre", "esquema"),
    [
        ("clientes.json", "ListaClientes"),
        ("cliente.json", "Cliente"),
        ("cliente-nuevo.json", "Cliente"),
        ("cliente.creacion.json", "ClienteCreacion"),
        ("cliente.modificacion.json", "ClienteModificacion"),
        ("caso.modificacion-cliente.json", "CasoModificacion"),
    ],
)
def test_ejemplos_de_clientes_cumplen_el_contrato(nombre, esquema):
    assert errores_contra(esquema, ejemplo(nombre)) == []


def test_el_cuil_viaja_sin_guiones_y_null_lo_vacia():
    assert errores_contra("ClienteCreacion", {"nombre": "Ana", "cuil": "20-00000000-1"}) != []
    assert errores_contra("ClienteCreacion", {"nombre": "Ana", "cuil": None}) != []
    assert errores_contra("ClienteModificacion", {"cuil": None}) == []
    assert errores_contra("ClienteModificacion", {"nombre": None}) != []


@pytest.mark.parametrize(
    ("nombre", "esquema"),
    [
        ("casos-integrante.json", "ListaCasos"),
        ("caso-accesos.json", "AccesosCaso"),
        ("caso-accesos-abierto.json", "AccesosCaso"),
        ("caso-acceso.solicitud.json", "AccesoEntrada"),
        ("error-caso-sin-permiso.json", "Error"),
    ],
)
def test_ejemplos_de_permisos_cumplen_el_contrato(nombre, esquema):
    assert errores_contra(esquema, ejemplo(nombre)) == []


@pytest.mark.parametrize(
    ("nombre", "esquema"),
    [
        ("tareas.json", "ListaTareas"),
        ("caso-tareas.json", "TareasDelCaso"),
        ("tarea.json", "Tarea"),
        ("tarea-hecha.json", "Tarea"),
        ("tarea.creacion.json", "TareaCreacion"),
        ("tarea.modificacion.json", "TareaModificacion"),
    ],
)
def test_ejemplos_de_tareas_cumplen_el_contrato(nombre, esquema):
    assert errores_contra(esquema, ejemplo(nombre)) == []


def test_una_fecha_siempre_dice_su_origen_y_su_autor():
    creacion = ejemplo("tarea.creacion.json")
    del creacion["vencimiento"]["origen"]
    assert errores_contra("TareaCreacion", creacion) != []
    for falta in ("origen", "puesto_por", "puesto_el"):
        tarea = ejemplo("tarea.json")
        del tarea["vencimiento"][falta]
        assert errores_contra("Tarea", tarea) != []
    assert errores_contra("TareaModificacion", {}) != []
    vacia = {"nota": None, "responsable_id": None, "vencimiento": None}
    assert errores_contra("TareaModificacion", vacia) == []


@pytest.mark.parametrize(
    ("nombre", "esquema"),
    [
        ("entrega.creacion.json", "EntregaCreacion"),
        ("entrega-resultado.creacion.json", "EntregaCreacion"),
        ("entrega.json", "Entrega"),
        ("entrega-detalle.json", "EntregaDetalle"),
        ("entrega-sin-copia.json", "EntregaDetalle"),
        ("caso-entregas.json", "EntregasDelCaso"),
        ("tarea.creacion-revision.json", "TareaCreacion"),
    ],
)
def test_ejemplos_de_la_actividad_cumplen_el_contrato(nombre, esquema):
    assert errores_contra(esquema, ejemplo(nombre)) == []


def test_una_entrega_solo_acepta_lo_que_describe():
    creacion = ejemplo("entrega.creacion.json")
    for cambio in (
        {"alcance": "caso"},
        {"formato": "docx"},
        {"version_calculo": "abc"},
        {"seccion": "comparacion"},
        {"recomendacion": ""},
        {"recomendacion": "a" * 601},
        {"para": "Juan"},
    ):
        assert errores_contra("EntregaCreacion", {**creacion, **cambio}) != []


def test_lo_entregado_trae_el_caso_como_estaba():
    """El ejemplo guarda el caso dorado; el nombre del cliente es texto, no su ficha."""
    entregado, caso = ejemplo("entrega-detalle.json")["caso"], ejemplo("caso.json")
    guardado, copia = caso["resultados"]["haber_inicial"], entregado["resultados"]["haber_inicial"]

    assert set(guardado) - set(copia) == {"guardado_por", "desactualizado"}
    assert copia == {clave: guardado[clave] for clave in copia}
    assert entregado["cliente"] == caso["cliente"]["nombre"]
    assert "caso" not in ejemplo("entrega-sin-copia.json")
    del entregado["resultados"]
    assert errores_contra("CasoEntregado", entregado) != []


def test_un_caso_llega_siempre_con_sus_permisos():
    for falta in ("reservado", "permisos", "senales"):
        caso = ejemplo("casos.json")["casos"][0]
        del caso[falta]
        assert errores_contra("CasoResumen", caso) != []
    assert errores_contra("AccesoEntrada", {"nivel": "titular"}) != []
    assert (
        errores_contra("CasoCreacion", {**ejemplo("caso.creacion.json"), "reservado": True}) == []
    )


def test_ejemplo_de_invitacion_recibida_cumple_el_contrato():
    recibida = ejemplo("invitacion-recibida.json")

    assert errores_contra("InvitacionRecibida", recibida) == []
    assert recibida["correo"] == ejemplo("invitacion.json")["correo"]


@pytest.mark.parametrize(
    ("nombre", "esquema"),
    [
        ("usuario.json", "Usuario"),
        ("cuenta.modificacion.json", "CuentaModificacion"),
        ("cambio-contrasena.solicitud.json", "CambioContrasenaSolicitud"),
        ("cambio-contrasena-sin-actual.solicitud.json", "CambioContrasenaSolicitud"),
        ("baja.solicitud.json", "BajaSolicitud"),
        ("baja-sin-contrasena.solicitud.json", "BajaSolicitud"),
        ("exportacion.solicitud.json", "ConfirmacionIdentidad"),
        ("exportacion-sin-contrasena.solicitud.json", "ConfirmacionIdentidad"),
        ("sesion-integrante.json", "Sesion"),
        ("sesion-google.json", "Sesion"),
        ("metodos-ingreso.json", "MetodosIngreso"),
        ("error-confirmacion-incorrecta.json", "Error"),
        ("error-reingreso-requerido.json", "Error"),
        ("error-google-no-disponible.json", "Error"),
        ("error-contrasena-incorrecta.json", "Error"),
        ("error-conflicto-baja.json", "Error"),
        ("error-conflicto-union.json", "Error"),
    ],
)
def test_ejemplos_de_la_cuenta_cumplen_el_contrato(nombre, esquema):
    assert errores_contra(esquema, ejemplo(nombre)) == []


def test_remuneracion_con_sac_cumple_el_contrato():
    """T-37: la columna S.A.C. de la Historia Laboral viaja aparte de REM. IMP. SS."""
    con_sac = {"periodo": "2024-06", "monto": "671715.37", "sac": "186591.75"}

    assert errores_contra("Remuneracion", con_sac) == []
    assert errores_contra("Remuneracion", {**con_sac, "sac": "186591.7"}) != []


def test_ejemplos_de_moratoria_cumplen_el_contrato():
    assert errores_contra("MoratoriaSolicitud", ejemplo("moratoria.solicitud.json")) == []
    assert errores_contra("MoratoriaResultado", ejemplo("moratoria.resultado.json")) == []


def test_ejemplo_de_caso_guarda_el_dorado_tal_cual():
    guardado = ejemplo("caso.json")["resultados"]["haber_inicial"]

    assert guardado["solicitud"] == ejemplo("haber-inicial.solicitud.json")
    assert guardado["resultado"] == ejemplo("haber-inicial.resultado.json")
    assert guardado["version_datos"] == guardado["resultado"]["version_datos"]


# --- Comparativo (T-70) ------------------------------------------------------------------------


def test_ejemplos_del_comparativo_cumplen_el_contrato():
    assert errores_contra("ComparativoSolicitud", ejemplo("comparativo.solicitud.json")) == []
    assert errores_contra("ComparativoResultado", ejemplo("comparativo.resultado.json")) == []


def test_el_ejemplo_del_comparativo_es_coherente():
    resultado = ejemplo("comparativo.resultado.json")
    escenarios = {e["nombre"]: e for e in resultado["escenarios"]}
    legal = escenarios["Cálculo legal"]
    # Sin cobrado, lo que pagó ANSES es el cálculo legal: su diferencia y su retroactivo son cero.
    assert resultado["cobrado"] == "estimado"
    assert legal["haber_final"] == resultado["cobrado_final"]
    assert legal["totales"]["total"] == "0.00"
    for e in escenarios.values():
        diferencia = Decimal(e["haber_final"]) - Decimal(resultado["cobrado_final"])
        assert Decimal(e["diferencia_mensual"]) == diferencia
        totales = e["totales"]
        assert Decimal(totales["capital"]) + Decimal(totales["intereses"]) == Decimal(
            totales["total"]
        )
    mayor = max(escenarios.values(), key=lambda e: Decimal(e["totales"]["total"]))
    assert resultado["mayor_total"] == mayor["nombre"]
    assert {n["nombre"] for n in resultado["no_aplican"]} == {"Badaro", "Sin tope del haber máximo"}


def test_el_ejemplo_del_bono_en_las_dos_partes_es_coherente():
    """T-221: el bono baja lo que sube el haber, y no toca la diferencia ni el retroactivo."""
    assert errores_contra("ComparativoSolicitud", ejemplo("comparativo-bono.solicitud.json")) == []
    resultado = ejemplo("comparativo-bono.resultado.json")
    assert errores_contra("ComparativoResultado", resultado) == []
    de_anses = {m["periodo"]: m for m in resultado["bono"]["meses"]}
    cobrado = {
        m["periodo"]: m["monto"] for m in ejemplo("comparativo-bono.solicitud.json")["cobrado"]
    }
    for periodo, mes in de_anses.items():
        bono = mes["bono"]
        assert bono["haber_considerado"] == cobrado[periodo]
        falta = Decimal(mes["limite"]) - Decimal(cobrado[periodo])
        assert Decimal(bono["monto"]) == max(Decimal(0), min(Decimal(bono["maximo"]), falta))
    ultimo = resultado["periodo_hasta"]
    for parte, haber in [
        (resultado["bono"], resultado["cobrado_final"]),
        *((e["bono"], e["haber_final"]) for e in resultado["escenarios"]),
    ]:
        bonos = {
            m["periodo"]: Decimal(m.get("monto") or m["bono"]["monto"]) for m in parte["meses"]
        }
        assert Decimal(parte["total"]) == sum(bonos.values())
        assert Decimal(parte["total_mensual"]) == Decimal(haber) + bonos[ultimo]
    judicial = resultado["escenarios"][1]
    assert judicial["diferencia_mensual"] == "27953.52"
    assert judicial["bono"]["diferencia_total_mensual"] == "0.00"
    assert judicial["totales"]["total"] == "179799.49"


# --- Zona austral en el retiro, la pensión y la liquidación (T-76) ------------------------------


def _c(valor: Decimal) -> Decimal:
    return valor.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def _d(texto: str) -> Decimal:
    return Decimal(texto)


@pytest.mark.parametrize(
    ("nombre", "esquema"),
    [
        ("retiro-invalidez-zona-austral.solicitud.json", "RetiroInvalidezSolicitud"),
        ("retiro-invalidez-zona-austral.resultado.json", "RetiroInvalidezResultado"),
        ("pension-zona-austral.solicitud.json", "PensionSolicitud"),
        ("pension-zona-austral.resultado.json", "PensionResultado"),
        ("liquidacion-zona-austral.solicitud.json", "LiquidacionSolicitud"),
        ("liquidacion-zona-austral.resultado.json", "LiquidacionResultado"),
    ],
)
def test_ejemplos_de_zona_austral_en_prestaciones_cumplen_el_contrato(nombre, esquema):
    assert errores_contra(esquema, ejemplo(nombre)) == []


def test_ejemplo_de_retiro_con_zona_austral_suma_el_40_por_ciento_al_total():
    resultado = ejemplo("retiro-invalidez-zona-austral.resultado.json")
    zona = resultado["bonificacion_zona_austral"]

    assert zona["coeficiente"] == "1.40"
    assert _d(zona["monto"]) == _c(_d(zona["base"]) * _d("0.40"))
    assert resultado["haber_inicial"] == ejemplo("retiro-invalidez.resultado.json")["haber_inicial"]
    sumandos = _d(resultado["haber_inicial"]) + _d(zona["monto"])
    for garantia in ("suplemento_smvm", "bono_previsional"):
        if garantia in resultado:
            sumandos += _d(resultado[garantia]["monto"])
    assert _d(resultado["total_mensual"]) == sumandos


def test_pension_bonifica_solo_a_quien_reside_en_la_zona_y_tiene_derecho():
    resultado = ejemplo("pension-zona-austral.resultado.json")
    solicitud = ejemplo("pension-zona-austral.solicitud.json")

    for pedido, parte in zip(solicitud["beneficiarios"], resultado["beneficiarios"], strict=True):
        con_bonificacion = "zona_austral" in pedido and parte["tiene_derecho"]
        assert ("bonificacion_zona_austral" in parte) == con_bonificacion
        if con_bonificacion:
            zona = parte["bonificacion_zona_austral"]
            base = _d(parte["haber"]) + _d(parte.get("suplemento_smvm", "0"))
            assert _d(zona["base"]) == base
            assert _d(zona["monto"]) == _c(base * _d("0.40"))


def test_pension_suma_las_bonificaciones_al_total_mensual():
    resultado = ejemplo("pension-zona-austral.resultado.json")
    bonificaciones = sum(
        (
            _d(p["bonificacion_zona_austral"]["monto"])
            for p in resultado["beneficiarios"]
            if "bonificacion_zona_austral" in p
        ),
        Decimal(0),
    )
    assert _d(resultado["total_zona_austral"]) == bonificaciones
    sumandos = _d(resultado["total_pensiones"]) + bonificaciones
    for garantia in ("suplemento_smvm", "bono_previsional"):
        if garantia in resultado:
            sumandos += _d(resultado[garantia]["monto"])
    assert _d(resultado["total_mensual"]) == sumandos


def test_liquidacion_bonifica_la_diferencia_del_mes_y_la_del_aguinaldo():
    resultado = ejemplo("liquidacion-zona-austral.resultado.json")
    for mes in resultado["meses"]:
        ordinaria = _d(mes["haber_reajustado"]) - _d(mes["haber_cobrado"])
        aguinaldo = Decimal(0)
        if mes["periodo"].endswith(("-06", "-12")):
            aguinaldo = _c(ordinaria / 2)
        esperada = _c(ordinaria * _d("0.40")) + _c(aguinaldo * _d("0.40"))
        assert _d(mes["bonificacion_zona_austral"]) == esperada
        assert _d(mes["diferencia"]) == ordinaria + aguinaldo + esperada
    bonificaciones = sum(
        (_d(m["bonificacion_zona_austral"]) for m in resultado["meses"] if not m["prescripto"]),
        Decimal(0),
    )
    assert _d(resultado["totales"]["bonificacion_zona_austral"]) == bonificaciones
    assert any("cobrado` va sin la bonificación" in a for a in resultado["advertencias"])


# --- Calculadoras de intereses y actualización (T-79) -------------------------------------------


@pytest.mark.parametrize(
    ("nombre", "esquema"),
    [
        ("intereses.solicitud.json", "InteresesSolicitud"),
        ("intereses.resultado.json", "InteresesResultado"),
        ("actualizacion.solicitud.json", "ActualizacionSolicitud"),
        ("actualizacion.resultado.json", "ActualizacionResultado"),
        ("conversion-moneda.solicitud.json", "ConversionMonedaSolicitud"),
        ("conversion-moneda.resultado.json", "ConversionMonedaResultado"),
    ],
)
def test_ejemplos_de_las_calculadoras_cumplen_el_contrato(nombre, esquema):
    assert errores_contra(esquema, ejemplo(nombre)) == []


def test_ejemplo_de_intereses_es_coherente():
    resultado = ejemplo("intereses.resultado.json")
    capital = intereses = Decimal(0)
    for importe in resultado["importes"]:
        monto, coeficiente = Decimal(importe["monto"]), Decimal(importe["coeficiente"])
        assert len(importe["coeficiente"].split(".")[1]) == 6
        assert Decimal(importe["interes"]) == _centavos(monto * (coeficiente - 1))
        assert Decimal(importe["total"]) == monto + Decimal(importe["interes"])
        capital += monto
        intereses += Decimal(importe["interes"])
    assert resultado["totales"] == {
        "capital": f"{capital:.2f}",
        "intereses": f"{intereses:.2f}",
        "total": f"{capital + intereses:.2f}",
    }


def test_ejemplo_de_actualizacion_es_coherente():
    resultado = ejemplo("actualizacion.resultado.json")
    destino = Decimal(resultado["valor_destino"])
    for importe in resultado["importes"]:
        monto = Decimal(importe["monto"])
        coeficiente = (destino / Decimal(importe["valor_origen"])).quantize(
            Decimal("0.000001"), rounding=ROUND_HALF_UP
        )
        assert Decimal(importe["coeficiente"]) == coeficiente
        assert Decimal(importe["actualizado"]) == _centavos(monto * coeficiente)
        assert Decimal(importe["variacion"]) == ((coeficiente - 1) * 100).quantize(
            Decimal("0.01"), rounding=ROUND_HALF_UP
        )


def test_ejemplo_de_la_conversion_de_moneda_es_coherente():
    """T-234: cada importe se divide por las paridades de los cambios posteriores a su moneda."""
    resultado = ejemplo("conversion-moneda.resultado.json")
    *cambios, conversion = resultado["trazabilidad"]
    paridades = [Decimal(paso["valor"]) for paso in cambios]
    assert paridades == [100, 10_000, 1_000, 10_000]
    monedas = ("pesos_moneda_nacional", "pesos_ley", "pesos_argentinos", "australes")
    total = Decimal(0)
    for importe in resultado["importes"]:
        unidades = Decimal(1)
        for paridad in paridades[monedas.index(importe["moneda"]) :]:
            unidades *= paridad
        assert Decimal(importe["unidades_por_peso"]) == unidades
        exacto = Decimal(importe["convertido_exacto"])
        assert exacto * unidades == Decimal(importe["monto"])
        # Decreto 2128/91 art. 5: justo cinco décimas de centavo se eliminan.
        centavos = exacto.quantize(Decimal("0.01"), rounding=ROUND_HALF_DOWN)
        assert Decimal(importe["convertido"]) == centavos
        total += exacto
    assert Decimal(resultado["totales"]["convertido_exacto"]) == total
    assert conversion["valor"] == resultado["totales"]["convertido"] == "500.13"


# --- Movilidad propia de los regímenes especiales (T-124) ---------------------------------------


@pytest.mark.parametrize(
    ("nombre", "calculo"),
    [
        ("movilidad-docente", "Movilidad"),
        ("movilidad-magistrado", "Movilidad"),
        ("liquidacion-docente", "Liquidacion"),
        ("comparativo-docente", "Comparativo"),
    ],
)
def test_ejemplos_de_la_movilidad_especial_cumplen_el_contrato(nombre, calculo):
    assert errores_contra(f"{calculo}Solicitud", ejemplo(f"{nombre}.solicitud.json")) == []
    assert errores_contra(f"{calculo}Resultado", ejemplo(f"{nombre}.resultado.json")) == []


@pytest.mark.parametrize(
    "cambio",
    [
        {"regimen": "general"},
        {"remuneraciones_cargo": []},
        {"remuneraciones_cargo": [{"periodo": "2026-02"}]},
        {"haber_general_inicial": None},
        {"cargo": "Directora"},
    ],
)
def test_el_contrato_rechaza_una_movilidad_especial_mal_formada(cambio):
    solicitud = ejemplo("movilidad-docente.solicitud.json")
    solicitud["regimen_especial"] = solicitud["regimen_especial"] | cambio
    assert errores_contra("MovilidadSolicitud", solicitud) != []
