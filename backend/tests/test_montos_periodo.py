"""GET /v1/montos/{periodo} desde abril 1995 (T-95): un mes de cada tramo de las tablas, con la
norma de cada monto, y los 404 fuera de la cobertura."""

from decimal import ROUND_HALF_UP, Decimal

import pytest

from api.montos import sitio_de
from tablas.periodos import sumar_meses
from tests.contrato import ejemplo, errores_contra

CONCEPTOS = (
    "haber_minimo",
    "haber_maximo",
    "pbu",
    "base_imponible_minima",
    "base_imponible_maxima",
)


def _montos(cliente, periodo: str) -> dict:
    respuesta = cliente.get(f"/v1/montos/{periodo}")
    assert respuesta.status_code == 200, respuesta.text
    cuerpo = respuesta.json()
    assert errores_contra("Montos", cuerpo) == []
    return cuerpo


def _ochenta_por_ciento(monto: str) -> str:
    return f"{(Decimal(monto) * Decimal('0.80')).quantize(Decimal('0.01'), ROUND_HALF_UP)}"


@pytest.mark.parametrize(
    "nombre", ["montos-2026-11.json", "montos-2020-04.json", "montos-2005-09.json"]
)
def test_la_api_reproduce_los_ejemplos_dorados(cliente, nombre):
    montos = ejemplo(nombre)

    assert _montos(cliente, montos["periodo"]) == montos


def test_abril_1995_es_el_primer_mes(cliente):
    cuerpo = _montos(cliente, "1995-04")

    # Decreto 525/1995 (mínimo), Ley 24.463 art. 9 inc. 3 (máximo) y 2,5 AMPO de $ 72.
    assert [cuerpo[c] for c in CONCEPTOS] == ["150.00", "3100.00", "180.00", "216.00", "4320.00"]
    assert cuerpo["normas"]["pbu"]["norma"] == (
        "Ley 24.241 art. 20: 2,5 AMPO de $ 72 (Res. SSS 126/1995)"
    )
    assert cuerpo["normas"]["base_imponible_maxima"] == {
        "norma": "Res. SSS 126/1995 (AMPO $ 72)",
        "fuente_url": "https://www.argentina.gob.ar/normativa/nacional/norma-16852",
        "vigente_desde": "1995-04",
    }
    assert cuerpo["fuente"] == "Biblioteca Electrónica de ARCA"
    for campo in ("movilidad", "ipc_referencia", "puam", "notas", "bono_previsional", "smvm"):
        assert campo not in cuerpo


def test_febrero_2009_sigue_con_los_montos_de_julio_2008(cliente):
    cuerpo = _montos(cliente, "2009-02")

    assert cuerpo["haber_minimo"] == "690.00"  # Decreto 279/2008
    assert cuerpo["base_imponible_maxima"] == "7800.00"  # 97,50 MOPRE
    assert {n["vigente_desde"] for n in cuerpo["normas"].values()} == {"1997-04", "2008-07"}
    assert cuerpo["normas"]["pbu"]["vigente_desde"] == "1997-04"  # $ 200 desde 1997


def test_antes_de_2009_el_enlace_general_es_el_de_la_norma_del_minimo(cliente):
    # La fila vigente en 1999 es la de 1997-04, que cambió la PBU y enlaza la circular de ANSES.
    cuerpo = _montos(cliente, "1999-06")

    assert cuerpo["normas"]["pbu"]["vigente_desde"] == "1997-04"
    assert cuerpo["normas"]["haber_minimo"]["vigente_desde"] == "1995-04"
    assert cuerpo["fuente_url"] == cuerpo["normas"]["haber_minimo"]["fuente_url"]
    assert cuerpo["fuente_url"] == "https://biblioteca.afip.gob.ar/dcp/LEY_C_024463_1995_03_08"
    assert cuerpo["fuente"] == "Biblioteca Electrónica de ARCA"


def test_marzo_2009_toma_la_primera_resolucion_de_la_ley_26417(cliente):
    cuerpo = _montos(cliente, "2009-03")

    assert [cuerpo[c] for c in CONCEPTOS] == ["770.66", "5646.07", "364.10", "268.06", "8711.82"]
    normas = cuerpo["normas"]
    assert normas["haber_minimo"]["norma"] == "Res. ANSES 135/2009 arts. 5 y 6"
    assert normas["pbu"]["norma"] == "Res. ANSES 135/2009 art. 8"
    assert normas["base_imponible_minima"]["norma"] == "Res. ANSES 135/2009"
    assert {n["vigente_desde"] for n in normas.values()} == {"2009-03"}
    assert "con once centavos" in cuerpo["notas"][0]
    assert cuerpo["fuente"] == "argentina.gob.ar"
    assert "puam" not in cuerpo


def test_la_puam_rige_desde_julio_2016(cliente):
    assert "puam" not in _montos(cliente, "2016-06")

    julio = _montos(cliente, "2016-07")
    # El mínimo es el de la Res. ANSES 28/2016 (marzo); la PUAM, desde la Ley 27.260.
    assert julio["normas"]["haber_minimo"]["vigente_desde"] == "2016-03"
    assert julio["puam"] == _ochenta_por_ciento(julio["haber_minimo"]) == "3967.18"
    assert julio["normas"]["puam"]["vigente_desde"] == "2016-07"

    septiembre = _montos(cliente, "2016-09")
    assert septiembre["puam"] == _ochenta_por_ciento("5661.16") == "4528.93"
    assert septiembre["normas"]["puam"]["vigente_desde"] == "2016-09"


def test_marzo_2020_es_trimestral_y_sin_movilidad(cliente):
    cuerpo = _montos(cliente, "2020-03")

    assert cuerpo["norma"] == "Res. ANSES 76/2020"
    assert cuerpo["fuente"] == "Boletín Oficial"
    assert cuerpo["normas"]["haber_minimo"]["norma"] == "Res. ANSES 76/2020 arts. 1 y 2"
    assert cuerpo["normas"]["pbu"]["norma"] == "Res. ANSES 76/2020 art. 4"
    assert "movilidad" not in cuerpo and "bono_previsional" not in cuerpo
    assert cuerpo["smvm"]["norma"] == "Res. CNEPYSMVM 6/2019 art. 1"


def test_junio_2024_sin_movilidad_y_julio_con_la_resolucion_mensual(cliente):
    junio = _montos(cliente, "2024-06")
    assert junio["norma"] == "Res. ANSES 188/2024"
    assert "movilidad" not in junio
    assert junio["puam"] == _ochenta_por_ciento("206931.10") == "165544.88"

    julio = _montos(cliente, "2024-07")
    assert julio["movilidad"] == "4.18"
    # Desde julio 2024 la PUAM es la de la resolución, que también es el 80 % del mínimo.
    assert julio["puam"] == "172464.66" == _ochenta_por_ciento(julio["haber_minimo"])
    assert julio["normas"]["puam"]["norma"] == "Res. ANSES 320/2024"


@pytest.mark.parametrize("periodo", ["1995-03", "1990-01", "2030-01"])
def test_fuera_de_la_cobertura_responde_sin_datos(cliente, periodo):
    respuesta = cliente.get(f"/v1/montos/{periodo}")

    assert respuesta.status_code == 404
    cuerpo = respuesta.json()
    assert cuerpo["codigo"] == "SIN_DATOS"
    assert "1995-04" in cuerpo["mensaje"] and periodo in cuerpo["mensaje"]
    assert errores_contra("Error", cuerpo) == []


def test_cada_mes_de_la_cobertura_cumple_el_contrato(cliente, app):
    periodo, ultimo = "1995-04", app.state.montos.ultimo_periodo
    while periodo <= ultimo:
        cuerpo = _montos(cliente, periodo)
        assert Decimal(cuerpo["haber_minimo"]) < Decimal(cuerpo["haber_maximo"]), periodo
        assert set(cuerpo["normas"]) == set(CONCEPTOS) | ({"puam"} & set(cuerpo)), periodo
        assert all(n["vigente_desde"] <= periodo for n in cuerpo["normas"].values()), periodo
        assert ("puam" in cuerpo) == (periodo >= "2016-07"), periodo
        assert ("movilidad" in cuerpo) == (periodo >= "2024-07"), periodo
        periodo = sumar_meses(periodo, 1)


@pytest.mark.parametrize(
    ("url", "sitio"),
    [
        ("https://www.boletinoficial.gob.ar/detalleAviso/primera/1/20200318", "Boletín Oficial"),
        ("https://www.argentina.gob.ar/normativa/nacional/norma-151401/texto", "argentina.gob.ar"),
        ("https://biblioteca.afip.gob.ar/dcp/LEY_C_024463", "Biblioteca Electrónica de ARCA"),
        ("https://biblioteca.arca.gob.ar/dcp/LEY_C_027260", "Biblioteca Electrónica de ARCA"),
        (
            "https://ejbombellisuarez.com.ar/ok/index.php",
            "Copia del texto (ejbombellisuarez.com.ar)",
        ),
    ],
)
def test_la_fuente_es_el_sitio_del_enlace(url, sitio):
    assert sitio_de(url) == sitio
