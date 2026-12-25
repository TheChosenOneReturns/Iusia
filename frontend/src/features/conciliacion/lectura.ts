import { formatPesos } from '../../lib/format'
import type { ConciliacionResultado } from './conciliacionDraft'

export const esCero = (valor: string) => !/[1-9]/.test(valor)
/** «+» o «−» como llega de la API; cero, sin signo. Solo da formato. */
export const conSigno = (monto: string) => (monto.startsWith('-') || esCero(monto) ? formatPesos(monto) : `+${formatPesos(monto)}`)

/** Lo que se sigue mientras se cambian los datos: la diferencia del haber o, sin ese dato, si lo comparado coincide. */
export function lecturaDeLaDiferencia(resultado: ConciliacionResultado) {
  const diferencia = resultado.explicacion?.diferencia ?? resultado.conceptos.find(({ concepto }) => concepto === 'haber_inicial')?.diferencia
  return diferencia === undefined
    ? { rotulo: 'Los datos comparados', valor: resultado.estado === 'coincide' ? 'Coinciden' : 'No coinciden' }
    : { rotulo: 'Diferencia por mes', valor: conSigno(diferencia) }
}
