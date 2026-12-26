import { formatPesos } from '../../lib/format'
import type { ComparativoResultado, EscenarioComparado } from './comparativoDraft'

/** Cero va sin signo; lo demás, con «+» o «−» como llega de la API. Solo da formato: no calcula. */
export const esCero = (valor: string) => !/[1-9]/.test(valor)
export const porcentaje = (valor: string) => `${valor.startsWith('-') || esCero(valor) ? '' : '+'}${valor.replace('.', ',')} %`
export const conSigno = (monto: string) => (monto.startsWith('-') || esCero(monto) ? formatPesos(monto) : `+${formatPesos(monto)}`)
/** «sube $ 1», «baja $ 1» o el texto de `igual`: lo mismo que `conSigno`, para una frase. */
export const subeOBaja = (monto: string, igual: string) =>
  esCero(monto) ? igual : `${monto.startsWith('-') ? 'baja' : 'sube'} ${formatPesos(monto.replace(/^-/, ''))}`

/**
 * Lo que cambia por mes contando el bono, si no es lo mismo que cambia el haber (T-223). Falta en un resultado guardado
 * antes o si el decreto del último mes no está cargado.
 */
export function cambioContandoElBono({ bono, diferencia_mensual }: EscenarioComparado): string | undefined {
  const cambio = bono?.diferencia_total_mensual
  return cambio !== undefined && cambio !== diferencia_mensual ? cambio : undefined
}

/** Si hubo bono en alguna de las dos partes. */
export const hayBono = ({ bono, escenarios }: ComparativoResultado) =>
  Boolean(bono && escenarios.some((e) => e.bono) && (!esCero(bono.total) || escenarios.some((e) => e.bono && !esCero(e.bono.total))))
