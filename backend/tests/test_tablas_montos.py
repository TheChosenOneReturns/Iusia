from decimal import Decimal
from pathlib import Path

import pytest

from tablas import ErrorDeTabla, SinDatos, cargar_montos, verificar_cadena
from tablas.montos import COLUMNAS, RUTA_POR_DEFECTO
from tablas.periodos import sumar_meses
from tests.contrato import ejemplo


@pytest.fixture(scope="module")
def tabla():
    return cargar_montos()


def test_cubre_desde_julio_2024_sin_huecos(tabla):
    """Cada mes que se suma alarga la tabla; el cargador ya rechaza huecos y repetidos."""
    assert tabla.primer_periodo == "2024-07"
    assert tabla.ultimo_periodo >= "2026-12"
    meses, periodo = 1, tabla.primer_periodo
    while periodo != tabla.ultimo_periodo:
        meses, periodo = meses + 1, sumar_meses(periodo, 1)
    assert len(tabla) == meses


def test_diciembre_2026_coincide_con_la_resolucion_327_2026(tabla):
    diciembre = tabla.de("2026-12")

    assert diciembre.movilidad == Decimal("2.17")  # IPC de octubre 2026
    assert diciembre.haber_minimo == Decimal("453796.70")
    assert diciembre.haber_maximo == Decimal("3053622.04")
    assert diciembre.pbu == Decimal("207591.27")
    assert diciembre.puam == Decimal("363037.36")


def test_noviembre_2026_coincide_con_la_resolucion_304_2026(tabla):
    noviembre = tabla.de("2026-11")

    assert noviembre.norma == "Res. ANSES 304/2026"
    assert noviembre.movilidad == Decimal("1.93")
    assert noviembre.haber_minimo == Decimal("444158.46")
    assert noviembre.haber_maximo == Decimal("2988765.82")
    assert noviembre.base_imponible_minima == Decimal("149592.45")
    assert noviembre.base_imponible_maxima == Decimal("4861685.38")
    assert noviembre.pbu == Decimal("203182.22")
    assert noviembre.puam == Decimal("355326.77")


def test_noviembre_2026_coincide_con_el_ejemplo_dorado_del_contrato(tabla):
    dorado = ejemplo("montos-2026-11.json")
    noviembre = tabla.de("2026-11")

    for campo in ("haber_minimo", "haber_maximo", "pbu", "puam"):
        assert str(getattr(noviembre, campo)) == dorado[campo]
    assert str(noviembre.base_imponible_minima) == dorado["base_imponible_minima"]
    assert str(noviembre.base_imponible_maxima) == dorado["base_imponible_maxima"]
    assert str(noviembre.movilidad) == dorado["movilidad"]
    assert noviembre.ipc_referencia == dorado["ipc_referencia"]


def test_la_tabla_es_coherente_mes_a_mes(tabla):
    assert verificar_cadena(tabla) == []


def test_cada_fila_cita_norma_y_fuente(tabla):
    for fila in tabla:
        assert fila.norma.startswith("Res. ANSES ")
        assert fila.fuente
        assert fila.fuente_url.startswith("https://")


def test_la_movilidad_usa_el_ipc_de_dos_meses_antes(tabla):
    for fila in tabla:
        if fila.movilidad is not None:
            assert fila.ipc_referencia == sumar_meses(fila.periodo, -2)


def test_periodo_sin_datos(tabla):
    with pytest.raises(SinDatos):
        tabla.de("2030-01")


def test_sumar_meses_cruza_el_anio():
    assert sumar_meses("2026-01", -2) == "2025-11"
    assert sumar_meses("2025-12", 1) == "2026-01"


# --- El cargador rechaza datos fuera de formato ---------------------------------------------


def _csv_con(tmp_path: Path, transformar) -> Path:
    lineas = RUTA_POR_DEFECTO.read_text(encoding="utf-8").splitlines()
    ruta = tmp_path / "montos.csv"
    ruta.write_text("\n".join(transformar(lineas)) + "\n", encoding="utf-8")
    return ruta


def test_rechaza_columnas_distintas(tmp_path):
    ruta = _csv_con(tmp_path, lambda ls: [ls[0].replace("pbu", "PBU")] + ls[1:])

    with pytest.raises(ErrorDeTabla, match="columnas"):
        cargar_montos(ruta)


def test_rechaza_montos_con_coma_decimal(tmp_path):
    ruta = _csv_con(tmp_path, lambda ls: ls[:2] + [ls[2].replace("225454.42", '"225454,42"')])

    with pytest.raises(ErrorDeTabla, match="haber_minimo"):
        cargar_montos(ruta)


def test_rechaza_huecos_entre_periodos(tmp_path):
    ruta = _csv_con(tmp_path, lambda ls: ls[:3] + ls[4:])

    with pytest.raises(ErrorDeTabla, match="consecutivos"):
        cargar_montos(ruta)


def test_rechaza_ipc_de_referencia_incoherente(tmp_path):
    ruta = _csv_con(tmp_path, lambda ls: ls[:2] + [ls[2].replace(",2024-06,", ",2024-05,")])

    with pytest.raises(ErrorDeTabla, match="IPC de referencia"):
        cargar_montos(ruta)


def test_la_cadena_detecta_un_numero_mal_transcripto(tmp_path):
    ruta = _csv_con(tmp_path, lambda ls: ls[:5] + [ls[5].replace("252798.48", "252798.84")])

    diferencias = verificar_cadena(cargar_montos(ruta))

    assert any(d.startswith("2024-11 haber_minimo") for d in diferencias)


def test_columnas_documentadas():
    assert COLUMNAS[0] == "periodo"
    assert len(COLUMNAS) == 13
