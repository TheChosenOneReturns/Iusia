/** Los campos que el motor puede señalar y la carga muestra (E1-07). */
export const camposDeLaCarga = [
  'fecha_cese', 'periodo_alta', 'prestacion', 'criterio_actualizacion', 'afiliado', 'fecha_solicitud', 'fecha_diagnostico', 'zona_austral',
  'servicios', 'remuneraciones', 'promedio_actualizado', 'promedio_autonomo',
]

export const esDeLaCarga = (campo: string) => camposDeLaCarga.some((raiz) => campo === raiz || campo.startsWith(`${raiz}.`))

/** En qué paso de la carga se corrige cada campo. */
export function pasoDeLaCarga(campo: string) {
  if (/^servicios(\.|$)/.test(campo)) return 1
  return /^(remuneraciones|promedio_actualizado|promedio_autonomo)(\.|$)/.test(campo) ? 2 : 0
}
