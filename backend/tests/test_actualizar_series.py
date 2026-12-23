"""scripts/actualizar_series.py: cada tabla se actualiza por separado, sin red de verdad."""

import shutil

import pytest

from scripts import actualizar_series as script
from tablas.indices import CARPETA_DATOS, SERIES
from tablas.tasa_pasiva import ARCHIVO

RESPUESTA_BCRA = {
    "results": [{"detalle": [{"fecha": "2026-12-04", "valor": 30.5}]}],
    "metadata": {"resultset": {"count": 1}},
}


def _carpeta(tmp_path, monkeypatch):
    for definicion in SERIES.values():
        shutil.copy(CARPETA_DATOS / definicion.archivo, tmp_path / definicion.archivo)
    shutil.copy(CARPETA_DATOS / ARCHIVO, tmp_path / ARCHIVO)
    monkeypatch.setattr(script, "CARPETA_DATOS", tmp_path)
    monkeypatch.setattr(script, "_texto", _sin_respuesta)
    return tmp_path


def _sin_respuesta(url):
    raise TimeoutError("The read operation timed out")


def test_si_datos_gob_ar_no_responde_igual_actualiza_la_tasa_pasiva(tmp_path, monkeypatch, capsys):
    carpeta = _carpeta(tmp_path, monkeypatch)
    antes = {d.archivo: (carpeta / d.archivo).read_bytes() for d in SERIES.values()}

    def respuesta(url):
        if "datos.gob.ar" in url:
            raise TimeoutError("The read operation timed out")
        return RESPUESTA_BCRA

    monkeypatch.setattr(script, "_json", respuesta)

    assert script.main() == 1

    assert {d.archivo: (carpeta / d.archivo).read_bytes() for d in SERIES.values()} == antes
    assert (carpeta / ARCHIVO).read_text(encoding="utf-8") == "fecha,valor\n2026-12-04,30.5000\n"
    errores = capsys.readouterr().err
    assert "ipc_nacional.csv: no se pudo actualizar, queda como estaba" in errores
    assert "Sin actualizar: ipc_nacional.csv, ripte.csv, salarios_indec.csv." in errores


def test_una_respuesta_vacia_o_inesperada_no_pisa_ninguna_tabla(tmp_path, monkeypatch):
    carpeta = _carpeta(tmp_path, monkeypatch)
    archivos = [d.archivo for d in SERIES.values()] + [ARCHIVO]
    antes = {a: (carpeta / a).read_bytes() for a in archivos}
    monkeypatch.setattr(script, "_json", lambda url: {"data": []} if "datos.gob" in url else {})

    assert script.main() == 1

    assert {a: (carpeta / a).read_bytes() for a in archivos} == antes


# --- Índice de salarios del INDEC (T-244) ------------------------------------------------------

ENCABEZADO = (
    "periodo;IS_sector_privado_registrado;IS_sector_publico;IS_total_registrado;"
    "IS_sector_no_registrado;IS_indice_total\r\n"
)


def _archivo_del_indec():
    """El archivo como lo publica el INDEC, con los valores que ya están cargados."""
    filas = "1/9/2016;97,69;97,69;97,69;NA;NA\r\n"
    with open(CARPETA_DATOS / "salarios_indec.csv", encoding="utf-8") as tabla:
        for periodo, valor, _ in (linea.split(",") for linea in tabla.read().splitlines()[1:]):
            anio, mes = periodo.split("-")
            filas += f"1/{int(mes)}/{anio};1;1;1;1;{valor.replace('.', ',')}\r\n"
    return ENCABEZADO + filas


def _tabla(carpeta):
    return (carpeta / "salarios_indec.csv").read_text(encoding="utf-8")


def test_salarios_suma_el_mes_nuevo_del_indec(tmp_path, monkeypatch):
    carpeta = _carpeta(tmp_path, monkeypatch)
    antes = _tabla(carpeta)
    nuevo = _archivo_del_indec() + "1/1/2099;1;1;1;1;20000,5\r\n"
    monkeypatch.setattr(script, "_texto", lambda url: nuevo)

    script.actualizar_salarios()

    assert _tabla(carpeta) == antes + "2099-01,20000.5,INDEC indice_salarios.csv\n"


@pytest.mark.parametrize(
    "respuesta",
    [
        "<!DOCTYPE html>\n<html>\n<body>INDEC</body>\n</html>\n",  # 200, pero no está el archivo
        ENCABEZADO + "1/10/2016;1;1;1;1;100\r\n",  # faltan meses que ya estaban
        ENCABEZADO + "1/10/2016;1;1;1;1;(*)\r\n",
        "",
    ],
)
def test_si_el_archivo_del_indec_no_sirve_usa_datos_gob_ar(
    tmp_path, monkeypatch, capsys, respuesta
):
    carpeta = _carpeta(tmp_path, monkeypatch)
    antes = _tabla(carpeta)
    monkeypatch.setattr(script, "_texto", lambda url: respuesta)
    datos = {"data": [["2016-10-01", 999.0], ["2099-01-01", 20000.5]]}
    monkeypatch.setattr(script, "_json", lambda url: datos)

    script.actualizar_salarios()

    # Lo del INDEC queda y se suma lo que falte.
    assert _tabla(carpeta) == antes + "2099-01,20000.5,datos.gob.ar 149.1_TL_INDIIOS_OCTU_0_21\n"
    assert "se usa datos.gob.ar, porque falló el INDEC" in capsys.readouterr().err


def test_la_serie_anterior_de_salarios_no_se_descarga(tmp_path, monkeypatch):
    carpeta = _carpeta(tmp_path, monkeypatch)
    pedidas = []

    def anotar(url):
        pedidas.append(url)
        raise TimeoutError

    monkeypatch.setattr(script, "_json", anotar)
    monkeypatch.setattr(script, "_texto", anotar)
    antes = (carpeta / "salarios_indec_2001.csv").read_bytes()

    script.main()

    assert (carpeta / "salarios_indec_2001.csv").read_bytes() == antes
    assert not [url for url in pedidas if "ids=&" in url or "serie_is_2012" in url]
