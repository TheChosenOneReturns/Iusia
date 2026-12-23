"""Calculadoras de intereses y actualización (T-79 y T-80, guía del backend B-25)."""

from datetime import date
from decimal import ROUND_HALF_UP, Decimal

import pytest

from motor.herramientas import (
    AVISO_ACTUALIZACION,
    AVISO_INTERESES,
    AVISO_REMUNERACIONES,
    AVISO_SALARIOS_CON_RESERVAS,
    NORMA_REMUNERACIONES,
    ImporteFechado,
    SolicitudIntereses,
    calcular_intereses,
)
from tablas.periodos import sumar_meses
from tablas.remuneraciones import DISPOSICIONES_INDICE, cargar_indice_remuneraciones
from tablas.tasa_pasiva import TasaPasiva
from tests.contrato import ejemplo, errores_contra


@pytest.mark.parametrize(
    ("ruta", "nombre", "esquema"),
    [
        ("/v1/intereses", "intereses", "InteresesResultado"),
        ("/v1/actualizacion", "actualizacion", "ActualizacionResultado"),
        ("/v1/actualizacion", "actualizacion-remuneraciones", "ActualizacionResultado"),
        ("/v1/actualizacion", "actualizacion-salarios", "ActualizacionResultado"),
    ],
)
def test_reproduce_el_ejemplo_dorado(cliente, ruta, nombre, esquema):
    respuesta = cliente.post(ruta, json=ejemplo(f"{nombre}.solicitud.json"))

    assert respuesta.status_code == 200
    assert respuesta.json() == ejemplo(f"{nombre}.resultado.json")
    assert errores_contra(esquema, respuesta.json()) == []
    assert respuesta.headers["X-Iusia-Motor"]
    assert respuesta.headers["X-Iusia-Datos"].startswith("sha256:")


# --- Intereses ----------------------------------------------------------------------------------


def test_intereses_con_un_indice_conocido():
    """Índice 200 a la fecha del importe y 250 a la liquidación: coeficiente 1,25."""
    tasa = TasaPasiva({date(2025, 1, 31): Decimal(100), date(2025, 6, 30): Decimal(150)})
    resultado = calcular_intereses(
        SolicitudIntereses(
            fecha_liquidacion=date(2025, 6, 30),
            importes=(ImporteFechado(date(2025, 1, 31), Decimal("1000.00"), "Prueba"),),
        ),
        tasa,
        "2026-12",
    )

    (importe,) = resultado.importes
    assert importe.coeficiente == Decimal("1.250000")
    assert importe.interes == Decimal("250.00")
    assert resultado.a_contrato()["totales"] == {
        "capital": "1000.00",
        "intereses": "250.00",
        "total": "1250.00",
    }
    assert resultado.advertencias == (AVISO_INTERESES,)


def test_un_importe_del_dia_de_la_liquidacion_no_tiene_interes(cliente):
    cuerpo = cliente.post(
        "/v1/intereses",
        json={
            "fecha_liquidacion": "2026-11-30",
            "importes": [{"fecha": "2026-11-30", "monto": "1000.00"}],
        },
    ).json()

    assert cuerpo["importes"][0]["coeficiente"] == "1.000000"
    assert cuerpo["importes"][0]["interes"] == "0.00"
    assert cuerpo["tasa"] == "pasiva_bcra"


def test_los_intereses_coinciden_con_los_de_la_liquidacion(cliente):
    """La misma cuenta que /v1/liquidacion: la diferencia de un mes, desde su último día."""
    liquidacion = cliente.post(
        "/v1/liquidacion", json=ejemplo("liquidacion-pagos.solicitud.json")
    ).json()
    mes = liquidacion["meses"][2]
    ultimo_dia = {"2026-03": "2026-03-31"}[mes["periodo"]]

    cuerpo = cliente.post(
        "/v1/intereses",
        json={
            "fecha_liquidacion": "2026-11-30",
            "importes": [{"fecha": ultimo_dia, "monto": mes["diferencia"]}],
        },
    ).json()

    assert cuerpo["importes"][0]["coeficiente"] == mes["coeficiente_interes"]
    assert cuerpo["importes"][0]["interes"] == mes["interes"]


@pytest.mark.parametrize(
    ("importe", "codigo"),
    [
        ({"fecha": "2026-12-01", "monto": "1000.00"}, 422),  # posterior a la liquidación
        ({"fecha": "2026-01-01", "monto": "0.00"}, 422),
        ({"fecha": "2026-01-01", "monto": "-5.00"}, 422),
        ({"fecha": "1990-01-01", "monto": "1000.00"}, 404),  # antes de la tasa cargada
    ],
)
def test_importes_invalidos_o_sin_tasa(cliente, importe, codigo):
    respuesta = cliente.post(
        "/v1/intereses", json={"fecha_liquidacion": "2026-11-30", "importes": [importe]}
    )
    assert respuesta.status_code == codigo


def test_hasta_600_importes(cliente):
    importe = {"fecha": "2026-01-31", "monto": "1.00"}
    seiscientos = {"fecha_liquidacion": "2026-11-30", "importes": [importe] * 600}
    assert cliente.post("/v1/intereses", json=seiscientos).status_code == 200
    seiscientos["importes"].append(importe)
    assert cliente.post("/v1/intereses", json=seiscientos).status_code == 422


# --- Actualización ------------------------------------------------------------------------------


def test_actualizacion_con_ripte(cliente):
    cuerpo = cliente.post(
        "/v1/actualizacion",
        json={
            "serie": "ripte",
            "periodo_destino": "2026-09",
            "importes": [{"periodo": "2024-01", "monto": "500000.00", "concepto": "Sueldo"}],
        },
    ).json()

    (importe,) = cuerpo["importes"]
    assert cuerpo["valor_destino"] == "2022244.09"
    assert importe["concepto"] == "Sueldo"
    assert Decimal(importe["actualizado"]) == (
        Decimal("500000.00") * Decimal(importe["coeficiente"])
    ).quantize(Decimal("0.01"))
    assert cuerpo["advertencias"] == [AVISO_ACTUALIZACION]
    assert "Secretaría de Seguridad Social" in cuerpo["trazabilidad"][0]["fuente"]


def test_actualizacion_hacia_atras_da_un_coeficiente_menor_que_uno(cliente):
    cuerpo = cliente.post(
        "/v1/actualizacion",
        json={
            "serie": "ipc",
            "periodo_destino": "2020-01",
            "importes": [{"periodo": "2026-10", "monto": "441152.97"}],
        },
    ).json()

    assert Decimal(cuerpo["importes"][0]["coeficiente"]) < 1
    assert cuerpo["importes"][0]["variacion"].startswith("-")


def test_actualizacion_con_isbic_usa_solo_meses_definitivos(cliente):
    ok = cliente.post(
        "/v1/actualizacion",
        json={
            "serie": "isbic",
            "periodo_destino": "2009-02",
            "importes": [{"periodo": "1995-01", "monto": "1000.00"}],
        },
    )
    provisorio = cliente.post(
        "/v1/actualizacion",
        json={
            "serie": "isbic",
            "periodo_destino": "2016-01",
            "importes": [{"periodo": "1995-01", "monto": "1000.00"}],
        },
    )

    assert ok.status_code == 200
    assert provisorio.status_code == 404
    assert provisorio.json()["codigo"] == "SIN_DATOS"


@pytest.mark.parametrize(
    "cuerpo",
    [
        {"serie": "tasa_pasiva_bcra", "periodo_destino": "2026-10", "importes": []},
        {"serie": "ipc", "periodo_destino": "2026-13", "importes": []},
        {"serie": "ipc", "periodo_destino": "2026-10", "importes": []},
        {
            "serie": "ipc",
            "periodo_destino": "2026-10",
            "importes": [{"periodo": "2020-01", "monto": "0.00"}],
        },
    ],
)
def test_actualizacion_invalida_es_422(cliente, cuerpo):
    assert cliente.post("/v1/actualizacion", json=cuerpo).status_code == 422


def test_un_periodo_fuera_de_la_serie_es_404(cliente):
    respuesta = cliente.post(
        "/v1/actualizacion",
        json={
            "serie": "ipc",
            "periodo_destino": "2026-10",
            "importes": [{"periodo": "2015-01", "monto": "1000.00"}],
        },
    )
    assert respuesta.status_code == 404


# --- Índice de remuneraciones (T-91) ------------------------------------------------------------

CESE_30_DE_NOVIEMBRE = date(2026, 11, 30)
"""Su mes de adquisición del derecho es 2026-12, el destino de los ejemplos de T-91."""


def _seis_decimales(valor: Decimal) -> Decimal:
    return valor.quantize(Decimal("0.000001"), rounding=ROUND_HALF_UP)


@pytest.mark.parametrize(
    ("nombre", "esquema"),
    [
        ("indice-remuneraciones.json", "SerieDeIndice"),
        ("actualizacion-remuneraciones.solicitud.json", "ActualizacionSolicitud"),
        ("actualizacion-remuneraciones.resultado.json", "ActualizacionResultado"),
    ],
)
def test_los_ejemplos_del_indice_de_remuneraciones_cumplen_el_contrato(nombre, esquema):
    assert errores_contra(esquema, ejemplo(nombre)) == []


def test_el_ejemplo_del_indice_repite_la_tabla_con_sus_escalones():
    indice = cargar_indice_remuneraciones()
    cuerpo = ejemplo("indice-remuneraciones.json")

    for punto in cuerpo["puntos"]:
        assert Decimal(punto["valor"]) == indice.mensuales[punto["periodo"]]
    # Sube en septiembre y en diciembre, y repite el valor los dos meses siguientes.
    assert [p["variacion_mensual"] for p in cuerpo["puntos"]] == [
        "0.00",
        "7.90",
        "0.00",
        "0.00",
        "5.55",
        "0.00",
        "0.00",
    ]
    assert cuerpo["fuente"] == DISPOSICIONES_INDICE[-1].fuente
    assert cuerpo["fuente_url"] == DISPOSICIONES_INDICE[-1].fuente_url


def test_el_ejemplo_de_actualizacion_da_los_coeficientes_del_haber_inicial(app):
    """Con el mes que sigue al cese como destino, cada coeficiente es el del haber inicial."""
    fuente = app.state.fuente_actualizacion
    cuerpo = ejemplo("actualizacion-remuneraciones.resultado.json")

    for importe in cuerpo["importes"]:
        coeficiente = _seis_decimales(
            fuente.coeficiente(importe["periodo"], CESE_30_DE_NOVIEMBRE, "oficial")
        )
        assert importe["coeficiente"] == format(coeficiente, "f")
        assert Decimal(importe["actualizado"]) == (
            Decimal(importe["monto"]) * coeficiente
        ).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    assert cuerpo["importes"][0]["coeficiente"] == "110.294055"
    # Mayo 2021 repite el índice de marzo.
    assert cuerpo["importes"][1]["valor_origen"] == format(fuente.indice.valor("2021-03"), "f")
    cita = fuente.cita_indice(CESE_30_DE_NOVIEMBRE)
    assert {(p["fuente"], p["fuente_url"]) for p in cuerpo["trazabilidad"]} == {cita}


def _actualizar_remuneracion(cliente, periodo: str, destino: str) -> dict:
    respuesta = cliente.post(
        "/v1/actualizacion",
        json={
            "serie": "remuneraciones",
            "periodo_destino": destino,
            "importes": [{"periodo": periodo, "monto": "100000.00"}],
        },
    )
    assert respuesta.status_code == 200, respuesta.json()
    assert errores_contra("ActualizacionResultado", respuesta.json()) == []
    return respuesta.json()


def test_actualizar_una_remuneracion_da_el_coeficiente_del_haber_inicial(cliente, app):
    """De 2016-12 a 2026-12 (cese el 30/11/2026), el coeficiente de FuenteOficial a seis
    decimales: el mismo con que el haber inicial actualiza esa remuneración."""
    fuente = app.state.fuente_actualizacion
    esperado = _seis_decimales(fuente.coeficiente("2016-12", CESE_30_DE_NOVIEMBRE, "oficial"))

    cuerpo = _actualizar_remuneracion(cliente, "2016-12", "2026-12")

    assert cuerpo["importes"][0]["coeficiente"] == format(esperado, "f") == "110.294055"
    assert cuerpo["importes"][0]["actualizado"] == "11029405.50"


@pytest.mark.parametrize(
    ("cese", "destino", "disposicion"),
    [
        (date(2026, 10, 31), "2026-11", "Disposición SSSS 10/2026"),
        (CESE_30_DE_NOVIEMBRE, "2026-12", "Disposición SSSS 15/2026"),
    ],
)
def test_la_traza_cita_la_disposicion_del_mes_de_destino(cliente, app, cese, destino, disposicion):
    """Como el haber inicial: la que rige para el mes de adquisición del derecho."""
    cuerpo = _actualizar_remuneracion(cliente, "2016-12", destino)

    citas = {(p["fuente"], p["fuente_url"]) for p in cuerpo["trazabilidad"]}
    assert citas == {app.state.fuente_actualizacion.cita_indice(cese)}
    assert cuerpo["trazabilidad"][0]["fuente"].startswith(disposicion)
    assert {p["norma"] for p in cuerpo["trazabilidad"]} == {NORMA_REMUNERACIONES}
    assert cuerpo["advertencias"] == [AVISO_REMUNERACIONES]


def test_un_mes_sin_ajuste_toma_el_valor_del_ultimo_ajuste(cliente):
    """La serie es escalonada: abril y mayo 2021 repiten el índice de marzo."""
    coeficientes = {
        mes: _actualizar_remuneracion(cliente, mes, "2026-12")["importes"][0]["coeficiente"]
        for mes in ("2021-03", "2021-04", "2021-05", "2021-06")
    }

    assert coeficientes["2021-03"] == coeficientes["2021-04"] == coeficientes["2021-05"]
    assert coeficientes["2021-06"] != coeficientes["2021-05"]


POSTERIOR_AL_INDICE = sumar_meses(cargar_indice_remuneraciones().ultimo_periodo, 1)


@pytest.mark.parametrize(
    ("periodo", "destino"), [("1969-06", "2026-12"), ("2016-12", POSTERIOR_AL_INDICE)]
)
def test_remuneraciones_fuera_de_la_serie_es_404(cliente, periodo, destino):
    """Solo meses desde 1970-01 hasta el último cargado: los valores anuales de 1950 a 1969 no se
    usan, y el mes siguiente al último todavía no lo publicó la SSSS."""
    respuesta = cliente.post(
        "/v1/actualizacion",
        json={
            "serie": "remuneraciones",
            "periodo_destino": destino,
            "importes": [{"periodo": periodo, "monto": "1000.00"}],
        },
    )

    assert respuesta.status_code == 404
    assert respuesta.json()["codigo"] == "SIN_DATOS"


# --- Índice de salarios del INDEC (T-244) ------------------------------------------------------


def _con_salarios(cliente, serie, origen, destino):
    return cliente.post(
        "/v1/actualizacion",
        json={
            "serie": serie,
            "periodo_destino": destino,
            "importes": [{"periodo": origen, "monto": "1000.00"}],
        },
    )


@pytest.mark.parametrize(
    ("serie", "origen", "destino", "actualizado"),
    [
        ("salarios_indec", "2016-10", "2026-08", "99735.50"),  # 9.973,55 / 100
        ("salarios_indec", "2026-07", "2026-08", "1027.29"),  # 9.973,55 / 9.708,64
        ("salarios_indec_2001", "2001-12", "2004-12", "1318.21"),  # 131,65 / 99,87
    ],
)
def test_actualiza_con_el_indice_de_salarios(cliente, serie, origen, destino, actualizado):
    cuerpo = _con_salarios(cliente, serie, origen, destino).json()

    assert errores_contra("ActualizacionResultado", cuerpo) == []
    assert cuerpo["totales"]["actualizado"] == actualizado
    assert cuerpo["advertencias"] == [AVISO_ACTUALIZACION]
    (insumo,) = cuerpo["trazabilidad"][1]["insumos"]
    assert insumo["dato"] == "indice_salarios"
    assert insumo["fuente_url"].startswith("https://www.indec.gob.ar/ftp/cuadros/sociedad/")


@pytest.mark.parametrize(
    ("serie", "origen", "destino", "pista"),
    [
        ("salarios_indec", "2010-05", "2026-08", "Hasta 2015-10 está la serie anterior"),
        ("salarios_indec", "2016-09", "2026-08", "Hasta 2015-10 está la serie anterior"),
        ("salarios_indec_2001", "2010-05", "2016-10", "Desde 2016-10 está la serie actual"),
        ("salarios_indec_2001", "2010-05", "2015-11", "Desde 2016-10 está la serie actual"),
    ],
)
def test_el_indice_de_salarios_no_cruza_de_una_serie_a_la_otra(
    cliente, serie, origen, destino, pista
):
    respuesta = _con_salarios(cliente, serie, origen, destino)

    assert respuesta.status_code == 404
    assert respuesta.json()["codigo"] == "SIN_DATOS"
    assert f"{pista}, y el INDEC no publicó un empalme" in respuesta.json()["mensaje"]
    assert "salarios_indec" not in respuesta.json()["mensaje"]


@pytest.mark.parametrize(
    ("serie", "periodo"), [("salarios_indec", "2099-01"), ("salarios_indec_2001", "2001-09")]
)
def test_fuera_de_las_dos_series_no_manda_a_la_otra(cliente, serie, periodo):
    origen = "2016-10" if serie == "salarios_indec" else "2001-10"
    mensaje = _con_salarios(cliente, serie, origen, periodo).json()["mensaje"]

    assert f"no tiene dato para {periodo}" in mensaje
    assert "empalme" not in mensaje


@pytest.mark.parametrize(
    ("origen", "destino", "avisa"),
    [
        ("2001-12", "2006-12", False),
        ("2001-12", "2007-01", True),
        ("2007-01", "2006-12", True),  # para atrás, el mes con reservas es el de origen
        ("2010-05", "2015-10", True),
    ],
)
def test_avisa_si_usa_indices_que_el_indec_pide_tomar_con_reservas(cliente, origen, destino, avisa):
    cuerpo = _con_salarios(cliente, "salarios_indec_2001", origen, destino).json()

    assert (AVISO_SALARIOS_CON_RESERVAS in cuerpo["advertencias"]) is avisa
    assert cuerpo["advertencias"][0] == AVISO_ACTUALIZACION
