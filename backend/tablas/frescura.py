"""Frescura de los datos: qué tablas hay que actualizar antes de que un cálculo quede viejo.

Las reglas son operativas, no jurídicas: dicen cuándo avisar y cuándo dar la tabla por vencida
según el calendario de publicación de cada organismo. Un cálculo con una tabla vencida no falla,
porque el motor responde SIN_DATOS si le falta un período, pero el servicio pasa a `degradado`
en GET /v1/salud.

- montos_mensuales y bono_previsional (ANSES publica el mes antes de que empiece): vencidos si no
  cubren el mes en curso; aviso desde el día 25 si falta el mes siguiente.
- tasa_pasiva_bcra (diaria): vencida con más de 7 días sin datos; aviso con más de 3.
- ipc_nacional (el INDEC publica el mes M a mediados de M+1): vencido si falta el mes en curso − 2;
  aviso desde el día 20 si falta el mes en curso − 1.
- ripte (SSS): vencido si falta el mes en curso − 3; aviso desde el día 20 si falta el − 2.
- salarios_indec (el INDEC publica el mes M a mediados de M+2): vencido si falta el mes en curso
  − 5; aviso desde el día 25 si falta el − 2. El margen alcanza para datos.gob.ar, que la suma unos
  dos meses después y es la fuente de respaldo. Solo la usa la calculadora.
- indice_remuneraciones y smvm (publican meses futuros): vencidos si no cubren el mes en curso;
  aviso si la cobertura termina en menos de 45 días.
- Tablas históricas (montos hasta 2024-06, ISBIC, Badaro, índice de salarios hasta 2015, movilidad
  anterior): nunca vencen.
- zona_austral, monedas, disposiciones_indice, tasas_arca y actividades_diferenciales (cambian solo
  con una norma nueva): siempre al día; la última fila rige hasta que cambie. La cobertura del
  índice la controla indice_remuneraciones.
"""

import calendar
from collections.abc import Callable
from dataclasses import dataclass
from datetime import date
from typing import Literal

from tablas.manifiesto import Manifiesto
from tablas.periodos import sumar_meses

Estado = Literal["historica", "al_dia", "aviso", "vencido"]
GRAVEDAD: dict[Estado, int] = {"historica": 0, "al_dia": 0, "aviso": 1, "vencido": 2}

Regla = Callable[[str, date], tuple[Estado, str]]


@dataclass(frozen=True)
class Frescura:
    archivo: str
    estado: Estado
    hasta: str | None
    detalle: str

    def a_dict(self) -> dict:
        return {
            "archivo": self.archivo,
            "estado": self.estado,
            "hasta": self.hasta,
            "detalle": self.detalle,
        }


def periodo_de(dia: date) -> str:
    return f"{dia.year:04d}-{dia.month:02d}"


def fin_de_periodo(periodo: str) -> date:
    anio, mes = map(int, periodo.split("-"))
    return date(anio, mes, calendar.monthrange(anio, mes)[1])


def mes_en_curso(dia_aviso: int = 25) -> Regla:
    """Montos y bono de ANSES: la resolución del mes sale antes de que empiece."""

    def regla(hasta: str, hoy: date) -> tuple[Estado, str]:
        actual = periodo_de(hoy)
        if hasta < actual:
            return "vencido", f"Llega hasta {hasta} y falta {actual}, el mes en curso."
        siguiente = sumar_meses(actual, 1)
        if hoy.day >= dia_aviso and hasta < siguiente:
            return "aviso", f"Falta {siguiente}: ANSES suele publicarlo antes de fin de mes."
        return "al_dia", f"Cubre hasta {hasta}."

    return regla


def diaria(dias_aviso: int, dias_vencido: int) -> Regla:
    """Series diarias (tasa pasiva): admite fines de semana y feriados cortos."""

    def regla(hasta: str, hoy: date) -> tuple[Estado, str]:
        dias = (hoy - date.fromisoformat(hasta)).days
        texto = f"Último dato del {hasta}"  # el BCRA publica a veces el día hábil siguiente
        if dias > 0:
            texto += f", hace {dias} día" if dias == 1 else f", hace {dias} días"
        if dias > dias_vencido:
            return "vencido", f"{texto}; el máximo es {dias_vencido}."
        if dias > dias_aviso:
            return "aviso", f"{texto}; conviene actualizar."
        return "al_dia", f"{texto}."

    return regla


def con_rezago(meses_vencido: int, meses_aviso: int, dia_aviso: int = 20) -> Regla:
    """Series que se publican con rezago (IPC, RIPTE, índice de salarios)."""

    def regla(hasta: str, hoy: date) -> tuple[Estado, str]:
        actual = periodo_de(hoy)
        minimo = sumar_meses(actual, -meses_vencido)
        if hasta < minimo:
            return "vencido", f"Llega hasta {hasta} y ya tendría que estar {minimo}."
        esperado = sumar_meses(actual, -meses_aviso)
        if hoy.day >= dia_aviso and hasta < esperado:
            return "aviso", f"Falta {esperado}, que suele publicarse a esta altura del mes."
        return "al_dia", f"Cubre hasta {hasta}."

    return regla


def vigencia(dias_aviso: int = 45) -> Regla:
    """Tablas que publican meses futuros (índice de remuneraciones, SMVM)."""

    def regla(hasta: str, hoy: date) -> tuple[Estado, str]:
        actual = periodo_de(hoy)
        if hasta < actual:
            return "vencido", f"Llega hasta {hasta} y falta {actual}, el mes en curso."
        restan = (fin_de_periodo(hasta) - hoy).days
        if restan < dias_aviso:
            return "aviso", f"Cubre hasta {hasta}: quedan {restan} días de cobertura."
        return "al_dia", f"Cubre hasta {hasta}."

    return regla


def historica(hasta: str, hoy: date) -> tuple[Estado, str]:
    return "historica", f"Tabla histórica cerrada en {hasta}."


def por_norma(hasta: str, hoy: date) -> tuple[Estado, str]:
    return "al_dia", f"La última fila rige desde {hasta} hasta que una norma la cambie."


def registro(hasta: str, hoy: date) -> tuple[Estado, str]:
    """El registro de criterios (B-12) no vence: cambia cuando se valida un criterio."""
    return "al_dia", "Registro de criterios: cambia cuando un previsionalista valida uno."


REGLAS: dict[str, Regla] = {
    "criterios.csv": registro,
    "montos_mensuales.csv": mes_en_curso(),
    "bono_previsional.csv": mes_en_curso(),
    "tasa_pasiva_bcra.csv": diaria(dias_aviso=3, dias_vencido=7),
    "ipc_nacional.csv": con_rezago(meses_vencido=2, meses_aviso=1),
    "ripte.csv": con_rezago(meses_vencido=3, meses_aviso=2),
    "salarios_indec.csv": con_rezago(meses_vencido=5, meses_aviso=2, dia_aviso=25),
    "indice_remuneraciones.csv": vigencia(),
    "smvm.csv": vigencia(),
    "zona_austral.csv": por_norma,
    "monedas.csv": por_norma,
    "disposiciones_indice.csv": por_norma,
    "tasas_arca.csv": por_norma,
    "actividades_diferenciales.csv": por_norma,
    "badaro.csv": historica,
    "bases_imponibles_1994_2009.csv": historica,
    "isbic.csv": historica,
    "salarios_indec_2001.csv": historica,
    "montos_1995_2009.csv": historica,
    "montos_historicos.csv": historica,
    "movilidad_historica.csv": historica,
}
"""Una regla por cada CSV de backend/data. Un test exige que ninguna tabla quede sin regla."""


def evaluar_frescura(manifiesto: Manifiesto, hoy: date) -> list[Frescura]:
    resultado = []
    for tabla in manifiesto.tablas:
        regla = REGLAS.get(tabla.archivo)
        if regla is None:
            estado, detalle = "aviso", "No tiene regla de frescura en tablas/frescura.py."
        elif tabla.hasta is None:
            estado, detalle = "vencido", "La tabla está vacía."
        else:
            estado, detalle = regla(tabla.hasta, hoy)
        resultado.append(Frescura(tabla.archivo, estado, tabla.hasta, detalle))
    return resultado


def estado_general(frescuras: list[Frescura]) -> Estado:
    """El peor estado de todas las tablas: vencido, aviso o al día."""
    peor = max((GRAVEDAD[f.estado] for f in frescuras), default=0)
    return {0: "al_dia", 1: "aviso", 2: "vencido"}[peor]
