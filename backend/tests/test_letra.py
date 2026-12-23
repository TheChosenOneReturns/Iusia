"""El texto del PDF sellado, con los caracteres que tiene su letra (B-15, T-246)."""

import re
from functools import cache

import pytest
from fontTools.ttLib import TTFont
from fpdf import FPDF

import documentos.pdf as pdf
from documentos.contenido import NOMBRES
from documentos.letra import MARCA, escribible
from scripts.pdf_de_muestra import EJEMPLOS, muestras, sin_intento_de_salida
from tablas.manifiesto import CARPETA_DATOS

AVISO = "no tiene letra para algunos caracteres"


@cache
def _letra() -> frozenset[int]:
    """Los caracteres que tienen las dos letras del PDF."""
    archivos = pdf.FUENTES.glob("*.ttf")
    return frozenset.intersection(*(frozenset(TTFont(a).getBestCmap()) for a in archivos))


@pytest.mark.parametrize(
    ("pegado", "escrito"),
    [
        ("≥ 30 años y ≤ 35", ">= 30 años y <= 35"),
        ("bene\ufb01cio o\ufb01cial", "beneficio oficial"),
        ("Autos № 6", "Autos No 6"),
        ("ex\u2011ANSES", "ex-ANSES"),
        ("Sala\tII", "Sala II"),
        ("$\u202f1.000 y\u2003más", "$ 1.000 y más"),
        ("liquidacio\u0301n", "liquidación"),
        ("a\u200bb\ufeffc\u2060d\u00ade\x07f\r", "abcdef"),
        ("uno\u2028dos\ntres", "uno\ndos\ntres"),
        ("“Badaro” – ‘x’ … n.º 5 ½ € Σ", "“Badaro” – ‘x’ … n.º 5 ½ € Σ"),
        ("Łukasz Ñandú", "Łukasz Ñandú"),
        ("", ""),
    ],
)
def test_lo_que_se_pega_de_word_o_de_un_pdf_se_escribe_entero(pegado, escrito):
    assert escribible(pegado, _letra()) == (escrito, False)


@pytest.mark.parametrize(
    ("pegado", "escrito"),
    [
        ("Ana 😀", f"Ana {MARCA}"),
        ("李明 y Иван", f"{MARCA} y {MARCA}"),  # varios seguidos llevan una sola marca
        ("👨\u200d👩\u200d👧 x", f"{MARCA} x"),
        ("a ≠ b", f"a {MARCA} b"),
        ("\ue000", MARCA),
    ],
)
def test_lo_que_no_se_puede_escribir_lleva_una_marca(pegado, escrito):
    assert escribible(pegado, _letra()) == (escrito, True)


def test_todo_lo_que_escribe_sale_con_su_letra():
    """Ningún caracter de Unicode deja algo que la letra no tenga."""
    letra = _letra()
    for codigo in range(0x30000):
        if not 0xD800 <= codigo <= 0xDFFF:
            texto, _ = escribible(chr(codigo), letra)
            assert all(ord(c) in letra or c == "\n" for c in texto), hex(codigo)


def test_los_textos_de_iusia_entran_enteros():
    """Los ejemplos del contrato y las tablas: ninguno necesita la marca ni un reemplazo."""
    archivos = [*EJEMPLOS.glob("*.json"), *CARPETA_DATOS.glob("*.csv")]
    for archivo in archivos:
        texto = archivo.read_text(encoding="utf-8")
        assert escribible(texto, _letra()) == (texto, False), archivo.name


# --- En el PDF --------------------------------------------------------------------------------


def _escrito(monkeypatch, detalle: dict) -> tuple[str, "pdf._Documento"]:
    """Todo el texto que recibe fpdf2 en el PDF definitivo, y el documento."""
    textos: list[str] = []
    armados: list[pdf._Documento] = []
    original, armar = FPDF.normalize_text, pdf._armar

    def anotar(self, texto):
        textos.append(texto)
        return original(self, texto)

    def de_nuevo(detalle, avisar_marcas):
        textos.clear()
        armados.append(armar(detalle, avisar_marcas))
        return armados[-1]

    monkeypatch.setattr(FPDF, "normalize_text", anotar)
    monkeypatch.setattr(pdf, "_armar", de_nuevo)
    pdf.documento_pdf(detalle)
    return "\n".join(textos), armados[-1]


def _con_nombre(nombre: str) -> dict:
    constancia = muestras()["constancia"]
    return constancia | {"calculado_por": {"id": "usr_ficticio", "nombre": nombre}}


@pytest.mark.parametrize(
    ("nombre", "escrito", "avisa"),
    [
        ("Laura Ficticia", "por Laura Ficticia", False),
        ("Laura\u2011Inés ≥", "por Laura-Inés >=", False),
        ("Laura 😀", f"por Laura {MARCA}", True),
    ],
)
def test_el_pdf_avisa_solo_si_falta_un_caracter(monkeypatch, nombre, escrito, avisa):
    texto, documento = _escrito(monkeypatch, _con_nombre(nombre))

    assert escrito in texto
    assert (AVISO in texto) is avisa
    # fpdf2 anota acá los caracteres que salteó.
    assert [f.missing_glyphs for f in documento.fonts.values()] == [[], []]


def test_la_marca_no_cambia_el_adjunto_ni_el_determinismo():
    detalle = _con_nombre("Laura 😀")

    documento = pdf.documento_pdf(detalle)

    assert "Laura 😀".encode() in documento  # constancia.json lleva el texto como se cargó
    assert documento == pdf.documento_pdf(detalle)


# --- Las muestras que valida veraPDF en el CI -------------------------------------------------


def test_hay_una_muestra_de_cada_calculo_que_se_sella():
    constancias = muestras()

    assert {c["calculo"] for c in constancias.values()} == set(NOMBRES)
    assert {"largo-360-meses", "sin-autor", "texto-raro"} <= set(constancias)
    assert len(constancias["largo-360-meses"]["resultado"]["meses"]) == 360


def test_la_muestra_que_no_cumple_conserva_el_largo():
    """Del mismo largo, el PDF se sigue pudiendo leer: falla solo por el color."""
    original = pdf.documento_pdf(muestras()["constancia"])

    roto = sin_intento_de_salida(original)

    assert len(roto) == len(original)
    assert not re.search(rb"/OutputIntents", roto)
    with pytest.raises(ValueError, match="intento de salida"):
        sin_intento_de_salida(roto)
