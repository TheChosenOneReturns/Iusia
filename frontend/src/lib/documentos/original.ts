import type { PDFDocumentProxy } from 'pdfjs-dist'
import { abrirPdf, createCanvas, fileKind, girar, readImage } from './leerDocumento'
import type { PaginaDelDocumento } from './tipos'

/**
 * El original, para verlo al lado de lo leído (E2-01). Dibuja cada página en el momento, desde el archivo que la
 * persona eligió: no hay copias guardadas ni pedidos a la red. Al terminar la revisión se cierra y no queda nada.
 */
export class Original {
  private readonly pdfs = new Map<File, Promise<PDFDocumentProxy>>()
  private readonly cierre = new AbortController()

  private pdf(archivo: File) {
    const abierto = this.pdfs.get(archivo)
      ?? abrirPdf(archivo, this.cierre.signal).then((carga) => {
        this.cierre.signal.addEventListener('abort', () => { void carga.destroy().catch(() => {}) }, { once: true })
        return carga.promise
      })
    this.pdfs.set(archivo, abierto)
    return abierto
  }

  /** La página derecha, del ancho pedido en píxeles. */
  async dibujar({ archivo, numero, giro }: PaginaDelDocumento, ancho: number, signal: AbortSignal): Promise<HTMLCanvasElement> {
    const corte = AbortSignal.any([signal, this.cierre.signal])
    if (await fileKind(archivo) === 'pdf') {
      const page = await (await this.pdf(archivo)).getPage(numero)
      corte.throwIfAborted()
      const rotation = (page.rotate + giro) % 360
      const viewport = page.getViewport({ scale: ancho / page.getViewport({ scale: 1, rotation }).width, rotation })
      const canvas = createCanvas(viewport.width, viewport.height)
      const dibujo = page.render({ canvas, viewport })
      const cancelar = () => dibujo.cancel()
      corte.addEventListener('abort', cancelar, { once: true })
      try {
        await dibujo.promise
      } finally {
        corte.removeEventListener('abort', cancelar)
      }
      corte.throwIfAborted()
      return canvas
    }
    const foto = await readImage(archivo)
    corte.throwIfAborted()
    const derecha = giro ? girar(foto, giro) : foto
    const canvas = createCanvas(ancho, (ancho * derecha.height) / derecha.width)
    const context = canvas.getContext('2d')
    if (context) context.imageSmoothingQuality = 'high'
    context?.drawImage(derecha, 0, 0, canvas.width, canvas.height)
    return canvas
  }

  cerrar() {
    this.cierre.abort()
    this.pdfs.clear()
  }
}
