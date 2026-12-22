"""scripts/actualizar_series.py: cada tabla se actualiza por separado, sin red de verdad."""

import shutil

from tablas.indices import CARPETA_DATOS, SERIES
from tablas.tasa_pasiva import ARCHIVO

from scripts import actualizar_series as script

RESPUESTA_BCRA = {
    "results": [{"detalle": [{"fecha": "2026-12-04", "valor": 30.5}]}],
    "metadata": {"resultset": {"count": 1}},
}


def _carpeta(tmp_path, monkeypatch):
    for definicion in SERIES.values():
        shutil.copy(CARPETA_DATOS / definicion.archivo, tmp_path / definicion.archivo)
    shutil.copy(CARPETA_DATOS / ARCHIVO, tmp_path / ARCHIVO)
    monkeypatch.setattr(script, "CARPETA_DATOS", tmp_path)
    return tmp_path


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
    assert "Sin actualizar: ipc_nacional.csv, ripte.csv." in errores


def test_una_respuesta_vacia_o_inesperada_no_pisa_ninguna_tabla(tmp_path, monkeypatch):
    carpeta = _carpeta(tmp_path, monkeypatch)
    archivos = [d.archivo for d in SERIES.values()] + [ARCHIVO]
    antes = {a: (carpeta / a).read_bytes() for a in archivos}
    monkeypatch.setattr(script, "_json", lambda url: {"data": []} if "datos.gob" in url else {})

    assert script.main() == 1

    assert {a: (carpeta / a).read_bytes() for a in archivos} == antes
