"""El Excel de entrega de una constancia (B-15): las mismas partes que el PDF y fórmulas vivas.

Donde una fórmula de Excel rehace la cuenta y da lo mismo al centavo que la respuesta sellada,
la celda lleva la fórmula (con el valor sellado como resultado guardado). Si no da lo mismo, por
ejemplo porque el mes lleva un tope o una suma fija que la fórmula simple no ve, la celda lleva el
valor y la planilla lo dice. Así el perito recalcula lo que se puede, sin confiar en el programa.

Primero se arma un modelo (`Hoja` y `Celda`) y después se escribe con XlsxWriter: los tests
revisan el modelo.
"""

import io
from dataclasses import dataclass, field
from decimal import ROUND_HALF_UP, Decimal

import xlsxwriter

from documentos import contenido

CENTAVO = Decimal("0.01")
NOTA_SIN_FORMULA = (
    "Valor sellado: la fórmula simple no rehace este mes (lleva un tope o un ajuste)."
)


@dataclass(frozen=True)
class Celda:
    valor: object = None
    """Texto, Decimal o None. Con fórmula, el resultado sellado que Excel muestra antes de
    recalcular."""
    formula: str | None = None
    formato: str = "texto"
    """texto, titulo, pesos, coeficiente, porcentaje o entero."""


@dataclass
class Hoja:
    nombre: str
    anchos: list[float]
    filas: list[list[Celda]] = field(default_factory=list)

    def fila(self, *celdas: object) -> int:
        """Agrega una fila y devuelve su número en Excel (1, 2, …)."""
        self.filas.append([c if isinstance(c, Celda) else Celda(c) for c in celdas])
        return len(self.filas)

    @property
    def formulas(self) -> int:
        return sum(1 for fila in self.filas for c in fila if c.formula)


def excel_redondear(valor: float) -> Decimal:
    """ROUND(x; 2) de Excel: el número con 15 cifras significativas, redondeado lejos del cero."""
    return Decimal(f"{valor:.15g}").quantize(CENTAVO, rounding=ROUND_HALF_UP)


def _pesos(valor: str | None) -> Celda:
    return Celda(Decimal(valor) if valor is not None else None, formato="pesos")


def _texto(valor: object) -> Celda:
    return Celda("" if valor is None else str(valor))


def _titulo(valor: str) -> Celda:
    return Celda(valor, formato="titulo")


FORMATO_DEL_VALOR = {
    "pesos": "pesos",
    "porcentaje": "porcentaje",
    "indice": "indice",
    "coeficiente": "coeficiente",
}
"""El formato de celda de cada unidad de los valores oficiales."""


# --- Hojas comunes ----------------------------------------------------------------------------


def _hoja_constancia(detalle: dict) -> Hoja:
    hoja = Hoja("Constancia", [28, 90])
    nombre = contenido.NOMBRES.get(detalle["calculo"], detalle["calculo"])
    hoja.fila(_titulo(f"Constancia {detalle['codigo_verificacion']} · {nombre}"))
    hoja.fila()
    filas = [
        ("Código de verificación", detalle["codigo_verificacion"]),
        ("Verificar en", detalle["verificacion_url"]),
        ("Emitida", contenido.instante(detalle["creada"])),
        ("Calculó", (detalle.get("calculado_por") or {}).get("nombre", "")),
        ("Cálculo", f"{nombre} ({detalle.get('endpoint', '')})"),
        ("Versión del motor", detalle["version_motor"]),
        ("Commit", detalle.get("commit") or ""),
        ("Datos oficiales hasta", detalle["version_datos"]),
        ("Huella de los datos", detalle["huella_datos"]),
        ("Huella de la solicitud", detalle["huella_solicitud"]),
        ("Huella de la respuesta", detalle["huella_respuesta"]),
        ("Huella anterior", detalle["huella_anterior"]),
        ("Huella del registro", detalle["huella_registro"]),
        ("Firma Ed25519", detalle["firma"]),
    ]
    for etiqueta, valor in filas:
        hoja.fila(_texto(etiqueta), _texto(valor))
    total = contenido.total(detalle)
    if total is not None:
        etiqueta, _ = total
        ruta = contenido.TOTALES[detalle["calculo"]][0]
        hoja.fila(_texto(etiqueta), _pesos(contenido.leer(detalle["resultado"], ruta)))
    hoja.fila()
    hoja.fila(
        _texto(
            "Las fórmulas de esta planilla rehacen la cuenta donde se puede. El PDF de la misma "
            "constancia adjunta la solicitud y la respuesta en JSON."
        )
    )
    return hoja


def _hoja_trazabilidad(respuesta: dict) -> Hoja | None:
    pasos = respuesta.get("trazabilidad") or []
    if not pasos:
        return None
    hoja = Hoja("Trazabilidad", [6, 38, 20, 70, 52, 34, 34])
    hoja.fila(
        _titulo("N.º"),
        _titulo("Paso"),
        _titulo("Valor"),
        _titulo("Fórmula"),
        _titulo("Norma"),
        _titulo("Fuente"),
        _titulo("Valores oficiales"),
    )
    for numero, paso in enumerate(pasos, start=1):
        valor = (
            _pesos(paso["valor"])
            if paso["unidad"] == "pesos"
            else _texto(contenido.valor_del_paso(paso))
        )
        hoja.fila(
            Celda(numero, formato="entero"),
            _texto(paso["paso"]),
            valor,
            _texto(paso["formula"]),
            _texto(paso["norma"]),
            _texto(paso.get("fuente")),
            _texto("; ".join(i["concepto"] for i in paso.get("insumos") or [])),
        )
    return hoja


def _hoja_valores_oficiales(respuesta: dict) -> Hoja | None:
    """Un renglón por valor de las tablas oficiales, con el paso que lo usó (B-12)."""
    pasos = contenido.pasos_y_meses(respuesta)
    if not pasos:
        return None
    titulos = ("Paso o mes", "Dato", "Desde", "Hasta", "Valor", "Norma", "Fuente")
    hoja = Hoja("Valores oficiales", [38, 32, 12, 12, 20, 52, 44, 60])
    hoja.fila(*(_titulo(t) for t in (*titulos, "Enlace")))
    for nombre, insumos in pasos:
        for insumo in insumos:
            for valor in insumo["valores"]:
                hoja.fila(
                    _texto(nombre),
                    _texto(insumo["concepto"]),
                    _texto(contenido.dia_o_mes(valor["desde"])),
                    _texto(contenido.dia_o_mes(valor.get("hasta") or valor["desde"])),
                    Celda(Decimal(valor["valor"]), formato=FORMATO_DEL_VALOR[insumo["unidad"]]),
                    _texto(valor.get("norma") or insumo.get("norma")),
                    _texto(insumo.get("fuente")),
                    _texto(valor.get("fuente_url") or insumo.get("fuente_url")),
                )
    return hoja


def _hoja_criterios(respuesta: dict) -> Hoja | None:
    criterios = respuesta.get("criterios") or []
    if not criterios:
        return None
    hoja = Hoja("Criterios", [44, 16, 50, 100])
    hoja.fila(*(_titulo(t) for t in ("Criterio de interpretación", "Estado", "Norma", "Qué hace")))
    for criterio in criterios:
        estado = "Validado" if criterio["estado"] == "validado" else "Sin validar"
        hoja.fila(
            _texto(criterio["nombre"]),
            _texto(estado),
            _texto(criterio["norma"]),
            _texto(criterio["descripcion"]),
        )
    return hoja


def _hoja_advertencias(respuesta: dict) -> Hoja | None:
    advertencias = respuesta.get("advertencias") or []
    if not advertencias:
        return None
    hoja = Hoja("Advertencias", [120])
    hoja.fila(_titulo("Advertencia del cálculo"))
    for advertencia in advertencias:
        hoja.fila(_texto(advertencia))
    return hoja


# --- Hojas con fórmulas -----------------------------------------------------------------------


def _hoja_haber(respuesta: dict) -> Hoja | None:
    """PBU + PC + PAP y el haber entre los topes, solo en el régimen general."""
    componentes = respuesta.get("componentes")
    if not isinstance(componentes, dict) or respuesta.get("regimen_especial"):
        return None
    pbu, pc, pap = (Decimal(componentes[k]) for k in ("pbu", "pc", "pap"))
    sin_topes = Decimal(respuesta["haber_sin_topes"])
    minimo, maximo = Decimal(respuesta["haber_minimo"]), Decimal(respuesta["haber_maximo"])
    haber = Decimal(respuesta["haber_inicial"])
    hoja = Hoja("Haber", [36, 22, 60])
    hoja.fila(_titulo("Concepto"), _titulo("Importe"), _titulo("Cuenta"))
    hoja.fila(_texto("PBU"), Celda(pbu, formato="pesos"))
    hoja.fila(_texto("PC"), Celda(pc, formato="pesos"))
    hoja.fila(_texto("PAP"), Celda(pap, formato="pesos"))
    if pbu + pc + pap == sin_topes:
        hoja.fila(
            _texto("Haber sin topes"),
            Celda(sin_topes, "=SUM(B2:B4)", "pesos"),
            _texto("PBU + PC + PAP"),
        )
    else:
        hoja.fila(
            _texto("Haber sin topes"), Celda(sin_topes, formato="pesos"), _texto(NOTA_SIN_FORMULA)
        )
    hoja.fila(_texto("Haber mínimo"), Celda(minimo, formato="pesos"))
    hoja.fila(_texto("Haber máximo"), Celda(maximo, formato="pesos"))
    if min(maximo, max(minimo, sin_topes)) == haber:
        hoja.fila(
            _texto("Haber inicial"),
            Celda(haber, "=MIN(B7,MAX(B6,B5))", "pesos"),
            _texto("mín(máximo; máx(mínimo; haber sin topes))"),
        )
    else:
        hoja.fila(_texto("Haber inicial"), Celda(haber, formato="pesos"), _texto(NOTA_SIN_FORMULA))
    return hoja


def _hoja_liquidacion(respuesta: dict) -> Hoja | None:
    meses = respuesta.get("meses")
    if not isinstance(meses, list) or not meses:
        return None
    hoja = Hoja("Meses", [12, 18, 18, 18, 14, 18, 18, 12, 50])
    hoja.fila(
        *(
            _titulo(t)
            for t in (
                "Período",
                "Cobrado",
                "Reajustado",
                "Diferencia",
                "Coeficiente",
                "Interés",
                "Total",
                "Prescripto",
                "Nota",
            )
        )
    )
    for mes in meses:
        r = len(hoja.filas) + 1
        diferencia = Decimal(mes["diferencia"])
        coeficiente = Decimal(mes["coeficiente_interes"])
        interes, total = Decimal(mes["interes"]), Decimal(mes["total"])
        rehace = excel_redondear(float(diferencia) * (float(coeficiente) - 1)) == interes
        celda_interes = (
            Celda(interes, f"=ROUND(D{r}*(E{r}-1),2)", "pesos")
            if rehace
            else Celda(interes, formato="pesos")
        )
        celda_total = (
            Celda(total, f"=D{r}+F{r}", "pesos")
            if diferencia + interes == total
            else Celda(total, formato="pesos")
        )
        hoja.fila(
            _texto(mes["periodo"]),
            _pesos(mes["haber_cobrado"]),
            _pesos(mes["haber_reajustado"]),
            Celda(diferencia, formato="pesos"),
            Celda(coeficiente, formato="coeficiente"),
            celda_interes,
            celda_total,
            _texto("Sí" if mes.get("prescripto") else "No"),
            _texto("" if rehace else NOTA_SIN_FORMULA),
        )
    ultima = len(hoja.filas)
    totales = respuesta.get("totales") or {}
    vigentes = [m for m in meses if not m.get("prescripto")]
    fila_total = [_titulo("Totales"), Celda(), Celda()]
    for columna, campo, clave in (
        ("D", "diferencia", "capital"),
        ("F", "interes", "intereses"),
        ("G", "total", "total"),
    ):
        sellado = Decimal(totales[clave]) if clave in totales else None
        suma = sum((Decimal(m[campo]) for m in vigentes), Decimal(0))
        formula = f'=SUMIFS({columna}2:{columna}{ultima},H2:H{ultima},"No")'
        fila_total.append(
            Celda(sellado, formula, "pesos") if suma == sellado else Celda(sellado, formato="pesos")
        )
        if columna == "D":
            fila_total.append(Celda())
    hoja.fila(*fila_total)
    return hoja


def _hoja_movilidad(respuesta: dict) -> Hoja | None:
    meses = respuesta.get("meses")
    if not isinstance(meses, list) or not meses:
        return None
    hoja = Hoja("Meses", [12, 22, 14, 18, 50])
    hoja.fila(*(_titulo(t) for t in ("Período", "Fórmula", "Movilidad (%)", "Haber", "Nota")))
    hoja.fila(
        _texto(respuesta["periodo_base"]),
        _texto("haber de partida"),
        Celda(),
        _pesos(respuesta["haber_base"]),
    )
    anterior = Decimal(respuesta["haber_base"])
    for mes in meses:
        r = len(hoja.filas) + 1
        movilidad, haber = Decimal(mes["movilidad"]), Decimal(mes["haber"])
        rehace = excel_redondear(float(anterior) * (1 + float(movilidad) / 100)) == haber
        hoja.fila(
            _texto(mes["periodo"]),
            _texto(mes["formula"]),
            Celda(movilidad, formato="porcentaje"),
            Celda(haber, f"=ROUND(D{r - 1}*(1+C{r}/100),2)", "pesos")
            if rehace
            else Celda(haber, formato="pesos"),
            _texto("" if rehace else NOTA_SIN_FORMULA),
        )
        anterior = haber
    return hoja


def libro(detalle: dict) -> list[Hoja]:
    """Las hojas de la planilla de una constancia (`ConstanciaDetalle`)."""
    respuesta = detalle["resultado"]
    calculo = detalle["calculo"]
    propias = {
        "haber_inicial": _hoja_haber,
        "liquidacion": _hoja_liquidacion,
        "movilidad": _hoja_movilidad,
    }
    hojas = [_hoja_constancia(detalle)]
    if calculo in propias:
        hojas.append(propias[calculo](respuesta))
    hojas += [
        _hoja_trazabilidad(respuesta),
        _hoja_valores_oficiales(respuesta),
        _hoja_criterios(respuesta),
        _hoja_advertencias(respuesta),
    ]
    return [h for h in hojas if h is not None]


# --- Escritura --------------------------------------------------------------------------------

FORMATOS = {
    "texto": {"text_wrap": True, "valign": "top"},
    "titulo": {"bold": True, "bg_color": "#F4F2FA", "bottom": 1, "valign": "top"},
    "pesos": {"num_format": '"$" #,##0.00', "valign": "top"},
    "coeficiente": {"num_format": "0.000000", "valign": "top"},
    "indice": {"num_format": "#,##0.0000##########", "valign": "top"},
    "porcentaje": {"num_format": '0.00" %"', "valign": "top"},
    "entero": {"num_format": "0", "valign": "top"},
}


def escribir(hojas: list[Hoja], detalle: dict) -> bytes:
    """El archivo .xlsx. La misma constancia da siempre los mismos bytes."""
    salida = io.BytesIO()
    nombre = contenido.NOMBRES.get(detalle["calculo"], detalle["calculo"])
    libro_xlsx = xlsxwriter.Workbook(salida, {"in_memory": True})
    libro_xlsx.set_properties(
        {
            "title": f"Constancia {detalle['codigo_verificacion']} · {nombre}",
            "author": "Iusia",
            "created": contenido.creada(detalle).replace(tzinfo=None),
        }
    )
    formatos = {
        clave: libro_xlsx.add_format({"font_name": "Calibri", **f}) for clave, f in FORMATOS.items()
    }
    for hoja in hojas:
        planilla = libro_xlsx.add_worksheet(hoja.nombre)
        for columna, ancho in enumerate(hoja.anchos):
            planilla.set_column(columna, columna, ancho)
        planilla.freeze_panes(1, 0)
        for fila, celdas in enumerate(hoja.filas):
            for columna, celda in enumerate(celdas):
                formato = formatos[celda.formato]
                valor = float(celda.valor) if isinstance(celda.valor, Decimal) else celda.valor
                if celda.formula:
                    planilla.write_formula(fila, columna, celda.formula, formato, valor)
                elif isinstance(valor, int | float):
                    planilla.write_number(fila, columna, valor, formato)
                elif valor is None or valor == "":
                    planilla.write_blank(fila, columna, None, formato)
                else:
                    planilla.write_string(fila, columna, str(valor), formato)
    libro_xlsx.close()
    return salida.getvalue()


def documento_xlsx(detalle: dict) -> bytes:
    return escribir(libro(detalle), detalle)
