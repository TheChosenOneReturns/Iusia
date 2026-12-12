/**
 * La marca de Iusia como imagen PNG, para las planillas (Excel no muestra SVG). Se dibuja en un canvas con la misma
 * geometría que `components/brand/Marca.tsx` (el sello morado con la columna) y el nombre en la display de la casa,
 * con IUS resaltado (DESIGN.md §3.2). Sin canvas (las pruebas), no hay imagen y la planilla sale sin logo.
 */

const MORADO = '#6B2FD6'
const TINTA = '#2a1a5e'
const LILA = '#8b6cf5'
/** Lo que mide la imagen en la planilla, en píxeles: el sello y el nombre, sin aire a la derecha. Se dibuja al triple para que se vea nítida. */
export const ANCHO_LOGO = 176
export const ALTO_LOGO = 56
const ESCALA = 3

/** La columna de la marca, en el cuadro de 64 × 64 del sello. */
const COLUMNA = [
  'M17.2 47h29.6a1.2 1.2 0 0 1 1.2 1.2v2.1a1.2 1.2 0 0 1-1.2 1.2H17.2a1.2 1.2 0 0 1-1.2-1.2v-2.1a1.2 1.2 0 0 1 1.2-1.2z',
  'M21 42.6h22l2 4.4H19z',
  'M23 21.4h18v21.4H23z',
  'M19.5 17.6h25l-3 3.8h-19z',
  'M17.2 12.5h29.6a1.2 1.2 0 0 1 1.2 1.2v2.7a1.2 1.2 0 0 1-1.2 1.2H17.2a1.2 1.2 0 0 1-1.2-1.2v-2.7a1.2 1.2 0 0 1 1.2-1.2z',
]
const ESTRIAS = ['M27.6 24.2v15.8', 'M32 24.2v15.8', 'M36.4 24.2v15.8']

function selloRedondeado(ctx: CanvasRenderingContext2D, x: number, y: number, lado: number, radio: number) {
  ctx.beginPath()
  ctx.moveTo(x + radio, y)
  ctx.arcTo(x + lado, y, x + lado, y + lado, radio)
  ctx.arcTo(x + lado, y + lado, x, y + lado, radio)
  ctx.arcTo(x, y + lado, x, y, radio)
  ctx.arcTo(x, y, x + lado, y, radio)
  ctx.closePath()
}

/** Escribe texto letra por letra con el espaciado de la marca (0,07 em); devuelve dónde termina. */
function conEspaciado(ctx: CanvasRenderingContext2D, texto: string, x: number, y: number, espaciado: number) {
  let cursor = x
  for (const letra of texto) {
    ctx.fillText(letra, cursor, y)
    cursor += ctx.measureText(letra).width + espaciado
  }
  return cursor
}

export async function logoIusiaPng(): Promise<Blob | undefined> {
  if (typeof document === 'undefined') return undefined
  const canvas = document.createElement('canvas')
  canvas.width = ANCHO_LOGO * ESCALA
  canvas.height = ALTO_LOGO * ESCALA
  let ctx: CanvasRenderingContext2D | null = null
  try {
    ctx = canvas.getContext('2d')
  } catch {
    return undefined
  }
  if (!ctx || typeof Path2D === 'undefined') return undefined
  ctx.scale(ESCALA, ESCALA)

  // El sello: 52 px, con la columna blanca y sus estrías.
  const lado = 52
  const y0 = (ALTO_LOGO - lado) / 2
  ctx.save()
  ctx.translate(0, y0)
  ctx.scale(lado / 60, lado / 60)
  ctx.translate(-2, -2)
  selloRedondeado(ctx, 2, 2, 60, 16)
  ctx.fillStyle = MORADO
  ctx.fill()
  ctx.fillStyle = '#ffffff'
  for (const d of COLUMNA) ctx.fill(new Path2D(d))
  ctx.strokeStyle = MORADO
  ctx.lineWidth = 1.7
  ctx.lineCap = 'round'
  for (const d of ESTRIAS) ctx.stroke(new Path2D(d))
  ctx.restore()

  // El nombre: IUS en la tinta de la casa y más pesado; IA, más liviano y en lila.
  const familia = '"Newsreader Variable", Georgia, "Times New Roman", serif'
  try {
    await Promise.all([document.fonts?.load(`620 34px ${familia}`), document.fonts?.load(`360 34px ${familia}`)])
  } catch {
    // Sin la fuente, el nombre sale en la serif del sistema.
  }
  const base = ALTO_LOGO / 2 + 12
  const espaciado = 34 * 0.07
  ctx.textBaseline = 'alphabetic'
  ctx.font = `620 34px ${familia}`
  ctx.fillStyle = TINTA
  const despuesDeIus = conEspaciado(ctx, 'IUS', lado + 14, base, espaciado)
  ctx.font = `360 34px ${familia}`
  ctx.fillStyle = LILA
  conEspaciado(ctx, 'IA', despuesDeIus, base, espaciado)

  return new Promise((resolver) => canvas.toBlob((blob) => resolver(blob ?? undefined), 'image/png'))
}
