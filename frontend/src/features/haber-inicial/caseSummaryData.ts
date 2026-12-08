import type { components } from '../../api/schema'
import { formatPeriodo } from '../../lib/format'

type Result = components['schemas']['HaberInicialResultado']

/** Años cumplidos a una fecha, las dos en AAAA-MM-DD. Es una cuenta de calendario, no un monto. */
export function aniosCumplidos(nacimiento: string, fecha: string) {
  const [anioNacimiento, mesNacimiento, diaNacimiento] = nacimiento.split('-').map(Number)
  const [anio, mes, dia] = fecha.split('-').map(Number)
  const antesDelCumpleanios = mes < mesNacimiento || (mes === mesNacimiento && dia < diaNacimiento)
  return anio - anioNacimiento - (antesDelCumpleanios ? 1 : 0)
}

/** Cuántas remuneraciones y de qué meses, tal como lo dice el paso del promedio de la API. */
export function detallePromedio(result: Result) {
  const paso = result.trazabilidad.find(({ paso }) => paso === 'Promedio de remuneraciones actualizado')
  if (!paso?.formula) return undefined
  if (/modo simulaci[oó]n/i.test(paso.formula)) return 'Informado para la simulación'
  const partes = paso.formula.match(/^Promedio de (\d+) remuneraciones? de (\d{4}-\d{2}) a (\d{4}-\d{2})/)
  if (!partes) return undefined
  const [, meses, desde, hasta] = partes
  return `${meses} ${meses === '1' ? 'remuneración' : 'remuneraciones'} de ${formatPeriodo(desde)} a ${formatPeriodo(hasta)}, actualizadas al cese`
}
