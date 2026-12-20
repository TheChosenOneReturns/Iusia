import { z } from 'zod'
import type { components } from '../../api/schema'
import { contractMoney, contractMonth } from '../../lib/contractFields'
import { importeDePlanilla, periodoDePlanilla } from '../../lib/readCsvRows'
import type { ReciboLeido, Signo } from './leerRenglones'

export type ReciboSolicitud = components['schemas']['ReciboSolicitud']
export type ReciboResultado = components['schemas']['ReciboResultado']
export type HaberCobrado = components['schemas']['HaberCobrado']
export type Destino = components['schemas']['DestinoConcepto']
export type DestinoElegible = Exclude<Destino, 'sin_clasificar'>

/** Cómo se nombra cada destino. La API decide cuál propone; la persona puede elegir otro. */
export const destinos: Record<DestinoElegible, string> = {
  haber_ordinario: 'Haber del mes',
  suplemento: 'Suplemento del 82 %',
  subsidios: 'Bono o subsidio',
  aguinaldo: 'Aguinaldo',
  zona_austral: 'Zona austral',
  asignaciones: 'Asignaciones familiares',
  retroactivos: 'Pago de otros meses',
  descuentos: 'Descuento',
  otros: 'Otro cobro: no incluir',
}

export interface FilaRecibo {
  id: number
  codigo?: string
  descripcion: string
  monto: string
  signo: Signo
  /** Vacío: vale el que propone la API. */
  destino: DestinoElegible | ''
  page?: number
  lineas?: number[]
  aviso?: string
}

export interface ReciboDraft {
  periodo: string
  neto: string
  filas: FilaRecibo[]
}

export const filaVacia = (id: number): FilaRecibo => ({ id, descripcion: '', monto: '', signo: 'suma', destino: '' })

export const reciboVacio = (): ReciboDraft => ({ periodo: '', neto: '', filas: [filaVacia(0)] })

export function borradorDe(leido: ReciboLeido): ReciboDraft {
  return {
    periodo: leido.periodo?.valor ?? '',
    neto: leido.neto?.valor ?? '',
    filas: leido.conceptos.length
      ? leido.conceptos.map((concepto, id) => ({ ...concepto, id, destino: '' as const }))
      : [filaVacia(0)],
  }
}

const importe = z.string().transform(importeDePlanilla).pipe(contractMoney)

const conceptoSchema = z.object({
  codigo: z.string().trim().max(12).optional().transform((valor) => valor || undefined),
  descripcion: z.string().trim().min(1, 'Escribí el concepto como figura en el recibo.').max(160, 'Hasta 160 caracteres.'),
  monto: importe.refine((valor) => !valor.startsWith('-'), 'El importe va sin signo: elegí «Resta» si es un descuento.'),
  signo: z.enum(['suma', 'resta']),
  destino: z.string().transform((valor) => (valor || undefined) as DestinoElegible | undefined),
})

const reciboSchema = z.object({
  periodo: z.string().transform(periodoDePlanilla).pipe(contractMonth),
  neto: z.string().trim().transform((valor) => valor || undefined).pipe(importe.optional()),
  conceptos: z.array(conceptoSchema).min(1, 'Cargá al menos un concepto.').max(60, 'Hasta 60 conceptos por recibo.'),
})

const sinVacios = <T extends object>(objeto: T) => Object.fromEntries(Object.entries(objeto).filter(([, valor]) => valor !== undefined)) as T

/** La solicitud, o los errores por campo. Solo viajan los conceptos, el mes y el neto: nada más de lo que se leyó. */
export function parseRecibo({ periodo, neto, filas }: ReciboDraft): { body?: ReciboSolicitud; errores: Record<string, string> } {
  const parsed = reciboSchema.safeParse({ periodo, neto, conceptos: filas })
  if (!parsed.success) {
    return { errores: Object.fromEntries(parsed.error.issues.map(({ path, message }) => [path.join('.'), message]).reverse()) }
  }
  return { body: sinVacios({ ...parsed.data, conceptos: parsed.data.conceptos.map(sinVacios) }) as ReciboSolicitud, errores: {} }
}

/** Qué pasa al sumar el mes a los haberes que ya están cargados. */
export function choqueCon(existentes: readonly { periodo: string; monto: string; suplemento?: string; subsidios?: string }[], cobrado: HaberCobrado) {
  const anterior = existentes.find(({ periodo }) => periodo === cobrado.periodo)
  if (!anterior) return undefined
  const valor = (monto?: string) => {
    const leido = contractMoney.safeParse(monto?.trim() || '0')
    return leido.success ? leido.data : monto
  }
  const igual = (['monto', 'suplemento', 'subsidios'] as const).every((campo) => valor(anterior[campo]) === valor(cobrado[campo]))
  return { anterior, igual }
}
