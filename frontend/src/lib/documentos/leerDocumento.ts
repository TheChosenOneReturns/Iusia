import type { TextItem } from 'pdfjs-dist/types/src/display/api'
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import modelUrl from '@tesseract.js-data/spa/4.0.0_best_int/spa.traineddata.gz?url'
import ocrWorkerUrl from 'tesseract.js/dist/worker.min.js?url'
import ocrCoreUrl from 'tesseract.js-core/tesseract-core-lstm.wasm.js?url'
import type { Worker as OcrWorker } from 'tesseract.js'
import type { Caja, DocumentLine, Giro, PaginaLeida } from './tipos'

/**
 * Convierte un PDF o una foto en renglones de texto, en el navegador: el archivo no sale del equipo.
 * - PDF con texto: PDF.js, con las coordenadas de la página tal como se ve (respeta páginas rotadas).
 * - Página escaneada, o con una capa de texto ilegible (fuentes sin tabla de caracteres): OCR en español. Una
 *   página girada se endereza: la foto no trae nada que avise cómo está, pero lo reconocido sí.
 * - Cada renglón dice dónde está en la página, para mostrarlo sobre el original.
 * - Una página que falla no corta la lectura: queda informada para revisarla a mano.
 */

const maxBytes = 25 * 1024 * 1024
const maxPages = 60
const maxImagePixels = 40_000_000
const maxOcrSide = 2600
/** Con menos caracteres útiles la página se trata como imagen. */
const minTextChars = 100

/** Qué se está haciendo y, si se sabe, por qué página va. */
export type Progress = (message: string, avance?: { pagina: number; total: number }) => void

export interface DocumentReading {
  lines: DocumentLine[]
  /** Todas las páginas del archivo, también las que no se pudieron leer. */
  paginas: PaginaLeida[]
  /** Páginas que no se pudieron leer o que se leyeron con reservas. */
  problems: string[]
}

/** `x` desde la izquierda e `y` desde abajo, en las medidas de la página. */
interface Fragment {
  text: string
  x: number
  y: number
  width: number
  height: number
}

/** Un error para mostrar tal cual: ya explica qué pasó y qué hacer. */
export class ReadingError extends Error {
  override name = 'ReadingError'
}

function abortable<T>(operation: Promise<T>, signal: AbortSignal, cancel?: () => void): Promise<T> {
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      cancel?.()
      reject(signal.reason)
    }
    signal.addEventListener('abort', onAbort, { once: true })
    void operation.then(
      (value) => {
        signal.removeEventListener('abort', onAbort)
        resolve(value)
      },
      (error: unknown) => {
        signal.removeEventListener('abort', onAbort)
        reject(error)
      },
    )
    if (signal.aborted) onAbort()
  })
}

interface Medidas {
  ancho: number
  alto: number
}

/**
 * El rectángulo de un renglón. La `y` de un fragmento es su base: las letras con cola bajan un poco más. El OCR a
 * veces le da a una palabra un recuadro de varios renglones de alto: no cuenta para la altura.
 */
function cajaDe(row: readonly Fragment[], { ancho, alto }: Medidas): Caja {
  const entre = (valor: number) => Math.min(1, Math.max(0, valor))
  const izquierda = entre(Math.min(...row.map(({ x }) => x)) / ancho)
  const derecha = entre(Math.max(...row.map(({ x, width }) => x + width)) / ancho)
  const alturas = row.map(({ height }) => height).sort((a, b) => a - b)
  const comun = alturas[Math.floor((alturas.length - 1) / 2)]
  const parejos = row.filter(({ height }) => height <= comun * 2)
  const arriba = entre(1 - Math.max(...parejos.map(({ y, height }) => y + height)) / alto)
  const abajo = entre(1 - Math.min(...parejos.map(({ y, height }) => y - height * 0.25)) / alto)
  return { izquierda, arriba, ancho: derecha - izquierda, alto: abajo - arriba }
}

/** Agrupa fragmentos en renglones por altura y los ordena de izquierda a derecha. `y` crece hacia arriba. */
export function composeLines(
  fragments: Fragment[], page: number, origen: 'texto' | 'ocr', separatedWords = false, medidas?: Medidas,
): DocumentLine[] {
  const rows: Fragment[][] = []
  for (const fragment of [...fragments].sort((a, b) => b.y - a.y || a.x - b.x)) {
    const row = rows.at(-1)
    const anchor = row?.[0]
    if (row && anchor && anchor.y - fragment.y <= Math.max(2, Math.min(anchor.height, fragment.height) * 0.32)) {
      row.push(fragment)
    } else {
      rows.push([fragment])
    }
  }

  return rows.map((row) => {
    let previous: Fragment | undefined
    let text = ''
    for (const fragment of row.sort((a, b) => a.x - b.x)) {
      if (previous) {
        const height = Math.min(previous.height, fragment.height)
        const gap = fragment.x - previous.x - previous.width
        if (gap > height) text += '  '
        else if (separatedWords || gap > height * 0.15 || /\s$/.test(previous.text) || /^\s/.test(fragment.text)) text += ' '
      }
      text += fragment.text.trim()
      previous = fragment
    }
    return { page, text, origen, ...(medidas ? { caja: cajaDe(row, medidas) } : {}) }
  }).filter(({ text }) => text.length > 0)
}

/**
 * Una capa de texto sirve si tiene suficientes caracteres legibles. Las fuentes sin tabla de caracteres dejan
 * símbolos de reemplazo o del área privada: esa página se lee mejor con OCR.
 */
export function usableText(fragments: readonly Fragment[]) {
  const text = fragments.map(({ text }) => text).join('')
  const visible = text.replace(/\s/g, '')
  if (visible.length < minTextChars) return false
  const legible = visible.match(/[\p{L}\p{N}.,:;/()$%°ºª'"-]/gu)?.length ?? 0
  const broken = visible.match(/[�-]/g)?.length ?? 0
  return legible / visible.length >= 0.85 && broken / visible.length < 0.02
}

type Matrix = [number, number, number, number, number, number]

function multiply(m: Matrix, n: Matrix): Matrix {
  return [
    m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
  ]
}

/** El fragmento en coordenadas de la página vista (con su rotación), o nada si el texto no es horizontal. */
function pdfFragment(item: TextItem, viewport: { transform: number[]; height: number }): Fragment | undefined {
  const [a, b, , , e, f] = multiply(viewport.transform as Matrix, item.transform as Matrix)
  // Marcas de agua y textos verticales o en diagonal no son filas de una tabla.
  if (Math.abs(b) > Math.abs(a) * 0.3) return undefined
  return {
    text: item.str,
    x: e,
    y: viewport.height - f,
    width: item.width,
    height: item.height || Math.hypot(a, b) || 10,
  }
}

interface LecturaOcr {
  fragments: Fragment[]
  confidence: number
  /** Letras y números en palabras que el reconocimiento da por seguras. */
  seguras: number
  /** Palabras de tres letras o más, y cuántas de ellas son más altas que anchas. */
  largas: number
  dePie: number
}

export function ocrFragments(tsv: string, alto = 0): LecturaOcr {
  let total = 0
  let words = 0
  let seguras = 0
  let largas = 0
  let dePie = 0
  const fragments = tsv.split(/\r?\n/).flatMap((line) => {
    const [level, , , , , , left, top, width, height, conf, text] = line.split('\t')
    if (level !== '5' || !text?.trim()) return []
    total += Math.max(0, Number(conf) || 0)
    words += 1
    const util = text.match(/[\p{L}\p{N}]/gu)?.length ?? 0
    if (util >= 3) {
      largas += 1
      if (+height > +width) dePie += 1
      if (Number(conf) >= 70) seguras += util
    }
    return [{ text, x: +left, y: alto - (+top + +height), width: +width, height: +height }]
  })
  return { fragments, confidence: words ? total / words : 0, seguras, largas, dePie }
}

/** Pocas palabras seguras: puede estar girada, borrosa o no tener texto. */
const pareceIlegible = ({ confidence, seguras }: LecturaOcr) => seguras < 60 || confidence < 55

/**
 * En qué posiciones conviene volver a leer, según lo que dio la primera lectura. Tesseract lee igual una página
 * acostada hacia la derecha, pero con las palabras «de pie» (más altas que anchas), y los renglones se arman mal:
 * esas palabras dicen de qué lado está, y si además se entienden, hacia cuál enderezarla.
 */
function posicionesPosibles(lectura: LecturaOcr): Giro[] {
  if (lectura.largas < 5) return [90, 270, 180]
  if (lectura.dePie > lectura.largas / 2) return pareceIlegible(lectura) ? [90] : [270]
  return pareceIlegible(lectura) ? [180] : []
}

/** Lee la página y, si está girada, la endereza. Si ninguna posición se entiende mejor, queda la original. */
export async function leerDerecha(leer: (giro: Giro) => Promise<LecturaOcr>): Promise<{ giro: Giro; lectura: LecturaOcr }> {
  const original = await leer(0)
  for (const giro of posicionesPosibles(original)) {
    const lectura = await leer(giro)
    if (!pareceIlegible(lectura) && lectura.dePie <= lectura.largas / 2) return { giro, lectura }
  }
  return { giro: 0, lectura: original }
}

async function startOcr(signal: AbortSignal): Promise<OcrWorker> {
  try {
    const { createWorker, OEM, PSM } = await import('tesseract.js')
    signal.throwIfAborted()
    const model = new URL(modelUrl, window.location.href)
    if (model.origin !== window.location.origin) throw new Error('El modelo de lectura debe estar alojado en Iusia.')

    const worker = await new Promise<OcrWorker>((resolve, reject) => {
      void createWorker('spa', OEM.LSTM_ONLY, {
        workerPath: ocrWorkerUrl,
        corePath: ocrCoreUrl,
        langPath: new URL('.', model).href,
        workerBlobURL: false,
        cacheMethod: 'none',
        errorHandler: reject,
      }).then(resolve, reject)
    })
    try {
      signal.throwIfAborted()
      await worker.setParameters({ tessedit_pageseg_mode: PSM.AUTO, preserve_interword_spaces: '1' })
      return worker
    } catch (error) {
      await worker.terminate()
      throw error
    }
  } catch (error) {
    if (signal.aborted) throw error
    throw new ReadingError('No se pudo preparar la lectura de imágenes (OCR). Revisá la conexión y volvé a intentar, o usá un PDF descargado de Mi ANSES, que trae el texto.')
  }
}

export function createCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.ceil(width))
  canvas.height = Math.max(1, Math.ceil(height))
  return canvas
}

function canvasContext(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const context = canvas.getContext('2d', { alpha: false })
  if (!context) throw new ReadingError('El navegador no pudo preparar la imagen para leerla.')
  return context
}

/** La misma imagen girada. Sin giro devuelve otra copia igual: quien la pide la puede descartar. */
export function girar(origen: HTMLCanvasElement, giro: Giro): HTMLCanvasElement {
  const deCostado = giro === 90 || giro === 270
  const canvas = createCanvas(deCostado ? origen.height : origen.width, deCostado ? origen.width : origen.height)
  const context = canvasContext(canvas)
  context.translate(canvas.width / 2, canvas.height / 2)
  context.rotate((giro * Math.PI) / 180)
  context.drawImage(origen, -origen.width / 2, -origen.height / 2)
  return canvas
}

export async function readImage(file: File): Promise<HTMLCanvasElement> {
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    throw new ReadingError('La imagen está dañada o en un formato que el navegador no abre. Probá con JPG o PNG.')
  }
  try {
    if (bitmap.width * bitmap.height > maxImagePixels) {
      throw new ReadingError('La imagen supera los 40 megapíxeles. Subí una copia de menor resolución.')
    }
    const scale = Math.min(1, maxOcrSide / Math.max(bitmap.width, bitmap.height))
    const canvas = createCanvas(bitmap.width * scale, bitmap.height * scale)
    const context = canvasContext(canvas)
    context.fillStyle = 'white'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    return canvas
  } finally {
    bitmap.close()
  }
}

/** Traduce los errores de PDF.js a mensajes que dicen qué hacer. */
export function pdfError(error: unknown): unknown {
  const name = error instanceof Error ? error.name : ''
  // Si el worker de PDF.js no carga (por ejemplo, el servidor lo entrega con un tipo que no es JavaScript), PDF.js
  // prueba un worker en el mismo hilo y también falla. El archivo no tiene la culpa: no hay que pedir otro.
  if (error instanceof Error && /fake worker/i.test(error.message)) {
    return new ReadingError('No se pudo preparar el lector de PDF. Recargá la página y volvé a intentar: el problema no es el archivo.')
  }
  if (name === 'PasswordException') return new ReadingError('El PDF está protegido con contraseña. Descargalo de nuevo desde Mi ANSES o guardá una copia sin contraseña.')
  if (name === 'InvalidPDFException' || name === 'FormatError') return new ReadingError('El PDF está dañado o incompleto. Descargalo de nuevo y volvé a intentar.')
  if (name === 'MissingPDFException') return new ReadingError('No se pudo abrir el archivo. Volvé a elegirlo.')
  return error
}

type Reconocida = { lines: DocumentLine[]; giro: Giro }

/** Abre el PDF con el lector propio de Iusia. Quien lo abre lo tiene que cerrar con `destroy`. */
export async function abrirPdf(file: File, signal: AbortSignal) {
  const pdfjs = await import('pdfjs-dist')
  const data = new Uint8Array(await file.arrayBuffer())
  signal.throwIfAborted()
  pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl
  return pdfjs.getDocument({ data, isEvalSupported: false, useWasm: false })
}

async function readPdf(
  file: File,
  onProgress: Progress,
  signal: AbortSignal,
  recognize: (canvas: HTMLCanvasElement, page: number) => Promise<Reconocida>,
): Promise<DocumentReading> {
  const loading = await abrirPdf(file, signal)
  const destroy = () => { void loading.destroy().catch(() => {}) }
  const reading: DocumentReading = { lines: [], paginas: [], problems: [] }
  try {
    const pdf = await abortable(loading.promise, signal, destroy)
    if (pdf.numPages > maxPages) {
      throw new ReadingError(`El PDF tiene ${pdf.numPages} páginas. Dividilo en archivos de hasta ${maxPages} páginas.`)
    }
    for (let number = 1; number <= pdf.numPages; number += 1) {
      signal.throwIfAborted()
      onProgress(`Leyendo la página ${number} de ${pdf.numPages}…`, { pagina: number, total: pdf.numPages })
      const pagina: PaginaLeida = { numero: number, giro: 0 }
      reading.paginas.push(pagina)
      try {
        const page = await abortable(pdf.getPage(number), signal, destroy)
        const viewport = page.getViewport({ scale: 1 })
        const { items } = await abortable(page.getTextContent(), signal, destroy)
        const fragments = items
          .filter((item): item is TextItem => 'str' in item && !!item.str.trim())
          .flatMap((item) => pdfFragment(item, viewport) ?? [])
        if (usableText(fragments)) {
          reading.lines.push(...composeLines(fragments, number, 'texto', false, { ancho: viewport.width, alto: viewport.height }))
        } else {
          const scale = Math.min(3, maxOcrSide / Math.max(viewport.width, viewport.height))
          const scaled = page.getViewport({ scale })
          const canvas = createCanvas(scaled.width, scaled.height)
          try {
            const render = page.render({ canvas, canvasContext: canvasContext(canvas), viewport: scaled })
            await abortable(render.promise, signal, () => render.cancel())
            const { lines, giro } = await recognize(canvas, number)
            reading.lines.push(...lines)
            pagina.giro = giro
          } finally {
            canvas.width = 0
          }
        }
        page.cleanup()
      } catch (error) {
        if (signal.aborted || error instanceof ReadingError) throw error
        reading.problems.push(`No se pudo leer la página ${number}: revisala a mano en el original.`)
      }
    }
  } catch (error) {
    throw pdfError(error)
  } finally {
    await loading.destroy().catch(() => {})
  }
  return reading
}

/** Tipo real del archivo por su firma, no por la extensión. */
export async function fileKind(file: File): Promise<'pdf' | 'image' | undefined> {
  const prefix = new Uint8Array(await file.slice(0, 1024).arrayBuffer())
  const signature = String.fromCharCode(...prefix.subarray(0, 12))
  if (signature.startsWith('\xFF\xD8') || signature.startsWith('\x89PNG\r\n\x1A\n') || (signature.startsWith('RIFF') && signature.slice(8, 12) === 'WEBP')) {
    return 'image'
  }
  return new TextDecoder().decode(prefix).includes('%PDF-') ? 'pdf' : undefined
}

export async function leerDocumento(file: File, onProgress: Progress, signal: AbortSignal): Promise<DocumentReading> {
  signal.throwIfAborted()
  if (!file.size) throw new ReadingError(`«${file.name}» está vacío.`)
  if (file.size > maxBytes) throw new ReadingError(`«${file.name}» pesa más de 25 MB.`)
  const kind = await fileKind(file)
  if (!kind) throw new ReadingError(`«${file.name}» no es un PDF ni una imagen JPG, PNG o WebP.`)
  signal.throwIfAborted()

  let ocr: Promise<OcrWorker> | undefined
  const problems: string[] = []
  const recognize = async (canvas: HTMLCanvasElement, page: number): Promise<Reconocida> => {
    onProgress(`Reconociendo el texto de la página ${page} (OCR)…`)
    ocr ??= startOcr(signal)
    const worker = await abortable(ocr, signal)
    const medidas = { ancho: canvas.width, alto: canvas.height }
    const { giro, lectura } = await leerDerecha(async (giro) => {
      if (giro) onProgress(`La página ${page} parece girada: probando otra posición…`)
      const derecha = giro ? girar(canvas, giro) : canvas
      const alto = derecha.height
      try {
        const { data } = await abortable(worker.recognize(derecha, undefined, { tsv: true, text: false }), signal)
        return ocrFragments(data.tsv ?? '', alto)
      } finally {
        if (giro) derecha.width = 0
      }
    })
    if (!lectura.fragments.length) problems.push(`La página ${page} no tiene texto reconocible: probá con una imagen más nítida.`)
    else if (lectura.confidence < 70) problems.push(`La página ${page} se leyó con poca nitidez: revisá sus importes con especial cuidado.`)
    if (giro) problems.push(`La página ${page} estaba girada: la enderezamos para leerla.`)
    const leidas = giro === 90 || giro === 270 ? { ancho: medidas.alto, alto: medidas.ancho } : medidas
    return { lines: composeLines(lectura.fragments, page, 'ocr', true, leidas), giro }
  }

  try {
    if (kind === 'pdf') {
      const reading = await readPdf(file, onProgress, signal, recognize)
      return { ...reading, problems: [...reading.problems, ...problems] }
    }
    const canvas = await readImage(file)
    try {
      signal.throwIfAborted()
      const { lines, giro } = await recognize(canvas, 1)
      return { lines, paginas: [{ numero: 1, giro }], problems }
    } finally {
      canvas.width = 0
    }
  } finally {
    // La inicialización también puede terminar después de cancelar la lectura.
    void ocr?.then((worker) => worker.terminate()).catch(() => {})
  }
}
