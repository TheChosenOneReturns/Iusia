import { formatIsoDate, formatPeriodo, formatPesos } from '../../lib/format'
import { criteria } from '../caso/caseLabels'
import { percentText } from '../haber-inicial/haberLabels'
import { cambioContandoElBono, subeOBaja } from '../comparativo/importes'
import { nombresDeEscenarios } from '../movilidad/movementDraft'
import { beneficiaryLabels } from '../prestaciones/pensionDraft'
import { sinPerdida } from '../topes/topeLabels'
import type { CaseFile, SectionKey } from './expediente'

/**
 * El resumen de una hoja para el cliente (E3-07, DESIGN.md §16.4). Elige y nombra; no calcula: cada importe, fecha y
 * advertencia es el texto que devolvió la API, el mismo que imprime el expediente técnico.
 */
export interface Cifra {
  rotulo: string
  monto: string
  nota?: string
}

export interface ResumenCliente {
  principal?: { titulo: string; monto: string; partes: Cifra[]; notas: string[] }
  /** Lo que cobró y lo que da el cálculo en el último mes de la liquidación. */
  porMes?: { periodo: string; cifras: Cifra[] }
  otros: Cifra[]
  /** Solo lo que cambia el resultado: la configuración completa está en el expediente técnico (B19). */
  aplicado: { titulo: string; valor: string }[]
  alternativas?: {
    hasta: string
    referencia: string
    filas: { nombre: string; haber: string; total: string; mayor: boolean }[]
    /** Con el escenario que más paga, si el bono cambia lo que se cobraría por mes (T-223). */
    conElBono?: string
    sinCalcular: number
  }
  advertencias: string[]
  /** Criterios que todavía no validó un previsionalista, sin repetir. */
  criteriosPendientes: number
}

const esCero = (monto: string) => !/[1-9]/.test(monto)
/** El aviso de los criterios nombra cada uno: acá va en una línea y el detalle, en el expediente técnico. */
const AVISO_DE_CRITERIOS = /^Usa (un|\d+) criterios? de interpretación/

/**
 * Cada ajuste, en las palabras de quien recibe la hoja (DESIGN.md §16.4). La pantalla y el expediente técnico conservan
 * el nombre del ajuste y su norma. Uno que falte acá sale con su nombre de pantalla: no se pierde.
 */
export const EN_PALABRAS_DEL_CLIENTE: Record<string, { titulo: string; valor?: (valor: string) => string }> = {
  tramos_sentencia: { titulo: 'Aumentos que fija la sentencia', valor: () => 'reemplazan a los de la ley en los meses que indica el fallo' },
  especial: { titulo: 'Régimen especial', valor: (valor) => `${valor.split(' · ')[0]}. El haber sigue la remuneración del cargo` },
  treinta_anios_efectivos: { titulo: 'Años de aportes', valor: () => '30 o más, sin contar los de moratoria' },
  minimo_garantizado: { titulo: 'Haber mínimo', valor: () => 'el mes que la cuenta da menos, se toma el mínimo' },
  zona_austral: { titulo: 'Adicional por vivir en zona austral' },
  tope_declarado_inconstitucional: { titulo: 'Haber máximo', valor: () => 'no se aplica, porque la sentencia lo dejó sin efecto' },
  incluir_aguinaldo: { titulo: 'Aguinaldo', valor: () => 'no está incluido' },
  'registrar.suplemento': { titulo: 'Suplemento que ya cobró', valor: () => 'se descuenta de la diferencia de cada mes' },
  'registrar.subsidios': {
    titulo: 'Bonos y subsidios que ya cobró',
    valor: (valor) => (valor.startsWith('Se descuentan') ? 'se descuentan en los meses de la sentencia' : 'no se descuentan'),
  },
  pagos_reconocidos: { titulo: 'Pagos que ya le reconocieron', valor: (valor) => `${valor}, descontados de su mes` },
  pagos_a_cuenta: { titulo: 'Pagos a cuenta', valor: (valor) => `${valor}, primero sobre los intereses y después sobre el capital` },
  aporte_inssjp: { titulo: 'Aporte a PAMI', valor: () => 'descontado de las diferencias, no de los intereses' },
  tasa: { titulo: 'Tasa de interés' },
  adicional: { titulo: 'Intereses que agrega la sentencia' },
}

const topeDelHaber = { maximo: 'recortado al haber máximo', minimo: 'llevado al haber mínimo', ninguno: undefined } as const

function haberInicial({ haber }: CaseFile): Cifra[] {
  if (!haber) return []
  const { result, comparison } = haber
  const alta = formatPeriodo(result.periodo_alta)
  const faltan = (result.requisitos ?? []).filter(({ cumple }) => !cumple).map(({ requisito }) => requisito)
  return [
    {
      rotulo: `Primer haber, en ${alta}`,
      monto: result.haber_inicial,
      nota: faltan.length ? `solo como referencia: no se cumple ${faltan.join(', ')}` : topeDelHaber[result.tope_aplicado],
    },
    ...(comparison?.result
      ? [{ rotulo: `Primer haber con el otro criterio (${criteria[comparison.criterion]})`, monto: comparison.result.haber_inicial }]
      : []),
    ...(result.total_mensual && result.total_mensual !== result.haber_inicial
      ? [{ rotulo: 'Cobro del primer mes, con suplementos y bono', monto: result.total_mensual }]
      : []),
    ...(result.neto_estimado ? [{ rotulo: 'En mano ese mes, estimado', monto: result.neto_estimado.neto, nota: 'después del aporte a PAMI' }] : []),
  ]
}

function retiro({ retiro: r }: CaseFile): Cifra[] {
  if (!r) return []
  return [
    { rotulo: `Retiro, en ${formatPeriodo(r.periodo_alta)}`, monto: r.haber_inicial, nota: topeDelHaber[r.tope_aplicado] },
    ...(r.total_mensual && r.total_mensual !== r.haber_inicial ? [{ rotulo: 'Cobro del primer mes, con suplementos y bono', monto: r.total_mensual }] : []),
  ]
}

function pension({ pension: p }: CaseFile): Cifra[] {
  if (!p) return []
  const conDerecho = p.beneficiarios.filter(({ tiene_derecho }) => tiene_derecho)
  return [
    { rotulo: `Pensión de todo el grupo, en ${formatPeriodo(p.periodo_alta)}`, monto: p.total_pensiones },
    ...(conDerecho.length > 1 && conDerecho.length <= 5
      ? conDerecho.map(({ tipo, etiqueta, haber }) => ({ rotulo: `Parte de ${etiqueta ?? beneficiaryLabels[tipo].toLowerCase()}`, monto: haber }))
      : []),
  ]
}

function movilidad({ movilidad: m }: CaseFile): Cifra[] {
  if (!m) return []
  const nombres = nombresDeEscenarios(m.judicial)
  // «Criterio legal» y «Con tramos de sentencia» son de la pantalla: acá se dice qué movió el haber.
  const [legal, judicial] = nombres.legalCorto === 'Legal'
    ? ['con la movilidad legal', 'con la movilidad de la sentencia']
    : [nombres.legal.toLowerCase(), nombres.judicial.toLowerCase()]
  return ([[judicial, m.judicial], [legal, m.legal]] as const).flatMap(([como, r]) =>
    r ? [{ rotulo: `Haber en ${formatPeriodo(r.periodo_final)}, ${como}`, monto: r.haber_final }] : [])
}

function liquidacion({ liquidacion: l, serieCobros, solicitudes }: CaseFile): Pick<ResumenCliente, 'principal' | 'porMes'> {
  if (!l) return {}
  const { totales, tope } = l
  const fecha = (solicitudes?.liquidacion as { fecha_liquidacion?: string } | undefined)?.fecha_liquidacion
  const monto = totales.neto ?? totales.saldo ?? totales.total
  const quita = tope.ultima && !sinPerdida(tope.ultima) ? tope.ultima : tope.maxima
  const ultimo = l.meses.at(-1)
  return {
    principal: {
      titulo: (totales.neto ? 'Retroactivo a cobrar, con los descuentos' : totales.saldo ? 'Retroactivo que queda por cobrar' : 'Retroactivo con intereses')
        + (fecha ? `, al ${formatIsoDate(fecha)}` : ''),
      monto,
      partes: [
        { rotulo: 'Capital', monto: totales.capital },
        { rotulo: 'Intereses', monto: totales.intereses },
        ...(totales.pagos_a_cuenta ? [{ rotulo: 'Ya pagado a cuenta', monto: totales.pagos_a_cuenta }] : []),
        ...(totales.aporte_inssjp ? [{ rotulo: 'Aporte a PAMI', monto: totales.aporte_inssjp }] : []),
      ],
      notas: [
        ...(esCero(totales.total) ? ['Con estos datos, el cálculo no da diferencias a favor.'] : []),
        `Cuenta los meses desde ${formatPeriodo(l.prescripcion.periodo_desde)}.${l.meses.some(({ prescripto }) => prescripto) ? ' Los anteriores prescribieron.' : ''}`,
        ...(quita && !sinPerdida(quita)
          ? [`${tope.aplicado ? 'El haber máximo le quita' : 'La sentencia evita que el haber máximo le quite'} ${formatPesos(quita.perdida)} en ${formatPeriodo(quita.periodo)}${quita.porcentaje ? ` (${percentText(quita.porcentaje)})` : ''}.${tope.meses_con_quita ? ` Pasa en ${tope.meses_con_quita === 1 ? 'un mes' : `${tope.meses_con_quita} meses`}.` : ''}`]
          : []),
      ],
    },
    ...(ultimo
      ? {
          porMes: {
            periodo: formatPeriodo(ultimo.periodo),
            cifras: [
              { rotulo: 'Lo que cobró', monto: ultimo.haber_cobrado, nota: serieCobros?.porPeriodo[ultimo.periodo]?.tipo === 'estimado' ? 'estimado' : undefined },
              { rotulo: 'Lo que da este cálculo', monto: ultimo.haber_reajustado },
            ],
          },
        }
      : {}),
  }
}

function alternativas({ comparativo: c }: CaseFile): ResumenCliente['alternativas'] {
  if (!c) return undefined
  const disponibles = c.escenarios.filter(({ disponible }) => disponible)
  const pagado = `${formatPesos(c.cobrado_final)} en ${formatPeriodo(c.periodo_hasta)}`
  const mayor = disponibles.find(({ nombre }) => nombre === c.mayor_total)
  const cambio = mayor && cambioContandoElBono(mayor)
  return {
    hasta: formatPeriodo(c.periodo_hasta),
    referencia: c.cobrado === 'estimado'
      ? `Se comparan con lo que pagaría ANSES, ${pagado}, estimado con «${c.escenarios[0]?.nombre ?? 'Cálculo legal'}».`
      : `Se comparan con lo que pagó ANSES, ${pagado}.`,
    filas: disponibles.map(({ nombre, haber_final, totales }) => ({
      nombre, haber: haber_final!, total: totales!.total, mayor: nombre === c.mayor_total,
    })),
    conElBono: cambio === undefined
      ? undefined
      : `Con «${mayor!.nombre}», el haber ${subeOBaja(mayor!.diferencia_mensual!, 'no cambia')} por mes, pero ${mayor!.diferencia_mensual!.startsWith('-') ? 'sube' : 'baja'} lo que se suma aparte, como el bono. En total, lo que cobra por mes ${subeOBaja(cambio, 'queda igual')}.`,
    sinCalcular: c.escenarios.length - disponibles.length,
  }
}

/** El importe que resume cada sección, para poner lo entregado al lado de lo que dice hoy el caso (E4-03). */
export function importeDeSeccion(key: SectionKey, file: CaseFile): Cifra | undefined {
  if (key === 'liquidacion') {
    const { principal } = liquidacion(file)
    return principal && { rotulo: principal.titulo, monto: principal.monto }
  }
  if (key === 'comparativo') {
    const mayor = alternativas(file)?.filas.find((fila) => fila.mayor)
    return mayor && { rotulo: `Mayor retroactivo, con «${mayor.nombre}»`, monto: mayor.total }
  }
  return { haber: haberInicial, retiro, pension, movilidad }[key](file)[0]
}

export function resumenCliente(file: CaseFile): ResumenCliente {
  const { haber, retiro: r, pension: p, comparativo: c, movilidad: m, liquidacion: l, serieCobros } = file
  const cifras = [haberInicial(file), retiro(file), pension(file), movilidad(file)].flat()
  const deLiquidacion = liquidacion(file)
  // Sin liquidación, el importe principal es el primero que haya: el haber, el retiro, la pensión o la movilidad.
  const [primera, ...resto] = deLiquidacion.principal ? [undefined, ...cifras] : cifras
  const resultados = [haber?.result, haber?.comparison?.result, r, p, c, m?.legal, m?.judicial, l]
  const advertencias = [
    ...(l && serieCobros && !['documentada', 'informada'].includes(serieCobros.estado) ? [serieCobros.descripcion] : []),
    ...[haber?.result, haber?.comparison?.result, r, p, c, l].flatMap((resultado) => resultado?.advertencias ?? []),
    ...(haber?.result.neto_estimado?.advertencias ?? []),
  ].filter((texto) => !AVISO_DE_CRITERIOS.test(texto))
  const ajustes = [...(l ? file.excepcionesLiquidacion?.activos ?? [] : []), ...(m ? file.excepcionesMovilidad?.activos ?? [] : [])]
  return {
    principal: deLiquidacion.principal ?? (primera && {
      titulo: primera.rotulo, monto: primera.monto, partes: [], notas: primera.nota ? [mayuscula(primera.nota) + '.'] : [],
    }),
    porMes: deLiquidacion.porMes,
    otros: resto.filter((cifra): cifra is Cifra => cifra !== undefined),
    aplicado: [
      ...(haber?.criterion === 'judicial_isbic' ? [{ titulo: 'Actualización de las remuneraciones', valor: criteria.judicial_isbic }] : []),
      ...ajustes.filter(({ clave }, i) => ajustes.findIndex((otro) => otro.clave === clave) === i).map(({ clave, titulo, valor }) => {
        const suyo = EN_PALABRAS_DEL_CLIENTE[clave]
        return { titulo: suyo?.titulo ?? titulo, valor: suyo?.valor?.(valor) ?? valor }
      }),
    ],
    alternativas: alternativas(file),
    advertencias: [...new Set(advertencias)],
    criteriosPendientes: new Set(resultados.flatMap((resultado) => resultado?.criterios ?? []).filter(({ estado }) => estado === 'pendiente').map(({ id }) => id)).size,
  }
}

const mayuscula = (texto: string) => texto.charAt(0).toUpperCase() + texto.slice(1)

/** Hasta dónde llega la recomendación del estudio: es una hoja. */
export const LARGO_DE_LA_NOTA = 600

/** Cuánto ocupa la hoja, en renglones: por el largo de cada texto, sin medir la pantalla. */
export function renglonesDe(resumen: ResumenCliente, nota: string) {
  const renglones = (textos: string[], largo = 105) => textos.reduce((suma, texto) => suma + Math.ceil(texto.length / largo), 0)
  const { principal, porMes, otros, aplicado, alternativas, advertencias } = resumen
  return renglones(advertencias, 115) + (advertencias.length ? 2 : 0) + (nota ? renglones([nota]) + 1.5 : 0)
    + renglones(principal?.notas ?? []) + (principal?.partes.length ? 2 : 0) + (porMes ? 4 : 0)
    + (otros.length ? otros.length * 1.25 + 1.5 : 0) + (aplicado.length ? aplicado.length + 1.5 : 0)
    + (alternativas ? alternativas.filas.length * 1.25 + 5 + (alternativas.conElBono ? 2 : 0) : 0)
}

/**
 * Para seguir siendo una hoja, con mucho contenido baja la letra; y si ni así entra, las advertencias van corridas en
 * lugar de una por renglón. No se saca ninguna. Se decide por el contenido: el papel sale igual desde un teléfono.
 */
export function densidadDe(resumen: ResumenCliente, nota: string): 'compacta' | 'corrida' | undefined {
  const renglones = renglonesDe(resumen, nota)
  return renglones > 52 ? 'corrida' : renglones > 32 ? 'compacta' : undefined
}
