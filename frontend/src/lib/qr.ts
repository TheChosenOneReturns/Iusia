/**
 * Une los módulos oscuros contiguos de cada fila en un solo rectángulo, así el trazado queda corto y nítido al
 * imprimirse. Devuelve el `d` de un `<path>` en coordenadas de módulo (un módulo = una unidad).
 */
export function trazadoQr(modulos: boolean[][]): string {
  const partes: string[] = []
  modulos.forEach((fila, y) => {
    let desde = -1
    for (let x = 0; x <= fila.length; x++) {
      const oscuro = x < fila.length && fila[x]
      if (oscuro && desde < 0) desde = x
      if (!oscuro && desde >= 0) {
        partes.push(`M${desde} ${y}h${x - desde}v1h-${x - desde}z`)
        desde = -1
      }
    }
  })
  return partes.join('')
}
