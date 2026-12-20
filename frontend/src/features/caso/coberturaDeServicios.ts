import type { components } from '../../api/schema'
import type { Fund } from './serviceFund'

// E2-05: qué cubren los servicios cargados, mes por mes. Cuenta meses; no calcula importes ni decide derechos: los años
// que valen para el haber y para el requisito los dice la API.

type Tipo = components['schemas']['Servicio']['tipo']
export interface ServicioDelControl { desde: string; hasta: string; tipo: Tipo; con_aportes: boolean; moratoria?: boolean; caja?: Fund }
export interface ImporteDelControl { periodo: string; monto: string; tipo?: Tipo }

/** Meses seguidos en la misma situación, ambos incluidos (`AAAA-MM`). */
export interface TramoDeMeses { desde: string; hasta: string; meses: number; detalle?: string }

export interface ControlDeServicios {
  desde: string
  hasta: string
  /** Todos los meses entre el primer servicio y el cese. */
  total: number
  /** Meses con algún servicio con aportes, cada uno una vez. */
  conAportes: number
  cubiertos: Record<Tipo, TramoDeMeses[]>
  /** Servicios cargados sin aportes, en meses que ningún otro cubre. */
  sinAportes: TramoDeMeses[]
  /** Meses sin ningún servicio cargado. */
  huecos: TramoDeMeses[]
  simultaneos: TramoDeMeses[]
  /** Aportes como autónomo sin la renta de referencia del mes. */
  rentasPendientes: TramoDeMeses[]
  /** Entre los meses en dependencia que mira el promedio, los que no tienen remuneración. */
  remuneracionesPendientes: TramoDeMeses[]
  modo: ModoDelPromedio
}

export type ModoDelPromedio = 'ultimas_120_remuneraciones' | 'ultimos_10_anios_calendario'
// Los borradores se leen antes de que el formulario valide sus campos.
export const esTipoDeServicio = (valor: unknown): valor is Tipo => valor === 'dependencia' || valor === 'autonomo'

const MESES_DEL_PROMEDIO = 120
/** Un año a medio escribir llega como «0020»: todavía no es una fecha. */
const FECHA = /^(19|20)\d{2}-(0[1-9]|1[0-2])-\d{2}$/
const PERIODO = /^\d{4}-(0[1-9]|1[0-2])$/

const indice = (periodo: string) => Number(periodo.slice(0, 4)) * 12 + Number(periodo.slice(5, 7)) - 1
const periodoDe = (n: number) => `${Math.floor(n / 12)}-${String(n % 12 + 1).padStart(2, '0')}`

/** Junta los meses seguidos con el mismo detalle. */
function tramos(meses: number[], detalle?: (n: number) => string): TramoDeMeses[] {
  const salida: { desde: number; hasta: number; detalle?: string }[] = []
  for (const n of meses) {
    const texto = detalle?.(n)
    const ultimo = salida.at(-1)
    if (ultimo && ultimo.hasta === n - 1 && ultimo.detalle === texto) ultimo.hasta = n
    else salida.push({ desde: n, hasta: n, detalle: texto })
  }
  return salida.map(({ desde, hasta, detalle: texto }) => ({
    desde: periodoDe(desde), hasta: periodoDe(hasta), meses: hasta - desde + 1, ...(texto ? { detalle: texto } : {}),
  }))
}

export const sumaDeMeses = (lista: readonly TramoDeMeses[]) => lista.reduce((total, { meses }) => total + meses, 0)

/**
 * El control de lo cargado, o `undefined` si todavía no hay un servicio con sus dos fechas. Las filas a medio cargar no
 * entran. Con `importes` en `undefined` (modo simulación) no se buscan importes pendientes. `modo` dice qué meses mira el
 * promedio: los últimos 120 trabajados en dependencia, o los 120 del calendario hasta el cese.
 */
export function controlarServicios(
  servicios: readonly ServicioDelControl[], importes: readonly ImporteDelControl[] | undefined, fechaCese?: string,
  modo: ModoDelPromedio = 'ultimas_120_remuneraciones',
): ControlDeServicios | undefined {
  const completos = servicios.filter(({ desde, hasta, tipo, con_aportes }) =>
    esTipoDeServicio(tipo) && typeof con_aportes === 'boolean' && FECHA.test(desde) && FECHA.test(hasta) && desde <= hasta)
  if (!completos.length) return undefined
  const desde = Math.min(...completos.map((s) => indice(s.desde)))
  const ultimo = Math.max(...completos.map((s) => indice(s.hasta)))
  // Con un cese anterior a todo lo cargado (una fecha equivocada), se muestra lo cargado y no un rango al revés.
  const cese = fechaCese && FECHA.test(fechaCese) && indice(fechaCese) >= desde ? indice(fechaCese) : ultimo

  const conAportes = new Map<number, { dependencia: number; autonomo: number }>()
  const declarados = new Set<number>()
  const conImporte: Record<Tipo, Set<number>> = { dependencia: new Set(), autonomo: new Set() }
  const propios: Record<Tipo, Set<number>> = { dependencia: new Set(), autonomo: new Set() }
  for (const servicio of completos) {
    for (let n = indice(servicio.desde); n <= Math.min(indice(servicio.hasta), cese); n += 1) {
      declarados.add(n)
      if (!servicio.con_aportes) continue
      const mes = conAportes.get(n) ?? { dependencia: 0, autonomo: 0 }
      mes[servicio.tipo] += 1
      conAportes.set(n, mes)
      // Los meses de una moratoria o de una caja profesional cuentan como aportes, pero no llevan un importe que cargar.
      if (!servicio.moratoria && servicio.caja !== 'profesional') propios[servicio.tipo].add(n)
    }
  }
  for (const { periodo, monto, tipo } of importes ?? []) {
    if (esTipoDeServicio(tipo) && PERIODO.test(periodo) && typeof monto === 'string' && monto.trim()) {
      conImporte[tipo].add(indice(periodo))
    }
  }

  const todos = Array.from({ length: cese - desde + 1 }, (_, i) => desde + i)
  const de = (tipo: Tipo) => tramos(todos.filter((n) => (conAportes.get(n)?.[tipo] ?? 0) > 0))
  const pendientes = (tipo: Tipo, meses: number[]) => importes ? tramos(meses.filter((n) => !conImporte[tipo].has(n))) : []
  const delPromedio = modo === 'ultimos_10_anios_calendario'
    ? todos.slice(-MESES_DEL_PROMEDIO).filter((n) => propios.dependencia.has(n))
    : todos.filter((n) => propios.dependencia.has(n)).slice(-MESES_DEL_PROMEDIO)
  return {
    desde: periodoDe(desde),
    hasta: periodoDe(cese),
    total: todos.length,
    conAportes: conAportes.size,
    cubiertos: { dependencia: de('dependencia'), autonomo: de('autonomo') },
    sinAportes: tramos(todos.filter((n) => declarados.has(n) && !conAportes.has(n))),
    huecos: tramos(todos.filter((n) => !declarados.has(n))),
    simultaneos: tramos(
      todos.filter((n) => { const mes = conAportes.get(n); return mes !== undefined && mes.dependencia + mes.autonomo > 1 }),
      (n) => {
        const mes = conAportes.get(n)!
        if (mes.dependencia && mes.autonomo) return 'en dependencia y como autónomo'
        return mes.dependencia ? `${mes.dependencia} empleos en dependencia` : 'dos servicios como autónomo'
      },
    ),
    rentasPendientes: pendientes('autonomo', todos.filter((n) => propios.autonomo.has(n))),
    modo,
    remuneracionesPendientes: pendientes('dependencia', delPromedio),
  }
}
