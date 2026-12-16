"""Criterios de interpretación que aplica el motor (B-12 de la guía del backend).

Un criterio es una decisión que la norma no resuelve sola, que sale de un fallo o que toma un
instructivo de ANSES. Cada uno tiene un identificador estable; el nombre, la norma y el estado
(`validado` o `pendiente`) viven en `data/criterios.csv`, que carga `tablas/criterios.py`.

El motor no conoce el registro: en el punto donde aplica la regla llama a `aplicar(ID)`. Quien
calcula abre `registrar()` alrededor del cálculo y recibe los identificadores usados. Un cálculo
que compone otros (el comparativo, las fechas de cese, las vías de acceso) suma los de todos.
"""

from collections.abc import Iterator
from contextlib import contextmanager
from contextvars import ContextVar

# Haber inicial y servicios
PAP_DESDE_JULIO_1994 = "PAP_DESDE_JULIO_1994"
SIMULTANEOS_DEPENDENCIA_Y_AUTONOMO = "SIMULTANEOS_DEPENDENCIA_Y_AUTONOMO"
ISBIC_HASTA_FEBRERO_2009 = "ISBIC_HASTA_FEBRERO_2009"
SAC_FUERA_DEL_PROMEDIO = "SAC_FUERA_DEL_PROMEDIO"
MONTOS_DEL_ALTA_ANSES_1995_2009 = "MONTOS_DEL_ALTA_ANSES_1995_2009"
MINIMO_EN_EDAD_AVANZADA = "MINIMO_EN_EDAD_AVANZADA"
AFILIACION_AUTONOMO = "AFILIACION_AUTONOMO"
INSSJP_SIN_SUPLEMENTO = "INSSJP_SIN_SUPLEMENTO"
HIJOS_EN_LA_LEY_27675 = "HIJOS_EN_LA_LEY_27675"
TOPE_MAXIMO_RAPISARDA = "TOPE_MAXIMO_RAPISARDA"

# Suplemento del 82 % del SMVM, bono y zona austral
HIJOS_NO_SON_APORTES_EFECTIVOS = "HIJOS_NO_SON_APORTES_EFECTIVOS"
BONO_SOBRE_HABER_CON_SUPLEMENTO = "BONO_SOBRE_HABER_CON_SUPLEMENTO"
BONO_SIN_ZONA_AUSTRAL = "BONO_SIN_ZONA_AUSTRAL"
ZONA_AUSTRAL_EN_RETIRO = "ZONA_AUSTRAL_EN_RETIRO"
REPARTO_DE_GARANTIAS_EN_PENSION = "REPARTO_DE_GARANTIAS_EN_PENSION"

# Retiro y pensión
TOPES_EN_RETIRO_Y_PENSION = "TOPES_EN_RETIRO_Y_PENSION"

# Regímenes especiales
SIMULTANEIDAD_UNIVERSITARIA = "SIMULTANEIDAD_UNIVERSITARIA"
ESPECIAL_MENOS_DE_120_MESES = "ESPECIAL_MENOS_DE_120_MESES"
CARGOS_CON_60_MESES = "CARGOS_CON_60_MESES"
SERVICIO_EXTERIOR_DESIGNACION = "SERVICIO_EXTERIOR_DESIGNACION"
MOVILIDAD_ESPECIAL_SERIE_DEL_USUARIO = "MOVILIDAD_ESPECIAL_SERIE_DEL_USUARIO"
MOVILIDAD_DOCENTE_POR_EL_CARGO = "MOVILIDAD_DOCENTE_POR_EL_CARGO"
SUPLEMENTO_MENSUAL_CONTRA_HABER_GENERAL_MOVIL = "SUPLEMENTO_MENSUAL_CONTRA_HABER_GENERAL_MOVIL"
APORTES_DIFERENCIALES_NO_VERIFICADOS = "APORTES_DIFERENCIALES_NO_VERIFICADOS"
PRORRATEO_DOCENTE_MIXTO = "PRORRATEO_DOCENTE_MIXTO"
BONIFICACION_DOCENTE_4_POR_3 = "BONIFICACION_DOCENTE_4_POR_3"
SUPLEMENTO_EN_INVALIDEZ_Y_PENSION = "SUPLEMENTO_EN_INVALIDEZ_Y_PENSION"
DEDUCCION_EN_LA_PENSION_DEL_GRUPO = "DEDUCCION_EN_LA_PENSION_DEL_GRUPO"
PENSION_ESPECIAL_SIN_MAXIMO = "PENSION_ESPECIAL_SIN_MAXIMO"
LIMITE_DEL_CARGO_SOLO_EN_LA_ORDINARIA = "LIMITE_DEL_CARGO_SOLO_EN_LA_ORDINARIA"
INVESTIGADOR_SIN_24_MESES = "INVESTIGADOR_SIN_24_MESES"

# Regímenes diferenciales
EDAD_PRORRATEADA = "EDAD_PRORRATEADA"
CONSTRUCCION_144_DE_180 = "CONSTRUCCION_144_DE_180"
CEGUERA_EDAD_O_SERVICIOS = "CEGUERA_EDAD_O_SERVICIOS"
MORATORIA_SIN_TAREAS_DIFERENCIALES = "MORATORIA_SIN_TAREAS_DIFERENCIALES"
INSALUBRIDAD_ANTERIOR_A_LA_DECLARACION = "INSALUBRIDAD_ANTERIOR_A_LA_DECLARACION"
EQUIVALENCIA_DIFERENCIAL_PC_PAP = "EQUIVALENCIA_DIFERENCIAL_PC_PAP"

# Movilidad
FORMULA_FUERA_DE_VIGENCIA = "FORMULA_FUERA_DE_VIGENCIA"
BADARO_EN_ENERO = "BADARO_EN_ENERO"
BADARO_PAUTA_ANSES = "BADARO_PAUTA_ANSES"
MINIMO_GARANTIZADO = "MINIMO_GARANTIZADO"

# Liquidación e intereses
PISO_LEGAL_DE_LA_SENTENCIA = "PISO_LEGAL_DE_LA_SENTENCIA"
AGUINALDO_PROPORCIONAL = "AGUINALDO_PROPORCIONAL"
PRESCRIPCION_POR_MES = "PRESCRIPCION_POR_MES"
INTERES_DESDE_FIN_DE_MES = "INTERES_DESDE_FIN_DE_MES"
TASA_PASIVA_BCRA = "TASA_PASIVA_BCRA"
TASAS_DE_ARCA = "TASAS_DE_ARCA"
ADICIONAL_DE_LA_SENTENCIA = "ADICIONAL_DE_LA_SENTENCIA"
PAGOS_RECONOCIDOS_SIN_INTERESES = "PAGOS_RECONOCIDOS_SIN_INTERESES"
IMPUTACION_DE_PAGOS_A_CUENTA = "IMPUTACION_DE_PAGOS_A_CUENTA"
INSSJP_CON_ZONA_AUSTRAL = "INSSJP_CON_ZONA_AUSTRAL"

# Moratoria
MORATORIA_DESDE_LOS_18 = "MORATORIA_DESDE_LOS_18"
UCAP_EDAD_CUMPLIDA = "UCAP_EDAD_CUMPLIDA"
UNIDAD_DE_PAGO_VENCIDA = "UNIDAD_DE_PAGO_VENCIDA"
MORATORIA_ORDEN_DE_REGIMENES = "MORATORIA_ORDEN_DE_REGIMENES"
LEY_24476_SOLO_REQUISITO = "LEY_24476_SOLO_REQUISITO"

# Fecha de cese
FECHA_DE_CESE_A_UN_MISMO_MES = "FECHA_DE_CESE_A_UN_MISMO_MES"

IDENTIFICADORES = frozenset(
    valor for nombre, valor in dict(globals()).items() if nombre.isupper() and nombre == valor
)
"""Todos los criterios que el motor puede aplicar. Un test exige que coincidan con el registro."""

_usados: ContextVar[set[str] | None] = ContextVar("criterios_usados", default=None)


def aplicar(criterio: str) -> None:
    """Marca que el cálculo en curso pasó por la regla del criterio.

    Fuera de `registrar()` no hace nada: el motor se puede usar sin registro."""
    usados = _usados.get()
    if usados is not None:
        usados.add(criterio)


@contextmanager
def registrar() -> Iterator[set[str]]:
    """Junta los criterios que aplica el cálculo hecho dentro del bloque.

    Si ya hay un registro abierto (un cálculo que compone otros), al salir le pasa los suyos.
    """
    anteriores = _usados.get()
    usados: set[str] = set()
    token = _usados.set(usados)
    try:
        yield usados
    finally:
        _usados.reset(token)
        if anteriores is not None:
            anteriores.update(usados)
