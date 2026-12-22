"""scripts/datos_del_mes.py: la fila que propone para cada tabla mensual y la carga con controles.

Los controles fuertes rehacen con el script los datos ya cargados: cada mes de montos desde agosto
2024 y el último escalón del índice salen igual que en la norma publicada.
"""

import csv
import shutil
from datetime import date
from decimal import Decimal
from pathlib import Path

import pytest

from scripts import datos_del_mes as script
from tablas import SinDatos, cargar_montos, verificar_cadena
from tablas.garantias import cargar_bonos
from tablas.manifiesto import CARPETA_DATOS
from tablas.periodos import sumar_meses
from tablas.remuneraciones import ARCHIVO_DISPOSICIONES, cargar_disposiciones_indice

COLUMNAS_PROPUESTAS = (
    "periodo",
    "movilidad",
    "ipc_referencia",
    "haber_minimo",
    "haber_maximo",
    "base_imponible_minima",
    "base_imponible_maxima",
    "pbu",
    "puam",
)


def _filas(ruta: Path) -> list[dict[str, str]]:
    with open(ruta, encoding="utf-8", newline="") as archivo:
        return list(csv.DictReader(archivo))


def _carpeta(tmp_path: Path, *archivos: str, montos_hasta: str | None = None) -> Path:
    """Copia los CSV pedidos; con `montos_hasta`, los montos quedan cortados en ese mes."""
    for archivo in archivos:
        shutil.copy(CARPETA_DATOS / archivo, tmp_path / archivo)
    if montos_hasta:
        lineas = (CARPETA_DATOS / script.MONTOS).read_text(encoding="utf-8").splitlines(True)
        cortadas = [lineas[0]] + [linea for linea in lineas[1:] if linea[:7] <= montos_hasta]
        (tmp_path / script.MONTOS).write_text("".join(cortadas), encoding="utf-8")
    return tmp_path


REALES = {f["periodo"]: f for f in _filas(CARPETA_DATOS / script.MONTOS)}


@pytest.mark.parametrize("periodo", [p for p in REALES if p >= "2024-08"])
def test_la_cadena_reproduce_cada_resolucion_desde_agosto_2024(tmp_path, periodo):
    carpeta = _carpeta(tmp_path, "ipc_nacional.csv", montos_hasta=sumar_meses(periodo, -1))
    propuesta = script.proponer_montos(carpeta)
    assert {c: propuesta[c] for c in COLUMNAS_PROPUESTAS} == {
        c: REALES[periodo][c] for c in COLUMNAS_PROPUESTAS
    }
    assert propuesta["norma"] == propuesta["fuente_url"] == ""


def test_sin_el_ipc_de_dos_meses_antes_no_propone(tmp_path):
    carpeta = _carpeta(tmp_path, "ipc_nacional.csv", montos_hasta="2026-12")
    lineas = (carpeta / "ipc_nacional.csv").read_text(encoding="utf-8").splitlines(True)
    sin_noviembre = [linea for linea in lineas if not linea.startswith("2026-11")]
    (carpeta / "ipc_nacional.csv").write_text("".join(sin_noviembre), encoding="utf-8")
    with pytest.raises(SinDatos, match="2026-11"):
        script.proponer_montos(carpeta)


def test_cargar_montos_escribe_la_fila_de_la_resolucion(tmp_path):
    carpeta = _carpeta(tmp_path, "ipc_nacional.csv", montos_hasta="2026-11")
    real = REALES["2026-12"]

    script.cargar_montos(
        carpeta,
        Decimal(real["haber_minimo"]),
        real["norma"],
        date.fromisoformat(real["publicacion_bo"]),
        real["fuente"],
        real["fuente_url"],
    )

    assert _filas(carpeta / script.MONTOS)[-1] == real
    tabla = cargar_montos(carpeta / script.MONTOS)
    assert tabla.ultimo_periodo == "2026-12" and verificar_cadena(tabla) == []


def test_cargar_montos_no_escribe_si_el_haber_minimo_no_coincide(tmp_path):
    carpeta = _carpeta(tmp_path, "ipc_nacional.csv", montos_hasta="2026-11")
    antes = (carpeta / script.MONTOS).read_bytes()
    with pytest.raises(script.ErrorDeCarga, match=r"453796\.70"):
        script.cargar_montos(
            carpeta,
            Decimal("453796.71"),
            "Res. ANSES 327/2026",
            date(2026, 12, 1),
            "Boletín Oficial",
            "https://www.boletinoficial.gob.ar/",
        )
    assert (carpeta / script.MONTOS).read_bytes() == antes


def test_cargar_montos_pide_un_enlace_https(tmp_path):
    carpeta = _carpeta(tmp_path, "ipc_nacional.csv", montos_hasta="2026-11")
    with pytest.raises(script.ErrorDeCarga, match="https"):
        script.cargar_montos(
            carpeta, Decimal("453796.70"), "Res.", date(2026, 12, 1), "BO", "http://inseguro"
        )


def test_el_bono_propuesto_repite_el_maximo_anterior(tmp_path):
    carpeta = _carpeta(tmp_path, script.BONOS)
    ultimo = _filas(carpeta / script.BONOS)[-1]
    propuesta = script.proponer_bono(carpeta)
    assert propuesta["periodo"] == sumar_meses(ultimo["periodo"], 1)
    assert propuesta["maximo"] == ultimo["maximo"] and propuesta["articulos"] == ultimo["articulos"]
    assert propuesta["decreto"] == propuesta["fuente_url"] == ""


def test_cargar_bono(tmp_path):
    carpeta = _carpeta(tmp_path, script.BONOS)
    with pytest.raises(script.ErrorDeCarga, match="número/año"):
        script.cargar_bono(carpeta, "Decreto 12", "https://www.boletinoficial.gob.ar/")

    script.cargar_bono(
        carpeta, "1600/2026", "https://www.boletinoficial.gob.ar/x", Decimal("75000")
    )

    siguiente = sumar_meses(_filas(CARPETA_DATOS / script.BONOS)[-1]["periodo"], 1)
    bono = cargar_bonos(carpeta / script.BONOS).de(siguiente)
    assert bono.maximo == Decimal("75000.00") and bono.decreto == "1600/2026"


def test_el_escalon_reproduce_el_ultimo_publicado(tmp_path):
    """Res. SSS 3/2021: el valor trimestral es el anterior × la variación del RIPTE."""
    carpeta = _carpeta(tmp_path, "ripte.csv")
    filas = (CARPETA_DATOS / "indice_remuneraciones.csv").read_text(encoding="utf-8").splitlines()
    ultimo_escalon = max(
        f[:7] for f in filas[1:] if f[4] == "-" and f[5:7] in ("03", "06", "09", "12")
    )
    publicado = next(Decimal(f.split(",")[1]) for f in filas if f.startswith(ultimo_escalon))
    hasta = [f for f in filas if not (f[4] == "-" and f[:7] >= ultimo_escalon)]
    (carpeta / "indice_remuneraciones.csv").write_text("\n".join(hasta) + "\n", encoding="utf-8")

    escalon = script.escalon_del_indice(carpeta)

    assert escalon.periodo == ultimo_escalon
    assert abs(escalon.valor / publicado - 1) < Decimal("0.000001")


def test_sin_el_ripte_el_escalon_queda_pendiente(tmp_path):
    carpeta = _carpeta(tmp_path, "indice_remuneraciones.csv", "ripte.csv")
    escalon = script.escalon_del_indice(carpeta)
    lineas = (carpeta / "ripte.csv").read_text(encoding="utf-8").splitlines(True)
    sin_base = [linea for linea in lineas if not linea.startswith(escalon.ripte_hasta)]
    (carpeta / "ripte.csv").write_text("".join(sin_base), encoding="utf-8")

    pendiente = script.escalon_del_indice(carpeta)

    assert pendiente.periodo == escalon.periodo and pendiente.valor is None


def test_cargar_disposicion(tmp_path):
    carpeta = _carpeta(tmp_path, ARCHIVO_DISPOSICIONES)
    ruta = carpeta / ARCHIVO_DISPOSICIONES
    antes = ruta.read_bytes()
    with pytest.raises(script.ErrorDeCarga, match="posterior"):
        script.cargar_disposicion(carpeta, "2026-06", "Disp. X", "IF-1", "https://a.gob.ar/x.pdf")
    assert ruta.read_bytes() == antes

    script.cargar_disposicion(
        carpeta, "2027-03", "Disposición SSSS 3/2027", "IF-2027-1", "https://a.gob.ar/d3.pdf"
    )

    ultima = cargar_disposiciones_indice(ruta)[-1]
    assert (ultima.desde, ultima.fuente) == ("2027-03", "Disposición SSSS 3/2027, anexo IF-2027-1")


def test_informe_y_codigo_de_salida(capsys):
    """Con los datos de diciembre 2026 todo está al día; mucho después, todo vencido."""
    assert script.main(["--hoy", "2026-12-03"]) == 0
    texto = capsys.readouterr().out
    assert "Todas las tablas están al día." in texto
    assert "### Bono de " in texto and "### Índice combinado de " in texto

    assert script.main(["--hoy", "2100-01-01"]) == script.HAY_PENDIENTES
    texto = capsys.readouterr().out
    assert "| `montos_mensuales.csv` | vencido |" in texto
    assert "zona_austral" not in texto  # las tablas que cambian con una norma no vencen
