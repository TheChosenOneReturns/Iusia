"""El PDF de entrega de una constancia (B-15): PDF/A-3B, con QR, sellos, trazabilidad y adjunto.

La misma constancia da siempre los mismos bytes: la fecha del documento y la del adjunto son las de
la constancia, y nada depende de la hora en que se pide. Así la huella del archivo lo identifica.
"""

import hashlib
import io
import re
from datetime import datetime
from functools import cache
from pathlib import Path

import segno
from fpdf import FPDF
from fpdf.enums import MethodReturnValue, OutputIntentSubType, XPos, YPos
from fpdf.fonts import FontFace
from fpdf.output import PDFICCProfile
from PIL import ImageCms

from documentos import contenido
from documentos.letra import MARCA, escribible

FUENTES = Path(__file__).resolve().parent / "fuentes"
FAMILIA = "Plex"

TINTA = (24, 24, 32)
GRIS = (92, 96, 110)
ACENTO = (91, 45, 184)
"""El violeta de la marca (DESIGN.md v5), más oscuro para que pase el contraste impreso."""
LINEA = (205, 207, 218)
FONDO = (244, 242, 250)

MEDIA = 4.6
"""Alto de una línea de texto de 9 pt, en milímetros."""


FECHA_DEL_PERFIL = bytes.fromhex("07ea00010001000000000000")
"""01/01/2026 00:00:00 en el formato dateTimeNumber de ICC (seis enteros de 16 bits)."""

PLATAFORMA_DEL_PERFIL = b"MSFT"
"""La plataforma de la cabecera ICC, fija: Little CMS pone la del sistema donde corre."""


@cache
def _perfil_srgb() -> bytes:
    """El perfil sRGB del intento de salida que pide PDF/A, hecho por Little CMS (vía Pillow).

    Little CMS escribe en la cabecera (bytes 24 a 35) la hora en que arma el perfil: se fija, así
    el PDF es el mismo en cualquier proceso. También escribe la plataforma (bytes 40 a 43) del
    sistema donde corre: «MSFT» en Windows y «APPL» en Linux. Se fija en «MSFT», así el PDF es el
    mismo en cualquier máquina (con «APPL», el CI daba otra huella que la del ejemplo del contrato).
    El identificador del perfil (bytes 84 a 99) va en cero, que según ICC quiere decir «sin
    calcular», así que no hay que recalcularlo."""
    perfil = bytearray(ImageCms.ImageCmsProfile(ImageCms.createProfile("sRGB")).tobytes())
    if any(perfil[84:100]):
        raise ValueError("El perfil sRGB trae identificador: habría que recalcularlo.")
    perfil[24:36] = FECHA_DEL_PERFIL
    perfil[40:44] = PLATAFORMA_DEL_PERFIL
    return bytes(perfil)


def _qr(url: str) -> io.BytesIO:
    imagen = io.BytesIO()
    segno.make(url, error="m").save(
        imagen, kind="png", scale=6, border=1, dark="#181820", light="#ffffff"
    )
    imagen.seek(0)
    return imagen


class _Documento(FPDF):
    def __init__(self, detalle: dict, avisar_marcas: bool):
        super().__init__(orientation="P", unit="mm", format="A4", enforce_compliance="PDF/A-3B")
        self.detalle = detalle
        self.avisar_marcas = avisar_marcas
        self.marcado = False
        """Si algún texto traía un caracter que la letra no tiene ni puede reemplazar."""
        self.set_margins(18, 20, 18)
        self.set_auto_page_break(auto=True, margin=20)
        self.add_font(FAMILIA, "", FUENTES / "IBMPlexSans-Regular.ttf")
        self.add_font(FAMILIA, "B", FUENTES / "IBMPlexSans-SemiBold.ttf")

    def normalize_text(self, text: str) -> str:
        """Por acá pasa todo el texto: va con los caracteres de la letra (documentos/letra.py)."""
        texto, marcado = escribible(text, self.current_font.cmap)
        self.marcado = self.marcado or marcado
        return super().normalize_text(texto)

    def multi_cell(self, w, h=None, text="", *args, align="L", **kwargs):
        """Alineado a la izquierda: justificar abre espacios enormes en las normas largas."""
        return super().multi_cell(w, h, text, *args, align=align, **kwargs)

    def file_id(self) -> str:
        """El /ID del trailer: sale de la huella del registro, no de la hora ni del azar."""
        clave = hashlib.sha256(self.detalle["huella_registro"].encode()).hexdigest()[:32].upper()
        return f"<{clave}><{clave}>"

    def header(self):
        self.set_font(FAMILIA, "", 8)
        self.set_text_color(*GRIS)
        self.set_y(9)
        self.cell(0, 4, "Iusia · Constancia de cálculo", new_x=XPos.LMARGIN, new_y=YPos.TOP)
        self.cell(0, 4, self.detalle["codigo_verificacion"], align="R")
        self.set_draw_color(*LINEA)
        self.line(self.l_margin, 14.5, self.w - self.r_margin, 14.5)
        self.set_y(20)

    def footer(self):
        self.set_y(-13)
        self.set_font(FAMILIA, "", 7.5)
        self.set_text_color(*GRIS)
        self.cell(
            0,
            4,
            f"Verificá este documento en {self.detalle['verificacion_url']}",
            new_x=XPos.LMARGIN,
            new_y=YPos.TOP,
        )
        self.cell(0, 4, f"Hoja {self.page_no()} de {{nb}}", align="R")

    # --- Bloques -----------------------------------------------------------------------------

    def titulo_de_seccion(self, texto: str):
        if self.get_y() > self.h - 45:
            self.add_page()
        self.ln(3)
        self.set_font(FAMILIA, "B", 11)
        self.set_text_color(*ACENTO)
        self.cell(0, 6, texto, new_x=XPos.LMARGIN, new_y=YPos.NEXT)
        self.set_draw_color(*ACENTO)
        self.line(self.l_margin, self.get_y(), self.l_margin + 24, self.get_y())
        self.ln(2.5)
        self.set_text_color(*TINTA)

    def parrafo(self, texto: str, tamano: float = 9, color=TINTA, negrita: bool = False):
        self.set_font(FAMILIA, "B" if negrita else "", tamano)
        self.set_text_color(*color)
        self.multi_cell(0, tamano * 0.5, texto, new_x=XPos.LMARGIN, new_y=YPos.NEXT)

    def par(self, etiqueta: str, valor: str):
        """Etiqueta a la izquierda y valor a la derecha, en una o más líneas."""
        self.set_font(FAMILIA, "B", 8.5)
        self.set_text_color(*GRIS)
        y = self.get_y()
        self.multi_cell(42, MEDIA, etiqueta, new_x=XPos.RIGHT, new_y=YPos.TOP)
        self.set_font(FAMILIA, "", 8.5)
        self.set_text_color(*TINTA)
        self.multi_cell(0, MEDIA, valor, new_x=XPos.LMARGIN, new_y=YPos.NEXT)
        self.set_y(max(self.get_y(), y + MEDIA) + 0.6)


def _portada(pdf: _Documento, detalle: dict) -> None:
    pdf.add_page()
    ancho_qr = 30
    x_qr = pdf.w - pdf.r_margin - ancho_qr
    pdf.image(_qr(detalle["verificacion_url"]), x=x_qr, y=22, w=ancho_qr)
    pdf.set_xy(x_qr, 22 + ancho_qr + 1)
    pdf.set_font(FAMILIA, "", 7)
    pdf.set_text_color(*GRIS)
    pdf.multi_cell(ancho_qr, 3.2, "Escaneá para verificar", align="C")

    pdf.set_xy(pdf.l_margin, 24)
    ancho_texto = x_qr - pdf.l_margin - 6
    pdf.set_font(FAMILIA, "", 9)
    pdf.set_text_color(*ACENTO)
    pdf.cell(ancho_texto, 5, "Constancia sellada", new_x=XPos.LMARGIN, new_y=YPos.NEXT)
    pdf.set_font(FAMILIA, "B", 20)
    pdf.set_text_color(*TINTA)
    pdf.multi_cell(
        ancho_texto,
        9,
        contenido.NOMBRES.get(detalle["calculo"], detalle["calculo"]),
        new_x=XPos.LMARGIN,
        new_y=YPos.NEXT,
    )
    pdf.set_font(FAMILIA, "", 9)
    pdf.set_text_color(*GRIS)
    linea = f"Emitida el {contenido.instante(detalle['creada'])}"
    if detalle.get("calculado_por"):
        linea += f" por {detalle['calculado_por']['nombre']}"
    pdf.multi_cell(ancho_texto, 4.6, linea, new_x=XPos.LMARGIN, new_y=YPos.NEXT)
    pdf.ln(3)

    total = contenido.total(detalle)
    if total is not None:
        etiqueta, importe = total
        y = pdf.get_y()
        pdf.set_fill_color(*FONDO)
        pdf.rect(pdf.l_margin, y, ancho_texto, 20, style="F")
        pdf.set_xy(pdf.l_margin + 4, y + 3)
        pdf.set_font(FAMILIA, "", 9)
        pdf.set_text_color(*GRIS)
        pdf.cell(ancho_texto - 8, 4.5, etiqueta, new_x=XPos.LEFT, new_y=YPos.NEXT)
        pdf.set_font(FAMILIA, "B", 18)
        pdf.set_text_color(*TINTA)
        pdf.cell(ancho_texto - 8, 9, importe, new_x=XPos.LMARGIN, new_y=YPos.NEXT)
        pdf.set_y(y + 22)
    pdf.set_y(max(pdf.get_y(), 22 + ancho_qr + 9))

    pdf.titulo_de_seccion("Código de verificación")
    pdf.parrafo(detalle["codigo_verificacion"], tamano=12, negrita=True)
    pdf.parrafo(
        "Cualquiera puede comprobar esta constancia, sin cuenta, en "
        f"{detalle['verificacion_url']}. "
        "Ahí también se puede subir este archivo: si alguien le cambió un solo carácter, no "
        "coincide con el que emitió Iusia.",
        tamano=8.5,
        color=GRIS,
    )


def _sellos(pdf: _Documento, detalle: dict) -> None:
    pdf.titulo_de_seccion("Sellos")
    filas = [
        (
            "Cálculo",
            f"{contenido.NOMBRES.get(detalle['calculo'], detalle['calculo'])} "
            f"({detalle.get('endpoint', '')})",
        ),
        ("Número en el caso", str(detalle.get("secuencia", ""))),
        (
            "Versión del motor",
            detalle["version_motor"]
            + (f" (commit {detalle['commit']})" if detalle.get("commit") else ""),
        ),
        ("Datos oficiales", f"hasta {detalle['version_datos']}"),
        ("Huella de los datos", detalle["huella_datos"]),
        ("Huella de la solicitud", detalle["huella_solicitud"]),
        ("Huella de la respuesta", detalle["huella_respuesta"]),
        ("Huella anterior", detalle["huella_anterior"]),
        ("Huella del registro", detalle["huella_registro"]),
        ("Firma Ed25519", detalle["firma"]),
    ]
    for etiqueta, valor in filas:
        pdf.par(etiqueta, valor)
    pdf.parrafo(
        f"Este PDF adjunta {contenido.ADJUNTO}: los sellos, la solicitud y la respuesta en JSON "
        "canónico (RFC 8785). Sus huellas SHA-256 son las de arriba, y la firma se comprueba con "
        "la clave pública de Iusia.",
        tamano=8,
        color=GRIS,
    )
    if pdf.avisar_marcas:
        pdf.parrafo(
            f"Este PDF no tiene letra para algunos caracteres de los datos cargados. Donde dice "
            f"{MARCA} falta uno o más: el texto completo está en {contenido.ADJUNTO}.",
            tamano=8,
        )


def _trazabilidad(pdf: _Documento, respuesta: dict) -> None:
    pasos = respuesta.get("trazabilidad") or []
    if not pasos:
        return
    pdf.titulo_de_seccion("Trazabilidad")
    for numero, paso in enumerate(pasos, start=1):
        if pdf.get_y() > pdf.h - 40:
            pdf.add_page()
        y = pdf.get_y()
        pdf.set_font(FAMILIA, "B", 9.5)
        pdf.set_text_color(*TINTA)
        ancho = pdf.w - pdf.l_margin - pdf.r_margin
        titulo = f"{numero:02d}. {paso['paso']}"
        alto = pdf.multi_cell(ancho - 45, 5, titulo, dry_run=True, output=MethodReturnValue.HEIGHT)
        pdf.multi_cell(ancho - 45, 5, titulo, new_x=XPos.RIGHT, new_y=YPos.TOP)
        pdf.multi_cell(
            45, 5, contenido.valor_del_paso(paso), align="R", new_x=XPos.LMARGIN, new_y=YPos.NEXT
        )
        pdf.set_y(max(pdf.get_y(), y + alto))
        pdf.set_x(pdf.l_margin + 5)
        pdf.set_font(FAMILIA, "", 8.5)
        pdf.multi_cell(0, 4.3, paso["formula"], new_x=XPos.LMARGIN, new_y=YPos.NEXT)
        pdf.set_x(pdf.l_margin + 5)
        pdf.set_text_color(*GRIS)
        norma = paso["norma"]
        if paso.get("fuente"):
            norma += f" · {paso['fuente']}"
        pdf.multi_cell(0, 4.3, norma, new_x=XPos.LMARGIN, new_y=YPos.NEXT)
        _valores_oficiales(pdf, paso)
        pdf.ln(1.8)


def _valores_oficiales(
    pdf: _Documento, paso: dict, titulo: str = "Valores oficiales que usó"
) -> None:
    """Los valores de tablas oficiales que usó el paso o el mes (B-12), en letra más chica."""
    insumos = paso.get("insumos") or []
    if not insumos:
        return
    pdf.set_text_color(*TINTA)
    pdf.set_x(pdf.l_margin + 5)
    pdf.set_font(FAMILIA, "B", 7.5)
    pdf.multi_cell(0, 4, titulo, new_x=XPos.LMARGIN, new_y=YPos.NEXT)
    pdf.set_font(FAMILIA, "", 7.5)
    for insumo in insumos:
        pdf.set_x(pdf.l_margin + 5)
        pdf.multi_cell(
            0, 3.7, contenido.texto_del_insumo(insumo), new_x=XPos.LMARGIN, new_y=YPos.NEXT
        )


def _criterios(pdf: _Documento, respuesta: dict) -> None:
    criterios = respuesta.get("criterios") or []
    if not criterios:
        return
    pdf.titulo_de_seccion("Criterios de interpretación")
    for criterio in criterios:
        estado = "Validado" if criterio["estado"] == "validado" else "Sin validar"
        pdf.parrafo(f"{criterio['nombre']} · {estado}", tamano=9, negrita=True)
        pdf.parrafo(criterio["descripcion"], tamano=8.5)
        pdf.parrafo(criterio["norma"], tamano=8, color=GRIS)
        pdf.ln(1.2)


def _advertencias(pdf: _Documento, respuesta: dict) -> None:
    advertencias = respuesta.get("advertencias") or []
    if not advertencias:
        return
    pdf.titulo_de_seccion("Advertencias del cálculo")
    for advertencia in advertencias:
        pdf.parrafo(f"• {advertencia}", tamano=8.5)
        pdf.ln(0.8)


def _tabla(pdf: _Documento, encabezados: list[str], filas: list[list[str]], anchos: list[float]):
    pdf.set_font(FAMILIA, "", 7.5)
    pdf.set_text_color(*TINTA)
    pdf.set_draw_color(*LINEA)
    pdf.set_fill_color(255, 255, 255)
    estilo = FontFace(family=FAMILIA, emphasis="BOLD", color=TINTA, fill_color=FONDO)
    with pdf.table(
        col_widths=anchos,
        text_align=["LEFT"] + ["RIGHT"] * (len(anchos) - 1),
        headings_style=estilo,
        line_height=4.2,
        repeat_headings=1,
        borders_layout="HORIZONTAL_LINES",
        cell_fill_mode="NONE",
    ) as tabla:
        fila = tabla.row()
        for encabezado in encabezados:
            fila.cell(encabezado)
        for datos in filas:
            fila = tabla.row()
            for dato in datos:
                fila.cell(dato)


def _detalle_mensual(pdf: _Documento, detalle: dict) -> None:
    respuesta = detalle["resultado"]
    meses = respuesta.get("meses")
    if not isinstance(meses, list) or not meses:
        return
    if detalle["calculo"] == "liquidacion":
        pdf.titulo_de_seccion("Detalle mensual")
        filas = [
            [
                m["periodo"] + (" (prescripto)" if m.get("prescripto") else ""),
                contenido.pesos(m["haber_cobrado"]),
                contenido.pesos(m["haber_reajustado"]),
                contenido.pesos(m["diferencia"]),
                contenido.decimal(m["coeficiente_interes"]),
                contenido.pesos(m["interes"]),
                contenido.pesos(m["total"]),
            ]
            for m in meses
        ]
        encabezados = [
            "Período",
            "Cobrado",
            "Reajustado",
            "Diferencia",
            "Coeficiente",
            "Interés",
            "Total",
        ]
        _tabla(pdf, encabezados, filas, [24, 25, 25, 24, 20, 23, 25])
    elif detalle["calculo"] == "movilidad":
        pdf.titulo_de_seccion("Detalle mensual")
        filas = [
            [
                m["periodo"],
                m["formula"],
                f"{contenido.decimal(m['movilidad'])} %",
                contenido.pesos(m["haber"]),
            ]
            for m in meses
        ]
        _tabla(pdf, ["Período", "Fórmula", "Movilidad", "Haber"], filas, [30, 52, 40, 52])
        for mes in meses:
            if mes.get("insumos"):
                pdf.ln(1.2)
                titulo = f"Índices del ajuste de {contenido.dia_o_mes(mes['periodo'])}"
                _valores_oficiales(pdf, mes, titulo)


def documento_pdf(detalle: dict) -> bytes:
    """El PDF de la constancia (`ConstanciaDetalle`). Siempre los mismos bytes para la misma.

    Si hubo que marcar algún caracter, se arma de nuevo con el aviso: recién al terminar se sabe."""
    pdf = _armar(detalle, avisar_marcas=False)
    if pdf.marcado:
        pdf = _armar(detalle, avisar_marcas=True)
    return _sin_hora_de_emision(bytes(pdf.output()))


def _armar(detalle: dict, avisar_marcas: bool) -> _Documento:
    pdf = _Documento(detalle, avisar_marcas)
    momento: datetime = contenido.creada(detalle)
    pdf.set_creation_date(momento)
    pdf.set_lang("es-AR")
    nombre = contenido.NOMBRES.get(detalle["calculo"], detalle["calculo"])
    pdf.set_title(f"Constancia {detalle['codigo_verificacion']} · {nombre}")
    pdf.set_subject("Constancia de cálculo previsional sellada por Iusia")
    pdf.set_creator("Iusia")
    pdf.set_producer("Iusia")
    pdf.add_output_intent(
        OutputIntentSubType.PDFA,
        "sRGB",
        "IEC 61966-2-1:1999",
        "http://www.color.org",
        PDFICCProfile(contents=_perfil_srgb(), n=3, alternate="DeviceRGB"),
        "sRGB",
    )
    _portada(pdf, detalle)
    _sellos(pdf, detalle)
    _trazabilidad(pdf, detalle["resultado"])
    _criterios(pdf, detalle["resultado"])
    _advertencias(pdf, detalle["resultado"])
    _detalle_mensual(pdf, detalle)
    pdf.embed_file(
        bytes=contenido.adjunto(detalle),
        basename=contenido.ADJUNTO,
        desc="Sellos, solicitud y respuesta de la constancia, en JSON canónico",
        mime_type="application/json",
        associated_file_relationship="Source",
        creation_date=momento,
        modification_date=momento,
    )
    return pdf


FECHAS_XMP = re.compile(rb'xmp:(CreateDate|ModifyDate|MetadataDate)="([^"]+)"')


def _sin_hora_de_emision(documento: bytes) -> bytes:
    """fpdf2 escribe en el XMP la hora en que se genera el archivo como fecha de modificación. Se
    reemplaza por la de creación (la de la constancia), del mismo largo: los desplazamientos del
    PDF no cambian y el archivo es el mismo cada vez que se pide."""
    fechas = {m.group(1): m.group(2) for m in FECHAS_XMP.finditer(documento)}
    creada = fechas[b"CreateDate"]
    for campo in (b"ModifyDate", b"MetadataDate"):
        if len(fechas[campo]) != len(creada):
            raise ValueError("Las fechas del XMP cambiaron de formato.")
        documento = documento.replace(
            b"xmp:" + campo + b'="' + fechas[campo] + b'"', b"xmp:" + campo + b'="' + creada + b'"'
        )
    return documento
