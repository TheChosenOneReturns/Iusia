import type { components } from '../../api/schema'
import type { Parte } from '../../components/ui/Reparto'
import { formatPesos } from '../../lib/format'
import { pasoDelImporte } from '../../lib/fundamento'

type Haber = components['schemas']['HaberInicialResultado']

const esCero = (valor: string) => !/[1-9]/.test(valor)

/** Las partes del haber, con el paso que explica cada una. Salen de la API tal cual: acá no se suma nada. */
export function partesDelHaber(result: Haber): Parte[] {
  const { pbu, pc, pap } = result.componentes
  const paso = (nombre: string) => result.trazabilidad.find((p) => p.paso.startsWith(nombre))
  const parte = (id: string, nombre: string, valor: string, tono: Parte['tono'], suPaso = pasoDelImporte(result.trazabilidad, valor)): Parte =>
    ({ id, nombre, valor, tono, paso: suPaso, nota: suPaso?.norma.split(' · ')[0] })
  const especial = result.regimen_especial
  const adicional = especial?.simultaneidad?.adicional ?? especial?.suplemento
  return [
    parte('pbu', 'PBU', pbu, 'verde', paso('Prestación Básica')),
    parte('pc', 'PC', pc, 'oro', paso('Prestación Compensatoria')),
    parte('pap', 'PAP', pap, 'lila', paso('Prestación Adicional')),
    ...(adicional && !esCero(adicional) ? [parte('especial', especial?.simultaneidad ? 'Adicional' : 'Suplemento', adicional, 'celeste')] : []),
  ]
}

/** La relación entre las partes y el importe del veredicto, dicha con los importes de la API. */
export function pieDelHaber(result: Haber) {
  const limites = `Haber mínimo ${formatPesos(result.haber_minimo)} · máximo ${formatPesos(result.haber_maximo)}.`
  return result.haber_sin_topes === result.haber_inicial ? limites : `Las partes suman ${formatPesos(result.haber_sin_topes)} antes de los topes. ${limites}`
}
