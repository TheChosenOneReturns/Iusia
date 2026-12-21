import type { CaseStore } from '../../lib/caso/caseStore'
import { solicitudRevisable } from '../../lib/caso/solicitudRevisable'
import {
  cambioDesde, completar, estadosDeLaBase, mismaBase, pideMotivo,
  type BaseComparada, type Caso, type ConciliacionResultado, type Decision, type DetalleBorrador,
} from '../conciliacion/conciliacionDraft'
import type { InitialCalculation } from '../haber-inicial/initialCalculation'
import { paymentSchema, type LiquidationDraft } from '../liquidacion/liquidationDraft'
import { huecosDeCobros } from '../liquidacion/procedenciaCobros'

/** El estado del cotejo pertenece al caso. No sustituye el haber elegido en otra pantalla. */
export function estadoDelCotejo(store: CaseStore | null) {
  const resultado = store?.get<ConciliacionResultado | undefined>('conciliacion.resultado')
  const detalle = store?.get<DetalleBorrador | undefined>('conciliacion.borrador')
  if (!resultado) {
    if (!detalle?.meses?.length && !Object.values(detalle?.datos ?? {}).some(Boolean)) return
    return { pendiente: true, texto: 'Detalle cargado sin comparar' }
  }
  const base = store?.get<BaseComparada | undefined>('conciliacion.base')
  const caso = solicitudRevisable(store?.get<Caso>('carga.solicitud'))
    ?? solicitudRevisable(store?.get<InitialCalculation>('haber.calculo')?.request)
  if (!base || cambioDesde(base, caso, completar(detalle))) {
    return { pendiente: true, texto: 'Comparación desactualizada' }
  }
  const decision = store?.get<Decision | undefined>('conciliacion.decision')
  if (!decision || !mismaBase(decision.base, base) || !estadosDeLaBase[decision.estado]) {
    return { pendiente: true, texto: 'Falta decidir cómo queda la base' }
  }
  if (pideMotivo(decision.estado, resultado) && !decision.motivo?.trim()) {
    return { pendiente: true, texto: 'Falta justificar la diferencia' }
  }
  return { pendiente: decision.estado === 'pendiente', texto: estadosDeLaBase[decision.estado].nombre }
}

// Comparar escenarios solo recibe período y haber. Una columna que no viaja tampoco bloquea ese destino.
const haberOrdinario = paymentSchema.pick({ periodo: true, monto: true })

export function revisarCobros(draft: LiquidationDraft | undefined, soloHaber: boolean) {
  const filas = draft?.cobrado ?? []
  const validos: { periodo: string; monto: string }[] = []
  const totales = { confirmados: 0, estimados: 0, informados: 0, pendientes: 0 }
  const detalle = filas.map((fila) => {
    const { periodo, monto, procedencia } = fila
    const leido = soloHaber ? haberOrdinario.safeParse(fila) : paymentSchema.safeParse({
      periodo, monto,
      suplemento: draft?.registrar?.suplemento ? fila.suplemento : undefined,
      subsidios: draft?.registrar?.subsidios ? fila.subsidios : undefined,
    })
    if (leido.success) validos.push({ periodo: leido.data.periodo, monto: leido.data.monto })
    const fuente = procedencia?.version === 1 && !procedencia.editado ? procedencia.fuente : undefined
    const tipo: keyof typeof totales = !leido.success ? 'pendientes' : fuente === 'movilidad' ? 'estimados'
      : fuente === 'recibo' ? 'confirmados' : 'informados'
    totales[tipo]++
    return { fila, tipo }
  })
  return { validos, invalidos: totales.pendientes, totales, detalle, huecos: huecosDeCobros(validos) }
}
