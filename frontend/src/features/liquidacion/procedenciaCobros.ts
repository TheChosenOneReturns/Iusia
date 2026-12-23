import { z } from 'zod'
import { contractMonth } from '../../lib/contractFields'
import { formatPeriodo } from '../../lib/format'
import { destinos, type ReciboDraft, type ReciboResultado } from '../recibo/reciboDraft'

const excluidos = z.enum(['descuentos', 'aguinaldo', 'zona_austral', 'asignaciones', 'retroactivos', 'otros'])
const esquema = z.object({
  version: z.literal(1),
  versionDatos: contractMonth.optional(),
  fuente: z.enum(['recibo', 'recibo_manual', 'manual', 'planilla', 'movilidad']),
  paginas: z.array(z.number().int().positive()).optional(),
  documento: z.number().int().positive().optional(),
  lote: z.number().int().positive().optional(),
  excluidos: z.array(excluidos).optional(),
  corregido: z.boolean().optional(),
  reemplazo: z.boolean().optional(),
  editado: z.boolean().optional(),
  /** En una estimación, el mes cargado del que sale (T-242). */
  recibo: contractMonth.optional(),
  /** La estimación es el haber mínimo del mes. */
  minimo: z.boolean().optional(),
})
export type ProcedenciaCobro = z.infer<typeof esquema>

/** Solo metadatos permitidos. La clasificación de cada concepto ya viene de la API. */
export function origenRecibo(draft: ReciboDraft, resultado: ReciboResultado, corregido: boolean, reemplazo: boolean): ProcedenciaCobro {
  const paginas = [...new Set(draft.filas.flatMap(({ page }) => page && page > 0 ? [page] : []))].sort((a, b) => a - b)
  const fuera = resultado.conceptos.flatMap(({ destino }) => {
    const categoria = excluidos.safeParse(destino)
    return categoria.success ? [categoria.data] : []
  })
  return {
    version: 1,
    versionDatos: resultado.version_datos,
    fuente: paginas.length ? 'recibo' : 'recibo_manual',
    ...(paginas.length ? { paginas, corregido } : {}),
    ...(fuera.length ? { excluidos: [...new Set(fuera)] } : {}),
    ...(reemplazo ? { reemplazo } : {}),
  }
}

const fuentes = {
  recibo: 'Recibo confirmado',
  recibo_manual: 'Recibo cargado a mano',
  manual: 'Carga manual',
  planilla: 'Planilla importada',
  movilidad: 'Estimación por movilidad',
}

export function origenEditado(anterior?: ProcedenciaCobro): ProcedenciaCobro {
  const origen = esquema.safeParse(anterior)
  return origen.success && origen.data.fuente !== 'manual'
    ? { ...origen.data, editado: true }
    : { version: 1, fuente: 'manual' }
}

/** Un mes que armó la API y nadie corrigió. */
export function esEstimado(valor?: ProcedenciaCobro): boolean {
  const origen = esquema.safeParse(valor)
  return origen.success && origen.data.fuente === 'movilidad' && !origen.data.editado
}

export function textoProcedencia(valor?: ProcedenciaCobro): string {
  const origen = esquema.safeParse(valor)
  if (!origen.success) return 'Origen sin registrar'
  const { fuente, paginas, excluidos, corregido, reemplazo, editado, documento, lote, recibo, minimo } = origen.data
  return [
    editado ? 'Edición manual' : undefined,
    editado ? `Origen anterior · ${fuentes[fuente]}` : fuentes[fuente],
    recibo ? `desde ${formatPeriodo(recibo)}` : undefined,
    minimo ? 'haber mínimo' : undefined,
    lote && documento ? `Lote ${lote}, archivo ${documento}` : undefined,
    paginas?.length ? `pág. ${paginas.join(', ')}` : undefined,
    corregido ? 'Lectura corregida' : undefined,
    reemplazo ? 'Reemplazó el cobro anterior' : undefined,
    excluidos?.length ? `Fuera del cobro · ${excluidos.map((clave) => destinos[clave]).join(', ')}` : undefined,
  ].filter(Boolean).join(' · ')
}

/** Huecos internos, sin completar meses ni suponer fechas de inicio o fin del beneficio. */
export function huecosDeCobros(filas: readonly { periodo: string }[]): string[] {
  const meses = new Set<number>()
  for (const { periodo } of filas) {
    if (!contractMonth.safeParse(periodo).success) continue
    const [anio, mes] = periodo.split('-').map(Number)
    meses.add(anio * 12 + mes - 1)
  }
  const formato = (n: number) => formatPeriodo(`${String(Math.floor(n / 12)).padStart(4, '0')}-${String(n % 12 + 1).padStart(2, '0')}`)
  const huecos: string[] = []
  let anterior: number | undefined
  for (const mes of [...meses].sort((a, b) => a - b)) {
    if (anterior !== undefined && mes > anterior + 1) {
      huecos.push(mes === anterior + 2 ? formato(mes - 1) : `${formato(anterior + 1)} a ${formato(mes - 1)}`)
    }
    anterior = mes
  }
  return huecos
}
