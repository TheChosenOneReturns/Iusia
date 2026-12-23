import type { components } from '../../api/schema'
import type { LiquidationDraft, PaymentRow } from './liquidationDraft'
import { paymentSchema } from './liquidationDraft'
import { esEstimado, type ProcedenciaCobro } from './procedenciaCobros'

export type HaberesCobradosSolicitud = components['schemas']['HaberesCobradosSolicitud']
export type HaberesCobradosResultado = components['schemas']['HaberesCobradosResultado']
type Mes = HaberesCobradosResultado['meses'][number]

/** De dónde sale lo que se completa: los meses que la persona ya cargó o el haber que otorgó ANSES al alta. */
export type FuenteDeCobros = 'cargados' | 'alta'

/** Los meses que sirven de recibo: los que cargó la persona, no los que estimó la API. */
export function recibosCargados(cobrado: readonly PaymentRow[]): HaberesCobradosSolicitud['recibos'] {
  return cobrado.flatMap((fila) => {
    if (esEstimado(fila.procedencia)) return []
    const leida = paymentSchema.pick({ periodo: true, monto: true }).safeParse(fila)
    return leida.success && /[1-9]/.test(leida.data.monto) ? [{ periodo: leida.data.periodo, haber: leida.data.monto }] : []
  })
}

/**
 * Los haberes percibidos con los meses que armó la API. Lo que cargó la persona no se toca y las estimaciones
 * anteriores se rehacen: con otro recibo pueden dar distinto o dejar de saberse. Un mes sin `haber` queda vacío.
 */
export function completarCobrado(draft: LiquidationDraft, resultado: HaberesCobradosResultado, fuente: FuenteDeCobros) {
  const cargadas = draft.cobrado.filter(({ monto, procedencia }) => monto && !esEstimado(procedencia))
  const tiene = new Set(cargadas.map(({ periodo }) => periodo))
  let id = Math.max(-1, ...draft.cobrado.map((fila) => fila.id))
  const agregadas = resultado.meses.flatMap((mes): PaymentRow[] => {
    if (!mes.haber || tiene.has(mes.periodo)) return []
    const procedencia: ProcedenciaCobro = {
      version: 1, fuente: 'movilidad', versionDatos: resultado.version_datos,
      ...(fuente === 'cargados' ? { recibo: mes.recibo } : {}),
      ...(mes.origen === 'haber_minimo' ? { minimo: true } : {}),
    }
    const suplemento = draft.registrar?.suplemento ? mes.suplemento_smvm : undefined
    return [{ id: ++id, periodo: mes.periodo, monto: mes.haber, ...(suplemento ? { suplemento } : {}), procedencia }]
  })
  return { cobrado: [...cargadas, ...agregadas].sort((a, b) => a.periodo.localeCompare(b.periodo)), agregadas }
}

export type MesesSinHaber = { desde: string; hasta: string } & Pick<Mes, 'motivo' | 'detalle' | 'menor_posible' | 'mayor_posible'>

/** Los meses que no se pueden saber, juntos si son seguidos y por lo mismo. Los importes van solo si no cambian. */
export function mesesSinHaber(meses: readonly Mes[]): MesesSinHaber[] {
  const grupos: MesesSinHaber[] = []
  meses.forEach(({ periodo, haber, motivo, detalle, menor_posible, mayor_posible }, indice) => {
    if (haber) return
    const ultimo = grupos.at(-1)
    if (ultimo && ultimo.detalle === detalle && meses[indice - 1]?.periodo === ultimo.hasta) {
      ultimo.hasta = periodo
      if (ultimo.menor_posible !== menor_posible || ultimo.mayor_posible !== mayor_posible) {
        delete ultimo.menor_posible
        delete ultimo.mayor_posible
      }
    } else grupos.push({ desde: periodo, hasta: periodo, motivo, detalle, menor_posible, mayor_posible })
  })
  return grupos
}
