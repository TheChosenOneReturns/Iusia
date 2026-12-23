"""Documentos de entrega de una constancia (B-15) y verificación pública de un archivo (B-13)."""

import json
from decimal import Decimal

import pytest
from fpdf import FPDF

from documentos import contenido
from documentos.pdf import documento_pdf
from documentos.planilla import NOTA_SIN_FORMULA, documento_xlsx, excel_redondear, libro
from persistencia.sellos import canonico, huella
from tests.contrato import RAIZ_CONTRATOS, ejemplo, errores_contra
from tests.test_reproduccion import _emitir, caso, reloj, titular  # noqa: F401 (fixtures)

CINCO_MB = 5 * 1024 * 1024


def _crudo(nombre: str) -> dict:
    """El ejemplo tal cual, con todos sus campos (sin el filtro de `ejemplo`)."""
    with open(RAIZ_CONTRATOS / "ejemplos" / nombre, encoding="utf-8") as archivo:
        return json.load(archivo)["value"]


def _detalle(calculo: str, resultado: str) -> dict:
    return _crudo("constancia.json") | {"calculo": calculo, "resultado": _crudo(resultado)}


def _documento(cliente, caso_id: str, constancia_id: str, formato: str = "pdf"):
    return cliente.get(
        f"/v1/casos/{caso_id}/constancias/{constancia_id}/documento", params={"formato": formato}
    )


# --- Descarga ---------------------------------------------------------------------------------


def test_el_pdf_de_una_constancia_es_pdf_a_con_su_adjunto(titular, caso):  # noqa: F811
    constancia = _emitir(
        titular, caso["id"], "haber_inicial", ejemplo("haber-inicial.solicitud.json")
    )

    respuesta = _documento(titular, caso["id"], constancia["id"])

    assert respuesta.status_code == 200, respuesta.text
    assert respuesta.headers["content-type"] == "application/pdf"
    codigo = constancia["codigo_verificacion"]
    assert respuesta.headers["content-disposition"] == f'attachment; filename="iusia-{codigo}.pdf"'
    pdf = respuesta.content
    assert respuesta.headers["x-iusia-huella"] == huella(pdf)
    assert pdf.startswith(b"%PDF-")
    assert b"<pdfaid:part>3</pdfaid:part>" in pdf
    assert b"<pdfaid:conformance>B</pdfaid:conformance>" in pdf
    # El adjunto va sin comprimir: los mismos bytes que dan las huellas de la constancia.
    detalle = titular.get(f"/v1/casos/{caso['id']}/constancias/{constancia['id']}").json()
    adjunto = contenido.adjunto(detalle)
    assert adjunto in pdf
    leido = json.loads(adjunto)
    assert huella(canonico(leido["solicitud"])) == constancia["huella_solicitud"]
    assert huella(canonico(leido["respuesta"])) == constancia["huella_respuesta"]


def test_la_misma_constancia_da_siempre_el_mismo_archivo(titular, caso, reloj):  # noqa: F811
    constancia = _emitir(
        titular, caso["id"], "haber_inicial", ejemplo("haber-inicial.solicitud.json")
    )

    primero = _documento(titular, caso["id"], constancia["id"]).content
    reloj.adelantar(hours=1)
    segundo = _documento(titular, caso["id"], constancia["id"]).content
    xlsx = _documento(titular, caso["id"], constancia["id"], "xlsx")

    assert primero == segundo
    assert xlsx.status_code == 200
    assert xlsx.content.startswith(b"PK")
    assert xlsx.content == _documento(titular, caso["id"], constancia["id"], "xlsx").content


def test_sin_sesion_no_hay_documento(app, titular, caso):  # noqa: F811
    from fastapi.testclient import TestClient

    constancia = _emitir(
        titular, caso["id"], "haber_inicial", ejemplo("haber-inicial.solicitud.json")
    )
    anonimo = TestClient(app, base_url="https://testserver")

    assert _documento(anonimo, caso["id"], constancia["id"]).status_code == 401
    assert _documento(titular, caso["id"], "cst_inexistente0").status_code == 404


# --- Verificación pública ---------------------------------------------------------------------


def _verificar(cliente, codigo: str, archivo: bytes, tipo: str = "application/pdf"):
    return cliente.post(
        f"/v1/verificacion/{codigo}/documento", content=archivo, headers={"Content-Type": tipo}
    )


def test_el_archivo_original_coincide_y_uno_editado_no(app, titular, caso):  # noqa: F811
    from fastapi.testclient import TestClient

    constancia = _emitir(
        titular, caso["id"], "liquidacion", ejemplo("liquidacion-galleta.solicitud.json")
    )
    pdf = _documento(titular, caso["id"], constancia["id"]).content
    publico = TestClient(app, base_url="https://testserver")
    codigo = constancia["codigo_verificacion"]

    original = _verificar(publico, codigo, pdf)
    editado = bytearray(pdf)
    editado[len(editado) // 2] ^= 0x01
    cambiado = _verificar(publico, codigo, bytes(editado))

    assert original.status_code == 200
    cuerpo = original.json()
    assert errores_contra("VerificacionDocumento", cuerpo) == []
    assert (cuerpo["coincide"], cuerpo["formato"], cuerpo["huella"]) == (True, "pdf", huella(pdf))
    assert cambiado.json() == {
        "codigo_verificacion": codigo,
        "huella": huella(bytes(editado)),
        "coincide": False,
    }
    # Sin datos personales ni importes.
    assert set(cuerpo) == {"codigo_verificacion", "huella", "coincide", "formato", "emitido"}


def test_el_excel_tambien_se_verifica(app, titular, caso):  # noqa: F811
    from fastapi.testclient import TestClient

    constancia = _emitir(
        titular, caso["id"], "haber_inicial", ejemplo("haber-inicial.solicitud.json")
    )
    xlsx = _documento(titular, caso["id"], constancia["id"], "xlsx").content

    tipo = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    cuerpo = _verificar(
        TestClient(app, base_url="https://testserver"),
        constancia["codigo_verificacion"],
        xlsx,
        tipo,
    ).json()

    assert (cuerpo["coincide"], cuerpo["formato"]) == (True, "xlsx")


def test_un_archivo_que_nunca_se_entrego_no_coincide(titular, caso):  # noqa: F811
    constancia = _emitir(
        titular, caso["id"], "haber_inicial", ejemplo("haber-inicial.solicitud.json")
    )

    cuerpo = _verificar(titular, constancia["codigo_verificacion"], b"%PDF-1.7 otro").json()

    assert cuerpo["coincide"] is False


@pytest.mark.parametrize(
    ("codigo", "archivo", "estado"),
    [
        ("ZZZZZZZZZZZZ-ZZZZZZZZ", b"%PDF", 404),
        (None, b"", 422),
        (None, b"x" * (10 * 1024 * 1024 + 1), 422),
    ],
)
def test_errores_de_la_verificacion(titular, caso, codigo, archivo, estado):  # noqa: F811
    constancia = _emitir(
        titular, caso["id"], "haber_inicial", ejemplo("haber-inicial.solicitud.json")
    )

    respuesta = _verificar(titular, codigo or constancia["codigo_verificacion"], archivo)

    assert respuesta.status_code == estado


# --- Contenido --------------------------------------------------------------------------------


def test_una_liquidacion_larga_entra_en_un_archivo_de_menos_de_5_mb():
    detalle = _detalle("liquidacion", "liquidacion-badaro.resultado.json")
    meses = detalle["resultado"]["meses"]
    detalle["resultado"] = detalle["resultado"] | {"meses": (meses * 30)[:360]}

    pdf = documento_pdf(detalle)
    xlsx = documento_xlsx(detalle)

    assert len(pdf) < CINCO_MB and len(xlsx) < CINCO_MB


def test_la_planilla_de_la_liquidacion_rehace_cada_interes_con_una_formula():
    detalle = _detalle("liquidacion", "liquidacion-pagos.resultado.json")

    (meses,) = [h for h in libro(detalle) if h.nombre == "Meses"]

    for fila in meses.filas[1:-1]:
        diferencia, coeficiente, interes = fila[3].valor, fila[4].valor, fila[5]
        assert interes.formula and interes.formula.startswith("=ROUND(D")
        assert excel_redondear(float(diferencia) * (float(coeficiente) - 1)) == interes.valor
    totales = meses.filas[-1]
    assert [c.formula for c in totales[3:7] if c.formula] == [
        '=SUMIFS(D2:D9,H2:H9,"No")',
        '=SUMIFS(F2:F9,H2:H9,"No")',
        '=SUMIFS(G2:G9,H2:H9,"No")',
    ]
    sellado = _crudo("liquidacion-pagos.resultado.json")["totales"]
    assert totales[6].valor == Decimal(sellado["total"])


def test_un_mes_que_la_formula_no_rehace_lleva_el_valor_y_la_nota():
    detalle = _detalle("movilidad", "movilidad-badaro.resultado.json")

    (meses,) = [h for h in libro(detalle) if h.nombre == "Meses"]

    notas = [fila for fila in meses.filas if fila[-1].valor == NOTA_SIN_FORMULA]
    assert len(notas) == 1  # enero 2006: Badaro multiplica por el cociente de índices
    assert notas[0][3].formula is None


def test_el_haber_se_rehace_entre_los_topes():
    detalle = _detalle("haber_inicial", "haber-inicial.resultado.json")

    (haber,) = [h for h in libro(detalle) if h.nombre == "Haber"]

    formulas = [f[1].formula for f in haber.filas if f[1].formula]
    assert formulas == ["=SUM(B2:B4)", "=MIN(B7,MAX(B6,B5))"]
    assert haber.filas[-1][1].valor == Decimal("1253182.22")


def test_las_hojas_comunes_y_las_tablas_usadas():
    detalle = _detalle("haber_inicial", "haber-inicial.resultado.json")

    nombres = [h.nombre for h in libro(detalle)]

    assert nombres[:4] == ["Constancia", "Haber", "Trazabilidad", "Valores oficiales"]
    assert "Criterios" in nombres and "Advertencias" in nombres


def test_el_perfil_de_color_no_depende_de_la_maquina(monkeypatch):
    """Little CMS escribe la plataforma del sistema («MSFT», «APPL»): el PDF la lleva fija."""
    from PIL import ImageCms

    import documentos.pdf as pdf

    original = ImageCms.ImageCmsProfile.tobytes

    def como_en_linux(perfil):
        crudo = bytearray(original(perfil))
        crudo[40:44] = b"APPL"
        return bytes(crudo)

    pdf._perfil_srgb.cache_clear()
    monkeypatch.setattr(ImageCms.ImageCmsProfile, "tobytes", como_en_linux)
    try:
        assert pdf._perfil_srgb()[40:44] == b"MSFT"
    finally:
        pdf._perfil_srgb.cache_clear()


def test_el_ejemplo_del_contrato_es_la_huella_del_pdf_de_la_constancia_de_ejemplo():
    """verificacion-documento.json salió de este mismo PDF: si cambia el documento, cambia."""
    verificacion = _crudo("verificacion-documento.json")

    assert errores_contra("VerificacionDocumento", verificacion) == []
    assert verificacion["codigo_verificacion"] == _crudo("constancia.json")["codigo_verificacion"]
    assert verificacion["huella"] == huella(documento_pdf(_crudo("constancia.json")))


def test_el_frontend_puede_leer_el_nombre_y_la_huella_del_documento(cliente):
    """La descarga es un fetch con la sesión: sin exponerlos, el navegador no los deja leer."""
    respuesta = cliente.get("/v1/salud", headers={"Origin": "http://localhost:5173"})

    expuestas = respuesta.headers["Access-Control-Expose-Headers"].lower()
    assert "content-disposition" in expuestas and "x-iusia-huella" in expuestas


@pytest.mark.parametrize("renglones", [1, 2, 3])
def test_un_titulo_largo_no_se_escribe_encima_de_la_formula(monkeypatch, renglones):
    """El título de un paso puede ocupar varios renglones: la fórmula va debajo del último."""
    detalle = _detalle("haber_inicial", "haber-inicial.resultado.json")
    paso = detalle["resultado"]["trazabilidad"][0] | {
        "paso": " ".join(["Remuneraciones actualizadas del régimen"] * (2 * renglones - 1)),
        "formula": "La fórmula",
    }
    detalle["resultado"] = detalle["resultado"] | {"trazabilidad": [paso]}
    lugares = {}
    original = FPDF.multi_cell

    def anotar(self, w, h=None, text="", *args, **kwargs):
        if not kwargs.get("dry_run"):
            lugares[text] = self.get_y()
        return original(self, w, h, text, *args, **kwargs)

    monkeypatch.setattr(FPDF, "multi_cell", anotar)
    documento_pdf(detalle)

    alto = lugares["La fórmula"] - lugares[f"01. {paso['paso']}"]
    assert round(alto, 6) == 5 * renglones
