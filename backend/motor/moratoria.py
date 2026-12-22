"""Planificador de moratoria (T-40, contrato T-39).

Cuenta los meses con aportes que faltan para los 30 años (Ley 24.241 art. 19 inc. c) y, para cada
régimen, qué meses se pueden regularizar, cuántas unidades hacen falta, la deuda y la cuota. Textos
leídos en el portal oficial de normativa (argentina.gob.ar):

- Ley 24.476 (texto actualizado, con el Decreto 1454/2005): meses hasta el 30/09/1993 (art. 5); se
  piden los años necesarios para los requisitos (art. 6); las cuotas se descuentan del haber
  (art. 9). La deuda se valúa con el aporte de la categoría mínima de autónomos a junio de 1994
  (art. 5): esos valores no están cargados, así que se informan los meses y no la deuda.
- Ley 27.705, cap. II, Unidad de Pago de Deuda Previsional: por dos años desde su vigencia (art. 4),
  con la edad cumplida (art. 6), meses hasta 12/2008 (art. 3), 29 % de la base imponible mínima del
  mes de la solicitud (art. 8), hasta 120 cuotas (art. 9) descontadas del haber con movilidad
  (art. 10).
- Ley 27.705, cap. III, UCAP: entre los 50 y los 60 años la mujer y entre los 55 y los 65 el varón
  (art. 16), meses desde los 18 años hasta el 31/03/2012 (arts. 3 y 16), 29 % de la base imponible
  mínima del mes en que se paga (arts. 17 y 18).
- Solo se regularizan meses sin servicios registrados (Ley 27.705 art. 3).
"""

from collections.abc import Callable
from dataclasses import dataclass, field
from datetime import date, timedelta
from decimal import ROUND_HALF_UP, Decimal
from typing import Literal

from motor import criterios, formato
from motor.insumos import Insumo, MontosDe, de_los_meses
from motor.servicios import edad_cumplida, verificar_fechas
from motor.tipos import Afiliado, Paso, Servicio, texto_monto

RegimenMoratoria = Literal["ley_24476", "ley_27705_unidad_pago", "ley_27705_ucap"]

MESES_EXIGIDOS = 360
EDAD_EXIGIDA = {"mujer": 60, "varon": 65}
"""Ley 24.241 art. 19 incs. a y b."""
VENTANA_UCAP = {"mujer": (50, 60), "varon": (55, 65)}
"""Ley 27.705 art. 16 inc. a: mayor de 50 o 55 años y menor de 60 o 65."""
PORCENTAJE_UNIDAD = Decimal("0.29")
"""Ley 27.705 arts. 8 y 17: 29 % de la base imponible mínima (Ley 24.241 art. 9)."""
CUOTAS_MAXIMAS = 120
VIGENCIA_UNIDAD_PAGO = (date(2023, 3, 23), date(2025, 3, 23))
"""Dos años desde la vigencia (art. 4). La prórroga (Ley 27.792) fue vetada (Decreto 534/2025)."""

URL_24476 = "https://www.argentina.gob.ar/normativa/nacional/norma-30341/actualizacion"
URL_27705 = "https://www.argentina.gob.ar/normativa/nacional/norma-380615/texto"

FIN_RANGO: dict[RegimenMoratoria, str] = {
    "ley_24476": "1993-09",
    "ley_27705_unidad_pago": "2008-12",
    "ley_27705_ucap": "2012-03",
}
NOMBRES: dict[RegimenMoratoria, str] = {
    "ley_24476": "Ley 24.476",
    "ley_27705_unidad_pago": "Unidad de Pago de Deuda Previsional (Ley 27.705)",
    "ley_27705_ucap": "UCAP (Ley 27.705)",
}

SIN_ACTIVIDAD = "Residencia en el país y sin actividad registrada en los meses que se regularizan"


@dataclass(frozen=True)
class SolicitudMoratoria:
    fecha_solicitud: date
    afiliado: Afiliado
    servicios: tuple[Servicio, ...]
    cuotas: int = CUOTAS_MAXIMAS
    haber_estimado: Decimal | None = None


@dataclass
class OpcionMoratoria:
    regimen: RegimenMoratoria
    disponible: bool
    motivo: str
    meses_disponibles: int
    norma: str
    fuente_url: str
    requisitos_no_evaluados: list[str]
    tramos: list[tuple[str, str]] = field(default_factory=list)
    valor_unidad: Decimal | None = None
    deuda: Decimal | None = None
    cuotas: int | None = None
    cuota: Decimal | None = None
    cuota_sobre_haber: Decimal | None = None

    @property
    def meses_a_regularizar(self) -> int:
        return sum(len(meses_entre(desde, hasta)) for desde, hasta in self.tramos)

    def a_contrato(self) -> dict:
        datos = {
            "regimen": self.regimen,
            "disponible": self.disponible,
            "motivo": self.motivo,
            "meses_disponibles": self.meses_disponibles,
            "meses_a_regularizar": self.meses_a_regularizar,
            "tramos": [
                {"desde": desde, "hasta": hasta, "meses": len(meses_entre(desde, hasta))}
                for desde, hasta in self.tramos
            ],
            "norma": self.norma,
            "fuente_url": self.fuente_url,
            "requisitos_no_evaluados": self.requisitos_no_evaluados,
        }
        for clave in ("valor_unidad", "deuda", "cuota"):
            if (valor := getattr(self, clave)) is not None:
                datos[clave] = texto_monto(valor)
        if self.cuotas is not None:
            datos["cuotas"] = self.cuotas
        if self.cuota_sobre_haber is not None:
            datos["cuota_sobre_haber"] = str(self.cuota_sobre_haber)
        return datos


@dataclass(frozen=True)
class ResultadoMoratoria:
    meses_con_aportes: int
    meses_faltantes: int
    edad_al_solicitar: int
    edad_exigida: int
    opciones: list[OpcionMoratoria]
    meses_faltantes_tras_el_plan: int
    servicios_propuestos: list[Servicio]
    trazabilidad: list[Paso]
    advertencias: list[str]

    def a_contrato(self) -> dict:
        return {
            "meses_con_aportes": self.meses_con_aportes,
            "meses_exigidos": MESES_EXIGIDOS,
            "meses_faltantes": self.meses_faltantes,
            "edad_al_solicitar": self.edad_al_solicitar,
            "edad_exigida": self.edad_exigida,
            "opciones": [o.a_contrato() for o in self.opciones],
            "meses_faltantes_tras_el_plan": self.meses_faltantes_tras_el_plan,
            "servicios_propuestos": [
                {
                    "desde": s.desde.isoformat(),
                    "hasta": s.hasta.isoformat(),
                    "tipo": s.tipo,
                    "con_aportes": True,
                    "moratoria": True,
                    "regimen_moratoria": s.regimen_moratoria,
                }
                for s in self.servicios_propuestos
            ],
            "trazabilidad": [p.a_contrato() for p in self.trazabilidad],
            "advertencias": self.advertencias,
        }


# --- Meses -------------------------------------------------------------------------------------


def mes(fecha: date) -> str:
    return f"{fecha.year}-{fecha.month:02d}"


def siguiente(periodo: str) -> str:
    anio, numero = map(int, periodo.split("-"))
    return f"{anio + 1}-01" if numero == 12 else f"{anio}-{numero + 1:02d}"


def meses_entre(desde: str, hasta: str) -> list[str]:
    meses = []
    actual = desde
    while actual <= hasta:
        meses.append(actual)
        actual = siguiente(actual)
    return meses


def primer_dia(periodo: str) -> date:
    anio, numero = map(int, periodo.split("-"))
    return date(anio, numero, 1)


def ultimo_dia(periodo: str) -> date:
    return primer_dia(siguiente(periodo)) - timedelta(days=1)


def meses_de(servicios: tuple[Servicio, ...], solo_con_aportes: bool) -> set[str]:
    """Meses calendario con algún día de servicio (con aportes, si se pide); cada uno una vez."""
    meses: set[str] = set()
    for s in servicios:
        if solo_con_aportes and not s.con_aportes:
            continue
        meses.update(meses_entre(mes(s.desde), mes(s.hasta)))
    return meses


def tramos(meses: list[str]) -> list[tuple[str, str]]:
    """Tramos consecutivos, del más reciente hacia atrás."""
    grupos: list[list[str]] = []
    for periodo in sorted(meses):
        if grupos and siguiente(grupos[-1][1]) == periodo:
            grupos[-1][1] = periodo
        else:
            grupos.append([periodo, periodo])
    return [(desde, hasta) for desde, hasta in reversed(grupos)]


def mes_de_los_18(nacimiento: date) -> str:
    """Primer mes entero con 18 años cumplidos (Ley 27.705 art. 16 inc. c)."""
    if nacimiento.month == 2 and nacimiento.day == 29:
        return mes(date(nacimiento.year + 18, 3, 1))
    cumple = date(nacimiento.year + 18, nacimiento.month, nacimiento.day)
    return mes(cumple) if cumple.day == 1 else siguiente(mes(cumple))


# --- Plan --------------------------------------------------------------------------------------


def _opciones(s: SolicitudMoratoria, edad: int, abierta_unidad: bool) -> list[OpcionMoratoria]:
    exigida = EDAD_EXIGIDA[s.afiliado.sexo]
    minimo, maximo = VENTANA_UCAP[s.afiliado.sexo]
    con_edad = edad >= exigida
    if not abierta_unidad:
        motivo_unidad = (
            "Vencida: se pudo pedir del 23/03/2023 al 23/03/2025 (art. 4); la prórroga fue "
            "vetada (Decreto 534/2025)."
        )
    elif not con_edad:
        motivo_unidad = f"Hace falta tener {exigida} años al pedirla (art. 6 inc. a)."
    else:
        motivo_unidad = "Abierta en la fecha de la solicitud, con la edad cumplida (arts. 4 y 6)."
    en_ventana = minimo <= edad < maximo
    return [
        OpcionMoratoria(
            regimen="ley_24476",
            disponible=con_edad,
            motivo=(
                "Vigente: se usa al pedir la jubilación, con la edad cumplida (art. 8)."
                if con_edad
                else f"Se usa al pedir la jubilación: hace falta tener {exigida} años (art. 8)."
            ),
            meses_disponibles=0,
            norma="Ley 24.476 arts. 5, 6, 8 y 9 (texto según el Decreto 1454/2005)",
            fuente_url=URL_24476,
            requisitos_no_evaluados=[
                "Evaluación patrimonial o socioeconómica que ANSES aplica para acceder.",
                "La deuda la determina ARCA con la categoría mínima de autónomos (art. 5).",
            ],
        ),
        OpcionMoratoria(
            regimen="ley_27705_unidad_pago",
            disponible=abierta_unidad and con_edad,
            motivo=motivo_unidad,
            meses_disponibles=0,
            norma="Ley 27.705 arts. 3, 4, 6, 7, 8, 9 y 10",
            fuente_url=URL_27705,
            requisitos_no_evaluados=[
                "Evaluación patrimonial o socioeconómica de ANSES para pagar en cuotas (art. 9).",
                f"{SIN_ACTIVIDAD} (art. 6 inc. b).",
                "Incompatible con otra prestación, salvo una contributiva de hasta un haber "
                "mínimo (art. 12).",
            ],
        ),
        OpcionMoratoria(
            regimen="ley_27705_ucap",
            disponible=en_ventana,
            motivo=(
                f"Vigente para quien tiene entre {minimo} y {maximo} años y sigue en actividad "
                "(art. 16 inc. a)."
                if en_ventana
                else f"Solo entre los {minimo} y los {maximo} años (art. 16 inc. a): al pedirla, "
                f"la persona tiene {edad}."
            ),
            meses_disponibles=0,
            norma="Ley 27.705 arts. 3, 15, 16, 17 y 18",
            fuente_url=URL_27705,
            requisitos_no_evaluados=[
                "Ingresos que justifiquen el pago de las unidades (art. 16 inc. b).",
                f"{SIN_ACTIVIDAD} (art. 16 inc. c).",
            ],
        ),
    ]


def _valuar(
    opcion: OpcionMoratoria,
    s: SolicitudMoratoria,
    base: Decimal,
    solicitud: str,
    usados: tuple[Insumo, ...] = (),
) -> Paso:
    """Valor de la unidad, deuda y cuota de la Ley 27.705 (arts. 8, 9, 10, 17 y 18)."""
    unidades = opcion.meses_a_regularizar
    opcion.valor_unidad = formato.redondear(base * PORCENTAJE_UNIDAD)
    formula = (
        f"29 % × base imponible mínima de {solicitud} ({formato.pesos(base)}) = "
        f"{formato.pesos(opcion.valor_unidad)} por mes"
    )
    if unidades:
        opcion.deuda = opcion.valor_unidad * unidades
        formula += f"; × {unidades} meses = {formato.pesos(opcion.deuda)}"
    unidad_pago = opcion.regimen == "ley_27705_unidad_pago"
    if unidad_pago and opcion.deuda is not None:
        opcion.cuotas = s.cuotas
        opcion.cuota = formato.redondear(opcion.deuda / s.cuotas)
        formula += f"; en {s.cuotas} cuotas de {formato.pesos(opcion.cuota)}"
        if s.haber_estimado:
            opcion.cuota_sobre_haber = (opcion.cuota / s.haber_estimado * 100).quantize(
                Decimal("0.01"), rounding=ROUND_HALF_UP
            )
    valor = opcion.deuda if opcion.deuda is not None else opcion.valor_unidad
    return Paso(
        paso=f"Deuda · {NOMBRES[opcion.regimen]}",
        valor=texto_monto(valor),
        unidad="pesos",
        formula=formula,
        norma="Ley 27.705 arts. 8, 9 y 10" if unidad_pago else "Ley 27.705 arts. 17 y 18",
        fuente="Ley 27.705",
        fuente_url=URL_27705,
        insumos=usados,
    )


def planificar_moratoria(
    s: SolicitudMoratoria,
    base_minima: Callable[[str], Decimal],
    montos_de: MontosDe | None = None,
) -> ResultadoMoratoria:
    """`base_minima(periodo)` es la base imponible mínima del mes (Ley 24.241 art. 9). Con
    `montos_de`, el paso de la deuda cita la norma que la fija."""
    verificar_fechas(s.servicios)
    edad = edad_cumplida(s.afiliado.fecha_nacimiento, s.fecha_solicitud)
    con_aportes = meses_de(s.servicios, solo_con_aportes=True)
    registrados = meses_de(s.servicios, solo_con_aportes=False)
    faltantes = max(0, MESES_EXIGIDOS - len(con_aportes))
    desde = mes_de_los_18(s.afiliado.fecha_nacimiento)
    solicitud = mes(s.fecha_solicitud)
    abierta_unidad = VIGENCIA_UNIDAD_PAGO[0] <= s.fecha_solicitud <= VIGENCIA_UNIDAD_PAGO[1]
    advertencias: list[str] = []
    criterios.aplicar(criterios.MORATORIA_DESDE_LOS_18)
    criterios.aplicar(criterios.UCAP_EDAD_CUMPLIDA)
    if s.fecha_solicitud > VIGENCIA_UNIDAD_PAGO[1]:
        criterios.aplicar(criterios.UNIDAD_DE_PAGO_VENCIDA)

    def libres(regimen: RegimenMoratoria) -> list[str]:
        fin = min(FIN_RANGO[regimen], solicitud)
        if desde > fin:
            return []
        return [m for m in meses_entre(desde, fin) if m not in registrados]

    opciones = _opciones(s, edad, abierta_unidad)
    for opcion in opciones:
        opcion.meses_disponibles = len(libres(opcion.regimen))

    # Cada régimen disponible toma, del más reciente hacia atrás, lo que dejó el anterior.
    restantes = faltantes
    tomados: set[str] = set()
    propuestos: list[Servicio] = []
    for opcion in opciones:
        if not opcion.disponible or restantes == 0:
            continue
        candidatos = [m for m in reversed(libres(opcion.regimen)) if m not in tomados]
        candidatos = candidatos[:restantes]
        tomados.update(candidatos)
        restantes -= len(candidatos)
        opcion.tramos = tramos(candidatos)
        regimen = "ley_24476" if opcion.regimen == "ley_24476" else "ley_27705"
        for inicio, fin in opcion.tramos:
            propuestos.append(
                Servicio(
                    primer_dia(inicio),
                    ultimo_dia(fin),
                    "autonomo",
                    con_aportes=True,
                    moratoria=True,
                    regimen_moratoria=regimen,
                )
            )

    trazabilidad = [
        Paso(
            paso="Meses con aportes",
            valor=str(len(con_aportes)),
            unidad="texto",
            formula=f"Meses calendario con algún día de servicio con aportes; faltan {faltantes} "
            f"para {MESES_EXIGIDOS}",
            norma="Ley 24.241 art. 19 inc. c",
        )
    ]
    for opcion in opciones:
        if opcion.regimen == "ley_24476":
            if opcion.meses_a_regularizar:
                advertencias.append(
                    "La deuda de la Ley 24.476 no se calcula todavía: se valúa con el aporte de "
                    "la categoría mínima de autónomos a junio de 1994, actualizado, y esos valores "
                    "no están cargados. Los meses sí."
                )
            continue
        if opcion.regimen == "ley_27705_unidad_pago" and not abierta_unidad:
            continue
        if opcion.regimen == "ley_27705_ucap" and not opcion.disponible:
            continue
        base = base_minima(solicitud)
        usados = de_los_meses(montos_de, "base_imponible_minima", {solicitud: base})
        trazabilidad.append(_valuar(opcion, s, base, solicitud, usados))
        if opcion.regimen == "ley_27705_ucap":
            advertencias.append(
                "La UCAP se paga al contado, unidad por unidad, al valor del mes en que se paga "
                "(art. 18): el valor informado es el del mes de la solicitud. Los aportes que siga "
                "haciendo hasta la edad jubilatoria reducen los meses que faltan."
            )

    if propuestos:
        criterios.aplicar(criterios.MORATORIA_ORDEN_DE_REGIMENES)
        if any(sv.regimen_moratoria == "ley_24476" for sv in propuestos):
            criterios.aplicar(criterios.LEY_24476_SOLO_REQUISITO)
        advertencias.append(
            "Los meses regularizados cuentan solo para el requisito de servicios: no suman a la "
            "PC ni a la PAP (Ley 27.705 arts. 7 y 17). Para la Ley 24.476 es un criterio "
            "provisorio, hasta cargar la renta de la categoría mínima de autónomos."
        )
    if faltantes == 0:
        advertencias.append(
            "Los servicios ya alcanzan los 30 años con aportes: no hace falta moratoria."
        )
    elif restantes:
        advertencias.append(
            f"Aun con los regímenes disponibles faltan {restantes} meses. Desde los 65 años se "
            "puede consultar la PUAM, que tiene sus propias condiciones (Ley 27.260 arts. 13 a 16)."
        )

    return ResultadoMoratoria(
        meses_con_aportes=len(con_aportes),
        meses_faltantes=faltantes,
        edad_al_solicitar=edad,
        edad_exigida=EDAD_EXIGIDA[s.afiliado.sexo],
        opciones=opciones,
        meses_faltantes_tras_el_plan=restantes,
        servicios_propuestos=propuestos,
        trazabilidad=trazabilidad,
        advertencias=advertencias,
    )
