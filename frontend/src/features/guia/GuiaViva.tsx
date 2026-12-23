import { ArrowLeft, ArrowRight, X } from 'lucide-react'
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { allNavItems } from '../../components/layout/navigation'
import { useCaseField, useCaseStore } from '../../lib/caso/caseStore'
import { cerrarGuia, irAlPaso, useGuia } from '../../lib/guia'
import { useAdornos } from '../../lib/movimiento'
import { navigateWithTransition } from '../../lib/viewTransition'
import { useEmpezarCaso } from '../casos/caseActions'
import type { CaseRequest } from '../caso/caseDraft'
import type { InitialCalculation } from '../haber-inicial/initialCalculation'
import { useCasoDeEjemplo } from './ejemplo'
import { PRIMER_CASO, recorridoDe, type Paso } from './recorridos'
import './guia.css'

/** Aire entre lo iluminado y su marco, y entre el marco y la tarjeta. */
const AIRE = 8
const SEPARACION = 16
const MARGEN = 16
/** Con menos ancho, la tarjeta va al pie y lo iluminado queda arriba. */
const ANGOSTO = 768
/** La barra de arriba flota sobre la página: lo que se ilumina no puede quedar debajo. */
const DEBAJO_DE_LA_BARRA = 84
const ESPERA_NORMAL_MS = 4000
/** Un cálculo puede tardar: recién después de este tiempo se dice que no llegó. */
const ESPERA_CALCULO_MS = 20000

const visible = (el: Element) => typeof el.checkVisibility !== 'function' || el.checkVisibility({ visibilityProperty: true })
const buscar = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)].find(visible)

/** Deja el objetivo a la vista, sin mover la página si ya se ve entero. */
function llevarALaVista(el: HTMLElement, suave: boolean) {
  const { top, bottom, height } = el.getBoundingClientRect()
  const angosto = window.innerWidth < ANGOSTO
  const limite = angosto ? window.innerHeight * 0.52 : window.innerHeight - MARGEN
  if (top >= DEBAJO_DE_LA_BARRA && bottom <= limite) return
  // Lo que flota (la barra de arriba, la del caso) no se mueve con la página.
  for (let nodo: HTMLElement | null = el; nodo && nodo !== document.body; nodo = nodo.parentElement) {
    if (getComputedStyle(nodo).position === 'fixed') return
  }
  const lugar = limite - DEBAJO_DE_LA_BARRA
  const arriba = angosto || height > lugar ? DEBAJO_DE_LA_BARRA + AIRE : DEBAJO_DE_LA_BARRA + (lugar - height) / 2
  window.scrollTo({ top: window.scrollY + top - arriba, behavior: suave ? 'smooth' : 'instant' })
}

interface Caja { left: number; top: number; right: number; bottom: number }

/** El primer costado donde la tarjeta entra sin tapar lo iluminado. Si no hay, abajo a la izquierda, sobre lo iluminado. */
function lugarDeLaTarjeta(caja: Caja, ancho: number, alto: number) {
  const { innerWidth: w, innerHeight: h } = window
  const dentro = (v: number, max: number) => Math.max(MARGEN, Math.min(v, max - MARGEN))
  const y = dentro(caja.top, h - alto)
  const x = dentro(caja.left, w - ancho)
  if (caja.right + SEPARACION + ancho + MARGEN <= w) return { x: caja.right + SEPARACION, y }
  if (caja.left - SEPARACION - ancho >= MARGEN) return { x: caja.left - SEPARACION - ancho, y }
  if (caja.bottom + SEPARACION + alto + MARGEN <= h) return { x, y: caja.bottom + SEPARACION }
  if (caja.top - SEPARACION - alto >= MARGEN) return { x, y: dentro(caja.top - SEPARACION - alto, h - alto) }
  return { x: dentro(caja.right - ancho - SEPARACION, w - ancho), y: dentro(h - alto - MARGEN, h - alto) }
}

type Busqueda = 'buscando' | 'encontrado' | 'ausente'

function Recorrer({ clave, indice }: { clave: string; indice: number }) {
  const recorrido = recorridoDe(clave)!
  const store = useCaseStore()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const suave = useAdornos()
  const cargarEjemplo = useCasoDeEjemplo()
  const empezarCaso = useEmpezarCaso()
  const [solicitud] = useCaseField<CaseRequest | undefined>('carga.solicitud', undefined)
  const [calculo] = useCaseField<InitialCalculation | undefined>('haber.calculo', undefined)
  const [listo, setListo] = useState(!recorrido.ejemplo)
  const [busqueda, setBusqueda] = useState<Busqueda>('buscando')
  const [ausentes, setAusentes] = useState<ReadonlySet<Paso>>(new Set())
  const capa = useRef<HTMLDivElement>(null)
  const tarjeta = useRef<HTMLDivElement>(null)
  const titulo = useRef<HTMLHeadingElement>(null)
  /** Quién abrió la guía: al cerrarla, el foco vuelve ahí. */
  const [origen] = useState(() => document.activeElement instanceof HTMLElement ? document.activeElement : null)
  /** El último paso al que ya se llegó: si después cambia la pantalla, la persona se fue por su cuenta. */
  const llegado = useRef(-1)
  const [fuera, setFuera] = useState(false)
  const idTitulo = useId()
  const idTexto = useId()

  const faltaCaso = Boolean(recorrido.conCaso) && !solicitud && !calculo?.request
  const pasos = useMemo(() => recorrido.pasos.filter((paso) => !ausentes.has(paso)), [recorrido, ausentes])
  const enFinal = !faltaCaso && indice >= pasos.length
  const paso = useMemo<Paso>(() => faltaCaso
    ? { ruta: clave, titulo: 'Primero hace falta un caso', texto: 'Esta herramienta usa lo que ya cargaste. Para verla funcionando podés usar un caso de ejemplo, que no se guarda.' }
    : enFinal
      ? { titulo: 'Listo: ya hiciste el recorrido completo', texto: 'Lo que viste sirve para cualquier jubilación. Ahora probalo con un caso tuyo.' }
      : pasos[indice], [faltaCaso, enFinal, pasos, indice, clave])

  const cerrar = useCallback(() => {
    cerrarGuia()
    const destino = origen?.isConnected ? origen : document.getElementById('main-heading')
    requestAnimationFrame(() => destino?.focus({ preventScroll: true }))
  }, [origen])

  const siguiente = () => {
    // La pantalla de una sola herramienta termina en su último paso; el primer caso tiene un cierre con salidas.
    if (indice + 1 >= pasos.length && clave !== PRIMER_CASO) return cerrar()
    irAlPaso(indice + 1)
  }

  function avanzar() {
    const boton = paso.tocar && paso.objetivo ? buscar(paso.objetivo) : undefined
    // Al tocarlo, el oyente de abajo pasa al siguiente.
    if (boton) boton.click()
    else siguiente()
  }

  // El caso ficticio se carga una vez, al empezar. Si la persona prefiere volver al suyo, la guía se cierra.
  const pedido = useRef(false)
  useEffect(() => {
    if (listo || pedido.current) return
    pedido.current = true
    void cargarEjemplo().then((cargado) => cargado ? setListo(true) : cerrarGuia())
  }, [listo, cargarEjemplo])

  // Llega a la pantalla del paso. Si la persona se va sola después de haber llegado, la guía queda en pausa.
  useEffect(() => {
    if (!listo) return
    const aca = !paso.ruta || paso.ruta === pathname
    if (aca) {
      llegado.current = indice
      setFuera(false)
      if (paso.campos) store?.load(paso.campos)
    } else if (llegado.current === indice) {
      setFuera(true)
    } else if (!paso.espera) {
      navigateWithTransition((to) => void navigate(to), pathname, paso.ruta!)
    }
  }, [listo, indice, paso, pathname, navigate, store])

  useEffect(() => { setBusqueda('buscando') }, [indice, clave, faltaCaso])

  // Sigue al objetivo mientras la página se mueve, se pliega o cambia de tamaño. Escribe el estilo directo: no hay un
  // render por cuadro.
  useEffect(() => {
    if (!listo || fuera) return
    let cuadro = 0
    let objetivo: HTMLElement | undefined
    let ultima = ''
    const desde = performance.now()
    const limite = paso.espera ? ESPERA_CALCULO_MS : paso.opcional ? 900 : ESPERA_NORMAL_MS
    const seguir = () => {
      cuadro = requestAnimationFrame(seguir)
      const caja = capa.current
      const card = tarjeta.current
      if (!caja || !card) return
      const aca = !paso.ruta || paso.ruta === window.location.pathname || paso.ruta === pathname
      if (paso.objetivo && aca && !objetivo?.isConnected) {
        objetivo = buscar(paso.objetivo)
        if (objetivo) {
          setBusqueda('encontrado')
          // El marco viaja de un paso al otro; después sigue al objetivo sin demora.
          caja.toggleAttribute('data-muda', true)
          window.setTimeout(() => caja.removeAttribute('data-muda'), 380)
          llevarALaVista(objetivo, suave)
        } else if (performance.now() - desde > limite) {
          if (paso.opcional) setAusentes((antes) => new Set([...antes, paso]))
          else setBusqueda('ausente')
        }
      }
      const r = objetivo?.isConnected ? objetivo.getBoundingClientRect() : undefined
      const clave = r ? [r.left, r.top, r.width, r.height, innerWidth, innerHeight, card.offsetHeight].map(Math.round).join() : `centro ${innerWidth} ${innerHeight} ${card.offsetHeight}`
      if (clave === ultima) return
      ultima = clave
      caja.toggleAttribute('data-iluminado', Boolean(r))
      // En el teléfono la tarjeta va al pie, salvo que lo que se señala esté ahí.
      caja.toggleAttribute('data-arriba', Boolean(r && innerWidth < ANGOSTO && r.top > innerHeight * 0.5))
      if (!r) return
      const marco = { left: Math.max(4, r.left - AIRE), top: Math.max(4, r.top - AIRE), right: Math.min(innerWidth - 4, r.right + AIRE), bottom: Math.min(innerHeight - 4, r.bottom + AIRE) }
      caja.style.setProperty('--gx', `${marco.left}px`)
      caja.style.setProperty('--gy', `${marco.top}px`)
      caja.style.setProperty('--gw', `${Math.max(0, marco.right - marco.left)}px`)
      caja.style.setProperty('--gh', `${Math.max(0, marco.bottom - marco.top)}px`)
      if (innerWidth >= ANGOSTO) {
        const { x, y } = lugarDeLaTarjeta(marco, card.offsetWidth, card.offsetHeight)
        caja.style.setProperty('--tx', `${x}px`)
        caja.style.setProperty('--ty', `${y}px`)
      }
    }
    seguir()
    return () => cancelAnimationFrame(cuadro)
  }, [listo, fuera, paso, pathname, suave])

  // La barra del caso flota sobre lo que se ilumina: se aparta, salvo en el paso que la muestra.
  const conBarra = !paso.objetivo || paso.objetivo === '.case-bar'
  useEffect(() => {
    if (!listo || fuera || conBarra) return
    document.documentElement.dataset.guia = 'sin-barra'
    return () => { delete document.documentElement.dataset.guia }
  }, [listo, fuera, conBarra])

  // «Tocá acá»: hacerlo de verdad también pasa al paso siguiente.
  const alTocar = useRef(siguiente)
  useEffect(() => { alTocar.current = siguiente })
  useEffect(() => {
    if (!paso.tocar || !paso.objetivo || fuera) return
    const oir = (event: MouseEvent) => {
      const boton = buscar(paso.objetivo!)
      if (boton?.contains(event.target as Node)) alTocar.current()
    }
    document.addEventListener('click', oir, true)
    return () => document.removeEventListener('click', oir, true)
  }, [paso, fuera])

  // Cada paso lleva el foco a su título: con teclado o con lector de pantalla se lee y se sigue desde ahí.
  useLayoutEffect(() => {
    if (listo && !fuera) titulo.current?.focus({ preventScroll: true })
    // Una pantalla nueva se lleva el foco a su encabezado: cuando aparece lo iluminado, vuelve a la tarjeta.
  }, [listo, fuera, indice, faltaCaso, busqueda])

  if (!listo) return null

  if (fuera) {
    return (
      <div className="guia-pausa no-print" role="group" aria-label="Recorrido en pausa">
        <span>Recorrido en pausa</span>
        <button type="button" onClick={() => { llegado.current = -1; navigateWithTransition((to) => void navigate(to), pathname, paso.ruta!) }}>Volver al recorrido</button>
        <button type="button" className="guia-cerrar" aria-label="Terminar el recorrido" onClick={cerrar}><X aria-hidden="true" size={17} /></button>
      </div>
    )
  }

  const esperando = busqueda === 'buscando' && Boolean(paso.espera)
  const modulo = allNavItems.find(({ to }) => to === paso.ruta)?.modulo ?? 'inicio'
  const numero = Math.min(indice + 1, pasos.length)

  async function casoPropio() {
    if (!(await empezarCaso({ descartar: true }))) return
    cerrarGuia()
    navigateWithTransition((to, opciones) => void navigate(to, opciones), pathname, '/caso')
  }

  function alTeclado(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      event.stopPropagation()
      cerrar()
    }
  }

  return (
    <div ref={capa} className="guia no-print" data-modulo={modulo}>
      <div className="guia-luz" aria-hidden="true" />
      <div ref={tarjeta} role="dialog" aria-labelledby={idTitulo} aria-describedby={idTexto} className="guia-tarjeta" onKeyDown={alTeclado}>
        <div className="guia-cabeza">
          <span className="guia-nombre">{recorrido.titulo}{!faltaCaso && !enFinal && pasos.length > 1 && <span className="guia-cuenta">{numero} de {pasos.length}</span>}</span>
          <button type="button" className="guia-cerrar" aria-label="Terminar el recorrido" onClick={cerrar}><X aria-hidden="true" size={17} /></button>
        </div>
        {!faltaCaso && <span className="guia-avance" aria-hidden="true"><span style={{ scale: `${enFinal ? 1 : numero / pasos.length} 1` }} /></span>}
        <div key={`${indice}-${faltaCaso}`} className="guia-cuerpo">
          <h2 ref={titulo} id={idTitulo} tabIndex={-1}>{paso.titulo}</h2>
          <p id={idTexto}>
            {esperando ? paso.espera
              : busqueda === 'ausente' && paso.espera ? 'El resultado no llegó. Mirá el aviso en la pantalla y volvé a intentar.'
                : paso.texto}
          </p>
        </div>
        <div className="guia-pie">
          {faltaCaso ? (
            <>
              <button type="button" className="inicio-secundario" onClick={cerrar}>Ahora no</button>
              <button type="button" className="inicio-primario" onClick={() => void cargarEjemplo().then((cargado) => { if (cargado) irAlPaso(0) })}>Usar el caso de ejemplo</button>
            </>
          ) : enFinal ? (
            <>
              <button type="button" className="inicio-secundario" onClick={cerrar}>Seguir mirando</button>
              <button type="button" className="inicio-primario" onClick={() => void casoPropio()}>Empezar un caso mío</button>
            </>
          ) : (
            <>
              {indice > 0 && <button type="button" className="inicio-secundario" onClick={() => irAlPaso(indice - 1)}><ArrowLeft aria-hidden="true" size={15} /> Atrás</button>}
              <button type="button" className="inicio-primario" aria-disabled={esperando || undefined} onClick={() => { if (!esperando) avanzar() }}>
                {paso.tocar ?? (indice + 1 >= pasos.length && clave !== PRIMER_CASO ? 'Entendido' : 'Siguiente')}
                {!paso.tocar && indice + 1 < pasos.length && <ArrowRight aria-hidden="true" size={15} />}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

/** La guía a la vista: ilumina una parte de la pantalla real y dice qué es, sin bloquear nada (DESIGN.md §11.20). */
export function GuiaViva() {
  const activa = useGuia()
  if (!activa || !recorridoDe(activa.recorrido)) return null
  return <Recorrer key={activa.recorrido} clave={activa.recorrido} indice={activa.paso} />
}
