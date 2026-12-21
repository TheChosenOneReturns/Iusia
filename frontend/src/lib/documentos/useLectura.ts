import { useEffect, useRef, useState } from 'react'
import type { DocumentLine, PaginaDelDocumento } from './tipos'

/** Todo lo que se leyó, con las páginas numeradas de corrido aunque vengan de varios archivos. */
export interface Lectura {
  lineas: DocumentLine[]
  paginas: PaginaDelDocumento[]
  problemas: string[]
}

export const ARCHIVOS_ACEPTADOS = '.pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp'
const LIMITE_ARCHIVOS = 12
const LIMITE_BYTES = 25 * 1024 * 1024

const numeroDePagina = (file: File) => Number(file.name.match(/(\d+)\D*\.[^.]+$/)?.[1])

/**
 * Leer un documento en el navegador (E2-01): avance, cancelación, reintento con el mismo archivo y mensajes para la
 * persona. Lo usan la Historia Laboral y el recibo; cada uno interpreta los renglones en `alLeer`.
 */
export function useLectura(alLeer: (lectura: Lectura) => void | Promise<void>, alLeerLote?: (lecturas: Lectura[]) => void | Promise<void>) {
  const [leyendo, setLeyendo] = useState(false)
  const [mensaje, setMensaje] = useState('')
  const [avance, setAvance] = useState<{ pagina: number; total: number }>()
  const [error, setError] = useState('')
  const control = useRef<AbortController | null>(null)
  /** Lo último que se eligió, para volver a intentar sin buscar el archivo otra vez. */
  const ultimos = useRef<File[]>([])
  const eraLote = useRef(false)

  useEffect(() => () => control.current?.abort(), [])

  async function leer(files: File[], lote = false) {
    if (files.length === 0 || control.current) return
    ultimos.current = []
    setError('')
    setMensaje('')
    if (files.length > LIMITE_ARCHIVOS || files.reduce((total, file) => total + file.size, 0) > LIMITE_BYTES) {
      setError(`Elegí hasta ${LIMITE_ARCHIVOS} archivos, con un máximo de 25 MB en total.`)
      return
    }
    // El selector del navegador no conserva el orden en todos los equipos: «página 2.jpg» va después de «página 1.jpg».
    if (!lote && files.every((file) => Number.isFinite(numeroDePagina(file)))) files.sort((a, b) => numeroDePagina(a) - numeroDePagina(b))

    const controller = new AbortController()
    control.current = controller
    ultimos.current = files
    eraLote.current = lote
    setLeyendo(true)
    setAvance(undefined)
    setMensaje('Preparando la lectura…')
    try {
      const { leerDocumento, ReadingError } = await import('./leerDocumento')
      const lectura: Lectura = { lineas: [], paginas: [], problemas: [] }
      const documentos: Lectura[] = []
      for (const [index, file] of files.entries()) {
        controller.signal.throwIfAborted()
        const prefijo = files.length > 1 ? `Archivo ${index + 1} de ${files.length}. ` : ''
        try {
          const leido = await leerDocumento(file, (estado, pagina) => {
            setMensaje(prefijo + estado)
            if (pagina) setAvance(pagina)
          }, controller.signal)
          if (lote) {
            documentos.push({ lineas: leido.lines, paginas: leido.paginas.map((pagina) => ({ ...pagina, archivo: file })), problemas: leido.problems })
            continue
          }
          const desplazamiento = lectura.paginas.length
          lectura.lineas.push(...leido.lines.map((line) => ({ ...line, page: line.page + desplazamiento })))
          lectura.paginas.push(...leido.paginas.map((pagina) => ({ ...pagina, archivo: file })))
          lectura.problemas.push(...leido.problems.map((problema) => (files.length > 1 ? `«${file.name}»: ` : '') + problema))
        } catch (causa) {
          if (lote && !controller.signal.aborted) {
            documentos.push({ lineas: [], paginas: [], problemas: [
              causa instanceof ReadingError ? causa.message : 'No se pudo leer este archivo. Podés cargarlo a mano u omitirlo.',
            ] })
            continue
          }
          // Con varios archivos, uno que falla no tira los demás.
          if (controller.signal.aborted || files.length === 1 || !(causa instanceof ReadingError)) throw causa
          lectura.problemas.push(causa.message)
        }
      }
      controller.signal.throwIfAborted()
      if (lote && alLeerLote) {
        await alLeerLote(documentos)
      } else if (!lectura.lineas.length) {
        throw new ReadingError(lectura.problemas[0] ?? 'No encontramos texto en el archivo. Si es una foto, probá con más luz y la página completa.')
      } else await alLeer(lectura)
      controller.signal.throwIfAborted()
      setMensaje('Lectura terminada.')
    } catch (causa) {
      if (controller.signal.aborted) {
        setMensaje('Lectura cancelada.')
      } else {
        setMensaje('')
        // Solo se muestran los mensajes escritos para la persona; un error interno no dice nada útil.
        setError(causa instanceof Error && causa.name === 'ReadingError'
          ? causa.message
          : 'No pudimos leer este archivo. Probá de nuevo, con otro archivo, o cargá los datos a mano.')
      }
    } finally {
      control.current = null
      setLeyendo(false)
      setAvance(undefined)
    }
  }

  return {
    leyendo, mensaje, avance, error, setMensaje,
    leer: (files: File[]) => void leer(files),
    leerLote: (files: File[]) => void leer(files, true),
    cancelar: () => control.current?.abort(),
    /** `undefined` si no hay qué reintentar (por ejemplo, se eligieron demasiados archivos). */
    reintentar: ultimos.current.length > 0 ? () => void leer([...ultimos.current], eraLote.current) : undefined,
    /** Al terminar la revisión: suelta los archivos y limpia el error. */
    olvidar: () => {
      ultimos.current = []
      setError('')
    },
  }
}
