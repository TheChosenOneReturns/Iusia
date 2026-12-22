import type { components } from '../../api/schema'

export type Reciprocidad = components['schemas']['Reciprocidad']

const porcentaje = (valor: string) => valor.replace('.', ',') + ' %'

/** Otra caja da el beneficio: lo que calcula Iusia es solo una referencia. Con el convenio, ANSES paga su parte igual. */
export const otorgaOtraCaja = (r?: Reciprocidad) => r?.sistema === 'decreto_ley_9316' && r.otorga === 'otra_caja'

/** En una línea, para el resumen y la planilla. */
export function resumenDeCajas(r: Reciprocidad) {
  if (r.prorrata) return `ANSES paga el ${porcentaje(r.prorrata.porcentaje)} de su haber`
  if (r.sistema === 'sin_convenio') return 'ANSES paga el haber completo'
  return { anses: 'Otorga ANSES', otra_caja: 'Otorga otra caja', a_opcion: 'Elige el afiliado' }[r.otorga]
}

/** La nota junto al importe, cuando no es el haber completo de ANSES. La pensión trae el porcentaje aparte. */
export function notaDelImporte(r?: Reciprocidad, parte = r?.prorrata?.porcentaje) {
  if (!parte) return undefined
  return `Es la parte de ANSES, el ${porcentaje(parte)} de su haber. Falta la de la otra caja.`
}
