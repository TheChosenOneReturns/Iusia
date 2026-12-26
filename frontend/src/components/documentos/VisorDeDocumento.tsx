import '../../styles/documentos.css'
import { ArrowLeft, ChevronLeft, ChevronRight, ZoomIn, ZoomOut } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { Original } from '../../lib/documentos/original'
import type { Caja, PaginaDelDocumento } from '../../lib/documentos/tipos'

const AMPLIACIONES = [1, 1.5, 2, 3]
/** Más ancho que esto no se lee mejor y gasta memoria: una hoja A4 a 250 puntos por pulgada. */
const ANCHO_MAXIMO = 2100

export interface LugarEnElDocumento {
  /** Qué dato se está mirando, por ejemplo «06/2026 de Empresa Ficticia». */
  titulo: string
  /** Los renglones de los que sale, cada uno con su página. */
  renglones: { page: number; text: string; caja?: Caja }[]
}

/**
 * La página original con el renglón resaltado (E2-01), para comparar lo leído con lo que dice el documento. Debajo
 * va el texto leído: quien no ve la imagen también puede revisarlo.
 */
export function VisorDeDocumento({ paginas, pagina, lugar, enfocar = true, onPagina, onCerrar }: {
  paginas: readonly PaginaDelDocumento[]
  /** Página que se muestra, desde 1. */
  pagina: number
  lugar?: LugarEnElDocumento
  /** Al abrirse lleva el foco al título. `false` si se abre junto con el resto de la pantalla. */
  enfocar?: boolean
  onPagina: (pagina: number) => void
  onCerrar: () => void
}) {
  const [ampliacion, setAmpliacion] = useState(0)
  const [estado, setEstado] = useState<'dibujando' | 'lista' | 'error'>('dibujando')
  const [ancho, setAncho] = useState(0)
  const original = useRef<Original | null>(null)
  const marco = useRef<HTMLDivElement>(null)
  const lienzo = useRef<HTMLCanvasElement>(null)
  const primera = useRef<HTMLSpanElement>(null)
  const titulo = useRef<HTMLHeadingElement>(null)
  const id = useId()
  const actual = paginas[pagina - 1]
  const zoom = AMPLIACIONES[ampliacion]
  const marcas = lugar?.renglones.filter(({ page }) => page === pagina) ?? []
  const otras = [...new Set(lugar?.renglones.map(({ page }) => page))].filter((page) => page !== pagina)

  useEffect(() => {
    original.current = new Original()
    return () => original.current?.cerrar()
  }, [])
  const enfocarAlAbrir = useRef(enfocar)
  useEffect(() => {
    if (enfocarAlAbrir.current) titulo.current?.focus({ preventScroll: true })
  }, [])

  useEffect(() => {
    const elemento = marco.current
    if (!elemento) return
    const medir = () => setAncho(elemento.clientWidth)
    medir()
    if (typeof ResizeObserver === 'undefined') return
    const observador = new ResizeObserver(medir)
    observador.observe(elemento)
    return () => observador.disconnect()
  }, [])

  useEffect(() => {
    if (!actual || !ancho || !original.current) return
    const control = new AbortController()
    setEstado('dibujando')
    const pixeles = Math.min(ANCHO_MAXIMO, Math.round(ancho * zoom * Math.min(2, window.devicePixelRatio || 1)))
    original.current.dibujar(actual, pixeles, control.signal).then((dibujada) => {
      const destino = lienzo.current
      if (control.signal.aborted || !destino) return
      destino.width = dibujada.width
      destino.height = dibujada.height
      destino.getContext('2d')?.drawImage(dibujada, 0, 0)
      dibujada.width = 0
      setEstado('lista')
    }).catch(() => {
      if (!control.signal.aborted) setEstado('error')
    })
    return () => control.abort()
  }, [actual, ancho, zoom])

  // Al elegir otro dato o ampliar, el renglón queda a la vista dentro del marco, sin mover el resto de la pantalla.
  useEffect(() => {
    const elemento = marco.current
    const marca = primera.current
    if (estado !== 'lista' || !elemento || !marca) return
    elemento.scrollTop = marca.offsetTop - elemento.clientHeight / 2 + marca.offsetHeight / 2
    elemento.scrollLeft = marca.offsetLeft - 16
  }, [estado, lugar, pagina, zoom])

  if (!actual) return null
  return (
    <section className="visor-documento" aria-labelledby={id}>
      <div className="visor-barra">
        <button type="button" className="boton-chico visor-volver" onClick={onCerrar}>
          <ArrowLeft aria-hidden="true" size={15} /> Volver a los datos
        </button>
        <h5 id={id} ref={titulo} tabIndex={-1} className="visor-titulo">{lugar ? lugar.titulo : 'Documento original'}</h5>
        <div className="visor-controles">
          <button type="button" className="boton-chico is-icono" aria-label="Página anterior" disabled={pagina <= 1} onClick={() => onPagina(pagina - 1)}>
            <ChevronLeft aria-hidden="true" size={16} />
          </button>
          <span role="status" className="tabular-amount text-xs font-medium">Página {pagina} de {paginas.length}</span>
          <button type="button" className="boton-chico is-icono" aria-label="Página siguiente" disabled={pagina >= paginas.length} onClick={() => onPagina(pagina + 1)}>
            <ChevronRight aria-hidden="true" size={16} />
          </button>
          <button type="button" className="boton-chico is-icono" aria-label="Achicar la página" disabled={ampliacion === 0} onClick={() => setAmpliacion(ampliacion - 1)}>
            <ZoomOut aria-hidden="true" size={16} />
          </button>
          <button type="button" className="boton-chico is-icono" aria-label="Agrandar la página" disabled={ampliacion === AMPLIACIONES.length - 1} onClick={() => setAmpliacion(ampliacion + 1)}>
            <ZoomIn aria-hidden="true" size={16} />
          </button>
        </div>
      </div>
      <div ref={marco} className="visor-marco" tabIndex={0} role="region" aria-label="Página del documento">
        <div className="visor-hoja" data-estado={estado} style={{ inlineSize: `${zoom * 100}%` }}>
          <canvas ref={lienzo} role="img" aria-label={`Página ${pagina} del documento${marcas.length ? ', con el renglón leído resaltado' : ''}`} />
          {estado === 'lista' && marcas.map(({ caja }, i) => caja && (
            <span key={i} ref={i === 0 ? primera : undefined} aria-hidden="true" className="visor-marca" style={{
              insetInlineStart: `${caja.izquierda * 100}%`, insetBlockStart: `${caja.arriba * 100}%`,
              inlineSize: `${caja.ancho * 100}%`, blockSize: `${caja.alto * 100}%`,
            }} />
          ))}
        </div>
        {estado === 'dibujando' && <p className="visor-aviso m-0">Abriendo la página…</p>}
        {estado === 'error' && <p role="alert" className="visor-aviso m-0">No pudimos mostrar esta página. Los datos leídos siguen acá: comparalos con tu archivo.</p>}
      </div>
      {lugar && (
        <div className="visor-leido">
          {marcas.length > 0 ? (
            <>
              <p className="m-0 font-semibold">{marcas.length === 1 ? 'Renglón leído' : `${marcas.length} renglones leídos en esta página`}</p>
              <ul className="m-0 grid gap-0.5 p-0">
                {marcas.slice(0, 4).map(({ text }, i) => <li key={i} className="visor-renglon">{text}</li>)}
              </ul>
              {marcas.length > 4 && <p className="m-0">Y {marcas.length - 4} más, resaltados arriba.</p>}
            </>
          ) : <p className="m-0">El dato no está en esta página.</p>}
          {otras.length > 0 && (
            <p className="m-0 flex flex-wrap items-center gap-x-2">
              {marcas.length > 0 ? 'También sale de' : 'Sale de'}
              {otras.slice(0, 6).map((page) => (
                <button key={page} type="button" className="text-link font-semibold underline" onClick={() => onPagina(page)}>página {page}</button>
              ))}
            </p>
          )}
        </div>
      )}
    </section>
  )
}
