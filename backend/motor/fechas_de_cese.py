"""Fecha óptima de cese: el haber inicial del mismo caso con otras fechas de cese (T-97).

El coeficiente de cada remuneración es el índice del mes de adquisición del derecho (el que sigue
al cese) dividido por el índice del mes devengado (Res. SSS 2-E/2018 art. 3). Desde 2018 el índice
sube por escalones trimestrales (marzo, junio, septiembre y diciembre): un cese el último día de
febrero, mayo, agosto o noviembre toma el escalón nuevo y uno el día anterior, no. Además, la
fecha corre la ventana de los 120 meses, la edad y los años de servicios.

Cada mes del rango se calcula con el cese el último día y con el motor del haber inicial, sin
criterios nuevos: los servicios se cortan en esa fecha y las remuneraciones son las cargadas (la
ventana de 120 meses termina en el mes del cese). No se proyectan meses que no están cargados, así
que el rango termina en el mes del cese de la solicitud. La fecha de la solicitud siempre entra,
aunque no sea fin de mes.

Para comparar haberes de meses distintos, cada uno se lleva con la movilidad legal al alta de la
fecha más tardía, como hace el comparativo con lo cobrado. Se compara el haber ordinario, sin el
suplemento del art. 125 bis, el bono ni la zona austral. La que más paga entre las que cumplen
los requisitos es la mejor; a igual haber, la más temprana, que empieza a cobrar antes.
"""

from collections.abc import Callable
from dataclasses import dataclass, replace
from datetime import date, timedelta
from decimal import Decimal

from motor import criterios, formato
from motor.actualizacion import DatosFaltantes
from motor.insumos import reunir
from motor.movilidad import ResultadoMovilidad
from motor.servicios import duracion
from motor.tipos import (
    ErrorDeSolicitud,
    Paso,
    ResultadoHaberInicial,
    Servicio,
    SolicitudHaberInicial,
    texto_decimal,
    texto_monto,
)
from motor.varias_actividades import sin_actividad_ausente
from tablas import SinDatos
from tablas.periodos import sumar_meses
from tablas.remuneraciones import periodo_de_cese

MAX_MESES = 36
MESES_POR_DEFECTO = 12

AVISO_HABER_ORDINARIO = (
    "Compara el haber ordinario de cada fecha, llevado a {periodo} con la movilidad legal: no suma "
    "el suplemento del art. 125 bis, el bono ni la bonificación por zona austral."
)
AVISO_SIN_PROYECCION = (
    "Cada fecha usa los servicios y las remuneraciones cargados hasta ese día: no se proyectan "
    "meses que no están cargados. Para ver un mes posterior, cargá sus remuneraciones y mové la "
    "fecha de cese."
)
AVISO_HORAS_DE_VUELO = (
    "Horas de vuelo: si la fecha corta un servicio, sus horas se toman en proporción a los días "
    "que quedan. Las reales salen del certificado de la autoridad aeronáutica."
)
AVISO_RECORTE = "El rango se recortó a los meses que cubren el índice y los montos cargados."


@dataclass(frozen=True)
class SolicitudFechasDeCese:
    haber_inicial: SolicitudHaberInicial
    desde: str | None = None
    """Primer mes de cese del rango. Sin él, 11 meses antes de `hasta`."""
    hasta: str | None = None
    """Último mes de cese del rango, no posterior al del cese cargado. Sin él, ese mes."""


@dataclass(frozen=True)
class IndiceDelCese:
    """El índice de remuneraciones que toma un cese: el del mes que sigue al cese."""

    periodo: str
    valor: Decimal
    variacion: Decimal
    """En %, respecto del mes anterior: cero entre escalones."""
    norma: str
    fuente: str
    fuente_url: str

    def a_contrato(self) -> dict:
        return {
            "periodo": self.periodo,
            "valor": format(self.valor, "f"),
            "variacion": texto_decimal(self.variacion),
            "norma": self.norma,
            "fuente": self.fuente,
            "fuente_url": self.fuente_url,
        }


@dataclass(frozen=True)
class Calculadora:
    """Los cálculos del motor ya compuestos con las tablas (lo arma la capa HTTP)."""

    haber_inicial: Callable[[SolicitudHaberInicial], ResultadoHaberInicial]
    movilidad_legal: Callable[[Decimal, str, str], ResultadoMovilidad]
    indice: Callable[[date], IndiceDelCese]
    primer_cese: date
    """Primer cese con índice cargado."""
    ultimo_cese: date
    """Último cese con índice cargado."""
    ultimo_alta: str
    """Último mes con montos (PBU, mínimo y máximo) cargados."""
    version_datos: str


@dataclass(frozen=True)
class FechaComparada:
    fecha_cese: date
    cargada: bool
    resultado: ResultadoHaberInicial
    indice: IndiceDelCese
    haber_comparable: Decimal
    paso_comparable: Paso | None
    diferencia: Decimal = Decimal(0)
    mejor: bool = False

    @property
    def cumple(self) -> bool:
        return self.resultado.cumple_requisitos

    def a_contrato(self) -> dict:
        r = self.resultado
        pasos = r.trazabilidad + ((self.paso_comparable,) if self.paso_comparable else ())
        return {
            "fecha_cese": self.fecha_cese.isoformat(),
            "periodo_alta": r.periodo_alta,
            "cargada": self.cargada,
            "mejor": self.mejor,
            "indice": self.indice.a_contrato(),
            "promedio_actualizado": texto_monto(r.promedio_actualizado),
            "anios": r.anios_pc + r.anios_pap,
            "haber_inicial": texto_monto(r.haber_inicial),
            "tope_aplicado": r.tope_aplicado,
            "haber_comparable": texto_monto(self.haber_comparable),
            "diferencia": texto_monto(self.diferencia),
            "cumple_requisitos": self.cumple,
            "requisitos": [
                {"requisito": q.requisito, "cumple": q.cumple, "detalle": q.detalle}
                for q in r.requisitos
            ],
            "trazabilidad": [p.a_contrato() for p in pasos],
            "advertencias": list(r.advertencias),
        }


@dataclass(frozen=True)
class ResultadoFechasDeCese:
    fecha_cese_cargada: date
    periodo_comparacion: str
    fechas: tuple[FechaComparada, ...]
    explicacion: str
    advertencias: tuple[str, ...]
    version_datos: str
    mejor: date | None = None
    primera_con_derecho: date | None = None

    def a_contrato(self) -> dict:
        datos = {
            "fecha_cese_cargada": self.fecha_cese_cargada.isoformat(),
            "periodo_comparacion": self.periodo_comparacion,
        }
        if self.mejor is not None:
            datos["mejor"] = self.mejor.isoformat()
        if self.primera_con_derecho is not None:
            datos["primera_con_derecho"] = self.primera_con_derecho.isoformat()
        return datos | {
            "explicacion": self.explicacion,
            "fechas": [f.a_contrato() for f in self.fechas],
            "advertencias": list(self.advertencias),
            "version_datos": self.version_datos,
        }


def ultimo_dia(periodo: str) -> date:
    """Último día del mes: el día anterior al primero del mes siguiente."""
    siguiente = sumar_meses(periodo, 1)
    return date(int(siguiente[:4]), int(siguiente[5:]), 1) - timedelta(days=1)


def _meses_entre(desde: str, hasta: str) -> int:
    """Cuántos meses van de `desde` a `hasta` (negativo si `hasta` es anterior)."""
    return (int(hasta[:4]) - int(desde[:4])) * 12 + int(hasta[5:]) - int(desde[5:])


def _validar(s: SolicitudHaberInicial) -> None:
    if s.regimen != "general":
        raise ErrorDeSolicitud(
            "La fecha óptima de cese se calcula en el régimen general: en un régimen especial, la "
            "base es la del cargo al cese, que cambia con la fecha.",
            "haber_inicial.regimen",
        )
    if s.promedio_actualizado is not None:
        raise ErrorDeSolicitud(
            "La fecha óptima de cese necesita las remuneraciones mes a mes: el promedio ya "
            "actualizado vale para una sola fecha de cese.",
            "haber_inicial.promedio_actualizado",
        )
    if any(r.tipo == "autonomo" for r in s.remuneraciones):
        raise ErrorDeSolicitud(
            "Con rentas de autónomos no se comparan fechas: cada renta vale a la fecha del cese "
            "cargado y cambia con otra fecha.",
            "haber_inicial.remuneraciones",
        )
    if not any(r.tipo == "dependencia" for r in s.remuneraciones):
        raise ErrorDeSolicitud(
            "La fecha óptima de cese necesita remuneraciones en relación de dependencia: son las "
            "que se actualizan con el índice del cese.",
            "haber_inicial.remuneraciones",
        )


def _cortado(sv: Servicio, fecha: date) -> Servicio:
    """El servicio hasta `fecha`, con las horas de vuelo en proporción a los días que quedan."""
    if sv.hasta <= fecha:
        return sv
    dias, total = duracion(sv.desde, fecha).total_dias, duracion(sv.desde, sv.hasta).total_dias
    horas = (replace(h, horas=h.horas * dias // total) for h in sv.horas_vuelo)
    return replace(sv, hasta=fecha, horas_vuelo=tuple(h for h in horas if h.horas))


def _servicios_hasta(servicios: tuple[Servicio, ...], fecha: date) -> tuple[Servicio, ...]:
    cortados = tuple(_cortado(sv, fecha) for sv in servicios if sv.desde <= fecha)
    if not cortados:
        raise ErrorDeSolicitud(
            f"Con el cese el {formato.fecha(fecha)} no queda ningún servicio: todos empiezan "
            "después. Acortá el rango.",
            "desde",
        )
    return cortados


def _rango(s: SolicitudFechasDeCese, cubierta: Callable[[date], bool]) -> tuple[list[str], bool]:
    """Los meses de cese del rango y si el rango por defecto se recortó."""
    mes_cargado = f"{s.haber_inicial.fecha_cese:%Y-%m}"
    if s.desde is None and s.hasta is None:
        primero = sumar_meses(mes_cargado, -(MESES_POR_DEFECTO - 1))
        meses = [sumar_meses(primero, i) for i in range(MESES_POR_DEFECTO)]
        cubiertos = [m for m in meses if cubierta(ultimo_dia(m))]
        return cubiertos, len(cubiertos) < len(meses)
    hasta = s.hasta or mes_cargado
    desde = s.desde or sumar_meses(hasta, -(MESES_POR_DEFECTO - 1))
    if hasta > mes_cargado:
        raise ErrorDeSolicitud(
            f"El último mes del rango ({hasta}) no puede ser posterior al del cese cargado "
            f"({mes_cargado}): para un mes posterior hacen falta sus remuneraciones. Cargalas y "
            "mové la fecha de cese.",
            "hasta",
        )
    if desde > hasta:
        raise ErrorDeSolicitud(
            f"El primer mes del rango ({desde}) es posterior al último ({hasta}).", "desde"
        )
    cantidad = _meses_entre(desde, hasta) + 1
    if cantidad > MAX_MESES:
        raise ErrorDeSolicitud(
            f"El rango tiene {cantidad} meses; se comparan hasta {MAX_MESES}.", "desde"
        )
    meses = [sumar_meses(desde, i) for i in range(cantidad)]
    for mes in meses:
        if not cubierta(ultimo_dia(mes)):
            raise DatosFaltantes(
                f"Con el cese el {formato.fecha(ultimo_dia(mes))} faltan el índice de "
                f"remuneraciones o los montos del alta. El rango puede ir de ceses del "
                "último día de un mes con índice y montos cargados."
            )
    return meses, False


def _en_el_caso(campo: str | None, s: SolicitudHaberInicial, fecha: date) -> str | None:
    """El campo de un rechazo del haber con el cese en `fecha`, en la solicitud de la comparación.

    En una fecha que no es la cargada, el cese y el alta salen del rango, y los servicios son los
    que empiezan hasta ese día: su posición es la de la solicitud, no la de los que quedan."""
    if campo is None:
        return None
    if fecha != s.fecha_cese and campo in ("fecha_cese", "periodo_alta"):
        return "desde"
    partes = campo.split(".")
    if fecha < s.fecha_cese and partes[0] == "servicios" and len(partes) > 1:
        quedan = [i for i, sv in enumerate(s.servicios) if sv.desde <= fecha]
        partes[1] = str(quedan[int(partes[1])])
    return ".".join(("haber_inicial", *partes))


def _calcular(
    s: SolicitudHaberInicial, fecha: date, alta: str, calc: Calculadora
) -> ResultadoHaberInicial:
    cargada = fecha == s.fecha_cese
    otra = replace(s, fecha_cese=fecha, periodo_alta=alta, detalle_promedio=False)
    if fecha < s.fecha_cese:
        otra = sin_actividad_ausente(replace(otra, servicios=_servicios_hasta(s.servicios, fecha)))
    prefijo = f"Con el cese el {formato.fecha(fecha)}{' (el cargado)' if cargada else ''}"
    try:
        return calc.haber_inicial(otra)
    except ErrorDeSolicitud as error:
        raise ErrorDeSolicitud(f"{prefijo}: {error}", _en_el_caso(error.campo, s, fecha)) from None
    except (DatosFaltantes, SinDatos) as falta:
        raise DatosFaltantes(f"{prefijo}: {falta}") from None


def _paso_comparable(
    haber: Decimal, alta: str, periodo: str, movilidad: ResultadoMovilidad
) -> Paso:
    normas = "; ".join(dict.fromkeys(m.norma for m in movilidad.meses))
    fuentes = "; ".join(dict.fromkeys(m.fuente for m in movilidad.meses))
    return Paso(
        paso=f"Haber llevado a {periodo}",
        valor=texto_monto(movilidad.haber_final),
        unidad="pesos",
        formula=(
            f"{formato.pesos(haber)} de {alta} con la movilidad legal de "
            f"{sumar_meses(alta, 1)} a {periodo} "
            f"({formato.decimal_coma(movilidad.variacion_acumulada)} % acumulado)"
        ),
        norma=normas,
        fuente=fuentes,
        insumos=reunir(i for m in movilidad.meses for i in m.insumos),
    )


def _salto(indice: IndiceDelCese) -> str:
    if indice.variacion > 0:
        variacion = formato.decimal_coma(Decimal(texto_decimal(indice.variacion)))
        return f"el índice de {indice.periodo}, que subió {variacion} % ese mes"
    return f"el índice de {indice.periodo}, sin ajuste ese mes"


def _explicacion(fechas: list[FechaComparada], mejor: FechaComparada | None, periodo: str) -> str:
    cargada = next(f for f in fechas if f.cargada)
    if mejor is None:
        return "Ninguna de las fechas comparadas cumple los requisitos: no hay una que convenga."
    fecha_mejor, fecha_cargada = formato.fecha(mejor.fecha_cese), formato.fecha(cargada.fecha_cese)
    if mejor is cargada:
        return (
            f"La fecha cargada, el {fecha_cargada}, es la que más paga entre las {len(fechas)} "
            f"comparadas. Toma {_salto(cargada.indice)}."
        )
    if cargada.cumple and not mejor.diferencia:
        texto = (
            f"Cesar el {fecha_mejor} paga lo mismo que la fecha cargada ({fecha_cargada}), con los "
            f"dos haberes llevados a {periodo}, y empieza a cobrar antes."
        )
    elif cargada.cumple:
        texto = (
            f"Cesar el {fecha_mejor} paga {formato.pesos(mejor.diferencia)} más por mes que la "
            f"fecha cargada ({fecha_cargada}), con los dos haberes llevados a {periodo} por la "
            "movilidad legal."
        )
    else:
        texto = (
            f"La fecha cargada ({fecha_cargada}) no cumple los requisitos. Entre las que los "
            f"cumplen, la que más paga es el {fecha_mejor}."
        )
    if mejor.indice.periodo == cargada.indice.periodo:
        return (
            f"{texto} Las dos toman el índice de {mejor.indice.periodo}: la diferencia viene de "
            "los meses de la ventana de 120, los años y la movilidad."
        )
    return (
        f"{texto} El {fecha_mejor} toma {_salto(mejor.indice)}; la cargada, "
        f"{_salto(cargada.indice)}."
    )


def comparar_fechas_de_cese(
    solicitud: SolicitudFechasDeCese, calc: Calculadora
) -> ResultadoFechasDeCese:
    s = solicitud.haber_inicial
    _validar(s)
    desfase = _meses_entre(periodo_de_cese(s.fecha_cese), s.periodo_alta)

    def alta(fecha: date) -> str:
        return sumar_meses(periodo_de_cese(fecha), desfase)

    def cubierta(fecha: date) -> bool:
        return calc.primer_cese <= fecha <= calc.ultimo_cese and alta(fecha) <= calc.ultimo_alta

    meses, recortado = _rango(solicitud, cubierta)
    fechas = sorted({ultimo_dia(m) for m in meses} | {s.fecha_cese})
    periodo = max(alta(f) for f in fechas)

    comparadas = []
    for fecha in fechas:
        resultado = _calcular(s, fecha, alta(fecha), calc)
        paso = None
        comparable = resultado.haber_inicial
        if resultado.periodo_alta < periodo:
            criterios.aplicar(criterios.FECHA_DE_CESE_A_UN_MISMO_MES)
            movilidad = calc.movilidad_legal(comparable, resultado.periodo_alta, periodo)
            comparable = movilidad.haber_final
            paso = _paso_comparable(
                resultado.haber_inicial, resultado.periodo_alta, periodo, movilidad
            )
        comparadas.append(
            FechaComparada(
                fecha_cese=fecha,
                cargada=fecha == s.fecha_cese,
                resultado=resultado,
                indice=calc.indice(fecha),
                haber_comparable=comparable,
                paso_comparable=paso,
            )
        )

    base = next(f.haber_comparable for f in comparadas if f.cargada)
    con_derecho = [f for f in comparadas if f.cumple]
    mejor = (
        max(con_derecho, key=lambda f: (f.haber_comparable, -f.fecha_cese.toordinal()))
        if con_derecho
        else None
    )
    comparadas = [
        replace(f, diferencia=f.haber_comparable - base, mejor=f is mejor) for f in comparadas
    ]
    mejor = next((f for f in comparadas if f.mejor), None)

    advertencias = [AVISO_HABER_ORDINARIO.format(periodo=periodo), AVISO_SIN_PROYECCION]
    if desfase:
        lado = "después" if desfase > 0 else "antes"
        meses_texto = "1 mes" if abs(desfase) == 1 else f"{abs(desfase)} meses"
        advertencias.append(
            f"El alta de cada fecha está {meses_texto} {lado} del mes que sigue al cese, como en "
            "la solicitud."
        )
    if recortado:
        advertencias.append(AVISO_RECORTE)
    if any(sv.horas_vuelo and fechas[0] < sv.hasta for sv in s.servicios):
        advertencias.append(AVISO_HORAS_DE_VUELO)
    return ResultadoFechasDeCese(
        fecha_cese_cargada=s.fecha_cese,
        periodo_comparacion=periodo,
        fechas=tuple(comparadas),
        explicacion=_explicacion(comparadas, mejor, periodo),
        advertencias=tuple(advertencias),
        version_datos=calc.version_datos,
        mejor=mejor.fecha_cese if mejor else None,
        primera_con_derecho=con_derecho[0].fecha_cese if con_derecho else None,
    )
