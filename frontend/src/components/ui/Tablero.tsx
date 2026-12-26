import '../../styles/tablero.css'
import { ArrowLeft, ArrowRight, ArrowUpRight, LayoutGrid, Rows3, type LucideIcon } from 'lucide-react'
import { useContext, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { EnElExpediente } from '../../lib/enElExpediente'
import { gestosPermitidos } from '../../lib/movimiento'
import { buscarAncla, EVENTO_MOSTRAR, medirFichas, mostrar, prefiereTodoJunto, recordarTodoJunto, repartirFichas, volar } from '../../lib/tablero'

export interface Modulo {
  /** El ancla del módulo: los enlaces `#id` y la guía llegan por acá. */
  id: string
  nombre: string
  /** El nombre en la tira, cuando el entero no entra. */
  corto?: string
  /** Una línea que completa el dibujo; no lo repite. */
  resumen?: ReactNode
  icono: LucideIcon
  /** Lo que se ve sin abrirlo: un dibujo con los datos del resultado. */
  vista?: ReactNode
  /** Cuánto lugar pide la ficha: 2 para un gráfico. */
  peso?: 1 | 2
  tono?: 'positivo' | 'aviso' | 'falla' | 'judicial'
  sello?: ReactNode
  contenido: ReactNode
}

/** El buscador del navegador encuentra lo cerrado y lo abre (`hidden="until-found"`). Donde no existe, solo se oculta. */
const SE_ENCUENTRA = typeof document !== 'undefined' && 'onbeforematch' in document.documentElement

function Panel({ modulo, abierto, escena, children }: { modulo: Modulo; abierto: boolean; escena: boolean; children?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (!SE_ENCUENTRA) return
    if (abierto) ref.current?.removeAttribute('hidden')
    else ref.current?.setAttribute('hidden', 'until-found')
  }, [abierto])
  return (
    <div ref={ref} data-panel={modulo.id} data-anchor={modulo.id} data-tono={modulo.tono} data-escena={(escena && abierto) || undefined} data-cerrado={!abierto || undefined} inert={!abierto} className="tablero-panel">
      {modulo.contenido}
      {children}
    </div>
  )
}

/**
 * Un resultado por partes (DESIGN.md §21.1bu). Cada módulo es una ficha con su dibujo. Al tocarla crece y ocupa el lugar, y las
 * demás pasan a una tira para saltar de una a otra. En papel y en el expediente van todos enteros.
 */
export function Tablero({ titulo = 'El detalle, por partes', modulos, inicial, embedded: aparte = false }: {
  titulo?: string
  modulos: readonly (Modulo | false | undefined | null)[]
  /** El que se abre solo: lo que hay que mirar antes que nada. */
  inicial?: string
  embedded?: boolean
}) {
  const lista = modulos.filter((modulo): modulo is Modulo => Boolean(modulo))
  const enElExpediente = useContext(EnElExpediente)
  // Un módulo solo no se elige: va directamente entero. Sin ninguno no hay tablero que seguir.
  const embedded = aparte || enElExpediente || lista.length < 2
  const id = useId()
  const raiz = useRef<HTMLElement>(null)
  const [elegido, setElegido] = useState(inicial)
  const [todos, setTodos] = useState(prefiereTodoJunto)
  const [aLaVista, setALaVista] = useState<string>()
  const actual = lista.findIndex((modulo) => modulo.id === elegido)
  const fase = todos ? 'todo' : actual >= 0 ? 'escena' : 'fichas'

  // El que hay que mirar primero puede cambiar con el resultado: solo entonces se vuelve a abrir solo.
  const [anterior, setAnterior] = useState(inicial)
  if (anterior !== inicial) {
    setAnterior(inicial)
    if (inicial) setElegido(inicial)
  }

  /** Cambia lo que se ve y lo anima desde donde estaba cada ficha. */
  function pasarA(nuevo: string | undefined, junto = false) {
    const tablero = raiz.current
    const antes = tablero && !junto && !todos && gestosPermitidos() && typeof tablero.animate === 'function' ? medirFichas(tablero, elegido) : undefined
    const sentido = lista.findIndex((modulo) => modulo.id === nuevo) < actual ? -1 : 1
    flushSync(() => {
      setElegido(nuevo)
      setTodos(junto)
    })
    if (!tablero) return
    // Con la tira pegada arriba, el módulo nuevo empieza donde empieza el tablero.
    if (tablero.getBoundingClientRect().top < 0) tablero.scrollIntoView?.({ block: 'start' })
    if (antes) volar(tablero, antes, nuevo, sentido)
  }

  function elegir(modulo: Modulo) {
    if (todos) return mostrar(modulo.id)
    pasarA(modulo.id === elegido ? undefined : modulo.id)
  }

  // Un enlace `#id` o un «mostrar» pueden apuntar a algo que está adentro de un módulo cerrado.
  const abrir = useRef(pasarA)
  useEffect(() => { abrir.current = pasarA })
  useEffect(() => {
    const tablero = raiz.current
    if (!tablero || embedded) return
    const alMostrar = (event: Event) => {
      const panel = (event.target as Element).closest<HTMLElement>('[data-panel]')
      if (panel?.parentElement?.parentElement === tablero && panel.hasAttribute('data-cerrado')) abrir.current(panel.dataset.panel)
    }
    const alTocar = (event: MouseEvent) => {
      const enlace = event.target instanceof Element && !event.defaultPrevented && event.target.closest('a[href^="#"]')
      const destino = enlace && buscarAncla(decodeURIComponent(enlace.getAttribute('href')!.slice(1)))
      if (!destino || !tablero.contains(destino)) return
      event.preventDefault()
      mostrar(enlace.getAttribute('href')!.slice(1))
    }
    tablero.addEventListener(EVENTO_MOSTRAR, alMostrar)
    tablero.addEventListener('beforematch', alMostrar)
    document.addEventListener('click', alTocar)
    return () => {
      tablero.removeEventListener(EVENTO_MOSTRAR, alMostrar)
      tablero.removeEventListener('beforematch', alMostrar)
      document.removeEventListener('click', alTocar)
    }
  }, [embedded])

  // Con todo junto, la tira marca lo que se está leyendo.
  const ids = lista.map((modulo) => modulo.id).join('|')
  useEffect(() => {
    if (fase !== 'todo' || embedded || typeof IntersectionObserver === 'undefined') return
    const paneles = [...raiz.current!.querySelectorAll<HTMLElement>(':scope > .tablero-escena > [data-panel]')]
    const visibles = new Set<Element>()
    const vigia = new IntersectionObserver((entradas) => {
      for (const { target, isIntersecting } of entradas) visibles[isIntersecting ? 'add' : 'delete'](target)
      const primero = paneles.find((panel) => visibles.has(panel))
      if (primero) setALaVista(primero.dataset.panel)
    }, { rootMargin: '-15% 0px -55% 0px' })
    paneles.forEach((panel) => vigia.observe(panel))
    return () => vigia.disconnect()
  }, [fase, ids, embedded])

  // La pestaña elegida queda a la vista en una tira que se desplaza, sin mover la página.
  const marcado = fase === 'todo' ? aLaVista : elegido
  useEffect(() => {
    if (fase === 'fichas' || !marcado) return
    const ficha = raiz.current?.querySelector<HTMLElement>(`:scope > .tablero-barra [data-ficha="${CSS.escape(marcado)}"]`)
    const tira = ficha?.parentElement
    if (tira && tira.scrollWidth > tira.clientWidth) tira.scrollTo?.({ left: ficha.offsetLeft - (tira.clientWidth - ficha.offsetWidth) / 2, behavior: gestosPermitidos() ? 'smooth' : 'auto' })
  }, [fase, marcado])

  if (lista.length === 0) return null
  if (embedded) {
    return <section className="tablero" data-fase="todo"><div className="tablero-escena">{lista.map((modulo) => <Panel key={modulo.id} modulo={modulo} abierto escena={false} />)}</div></section>
  }

  const pesos = lista.map(({ peso = 1 }) => peso)
  const [ancha, media, angosta] = [repartirFichas(pesos.map((peso) => peso * 3), 12), repartirFichas(pesos.map((peso) => (peso === 2 ? 4 : 3)), 6), repartirFichas(pesos, 2)]
  const siguiente = lista[actual + 1]
  const previo = lista[actual - 1]

  function conFlechas(event: KeyboardEvent<HTMLUListElement>) {
    const paso = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key]
    const botones = [...event.currentTarget.querySelectorAll('button')]
    const lugar = botones.indexOf(event.target as HTMLButtonElement)
    if (paso && lugar >= 0) {
      event.preventDefault()
      botones[(lugar + paso + botones.length) % botones.length].focus()
    } else if (event.key === 'Escape' && fase === 'escena') pasarA(undefined)
  }

  return (
    <section ref={raiz} className="tablero" data-fase={fase} aria-labelledby={id}>
      <nav className="tablero-barra no-print" aria-label="Secciones del informe">
        <h2 id={id} className="tablero-titulo surface-heading">{titulo}</h2>
        {fase === 'escena' && (
          <button type="button" className="boton-chico tablero-volver" onClick={() => {
            const volverA = elegido!
            pasarA(undefined)
            raiz.current?.querySelector<HTMLElement>(`[data-ficha="${CSS.escape(volverA)}"] > button`)?.focus({ preventScroll: true })
          }}>
            <LayoutGrid aria-hidden="true" size={16} /> <span>Fichas</span>
          </button>
        )}
        <ul role="list" className="tablero-fichas" onKeyDown={conFlechas}>
          {lista.map((modulo, i) => {
            const { id: clave, nombre, corto = nombre, resumen, icono: Icono, vista, tono, sello } = modulo
            const abierta = fase === 'escena' && clave === elegido
            return (
              <li key={clave} className="ficha" data-ficha={clave} data-tono={tono} data-asoma={fase === 'fichas' ? '' : undefined}
                style={{ '--ancha': ancha[i], '--media': media[i], '--angosta': angosta[i] } as CSSProperties}>
                <button type="button" aria-expanded={fase === 'todo' ? undefined : abierta} aria-current={fase === 'todo' && clave === marcado ? 'location' : undefined} onClick={() => elegir(modulo)}>
                  {fase === 'fichas' ? (
                    <>
                      <span className="ficha-arriba">
                        <span className="surface-icon ficha-icono"><Icono aria-hidden="true" size={18} strokeWidth={1.75} /></span>
                        {sello}
                        <ArrowUpRight aria-hidden="true" size={18} strokeWidth={1.75} className="ficha-flecha" />
                      </span>
                      {vista && <span className="ficha-vista">{vista}</span>}
                      <span className="ficha-pie">
                        <span className="ficha-nombre">{nombre}</span>
                        {resumen && <span className="ficha-resumen">{resumen}</span>}
                      </span>
                    </>
                  ) : <><Icono aria-hidden="true" size={15} strokeWidth={1.9} /> {corto}</>}
                </button>
              </li>
            )
          })}
        </ul>
        {lista.length > 1 && (
          <button type="button" className="boton-chico tablero-todo" title={todos ? 'Volver a las fichas' : 'Ver todo junto'}
            onClick={() => { recordarTodoJunto(!todos); pasarA(undefined, !todos) }}>
            {todos ? <LayoutGrid aria-hidden="true" size={15} /> : <Rows3 aria-hidden="true" size={15} />}
            <span>{todos ? 'Volver a las fichas' : 'Ver todo junto'}</span>
          </button>
        )}
      </nav>
      <div className="tablero-escena">
        {lista.map((modulo) => (
          <Panel key={modulo.id} modulo={modulo} abierto={fase === 'todo' || modulo.id === elegido} escena={fase === 'escena'}>
            {fase === 'escena' && modulo.id === elegido && lista.length > 1 && (
              <div className="tablero-sigue no-print">
                {previo && <button type="button" className="boton-texto" onClick={() => pasarA(previo.id)}><ArrowLeft aria-hidden="true" size={15} /> {previo.corto ?? previo.nombre}</button>}
                {siguiente && <button type="button" className="boton-texto" onClick={() => pasarA(siguiente.id)}>{siguiente.corto ?? siguiente.nombre} <ArrowRight aria-hidden="true" size={15} /></button>}
              </div>
            )}
          </Panel>
        ))}
      </div>
    </section>
  )
}
