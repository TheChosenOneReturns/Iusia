import type { Calculo } from '../../lib/casos/resultados'

/** Nombre de cada cálculo sellable, como lo leen el profesional y quien verifica (contrato T-58). */
export const calculoLabels: Record<Calculo, string> = {
  haber_inicial: 'Haber inicial',
  retiro_invalidez: 'Retiro por invalidez',
  pension: 'Pensión por fallecimiento',
  movilidad: 'Movilidad',
  liquidacion: 'Liquidación de sentencia',
  moratoria: 'Planificador de moratoria',
}
