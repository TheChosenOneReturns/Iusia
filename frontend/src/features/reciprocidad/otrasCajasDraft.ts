import { z } from 'zod'
import type { components } from '../../api/schema'

/** Retiro y pensión en actividad (contrato T-175): los meses con aportes en ANSES y en cada otra caja. */
export interface OtraCajaDraft { id: number; caja: 'provincial' | 'profesional'; nombre: string; meses: string }
export interface OtrasCajasDraft { meses_anses: string; cajas: OtraCajaDraft[] }
export const sinOtrasCajas: OtrasCajasDraft = { meses_anses: '', cajas: [] }

type OtrasCajas = components['schemas']['OtrasCajas']
const meses = z.string().trim().regex(/^\d+$/, 'Ingresá meses enteros.').transform(Number)
  .pipe(z.number().int().min(1, 'Ingresá al menos un mes.').max(900, 'Ingresá hasta 900 meses.'))

/** Sin otras cajas no viaja nada: la solicitud de siempre no cambia. */
export const otrasCajasSchema = z.object({
  meses_anses: z.string(),
  cajas: z.array(z.object({
    caja: z.enum(['provincial', 'profesional']),
    nombre: z.string().trim().max(80, 'Usá hasta 80 letras.'),
    meses,
  })).max(5, 'Podés cargar hasta 5 cajas.'),
}).transform((draft, contexto): { meses_anses?: number; otras_cajas?: OtrasCajas } => {
  if (!draft.cajas.length) return {}
  const enAnses = meses.safeParse(draft.meses_anses)
  if (!enAnses.success) {
    contexto.addIssue({ code: 'custom', path: ['meses_anses'], message: 'Ingresá los meses con aportes en ANSES.' })
    return z.NEVER
  }
  return {
    meses_anses: enAnses.data,
    otras_cajas: draft.cajas.map(({ caja, nombre, meses: cuantos }) => ({ caja, meses: cuantos, ...(nombre ? { nombre } : {}) })),
  }
})

/** El resumen del bloque plegado. */
export function resumenDeOtrasCajas({ cajas }: OtrasCajasDraft) {
  if (!cajas.length) return 'Todos los aportes son de ANSES'
  return cajas.length === 1 ? 'Una caja además de ANSES' : `${cajas.length} cajas además de ANSES`
}

export const conProfesional = (cajas?: { caja: string }[]) => Boolean(cajas?.some(({ caja }) => caja === 'profesional'))
