import { useCallback, useMemo } from 'react'
import { z } from 'zod'
import { useCaseField, useCaseStore, useGeneracionDelCaso } from '../../lib/caso/caseStore'
import type { PropuestaLiquidacion, PropuestaMovilidad } from '../../lib/caso/baseDelCaso'
import { useSession } from '../../lib/casos/session'
import { formatIsoDate, formatPeriodo, formatPesos } from '../../lib/format'

export const destinos = { movilidad: 'Movilidad', liquidacion: 'Liquidación', comparativo: 'Comparar escenarios' }
export type Destino = keyof typeof destinos
const registro = z.object({
  destino: z.enum(['movilidad', 'liquidacion', 'comparativo']),
  origen: z.string().max(240),
  detalle: z.string().max(640),
  fecha: z.string().datetime(),
  versionDatos: z.string().max(80).optional(),
  versionCaso: z.number().int().nonnegative().optional(),
})
export type Registro = z.infer<typeof registro>
type Entrada = Omit<Registro, 'fecha' | 'versionCaso'>

export const maxPorDestino = 12

export function historial(datos: unknown): Registro[] {
  if (!Array.isArray(datos)) return []
  return datos.slice(0, maxPorDestino * 3).flatMap((valor) => {
    const r = registro.safeParse(valor)
    return r.success ? [r.data] : []
  })
}

/** Una entrada por operación aplicada. No se copian solicitudes, archivos ni notas profesionales. */
export function useTraspasos() {
  const [datos, guardar] = useCaseField<Registro[]>('traspasos.historial', [])
  const { casoAbierto } = useSession()
  const versionCaso = casoAbierto?.version
  const store = useCaseStore()
  const generacion = useGeneracionDelCaso()
  const registrar = useCallback((entrada: Entrada) => {
    if (store && store.getGeneracion() !== generacion) return
    const nuevo = { ...entrada, fecha: new Date().toISOString(), versionCaso }
    guardar((antes) => {
      let cantidad = 0
      return [nuevo, ...historial(antes).filter((r) => r.destino !== entrada.destino || ++cantidad < maxPorDestino)]
    })
  }, [guardar, versionCaso, generacion, store])
  const registros = useMemo(() => historial(datos), [datos])
  return { registros, registrar }
}

export function paseDeBase(propuesta: PropuestaMovilidad | PropuestaLiquidacion): Entrada {
  const base = propuesta.origen
  const liquidacion = 'haber_inicial_judicial' in propuesta ? propuesta : undefined
  const destino = liquidacion ? 'liquidacion' : 'movilidad'
  const detalle = [
    'Haber de ' + formatPesos(base.haber) + ' · Alta ' + formatPeriodo(base.periodo),
    base.tramos && (base.tramos === 1 ? '1 tramo' : base.tramos + ' tramos'),
    liquidacion?.fecha_reclamo && 'Reclamo ' + formatIsoDate(liquidacion.fecha_reclamo),
    liquidacion?.fecha_liquidacion && 'Liquidación ' + formatIsoDate(liquidacion.fecha_liquidacion),
    liquidacion?.minimo_garantizado && 'Mínimo garantizado',
    base.sinTope && 'Sin tope máximo',
    base.zonaAustral && 'Zona austral',
    base.treintaAnios && '30 años efectivos',
    base.regimen && 'Régimen especial',
  ].filter(Boolean).join(' · ')
  return { destino, origen: base.etiqueta, detalle, versionDatos: base.versionDatos }
}

/** Agrupa meses consecutivos para no presentar como continua una serie con huecos. */
export function periodosDe(filas: readonly { periodo: string }[]) {
  const meses = [...new Set(filas.map((f) => f.periodo))].sort()
  const tramos: string[] = []
  for (let i = 0; i < meses.length; i++) {
    const inicio = meses[i]
    while (i + 1 < meses.length) {
      const [anio, mes] = meses[i].split('-').map(Number)
      const siguiente = mes === 12 ? (anio + 1) + '-01' : anio + '-' + String(mes + 1).padStart(2, '0')
      if (meses[i + 1] !== siguiente) break
      i++
    }
    tramos.push(inicio === meses[i] ? formatPeriodo(inicio) : formatPeriodo(inicio) + ' a ' + formatPeriodo(meses[i]))
  }
  const cantidad = filas.length === 1 ? '1 cobro' : filas.length + ' cobros'
  return [cantidad, ...tramos.slice(0, 8), tramos.length > 8 && 'y ' + (tramos.length - 8) + ' rangos más'].filter(Boolean).join(' · ')
}
