import type { components } from '../../api/schema'
import { formatPeriodo, formatPesos } from '../../lib/format'

type Result = components['schemas']['HaberInicialResultado']

/** Años cumplidos a una fecha, las dos en AAAA-MM-DD. Es una cuenta de calendario, no un monto. */
export function aniosCumplidos(nacimiento: string, fecha: string) {
  const [anioNacimiento, mesNacimiento, diaNacimiento] = nacimiento.split('-').map(Number)
  const [anio, mes, dia] = fecha.split('-').map(Number)
  const antesDelCumpleanios = mes < mesNacimiento || (mes === mesNacimiento && dia < diaNacimiento)
  return anio - anioNacimiento - (antesDelCumpleanios ? 1 : 0)
}

const pasoDelPromedio = (result: Result) => result.trazabilidad.find(({ paso }) => paso === 'Promedio de remuneraciones actualizado')

/** Con trabajo en dependencia y como autónomo, el segundo promedio: `promedio_actualizado` es el de dependencia. */
export function promedioDeAutonomo(result: Result) {
  return pasoDelPromedio(result)
    && result.trazabilidad.find(({ paso }) => paso === 'Promedio de rentas de referencia (autónomos)')?.valor
}

/** De dónde sale el promedio y, si hay uno de autónomo, cuánto es: tal como lo dicen los pasos de la API. */
export function detallePromedio(result: Result) {
  const autonomo = promedioDeAutonomo(result)
  // Con el espacio duro, el signo no queda en un renglón y el importe en otro.
  return [origenDelPromedio(result), autonomo && `Es el de dependencia; el de autónomo es ${formatPesos(autonomo).replace(' ', '\u00a0')}`]
    .filter(Boolean).join('. ') || undefined
}

function origenDelPromedio(result: Result) {
  const paso = pasoDelPromedio(result)
  if (!paso?.formula) return undefined
  if (/modo simulaci[oó]n/i.test(paso.formula)) return 'Informado para la simulación'
  const partes = paso.formula.match(/^Promedio de (\d+) remuneraciones? de (\d{4}-\d{2}) a (\d{4}-\d{2})/)
  if (!partes) return undefined
  const [, meses, desde, hasta] = partes
  return `${meses} ${meses === '1' ? 'remuneración' : 'remuneraciones'} de ${formatPeriodo(desde)} a ${formatPeriodo(hasta)}, actualizadas al cese`
}
