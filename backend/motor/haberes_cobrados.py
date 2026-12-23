"""Lo que cobró la persona mes por mes, desde los recibos que se tienen (T-241, B-19).

Para adelante es la movilidad oficial de cada mes, al centavo, la misma de `motor/movilidad.py`.
Para atrás se deshace: haber del mes anterior = (haber − suma fija) / (1 + movilidad), al centavo.
Si el haber salió de esa cadena, volver atrás da exactamente el que era: el redondeo mueve menos de
medio centavo y dividir por un coeficiente mayor que uno lo achica.

ANSES paga el mayor entre el haber propio y el mínimo (Ley 24.241 art. 125), y la movilidad sigue
sobre el propio. Por eso se lleva el haber propio, y en cada mes se paga el mayor de los dos:

- un recibo por encima del mínimo dice cuál es el haber propio;
- uno en el mínimo dice solo que el propio no lo supera. El propio queda entre cero y el mínimo.

De ahí que un mes se siga con dos extremos (`Rango`), que se mueven igual que un haber. Si lo que se
paga con los dos extremos es lo mismo, el mes se conoce. Si no, la respuesta dice entre qué importes
está y por qué. Pasa también en septiembre 2004: el suplemento del Decreto 1199/2004 no llevaba el
haber por encima de $ 1.000, así que un haber de $ 1.000 pudo venir de $ 909,09 o de $ 1.000.

Dos recibos seguidos se controlan entre sí: el más nuevo, llevado para atrás, tiene que dar el más
viejo, con un centavo de margen por cada ajuste (ANSES redondea la PBU, la PC y la PAP por
separado). Si no, hubo otro cambio en el medio y esos meses no se completan.
"""

from collections.abc import Iterator
from dataclasses import dataclass
from decimal import Decimal
from typing import Literal

from motor import criterios, formato
from motor.insumos import MontosDe, de_los_meses, reunir
from motor.movilidad import Ajuste, ajuste_legal, garantias_del_mes, nombre_de_periodo
from motor.tipos import CENTAVO, ErrorDeSolicitud, Paso, texto_decimal, texto_monto
from tablas import TablaMontos
from tablas.garantias import TablaBonos, TablaSmvm
from tablas.movilidad import TablaMovilidadHistorica
from tablas.periodos import sumar_meses

Origen = Literal["recibo", "movilidad", "haber_minimo"]
Motivo = Literal["recibos_no_coinciden", "haber_propio_desconocido"]

CERO = Decimal(0)
MAXIMO_RECIBOS = 600
NORMA_MINIMO = "Ley 24.241 art. 125"
AVISO_SUPUESTO = (
    "Los meses sin recibo suponen que el haber cambió solo con la movilidad legal. Un reajuste, "
    "una sentencia o un descuento de esos meses no se ve: si tenés otro recibo, sumalo."
)
AVISO_NO_COINCIDEN = (
    "Hay recibos que no coinciden entre sí con la movilidad legal. Los meses del medio quedan sin "
    "completar: con otro recibo de esas fechas se encuentra desde cuándo cambió el haber."
)
AVISO_DESCONOCIDO = (
    "En algunos meses no se sabe el haber exacto. Cada uno dice por qué y entre qué importes está."
)


@dataclass(frozen=True)
class Recibo:
    periodo: str
    haber: Decimal
    """El haber ordinario cobrado, sin suplemento, bonos ni aguinaldo."""


@dataclass(frozen=True)
class Rango:
    """Entre qué importes está el haber propio de un mes. Conocido, los dos son el mismo."""

    menor: Decimal
    mayor: Decimal

    @property
    def conocido(self) -> bool:
        return self.menor == self.mayor

    def cruzar(self, otro: "Rango") -> "Rango":
        """Lo que dicen los dos juntos. Un haber conocido manda sobre uno que no lo es."""
        if self.conocido:
            return self
        if otro.conocido:
            valor = min(max(otro.menor, self.menor), self.mayor)
            return Rango(valor, valor)
        mayor = min(self.mayor, otro.mayor)
        return Rango(min(max(self.menor, otro.menor), mayor), mayor)


@dataclass(frozen=True)
class HaberDelMes:
    periodo: str
    ajuste: Ajuste
    recibo: str | None = None
    """El mes del recibo del que sale."""
    origen: Origen | None = None
    haber: Decimal | None = None
    """None si no se puede saber."""
    haber_minimo: Decimal | None = None
    suplemento_smvm: Decimal | None = None
    bono_previsional: Decimal | None = None
    motivo: Motivo | None = None
    detalle: str | None = None
    posible: Rango | None = None
    """Entre qué importes está, si se puede decir."""

    def a_contrato(self) -> dict:
        """Esquema HaberReconstruido del contrato."""
        mes = {"periodo": self.periodo}
        if self.haber is not None:
            mes |= {"haber": texto_monto(self.haber), "origen": self.origen, "recibo": self.recibo}
        else:
            mes |= {"motivo": self.motivo, "detalle": self.detalle}
            if self.posible is not None:
                mes["menor_posible"] = texto_monto(self.posible.menor)
                mes["mayor_posible"] = texto_monto(self.posible.mayor)
        mes |= {
            "movilidad": texto_decimal(max(CERO, self.ajuste.movilidad)),
            "norma": self.ajuste.norma,
            "fuente": self.ajuste.fuente,
        }
        for campo in ("haber_minimo", "suplemento_smvm", "bono_previsional"):
            if (valor := getattr(self, campo)) is not None:
                mes[campo] = texto_monto(valor)
        return mes


@dataclass(frozen=True)
class ControlEntreRecibos:
    """El recibo de `hasta` contra el de `desde` llevado con la movilidad."""

    desde: str
    hasta: str
    haber: Decimal
    esperado: Decimal
    coincide: bool
    detalle: str

    def a_contrato(self) -> dict:
        diferencia = self.haber - self.esperado
        return {
            "desde": self.desde,
            "hasta": self.hasta,
            "haber": texto_monto(self.haber),
            "esperado": texto_monto(self.esperado),
            "diferencia": texto_decimal(diferencia),
            "variacion": texto_decimal(diferencia / self.esperado * 100),
            "coincide": self.coincide,
            "detalle": self.detalle,
        }


@dataclass(frozen=True)
class ResultadoHaberesCobrados:
    meses: tuple[HaberDelMes, ...]
    controles: tuple[ControlEntreRecibos, ...]
    trazabilidad: tuple[Paso, ...]
    advertencias: tuple[str, ...]
    version_datos: str

    def a_contrato(self) -> dict:
        """Esquema HaberesCobradosResultado de contracts/openapi.yaml."""
        return {
            "meses": [m.a_contrato() for m in self.meses],
            "controles": [c.a_contrato() for c in self.controles],
            "trazabilidad": [p.a_contrato() for p in self.trazabilidad],
            "advertencias": list(self.advertencias),
            "version_datos": self.version_datos,
        }


def avanzar(rango: Rango, ajuste: Ajuste) -> Rango:
    """El haber propio del mes del ajuste, desde el del mes anterior."""
    return Rango(ajuste.aplicar(rango.menor), ajuste.aplicar(rango.mayor))


def retroceder(rango: Rango, ajuste: Ajuste) -> Rango | None:
    """El haber propio del mes anterior al del ajuste; None si no llega a la suma fija."""
    if rango.mayor <= ajuste.suma_fija:
        return None

    def anterior(haber: Decimal) -> Decimal:
        previo = (haber - ajuste.suma_fija) / ajuste.coeficiente
        return max(CERO, formato.redondear(previo))

    menor, mayor = rango.menor, rango.mayor
    if ajuste.tope is None:
        return Rango(anterior(menor), anterior(mayor))
    # Por encima del tope no hubo aumento; justo en el tope, el haber anterior no se conoce.
    return Rango(
        menor if menor > ajuste.tope else anterior(menor),
        mayor if mayor >= ajuste.tope else anterior(mayor),
    )


@dataclass(frozen=True)
class TablasDeCobros:
    """Las tablas oficiales que usa la cuenta."""

    montos: TablaMontos
    historica: TablaMovilidadHistorica
    montos_de: MontosDe
    bonos: TablaBonos
    smvm: TablaSmvm


def reconstruir_haberes(
    recibos: tuple[Recibo, ...],
    desde: str,
    hasta: str,
    tablas: TablasDeCobros,
    version_datos: str,
    minimo_garantizado: bool = True,
    treinta_anios_efectivos: bool = False,
) -> ResultadoHaberesCobrados:
    """El haber de cada mes de `desde` a `hasta`, con lo que dicen los recibos."""
    if hasta < desde:
        raise ErrorDeSolicitud(
            f"El último mes ({hasta}) es anterior al primero ({desde}).", "hasta"
        )
    _validar_recibos(recibos)
    caso = _Caso(recibos, desde, hasta, tablas, minimo_garantizado, treinta_anios_efectivos)
    meses = tuple(caso.mes(periodo) for periodo in _meses(desde, hasta))
    origenes, motivos = {m.origen for m in meses}, {m.motivo for m in meses}
    avisos = []
    if origenes & {"movilidad", "haber_minimo"}:
        criterios.aplicar(criterios.HABER_COBRADO_RECONSTRUIDO)
        avisos.append(AVISO_SUPUESTO)
    if "haber_minimo" in origenes:
        criterios.aplicar(criterios.MINIMO_GARANTIZADO)
    if "recibos_no_coinciden" in motivos:
        avisos.append(AVISO_NO_COINCIDEN)
    if "haber_propio_desconocido" in motivos:
        avisos.append(AVISO_DESCONOCIDO)
    return ResultadoHaberesCobrados(
        meses, caso.controles, _pasos(meses, caso), tuple(avisos), version_datos
    )


def _validar_recibos(recibos: tuple[Recibo, ...]) -> None:
    vistos = set()
    for i, recibo in enumerate(recibos):
        nombre = nombre_de_periodo(recibo.periodo)
        if recibo.haber <= 0:
            raise ErrorDeSolicitud(
                f"El haber del recibo de {nombre} tiene que ser mayor que cero.",
                f"recibos.{i}.haber",
            )
        if recibo.periodo in vistos:
            raise ErrorDeSolicitud(
                f"Hay dos recibos de {nombre}: dejá uno solo.", f"recibos.{i}.periodo"
            )
        vistos.add(recibo.periodo)


def _meses(desde: str, hasta: str) -> Iterator[str]:
    while desde <= hasta:
        yield desde
        desde = sumar_meses(desde, 1)


class _Caso:
    """Los recibos en orden, el haber propio en cada uno y lo que da la movilidad entre ellos."""

    def __init__(
        self,
        recibos: tuple[Recibo, ...],
        desde: str,
        hasta: str,
        tablas: TablasDeCobros,
        minimo_garantizado: bool,
        treinta_anios_efectivos: bool,
    ) -> None:
        self.tablas, self.treinta_anios_efectivos = tablas, treinta_anios_efectivos
        orden = sorted(range(len(recibos)), key=lambda i: recibos[i].periodo)
        self.recibos = tuple(recibos[i] for i in orden)
        self.periodos = tuple(
            _meses(min(desde, self.recibos[0].periodo), max(hasta, self.recibos[-1].periodo))
        )
        self.ajustes = {p: ajuste_legal(p, tablas.montos, tablas.historica) for p in self.periodos}
        self.minimos = (
            {p: tablas.montos_de(p).haber_minimo for p in self.periodos}
            if minimo_garantizado
            else {}
        )
        self.movimientos: dict[str, int] = {}
        """Cuántos ajustes hubo hasta cada mes, desde el primero."""
        cuenta = 0
        for p in self.periodos:
            cuenta += self.ajustes[p].coeficiente > 1 or self.ajustes[p].suma_fija > 0
            self.movimientos[p] = cuenta
        self.propios = [self._propio(self.recibos[k], i) for k, i in enumerate(orden)]
        self.coinciden = [self._coinciden(k) for k in range(len(recibos) - 1)]
        self._cruzar_vecinos()
        self.antes = self._recorrer_adelante()
        self.despues = self._recorrer_atras()
        self.controles = tuple(self._control(k) for k in range(len(recibos) - 1))

    # --- Los recibos --------------------------------------------------------------------------

    def _propio(self, recibo: Recibo, i: int) -> Rango:
        """Lo que un recibo dice del haber propio."""
        minimo = self.minimos.get(recibo.periodo)
        if minimo is None or recibo.haber > minimo:
            return Rango(recibo.haber, recibo.haber)
        if recibo.haber < minimo - CENTAVO:
            raise ErrorDeSolicitud(
                f"El recibo de {nombre_de_periodo(recibo.periodo)} ({formato.pesos(recibo.haber)}) "
                f"está por debajo del haber mínimo de ese mes ({formato.pesos(minimo)}). Revisá el "
                "importe o, si el beneficio no tiene el mínimo garantizado (como la PUAM), "
                "indicalo.",
                f"recibos.{i}.haber",
            )
        return Rango(CERO, minimo)

    def _llevar_atras(self, k: int) -> Rango | None:
        """El haber propio en el recibo `k`, según el recibo que le sigue."""
        rango: Rango | None = self.propios[k + 1]
        for p in reversed(tuple(self._entre(k))):
            if rango is None:
                return None
            rango = retroceder(rango, self.ajustes[p])
        return rango

    def _llevar_adelante(self, k: int) -> Rango:
        """El haber propio en el recibo `k + 1`, según el anterior."""
        rango = self.propios[k]
        for p in self._entre(k):
            rango = avanzar(rango, self.ajustes[p])
        return rango

    def _entre(self, k: int) -> Iterator[str]:
        return _meses(sumar_meses(self.recibos[k].periodo, 1), self.recibos[k + 1].periodo)

    def _coinciden(self, k: int) -> bool:
        visto, propio = self._llevar_atras(k), self.propios[k]
        if visto is None:
            return False
        a, b = self.recibos[k].periodo, self.recibos[k + 1].periodo
        margen = CENTAVO * (self.movimientos[b] - self.movimientos[a])
        return propio.menor <= visto.mayor + margen and propio.mayor >= visto.menor - margen

    def _cruzar_vecinos(self) -> None:
        """Lo que un recibo dice del haber propio sirve para los que coinciden con él."""
        coinciden = [k for k, coincide in enumerate(self.coinciden) if coincide]
        for k in reversed(coinciden):
            if (visto := self._llevar_atras(k)) is not None:
                self.propios[k] = self.propios[k].cruzar(visto)
        for k in coinciden:
            self.propios[k + 1] = self.propios[k + 1].cruzar(self._llevar_adelante(k))

    def _control(self, k: int) -> ControlEntreRecibos:
        antes, despues = self.recibos[k], self.recibos[k + 1]
        esperado = self._pagado(self._llevar_adelante(k), despues.periodo).mayor
        nombre_antes = nombre_de_periodo(antes.periodo)
        nombre_despues = nombre_de_periodo(despues.periodo)
        if self.coinciden[k]:
            detalle = (
                f"El recibo de {nombre_despues} coincide con el de {nombre_antes} y la movilidad "
                "de cada mes."
            )
        else:
            diferencia = despues.haber - esperado
            porcentaje = formato.redondear(abs(diferencia) / esperado * 100)
            detalle = (
                f"Con la movilidad legal, el haber de {nombre_antes} "
                f"({formato.pesos(antes.haber)}) llega a {formato.pesos(esperado)} en "
                f"{nombre_despues}. El recibo dice {formato.pesos(despues.haber)}: "
                f"{formato.pesos(abs(diferencia))} {'más' if diferencia > 0 else 'menos'} "
                f"({formato.decimal_coma(porcentaje)} %)."
            )
        return ControlEntreRecibos(
            antes.periodo, despues.periodo, despues.haber, esperado, self.coinciden[k], detalle
        )

    # --- El haber propio de cada mes ----------------------------------------------------------

    def _recorrer_adelante(self) -> dict[str, tuple[int, Rango]]:
        """En cada mes, el haber propio según el último recibo hasta ese mes."""
        en = {r.periodo: k for k, r in enumerate(self.recibos)}
        vistos: dict[str, tuple[int, Rango]] = {}
        actual: tuple[int, Rango] | None = None
        for p in self.periodos:
            if p in en:
                actual = en[p], self.propios[en[p]]
            elif actual is not None:
                actual = actual[0], avanzar(actual[1], self.ajustes[p])
            if actual is not None:
                vistos[p] = actual
        return vistos

    def _recorrer_atras(self) -> dict[str, tuple[int, Rango]]:
        """En cada mes, el haber propio según el primer recibo desde ese mes."""
        en = {r.periodo: k for k, r in enumerate(self.recibos)}
        vistos: dict[str, tuple[int, Rango]] = {}
        actual: tuple[int, Rango] | None = None
        siguiente = None
        for p in reversed(self.periodos):
            if p in en:
                actual = en[p], self.propios[en[p]]
            elif actual is not None:
                rango = retroceder(actual[1], self.ajustes[siguiente])
                actual = (actual[0], rango) if rango is not None else None
            if actual is not None:
                vistos[p] = actual
            siguiente = p
        return vistos

    def _pagado(self, propio: Rango, periodo: str) -> Rango:
        """Lo que se paga con el haber propio en cada extremo: nunca menos que el mínimo."""
        minimo = self.minimos.get(periodo, CERO)
        return Rango(max(propio.menor, minimo), max(propio.mayor, minimo))

    # --- El haber cobrado de cada mes ---------------------------------------------------------

    def mes(self, periodo: str) -> HaberDelMes:
        antes, despues = self.antes.get(periodo), self.despues.get(periodo)
        if antes is not None and self.recibos[antes[0]].periodo == periodo:
            return self._conocido(periodo, self.recibos[antes[0]].haber, "recibo", periodo)
        if antes is not None and antes[0] < len(self.coinciden) and not self.coinciden[antes[0]]:
            return self._entre_recibos_distintos(periodo, antes, despues)
        if antes is None and despues is None:
            primero = nombre_de_periodo(self.recibos[0].periodo)
            return self._desconocido(
                periodo,
                "haber_propio_desconocido",
                f"El recibo de {primero} no llega a la suma fija que se pagó desde marzo 2020: con "
                "él no se sabe el haber anterior.",
            )
        k, propio = self._elegir(periodo, antes, despues)
        pagado = self._pagado(propio, periodo)
        if pagado.mayor - pagado.menor > CENTAVO:
            return self._desconocido(periodo, "haber_propio_desconocido", self._por_que(k), pagado)
        minimo = self.minimos.get(periodo)
        if minimo is not None and propio.mayor <= minimo + CENTAVO:
            return self._conocido(periodo, minimo, "haber_minimo", self.recibos[k].periodo)
        return self._conocido(periodo, pagado.mayor, "movilidad", self.recibos[k].periodo)

    def _elegir(
        self,
        periodo: str,
        antes: tuple[int, Rango] | None,
        despues: tuple[int, Rango] | None,
    ) -> tuple[int, Rango]:
        """Entre dos recibos que coinciden, el que tiene menos ajustes en el medio.

        Es el que menos centavos corre si ANSES redondeó cada componente por separado.
        """
        if antes is None or despues is None:
            return antes or despues
        if antes[1].conocido != despues[1].conocido:
            return antes if antes[1].conocido else despues
        desde, hasta = self.recibos[antes[0]].periodo, self.recibos[despues[0]].periodo
        hechos, faltan = (
            self.movimientos[periodo] - self.movimientos[desde],
            self.movimientos[hasta] - self.movimientos[periodo],
        )
        elegido, otro = (antes, despues) if hechos < faltan else (despues, antes)
        return elegido[0], elegido[1].cruzar(otro[1])

    def _conocido(self, periodo: str, haber: Decimal, origen: Origen, recibo: str) -> HaberDelMes:
        suplemento, bono = garantias_del_mes(
            periodo,
            haber,
            self.tablas.montos,
            self.tablas.bonos,
            self.tablas.smvm,
            self.treinta_anios_efectivos,
        )
        return HaberDelMes(
            periodo,
            self.ajustes[periodo],
            recibo,
            origen,
            haber,
            self.minimos.get(periodo),
            suplemento,
            bono,
        )

    def _desconocido(
        self, periodo: str, motivo: Motivo, detalle: str, posible: Rango | None = None
    ) -> HaberDelMes:
        return HaberDelMes(
            periodo,
            self.ajustes[periodo],
            haber_minimo=self.minimos.get(periodo),
            motivo=motivo,
            detalle=detalle,
            posible=posible,
        )

    def _entre_recibos_distintos(
        self, periodo: str, antes: tuple[int, Rango], despues: tuple[int, Rango] | None
    ) -> HaberDelMes:
        k = antes[0]
        posible = None
        if despues is not None:
            a, b = self._pagado(antes[1], periodo), self._pagado(despues[1], periodo)
            posible = Rango(min(a.menor, b.menor), max(a.mayor, b.mayor))
        return self._desconocido(
            periodo,
            "recibos_no_coinciden",
            f"El haber cambió por algo más que la movilidad entre "
            f"{nombre_de_periodo(self.recibos[k].periodo)} y "
            f"{nombre_de_periodo(self.recibos[k + 1].periodo)}, y no se sabe en qué mes.",
            posible,
        )

    def _por_que(self, k: int) -> str:
        nombre = nombre_de_periodo(self.recibos[k].periodo)
        if not self.propios[k].conocido:
            return (
                f"El recibo de {nombre} está en el haber mínimo, así que no dice cuál era el haber "
                "propio. En este mes pudo superar el mínimo."
            )
        return (
            "El aumento de septiembre 2004 no podía llevar el haber por encima de $ 1.000,00, y "
            f"desde el recibo de {nombre} se llega justo a ese importe: no se sabe el anterior."
        )


def _pasos(meses: tuple[HaberDelMes, ...], caso: _Caso) -> tuple[Paso, ...]:
    por_movilidad = [m for m in meses if m.origen == "movilidad"]
    al_minimo = [m for m in meses if m.origen == "haber_minimo"]
    pasos = []
    if por_movilidad:
        # Los ajustes entre cada mes completado y su recibo.
        usados = {
            p
            for recibo in {m.recibo for m in por_movilidad}
            for p in _recorrido(recibo, [m.periodo for m in por_movilidad if m.recibo == recibo])
        }
        pasos.append(
            Paso(
                "Haber de los meses sin recibo",
                _cuantos(por_movilidad),
                "texto",
                "Para adelante: haber del mes anterior × (1 + movilidad) + suma fija. Para atrás: "
                "(haber del mes siguiente − suma fija) / (1 + movilidad). Al centavo en cada mes",
                "Movilidad legal de cada mes",
                insumos=reunir(i for p in sorted(usados) for i in caso.ajustes[p].insumos),
            )
        )
    if al_minimo:
        pasos.append(
            Paso(
                "Meses al haber mínimo",
                _cuantos(al_minimo),
                "texto",
                "máx(haber propio; haber mínimo del mes)",
                NORMA_MINIMO,
                insumos=de_los_meses(
                    caso.tablas.montos_de,
                    "haber_minimo",
                    {m.periodo: m.haber_minimo for m in al_minimo},
                ),
            )
        )
    return tuple(pasos)


def _recorrido(recibo: str, periodos: list[str]) -> Iterator[str]:
    """Los meses cuyos ajustes van de un recibo a los que salen de él."""
    return _meses(sumar_meses(min(recibo, *periodos), 1), max(recibo, *periodos))


def _cuantos(meses: list[HaberDelMes]) -> str:
    return "1 mes" if len(meses) == 1 else f"{len(meses)} meses"
