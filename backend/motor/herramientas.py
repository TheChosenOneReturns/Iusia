"""Calculadoras sueltas (guía del backend para el lanzamiento, B-25): intereses y actualización.

Intereses: cada importe se lleva de su fecha a la de liquidación con la tasa pasiva promedio del
BCRA (Comunicado P 14.290), la que fijó la Corte en Spitale (2004) para las deudas previsionales. El
coeficiente es el índice a la fecha de liquidación dividido por el índice a la fecha del importe,
con seis decimales, como en la liquidación de sentencias: interés = monto × (coeficiente − 1).
Con `tasa` de ARCA (resarcitoria o punitoria, Ley 11.683 arts. 37 y 52), el interés es simple, con
la tasa de cada período, como en la calculadora oficial de ARCA (motor/criterios_interes.py).

Actualización: cada importe se lleva de su período al de destino con una serie oficial (IPC, RIPTE,
ISBIC, el índice de salarios del INDEC o el de remuneraciones): coeficiente = valor del período de
destino / valor del período de origen, con seis decimales, y actualizado = monto × coeficiente. Con
todas menos la última es aritmética sobre la serie: no aplica una norma propia ni un criterio
judicial. El índice de remuneraciones es el que usa el haber inicial (Ley 24.241 art. 24 inc. a):
con el mes que sigue al cese como destino, el coeficiente es el de cada remuneración, redondeado a
seis decimales.
"""

from dataclasses import dataclass, replace
from datetime import date
from decimal import ROUND_HALF_UP, Decimal

from motor import formato
from motor.criterios_interes import (
    AVISO_ADICIONAL,
    AVISO_ARCA,
    FUENTE_ARCA,
    FUENTE_URL_ARCA,
    NORMA_ARCA,
    NORMA_SPITALE,
    PASIVA_BCRA,
    TASAS,
    AdicionalDelTitulo,
    TasaDeArca,
    normas_aplicadas,
    paso_del_adicional,
    tasa_de_interes,
)
from motor.insumos import Insumo, Uso, insumo
from motor.movilidad import nombre_de_periodo
from motor.tipos import ErrorDeSolicitud, Paso, texto_decimal, texto_monto
from tablas.indices import SALARIOS_CON_RESERVAS_DESDE, Serie
from tablas.remuneraciones import disposicion_del_periodo
from tablas.tasa_pasiva import FUENTE, FUENTE_URL, TasaPasiva
from tablas.tasas_arca import TablaTasasArca

MAXIMO_IMPORTES = 600
DIGITOS_COEFICIENTE = Decimal("0.000001")
SERIES_ACTUALIZACION = (
    "ipc",
    "ripte",
    "isbic",
    "remuneraciones",
    "salarios_indec",
    "salarios_indec_2001",
)
DATO_DE_LA_SERIE = {
    "remuneraciones": "indice_remuneraciones",
    "salarios_indec": "indice_salarios",
    "salarios_indec_2001": "indice_salarios",
}
"""El nombre de la serie en los insumos, cuando no es el mismo."""
NORMA_ACTUALIZACION = "Cálculo aritmético sobre la serie oficial; no aplica una norma propia"
NORMA_REMUNERACIONES = (
    "Ley 24.241 art. 24 inc. a) · Ley 26.417 art. 2 (texto de la Ley 27.609 art. 4) · Res. SSS "
    "2-E/2018 art. 3: índice del mes de adquisición del derecho / índice del mes devengado"
)
AVISO_INTERESES = (
    "Los intereses son simples sobre cada importe, con la tasa pasiva del BCRA (Spitale). No "
    "descuenta pagos a cuenta ni retenciones: para una sentencia, usá la liquidación."
)
AVISO_INTERESES_ARCA = (
    "Los intereses son simples sobre cada importe, con la tasa de ARCA de cada período, como en su "
    "calculadora oficial. Esa calculadora cuenta en coma flotante: en un período cuyo interés cae "
    "justo en medio centavo puede dar un centavo menos. No descuenta pagos a cuenta ni retenciones."
)
AVISO_ACTUALIZACION = (
    "La actualización por índice es una herramienta de cálculo: no es la movilidad legal ni un "
    "criterio judicial. Para el haber, usá la movilidad o la liquidación."
)
AVISO_REMUNERACIONES = (
    "El índice de remuneraciones da el coeficiente del haber inicial si el período de destino es "
    "el mes del día siguiente al cese (un cese el 30/11/2026 toma 2026-12). El haber inicial, "
    "además, topea cada remuneración con la base imponible máxima y no redondea el coeficiente, "
    "así que puede diferir en centavos. No es la movilidad del haber ya otorgado."
)
AVISO_SALARIOS_CON_RESERVAS = (
    "La cuenta usa índices de salarios de 2007 a 2015. El INDEC pide tomar con reservas las series "
    "que publicó después del primer trimestre de 2007 y hasta fin de 2015."
)


def _coeficiente(valor: Decimal) -> Decimal:
    return valor.quantize(DIGITOS_COEFICIENTE, rounding=ROUND_HALF_UP)


def validar_importes(importes: tuple) -> None:
    if not importes:
        raise ErrorDeSolicitud("Falta al menos un importe.", "importes")
    if len(importes) > MAXIMO_IMPORTES:
        raise ErrorDeSolicitud(f"Hasta {MAXIMO_IMPORTES} importes por solicitud.", "importes")
    for i, importe in enumerate(importes):
        if importe.monto <= 0:
            raise ErrorDeSolicitud(
                f"El importe {i + 1} tiene que ser mayor que cero.", f"importes.{i}.monto"
            )


# --- Intereses --------------------------------------------------------------------------------


@dataclass(frozen=True)
class ImporteFechado:
    fecha: date
    monto: Decimal
    concepto: str | None = None


@dataclass(frozen=True)
class SolicitudIntereses:
    fecha_liquidacion: date
    importes: tuple[ImporteFechado, ...]
    tasa: str = "pasiva_bcra"
    adicional: AdicionalDelTitulo | None = None
    """El adicional mensual que ordena la sentencia, sobre la tasa pasiva (issue #290)."""


@dataclass(frozen=True)
class ImporteConInteres:
    importe: ImporteFechado
    coeficiente: Decimal
    interes: Decimal

    @property
    def total(self) -> Decimal:
        return self.importe.monto + self.interes

    def a_contrato(self) -> dict:
        datos = {"fecha": self.importe.fecha.isoformat(), "monto": texto_monto(self.importe.monto)}
        if self.importe.concepto:
            datos["concepto"] = self.importe.concepto
        return datos | {
            "coeficiente": format(self.coeficiente, "f"),
            "interes": texto_monto(self.interes),
            "total": texto_monto(self.total),
        }


@dataclass(frozen=True)
class ResultadoIntereses:
    tasa: str
    fecha_liquidacion: date
    importes: tuple[ImporteConInteres, ...]
    trazabilidad: tuple[Paso, ...]
    advertencias: tuple[str, ...]
    version_datos: str

    @property
    def capital(self) -> Decimal:
        return sum((i.importe.monto for i in self.importes), Decimal(0))

    @property
    def intereses(self) -> Decimal:
        return sum((i.interes for i in self.importes), Decimal(0))

    def a_contrato(self) -> dict:
        """Esquema InteresesResultado de contracts/openapi.yaml."""
        return {
            "tasa": self.tasa,
            "fecha_liquidacion": self.fecha_liquidacion.isoformat(),
            "importes": [i.a_contrato() for i in self.importes],
            "totales": {
                "capital": texto_monto(self.capital),
                "intereses": texto_monto(self.intereses),
                "total": texto_monto(self.capital + self.intereses),
            },
            "trazabilidad": [p.a_contrato() for p in self.trazabilidad],
            "advertencias": list(self.advertencias),
            "version_datos": self.version_datos,
        }


def calcular_intereses(
    s: SolicitudIntereses,
    tasa: TasaPasiva,
    version_datos: str,
    tasas_arca: TablaTasasArca | None = None,
) -> ResultadoIntereses:
    """Intereses de cada importe hasta la fecha de liquidación, con su trazabilidad.

    Ejemplo con la tasa pasiva, índices 200 a la fecha del importe y 250 a la liquidación: $ 1.000
    dan un coeficiente de 1,250000 y $ 250 de interés. Con la tasa resarcitoria de ARCA de 2,75 %
    mensual, $ 1.000 del 30/09/2025 al 30/11/2025 dan 2 meses: $ 55.
    """
    if s.tasa not in TASAS:
        raise ErrorDeSolicitud(f"Tasa desconocida: {s.tasa}.", "tasa")
    validar_importes(s.importes)
    for i, importe in enumerate(s.importes):
        if importe.fecha > s.fecha_liquidacion:
            raise ErrorDeSolicitud(
                f"El importe {i + 1} es del {formato.fecha(importe.fecha)}, posterior a la "
                f"liquidación ({formato.fecha(s.fecha_liquidacion)}).",
                f"importes.{i}.fecha",
            )
    if s.adicional is not None and s.tasa != PASIVA_BCRA:
        raise ErrorDeSolicitud(
            "El adicional de la sentencia va solo con la tasa pasiva del BCRA.", "adicional_titulo"
        )
    criterio = tasa_de_interes(s.tasa, tasa, tasas_arca, s.adicional)
    for importe in s.importes:
        criterio.verificar(importe.fecha, s.fecha_liquidacion)
    calculados = tuple(
        ImporteConInteres(
            importe,
            criterio.coeficiente(importe.fecha, s.fecha_liquidacion),
            criterio.interes(importe.monto, importe.fecha, s.fecha_liquidacion),
        )
        for importe in s.importes
    )
    resultado = ResultadoIntereses(
        tasa=s.tasa,
        fecha_liquidacion=s.fecha_liquidacion,
        importes=calculados,
        trazabilidad=(),
        advertencias=(AVISO_INTERESES,)
        if s.tasa == PASIVA_BCRA
        else (AVISO_INTERESES_ARCA, AVISO_ARCA),
        version_datos=version_datos,
    )
    al_final = criterio.insumos((), s.fecha_liquidacion)
    usados = criterio.insumos((i.fecha for i in s.importes), s.fecha_liquidacion)
    if isinstance(criterio, TasaDeArca):
        pasos = _pasos_de_arca(s, criterio, resultado, al_final, usados)
    else:
        pasos = _pasos_de_la_pasiva(s, tasa, resultado, al_final, usados)
    if s.adicional is not None:
        pasos = (pasos[0], paso_del_adicional(s.adicional), *pasos[1:])
        resultado = replace(
            resultado,
            advertencias=(
                *resultado.advertencias,
                AVISO_ADICIONAL.format(sentencia=s.adicional.sentencia),
            ),
        )
    return replace(resultado, trazabilidad=pasos)


def _pasos_de_la_pasiva(
    s: SolicitudIntereses,
    tasa: TasaPasiva,
    resultado: ResultadoIntereses,
    al_final: tuple[Insumo, ...],
    usados: tuple[Insumo, ...],
) -> tuple[Paso, ...]:
    final = tasa.indice(s.fecha_liquidacion)
    return (
        Paso(
            paso="Índice de la tasa pasiva a la liquidación",
            valor=format(final, "f"),
            unidad="coeficiente",
            formula=(
                f"100 + porcentaje acumulado desde el 01/04/1991 al "
                f"{formato.fecha(s.fecha_liquidacion)}"
            ),
            norma=NORMA_SPITALE,
            fuente=FUENTE,
            fuente_url=FUENTE_URL,
            insumos=al_final,
        ),
        _paso_capital(resultado),
        Paso(
            paso="Intereses",
            valor=texto_monto(resultado.intereses),
            unidad="pesos",
            formula=(
                "Por importe: monto × (índice a la liquidación / índice a su fecha − 1), con el "
                "coeficiente a seis decimales y el interés al centavo"
                if s.adicional is None
                else "Por importe: monto × (coeficiente − 1), con el coeficiente de la tasa pasiva "
                "más el adicional que ordena la sentencia, a seis decimales, y el interés al "
                "centavo"
            ),
            norma=NORMA_SPITALE,
            fuente=FUENTE,
            fuente_url=FUENTE_URL,
            insumos=usados,
        ),
        _paso_total(resultado, NORMA_SPITALE),
    )


def _pasos_de_arca(
    s: SolicitudIntereses,
    criterio: TasaDeArca,
    resultado: ResultadoIntereses,
    al_final: tuple[Insumo, ...],
    usados: tuple[Insumo, ...],
) -> tuple[Paso, ...]:
    norma = NORMA_ARCA[s.tasa]
    primera = min(i.fecha for i in s.importes)
    vigente = criterio.tabla.vigentes(s.fecha_liquidacion, s.fecha_liquidacion)[0]
    return (
        Paso(
            paso=f"{criterio.nombre_tasa} a la liquidación",
            valor=texto_decimal(vigente.tasa(criterio.tipo)),
            unidad="porcentaje",
            formula=(
                f"Mensual, vigente desde el {formato.fecha(vigente.desde)}; la diaria es la "
                "mensual / 30. Cada período lleva su tasa"
            ),
            norma=f"{norma} · {vigente.norma}",
            fuente=FUENTE_ARCA,
            fuente_url=FUENTE_URL_ARCA,
            insumos=al_final,
        ),
        _paso_capital(resultado),
        Paso(
            paso="Intereses",
            valor=texto_monto(resultado.intereses),
            unidad="pesos",
            formula=(
                "Interés simple. Por importe y por período de tasa: (meses + días / 30) × tasa "
                "mensual × monto / 100, al centavo, desde el día siguiente a su fecha hasta la "
                "liquidación. El coeficiente es 1 + Σ (meses + días / 30) × tasa / 100, a seis "
                "decimales"
            ),
            norma=(
                f"{norma}; Res. MH 598/2019 arts. 7 y 8 y Res. ME 3/2024 art. 7 · Períodos: "
                f"{normas_aplicadas(criterio, primera, s.fecha_liquidacion)}"
            ),
            fuente=FUENTE_ARCA,
            fuente_url=FUENTE_URL_ARCA,
            insumos=usados,
        ),
        _paso_total(resultado, norma),
    )


def _paso_capital(resultado: ResultadoIntereses) -> Paso:
    return Paso(
        paso="Capital",
        valor=texto_monto(resultado.capital),
        unidad="pesos",
        formula=f"Suma de {len(resultado.importes)} importes",
        norma="Dato de entrada",
        fuente="Dato de entrada",
    )


def _paso_total(resultado: ResultadoIntereses, norma: str) -> Paso:
    return Paso(
        paso="Total",
        valor=texto_monto(resultado.capital + resultado.intereses),
        unidad="pesos",
        formula="Capital + intereses",
        norma=norma,
    )


# --- Actualización ----------------------------------------------------------------------------


@dataclass(frozen=True)
class ImporteMensual:
    periodo: str
    monto: Decimal
    concepto: str | None = None


@dataclass(frozen=True)
class SolicitudActualizacion:
    serie: str
    periodo_destino: str
    importes: tuple[ImporteMensual, ...]


@dataclass(frozen=True)
class ImporteActualizado:
    importe: ImporteMensual
    valor_origen: Decimal
    coeficiente: Decimal
    actualizado: Decimal

    def a_contrato(self) -> dict:
        datos = {"periodo": self.importe.periodo, "monto": texto_monto(self.importe.monto)}
        if self.importe.concepto:
            datos["concepto"] = self.importe.concepto
        return datos | {
            "valor_origen": format(self.valor_origen, "f"),
            "coeficiente": format(self.coeficiente, "f"),
            "variacion": texto_decimal((self.coeficiente - 1) * 100),
            "actualizado": texto_monto(self.actualizado),
        }


@dataclass(frozen=True)
class ResultadoActualizacion:
    serie: Serie
    periodo_destino: str
    valor_destino: Decimal
    importes: tuple[ImporteActualizado, ...]
    trazabilidad: tuple[Paso, ...]
    advertencias: tuple[str, ...]
    version_datos: str

    def a_contrato(self) -> dict:
        """Esquema ActualizacionResultado de contracts/openapi.yaml."""
        definicion = self.serie.definicion
        return {
            "serie": definicion.nombre,
            "descripcion": definicion.descripcion,
            "unidad": definicion.unidad,
            "periodo_destino": self.periodo_destino,
            "valor_destino": format(self.valor_destino, "f"),
            "importes": [i.a_contrato() for i in self.importes],
            "totales": {
                "original": texto_monto(sum((i.importe.monto for i in self.importes), Decimal(0))),
                "actualizado": texto_monto(sum((i.actualizado for i in self.importes), Decimal(0))),
            },
            "trazabilidad": [p.a_contrato() for p in self.trazabilidad],
            "advertencias": list(self.advertencias),
            "version_datos": self.version_datos,
        }


def actualizar_importes(
    s: SolicitudActualizacion, serie: Serie, version_datos: str
) -> ResultadoActualizacion:
    """Cada importe llevado al período de destino con la serie, con su trazabilidad.

    Ejemplo con la serie en 100 en el origen y 150 en el destino: $ 1.000 dan un coeficiente de
    1,500000 y $ 1.500 actualizados.
    """
    if s.serie not in SERIES_ACTUALIZACION:
        raise ErrorDeSolicitud(f"Serie desconocida para actualizar: {s.serie}.", "serie")
    validar_importes(s.importes)
    destino = serie.valor(s.periodo_destino)
    calculados = []
    for importe in s.importes:
        origen = serie.valor(importe.periodo)
        coeficiente = _coeficiente(destino / origen)
        calculados.append(
            ImporteActualizado(
                importe, origen, coeficiente, formato.redondear(importe.monto * coeficiente)
            )
        )
    definicion = serie.definicion
    total = sum((i.actualizado for i in calculados), Decimal(0))
    norma, aviso = NORMA_ACTUALIZACION, AVISO_ACTUALIZACION
    fuente, fuente_url = definicion.fuente, definicion.fuente_url
    if s.serie == "remuneraciones":
        # Como el haber inicial: cita la disposición que rige para el mes de adquisición del
        # derecho, que es el de destino. Todas repiten la serie entera con los mismos valores.
        disposicion = disposicion_del_periodo(s.periodo_destino)
        norma, fuente, fuente_url = NORMA_REMUNERACIONES, disposicion.fuente, disposicion.fuente_url
        aviso = AVISO_REMUNERACIONES
    avisos = (aviso,)
    usados = {s.periodo_destino, *(i.periodo for i in s.importes)}
    if s.serie == "salarios_indec_2001" and max(usados) >= SALARIOS_CON_RESERVAS_DESDE:
        avisos += (AVISO_SALARIOS_CON_RESERVAS,)

    def de_la_serie(*periodos: str) -> tuple[Insumo, ...]:
        dato = DATO_DE_LA_SERIE.get(s.serie, s.serie)
        usos = [Uso(p, serie.valor(p)) for p in periodos]
        return insumo(dato, usos, fuente=fuente, fuente_url=fuente_url)

    pasos = (
        Paso(
            paso=f"Valor de la serie en {nombre_de_periodo(s.periodo_destino)}",
            valor=format(destino, "f"),
            unidad="coeficiente",
            formula=f"{definicion.descripcion} ({definicion.unidad})",
            norma=norma,
            fuente=fuente,
            fuente_url=fuente_url,
            insumos=de_la_serie(s.periodo_destino),
        ),
        Paso(
            paso="Importes actualizados",
            valor=texto_monto(total),
            unidad="pesos",
            formula=(
                f"Por importe: monto × (valor de {nombre_de_periodo(s.periodo_destino)} / valor "
                "de su período), con el coeficiente a seis decimales y el resultado al centavo"
            ),
            norma=norma,
            fuente=fuente,
            fuente_url=fuente_url,
            insumos=de_la_serie(*(i.periodo for i in s.importes), s.periodo_destino),
        ),
    )
    return ResultadoActualizacion(
        serie=serie,
        periodo_destino=s.periodo_destino,
        valor_destino=destino,
        importes=tuple(calculados),
        trazabilidad=pasos,
        advertencias=avisos,
        version_datos=version_datos,
    )
