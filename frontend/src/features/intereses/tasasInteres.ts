import type { components } from '../../api/schema'

export type TasaInteres = components['schemas']['TasaInteres']

/** La tasa de siempre: sin elegir otra, la solicitud no lleva `tasa` (contrato T-100). */
export const TASA_POR_DEFECTO: TasaInteres = 'pasiva_bcra'

/**
 * Las tasas de interés del contrato (`TasaInteres`, T-100), con la norma que las funda. Son textos: la tasa de cada
 * período y las resoluciones que se aplicaron vienen en la trazabilidad de la respuesta. `sello` es corto, porque va
 * en el anillo del sello del veredicto.
 */
export const tasasInteres: Record<TasaInteres, { label: string; sello: string; norma: string; ayuda: string }> = {
  pasiva_bcra: {
    label: 'Tasa pasiva del BCRA',
    sello: 'Tasa pasiva',
    norma: 'CSJN, Spitale (2004) · Comunicado BCRA P 14.290',
    ayuda: 'La que fijó la Corte para las deudas previsionales.',
  },
  arca_resarcitorio: {
    label: 'Tasa resarcitoria de ARCA',
    sello: 'Resarcitoria ARCA',
    norma: 'Ley 11.683 art. 37 · Res. MH 598/2019 y las que la siguieron',
    ayuda: 'La de las deudas con el fisco. Interés simple con la tasa de cada período, como la calculadora de ARCA.',
  },
  arca_punitorio: {
    label: 'Tasa punitoria de ARCA',
    sello: 'Punitoria ARCA',
    norma: 'Ley 11.683 art. 52 · Res. MH 598/2019 y las que la siguieron',
    ayuda: 'La de la deuda reclamada judicialmente por el fisco. Interés simple, como la calculadora de ARCA.',
  },
}

export const TASAS_INTERES = Object.keys(tasasInteres) as [TasaInteres, ...TasaInteres[]]
