/**
 * Cuánto tiene y cuánto se exige, leídos del texto del requisito («65 años al cese; se exigen 65 (varón).»). Solo sirve para
 * dibujar: `tenido` y `exigido` son su lugar en una barra. Si el texto hace una cuenta, habla de meses o tiene otra salida
 * («30, o 25 con…»), no hay medida y queda el texto.
 */
export function medidaDelRequisito(detalle: string) {
  const [, tiene, medio, exige, resto] = /^(\d+(?:[.,]\d+)?)\s([^;]*);\sse exigen?\s(\d+(?:[.,]\d+)?)(.*)$/s.exec(detalle) ?? []
  if (!exige || /[+=]|meses/.test(medio) || /^,\s*o\s|meses/.test(resto)) return undefined
  const [a, b] = [tiene, exige].map((texto) => Number(texto.replace(',', '.')))
  const entero = Math.max(a, b, 1) * 1.08
  return { tiene, exige, tenido: Math.round((a / entero) * 100), exigido: Math.round((b / entero) * 100), unidad: medio.startsWith('%') ? '%' : 'años' }
}
