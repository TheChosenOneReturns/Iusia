import type { TextItem } from 'pdfjs-dist/types/src/display/api'
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import modelUrl from '@tesseract.js-data/spa/4.0.0_best_int/spa.traineddata.gz?url'
import ocrWorkerUrl from 'tesseract.js/dist/worker.min.js?url'
import ocrCoreUrl from 'tesseract.js-core/tesseract-core-lstm.wasm.js?url'
import type { Worker as OcrWorker } from 'tesseract.js'
import type { DocumentLine } from './documentHistory'

const maxBytes = 25 * 1024 * 1024
const maxPages = 40
const maxImagePixels = 40_000_000
const maxOcrSide = 2600

type Progress = (message: string) => void

interface Fragment {
  text: string
  x: number
  y: number
  width: number
  height: number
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

function composeLines(fragments: Fragment[], page: number, separatedWords = false): DocumentLine[] {
  const rows: Fragment[][] = []
  for (const fragment of fragments.sort((a, b) => b.y - a.y || a.x - b.x)) {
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
    return { page, text }
  }).filter(({ text }) => text.length > 0)
}

function pdfFragment(item: TextItem): Fragment {
  return {
    text: item.str,
    x: item.transform[4],
    y: item.transform[5],
    width: item.width,
    height: item.height || 10,
  }
}

function ocrFragments(tsv: string): Fragment[] {
  return tsv.split(/\r?\n/).flatMap((line) => {
    const [level, , , , , , left, top, width, height, , text] = line.split('\t')
    if (level !== '5' || !text?.trim()) return []
    return [{ text, x: +left, y: -(+top + +height), width: +width, height: +height }]
  })
}

async function startOcr(signal: AbortSignal): Promise<OcrWorker> {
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
    await worker.setParameters({
      tessedit_pageseg_mode: PSM.AUTO,
      preserve_interword_spaces: '1',
    })
    return worker
  } catch (error) {
    await worker.terminate()
    throw error
  }
}

function createCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.ceil(width))
  canvas.height = Math.max(1, Math.ceil(height))
  return canvas
}

function canvasContext(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const context = canvas.getContext('2d', { alpha: false })
  if (!context) throw new Error('El navegador no pudo preparar la imagen para leerla.')
  return context
}

async function readImage(file: File): Promise<HTMLCanvasElement> {
  const bitmap = await createImageBitmap(file)
  try {
    if (bitmap.width * bitmap.height > maxImagePixels) {
      throw new Error('La imagen supera los 40 megapíxeles. Subí una copia de menor resolución.')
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

async function readPdf(
  file: File,
  onProgress: Progress,
  signal: AbortSignal,
  recognize: (canvas: HTMLCanvasElement, page: number) => Promise<DocumentLine[]>,
): Promise<DocumentLine[]> {
  const pdfjs = await import('pdfjs-dist')
  const data = new Uint8Array(await file.arrayBuffer())
  signal.throwIfAborted()
  pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl
  const loading = pdfjs.getDocument({ data, isEvalSupported: false, useWasm: false })
  const destroy = () => { void loading.destroy().catch(() => {}) }
  const lines: DocumentLine[] = []
  try {
    const pdf = await abortable(loading.promise, signal, destroy)
    if (pdf.numPages > maxPages) {
      throw new Error(`El PDF tiene ${pdf.numPages} páginas. Dividilo en archivos de hasta ${maxPages} páginas.`)
    }
    for (let number = 1; number <= pdf.numPages; number += 1) {
      signal.throwIfAborted()
      onProgress(`Leyendo la página ${number} de ${pdf.numPages}…`)
      const page = await abortable(pdf.getPage(number), signal, destroy)
      const { items } = await abortable(page.getTextContent(), signal, destroy)
      const fragments = items.filter((item): item is TextItem => 'str' in item && !!item.str.trim()).map(pdfFragment)
      // Un encabezado digital por sí solo no alcanza para descartar un escaneo.
      if (fragments.reduce((count, { text }) => count + text.trim().length, 0) >= 100) {
        lines.push(...composeLines(fragments, number))
      } else {
        const base = page.getViewport({ scale: 1 })
        const scale = Math.min(3, maxOcrSide / Math.max(base.width, base.height))
        const viewport = page.getViewport({ scale })
        const canvas = createCanvas(viewport.width, viewport.height)
        try {
          const render = page.render({ canvas, canvasContext: canvasContext(canvas), viewport })
          await abortable(render.promise, signal, () => render.cancel())
          lines.push(...await recognize(canvas, number))
        } finally {
          canvas.width = 0
        }
      }
      page.cleanup()
    }
  } catch (error) {
    if (error instanceof Error && error.name === 'PasswordException') {
      throw new Error('El PDF está protegido. Subí una copia sin contraseña.')
    }
    throw error
  } finally {
    await loading.destroy().catch(() => {})
  }
  return lines
}

export async function readHistoryDocument(file: File, onProgress: Progress, signal: AbortSignal): Promise<DocumentLine[]> {
  if (!file.size || file.size > maxBytes) throw new Error('El archivo debe pesar entre 1 byte y 25 MB.')
  const prefix = new Uint8Array(await file.slice(0, 1024).arrayBuffer())
  const signature = String.fromCharCode(...prefix.subarray(0, 12))
  const isImage = signature.startsWith('\xFF\xD8') || signature.startsWith('\x89PNG\r\n\x1A\n')
    || (signature.startsWith('RIFF') && signature.slice(8, 12) === 'WEBP')
  const isPdf = !isImage && new TextDecoder().decode(prefix).includes('%PDF-')
  if (!isPdf && !isImage) throw new Error('Elegí un PDF o una imagen JPG, PNG o WebP.')
  signal.throwIfAborted()

  let ocr: Promise<OcrWorker> | undefined
  const recognize = async (canvas: HTMLCanvasElement, page: number) => {
    onProgress(`Reconociendo texto en la página ${page}…`)
    ocr ??= startOcr(signal)
    const worker = await abortable(ocr, signal)
    const { data } = await abortable(worker.recognize(canvas, undefined, { tsv: true, text: false }), signal)
    return composeLines(ocrFragments(data.tsv ?? ''), page, true)
  }

  try {
    if (isPdf) return await readPdf(file, onProgress, signal, recognize)
    const canvas = await readImage(file)
    try {
      signal.throwIfAborted()
      return await recognize(canvas, 1)
    } finally {
      canvas.width = 0
    }
  } finally {
    // La inicialización también puede terminar después de cancelar la lectura.
    void ocr?.then((worker) => worker.terminate()).catch(() => {})
  }
}
