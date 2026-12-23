"""Manifiesto de datos (huella de cada CSV) y reglas de frescura."""

import json
from datetime import date

import pytest

from scripts import estado_datos
from tablas.frescura import (
    REGLAS,
    Frescura,
    con_rezago,
    diaria,
    estado_general,
    evaluar_frescura,
    historica,
    mes_en_curso,
    vigencia,
)
from tablas.manifiesto import CARPETA_DATOS, Manifiesto, TablaDeDatos, generar_manifiesto

# --- Manifiesto --------------------------------------------------------------------------------


def test_el_manifiesto_lista_cada_csv_en_orden():
    manifiesto = generar_manifiesto()

    archivos = [t.archivo for t in manifiesto.tablas]
    assert archivos == sorted(r.name for r in CARPETA_DATOS.glob("*.csv"))
    assert all(len(t.sha256) == 64 for t in manifiesto.tablas)
    assert len(manifiesto.huella) == 64


def test_el_manifiesto_describe_la_cobertura_de_cada_tabla():
    manifiesto = generar_manifiesto()

    montos = manifiesto.tabla("montos_mensuales.csv")
    assert montos.desde == "2024-07"
    assert montos.filas >= 30
    # La primera columna mezcla años (1950) y meses (1970-01): el orden ISO sigue sirviendo.
    assert manifiesto.tabla("indice_remuneraciones.csv").desde == "1950"
    assert manifiesto.tabla("tasa_pasiva_bcra.csv").desde == "1995-04-01"


def test_la_huella_no_depende_del_fin_de_linea(tmp_path):
    lf, crlf = tmp_path / "lf", tmp_path / "crlf"
    lf.mkdir()
    crlf.mkdir()
    (lf / "serie.csv").write_bytes(b"periodo,valor\n2026-01,1.5\n2026-02,1.6\n")
    (crlf / "serie.csv").write_bytes(b"periodo,valor\r\n2026-01,1.5\r\n2026-02,1.6\r\n")

    assert generar_manifiesto(lf).huella == generar_manifiesto(crlf).huella
    assert generar_manifiesto(lf).tabla("serie.csv") == TablaDeDatos(
        archivo="serie.csv",
        sha256=generar_manifiesto(crlf).tabla("serie.csv").sha256,
        filas=2,
        desde="2026-01",
        hasta="2026-02",
    )


def test_la_huella_cambia_si_cambia_un_dato(tmp_path):
    archivo = tmp_path / "serie.csv"
    archivo.write_text("periodo,valor\n2026-01,1.5\n", encoding="utf-8")
    antes = generar_manifiesto(tmp_path).huella

    archivo.write_text("periodo,valor\n2026-01,1.6\n", encoding="utf-8")

    assert generar_manifiesto(tmp_path).huella != antes


def test_tabla_inexistente_en_el_manifiesto():
    with pytest.raises(KeyError):
        generar_manifiesto().tabla("dolar.csv")


# --- Reglas de frescura -----------------------------------------------------------------------


def test_cada_csv_tiene_su_regla_de_frescura():
    """Una tabla nueva obliga a decidir cuándo vence."""
    assert set(REGLAS) == {r.name for r in CARPETA_DATOS.glob("*.csv")}


@pytest.mark.parametrize(
    ("hasta", "hoy", "estado"),
    [
        ("2026-11", date(2026, 12, 5), "vencido"),
        ("2026-12", date(2026, 12, 5), "al_dia"),
        ("2026-12", date(2026, 12, 24), "al_dia"),
        ("2026-12", date(2026, 12, 25), "aviso"),
        ("2027-01", date(2026, 12, 25), "al_dia"),
    ],
)
def test_montos_cubren_el_mes_en_curso(hasta, hoy, estado):
    assert mes_en_curso()(hasta, hoy)[0] == estado


@pytest.mark.parametrize(
    ("hasta", "estado"),
    [("2026-12-05", "al_dia"), ("2026-12-02", "al_dia"), ("2026-12-01", "aviso")],
)
def test_tasa_pasiva_admite_un_fin_de_semana(hasta, estado):
    assert diaria(dias_aviso=3, dias_vencido=7)(hasta, date(2026, 12, 5))[0] == estado


def test_tasa_pasiva_vence_a_la_semana():
    estado, detalle = diaria(dias_aviso=3, dias_vencido=7)("2026-11-27", date(2026, 12, 5))

    assert estado == "vencido"
    assert "hace 8 días" in detalle


@pytest.mark.parametrize(
    ("hasta", "hoy", "estado"),
    [
        ("2026-10", date(2026, 12, 5), "al_dia"),  # el de noviembre sale a mediados de diciembre
        ("2026-10", date(2026, 12, 20), "aviso"),
        ("2026-11", date(2026, 12, 20), "al_dia"),
        ("2026-09", date(2026, 12, 5), "vencido"),
    ],
)
def test_ipc_con_rezago_de_un_mes(hasta, hoy, estado):
    assert con_rezago(meses_vencido=2, meses_aviso=1)(hasta, hoy)[0] == estado


@pytest.mark.parametrize(
    ("hasta", "hoy", "estado"),
    [
        ("2026-10", date(2026, 12, 23), "al_dia"),
        ("2026-09", date(2026, 12, 23), "al_dia"),  # el INDEC publica M a mediados de M+2
        ("2026-09", date(2026, 12, 25), "aviso"),
        ("2026-07", date(2026, 12, 25), "aviso"),  # lo que tiene datos.gob.ar, el respaldo
        ("2026-06", date(2026, 12, 1), "vencido"),
    ],
)
def test_indice_de_salarios_con_margen_para_la_fuente_de_respaldo(hasta, hoy, estado):
    assert REGLAS["salarios_indec.csv"](hasta, hoy)[0] == estado


@pytest.mark.parametrize(
    ("hasta", "hoy", "estado"),
    [
        ("2027-02", date(2026, 12, 5), "al_dia"),
        ("2027-01", date(2026, 12, 20), "aviso"),  # cubre hasta el 31/01: 42 días
        ("2026-12", date(2026, 12, 5), "aviso"),
        ("2026-11", date(2026, 12, 1), "vencido"),
    ],
)
def test_indice_de_remuneraciones_publica_meses_futuros(hasta, hoy, estado):
    assert vigencia()(hasta, hoy)[0] == estado


def test_las_tablas_historicas_no_vencen():
    assert historica("2008-07", date(2040, 1, 1))[0] == "historica"


def test_tabla_sin_regla_o_vacia():
    manifiesto = Manifiesto(
        (
            TablaDeDatos("nueva.csv", "0" * 64, 3, "2026-01", "2026-03"),
            TablaDeDatos("montos_mensuales.csv", "0" * 64, 0, None, None),
        )
    )

    estados = {f.archivo: f.estado for f in evaluar_frescura(manifiesto, date(2026, 12, 5))}

    assert estados == {"nueva.csv": "aviso", "montos_mensuales.csv": "vencido"}


def test_estado_general_es_el_peor():
    def frescura(estado):
        return Frescura("x.csv", estado, "2026-12", "")

    assert estado_general([frescura("historica"), frescura("al_dia")]) == "al_dia"
    assert estado_general([frescura("al_dia"), frescura("aviso")]) == "aviso"
    assert estado_general([frescura("aviso"), frescura("vencido")]) == "vencido"
    assert estado_general([]) == "al_dia"


def test_los_datos_del_repo_estaban_al_dia_el_5_de_diciembre_de_2026():
    frescuras = evaluar_frescura(generar_manifiesto(), date(2026, 12, 5))

    assert estado_general(frescuras) == "al_dia", [f for f in frescuras if f.estado != "al_dia"]


def test_sin_actualizar_los_datos_vencen():
    frescuras = evaluar_frescura(generar_manifiesto(), date(2035, 1, 1))

    assert estado_general(frescuras) == "vencido"


# --- scripts/estado_datos.py ------------------------------------------------------------------


@pytest.fixture
def datos_de_prueba(tmp_path, monkeypatch):
    (tmp_path / "montos_mensuales.csv").write_text(
        "periodo,haber_minimo\n2026-11,1.00\n2026-12,1.00\n", encoding="utf-8"
    )
    (tmp_path / "isbic.csv").write_text("periodo,indice\n1988-01,40.336\n", encoding="utf-8")
    monkeypatch.setattr(estado_datos, "CARPETA_DATOS", tmp_path)
    return tmp_path


def test_script_al_dia_sale_con_cero(datos_de_prueba, capsys):
    assert estado_datos.main(["--hoy", "2026-12-05"]) == 0
    salida = capsys.readouterr().out
    assert "Estado general: al día" in salida
    assert "montos_mensuales.csv" in salida


def test_script_con_aviso_falla_solo_en_modo_estricto(datos_de_prueba, capsys):
    assert estado_datos.main(["--hoy", "2026-12-26"]) == 0
    assert estado_datos.main(["--hoy", "2026-12-26", "--estricto"]) == 1


def test_script_con_tabla_vencida_sale_con_uno_y_en_json(datos_de_prueba, capsys):
    assert estado_datos.main(["--hoy", "2027-02-01", "--json"]) == 1

    datos = json.loads(capsys.readouterr().out)
    assert datos["estado"] == "vencido"
    assert datos["hoy"] == "2027-02-01"
    assert len(datos["huella"]) == 64
    assert {t["archivo"]: t["estado"] for t in datos["tablas"]} == {
        "isbic.csv": "historica",
        "montos_mensuales.csv": "vencido",
    }


@pytest.mark.parametrize(
    ("hasta", "texto"),
    [
        ("2026-12-10", "Último dato del 2026-12-10."),
        ("2026-12-09", "Último dato del 2026-12-09."),
        ("2026-12-08", "Último dato del 2026-12-08, hace 1 día."),
        ("2026-12-07", "Último dato del 2026-12-07, hace 2 días."),
    ],
)
def test_la_tasa_publicada_por_adelantado_no_dice_dias_negativos(hasta, texto):
    assert diaria(dias_aviso=3, dias_vencido=7)(hasta, date(2026, 12, 9)) == ("al_dia", texto)
