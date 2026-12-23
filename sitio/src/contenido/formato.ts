/** Los importes llegan como texto decimal y se escriben como texto: nunca pasan por un número. */
export function pesos(valor: string) {
  const [, signo, entero, decimales] = /^(-?)(\d+)\.(\d{2})$/.exec(valor) ?? []
  if (!entero) throw new Error(`No es un importe: ${valor}`)
  return `${signo ? '−' : ''}$ ${entero.replace(/\B(?=(\d{3})+$)/g, '.')},${decimales}`
}
/** Con el signo siempre a la vista, para las diferencias. */
export const diferencia = (valor: string) => (valor.startsWith('-') ? pesos(valor) : `+${pesos(valor)}`)

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
/** «2026-05» o «2026-05-31» → «mayo de 2026». */
export const mesLargo = (fecha: string) => `${MESES[Number(fecha.slice(5, 7)) - 1]} de ${fecha.slice(0, 4)}`
/** «2026-05» → «05/2026». */
export const mesCorto = (fecha: string) => `${fecha.slice(5, 7)}/${fecha.slice(0, 4)}`
