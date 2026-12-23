import { ArrowLeft, ArrowRight, Pause, Play, X } from 'lucide-react'
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { allNavItems } from '../../components/layout/navigation'
import { useCaseField, useCaseStore } from '../../lib/caso/caseStore'
import { cerrarGuia, irAlPaso, marcarVisto, useGuia } from '../../lib/guia'
import { useAdornos } from '../../lib/movimiento'
import { navigateWithTransition } from '../../lib/viewTransition'
import { useEmpezarCaso } from '../casos/caseActions'
import type { CaseRequest } from '../caso/caseDraft'
import type { InitialCalculation } from '../haber-inicial/initialCalculation'
import { casoCon, casoEntero, parteEntera, trazosDe, type Parte } from './demostracion'
import { useCasoDeEjemplo } from './ejemplo'
import { buscar, cambiarDeHoja, Escena } from './escena'
import { Pluma } from './Pluma'
import { PRIMER_CASO, recorridoDe, type Paso } from './recorridos'
import './guia.css'

const ESPERA_NORMAL_MS = 4000
/** Un paso opcional: mientras la pantalla se arma se lo espera un poco; después, si no está, se saltea enseguida. */
const ESPERA_OPCIONAL_MS = 900
const ESPERA_ASENTADA_MS = 50
/** Un cálculo puede tardar: recién después de este tiempo se dice que no llegó. */
const ESPERA_CALCULO_MS = 20000

/** Lo que lleva leer un paso, para «Reproducir»: a un ritmo tranquilo, con un piso. */
const lectura = ({ titulo, texto }: Paso) => Math.max(4200, 1300 + (titulo.length + texto.length) * 52)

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
  /** «Reproducir»: los pasos avanzan solos. */
  const [solo, setSolo] = useState(false)
  /** La pluma terminó lo que hace en este paso. */
  const [actuado, setActuado] = useState(false)
  const capa = useRef<HTMLDivElement>(null)
  const luz = useRef<HTMLDivElement>(null)
  const marco = useRef<SVGRectElement>(null)
  const estela = useRef<SVGPathElement>(null)
  const pluma = useRef<SVGGElement>(null)
  const rubrica = useRef<SVGPathElement>(null)
  const tarjeta = useRef<HTMLDivElement>(null)
  const cuerpo = useRef<HTMLDivElement>(null)
  const escena = useRef<Escena>(null)
  /** Las partes del ejemplo que ya se escribieron: al volver atrás no se vuelven a escribir. */
  const escritas = useRef(new Set<Parte>())
  /** La pantalla que ya terminó de armarse: ahí, lo que no está no va a aparecer. */
  const asentada = useRef<string>(undefined)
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
    if (indice + 1 >= pasos.length) {
      marcarVisto(clave)
      // La pantalla de una sola herramienta termina en su último paso; el primer caso tiene un cierre con salidas.
      if (clave !== PRIMER_CASO) return cerrar()
    }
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
      if (!store) return
      // El ejemplo se escribe delante de la persona: lo que todavía no pasó está vacío. Sin adornos, está entero.
      if (recorrido.ejemplo && paso.ruta === '/caso') store.load({ ...paso.campos, ...(suave ? casoCon(escritas.current) : casoEntero()) })
      else if (paso.campos) store.load(paso.campos)
    } else if (llegado.current === indice) {
      setFuera(true)
    } else if (!paso.espera) {
      navigateWithTransition((to) => void navigate(to), pathname, paso.ruta!)
    }
  }, [listo, indice, paso, pathname, navigate, store, recorrido, suave])

  // Si la guía se cierra o queda en pausa a mitad de camino, el ejemplo queda completo. Un caso propio no se toca.
  useEffect(() => {
    if (!recorrido.ejemplo || !listo || fuera || !store) return
    return () => { if (store.get('carga.ejemplo') === true) store.load(casoEntero()) }
  }, [recorrido, listo, fuera, store])

  useEffect(() => { setBusqueda('buscando') }, [indice, clave, faltaCaso])

  // La escena dura lo que el recorrido: la luz y la tarjeta viajan de un paso al otro.
  useLayoutEffect(() => {
    if (!listo || fuera) return
    const nueva = new Escena({ capa: capa.current!, luz: luz.current!, tarjeta: tarjeta.current!, marco: marco.current!, estela: estela.current!, pluma: pluma.current! }, suave, origen)
    escena.current = nueva
    return () => { nueva.terminar(); escena.current = null }
  }, [listo, fuera, suave, origen])

  // Encuentra lo que el paso señala, lo ilumina y deja que la pluma haga lo suyo.
  useEffect(() => {
    const actual = escena.current
    if (!listo || fuera || !actual) return
    const { objetivo, escribe, incluye, tocar, recorre, lleva, abre, hoja } = paso
    setActuado(false)
    let vigente = true
    let cuadro = 0
    let empezo = 0
    const desde = performance.now()
    const limite = paso.espera ? ESPERA_CALCULO_MS : !paso.opcional ? ESPERA_NORMAL_MS : asentada.current === pathname ? ESPERA_ASENTADA_MS : ESPERA_OPCIONAL_MS

    async function actuar(selector: string) {
      empezo = performance.now()
      actual!.iluminar(selector, incluye)
      const trazos = escribe && !escritas.current.has(escribe) ? trazosDe(escribe) : undefined
      const completa = await actual!.actuar({ trazos, recorre, lleva, abre, hoja, invita: Boolean(tocar) }, (campos) => { if (vigente) store?.load(campos) },
        // Lo que se abre se lleva el foco: vuelve a la tarjeta, que es desde donde se sigue.
        () => window.setTimeout(() => { if (vigente) titulo.current?.focus({ preventScroll: true }) }, 60))
      if (!vigente) return
      if (escribe && completa) terminarDeEscribir(escribe)
      setActuado(true)
    }

    function terminarDeEscribir(parte: Parte) {
      if (escritas.current.has(parte) || store?.get('carga.ejemplo') !== true) return
      escritas.current.add(parte)
      store.load(parteEntera(parte))
    }

    const mirar = () => {
      const aca = !paso.ruta || paso.ruta === window.location.pathname || paso.ruta === pathname
      if (objetivo && aca && buscar(objetivo)) {
        asentada.current = pathname
        setBusqueda('encontrado')
        void actuar(objetivo)
        return
      }
      if (!objetivo) {
        actual.apagar()
        setActuado(true)
        return
      }
      if (performance.now() - desde > limite) {
        if (paso.opcional) {
          asentada.current = pathname
          return setAusentes((antes) => new Set([...antes, paso]))
        }
        setBusqueda('ausente')
      }
      cuadro = requestAnimationFrame(mirar)
    }
    if (!(objetivo && buscar(objetivo))) actual.apagar()
    mirar()

    // Si la persona toca la pantalla, la pluma le deja el lugar y lo que faltaba queda escrito.
    const ceder = (event: Event) => {
      if (tarjeta.current?.contains(event.target as Node)) return
      actual.cortar()
      if (escribe && empezo) terminarDeEscribir(escribe)
    }
    window.addEventListener('pointerdown', ceder, true)
    return () => {
      vigente = false
      cancelAnimationFrame(cuadro)
      window.removeEventListener('pointerdown', ceder, true)
      actual.cortar()
      // En desarrollo React monta dos veces: un paso que no llegó a empezar se vuelve a escribir.
      if (escribe && empezo && performance.now() - empezo > 60) terminarDeEscribir(escribe)
      const abierto = abre ? buscar(abre) : undefined
      if (abierto?.getAttribute('aria-expanded') === 'true') abierto.click()
    }
  }, [listo, fuera, paso, pathname, store, suave])

  // El texto entra desde el lado hacia el que se avanza.
  const anterior = useRef({ indice: -1, alto: 0 })
  useLayoutEffect(() => {
    if (!listo || fuera || !tarjeta.current || !cuerpo.current) return
    const { indice: antes, alto } = anterior.current
    if (suave && antes !== -1 && antes !== indice) cambiarDeHoja(tarjeta.current, cuerpo.current, alto, indice > antes)
    anterior.current = { indice, alto: tarjeta.current.offsetHeight }
  }, [listo, fuera, indice, suave])
  useEffect(() => { if (enFinal && listo && !fuera && rubrica.current) void escena.current?.firmar(rubrica.current) }, [enFinal, listo, fuera])

  // «Reproducir»: pasa al siguiente cuando hubo tiempo de leer y la pluma terminó.
  const [leido, setLeido] = useState(false)
  useEffect(() => { setLeido(false) }, [paso])
  useEffect(() => {
    if (!solo || leido || busqueda !== 'encontrado') return
    const espera = window.setTimeout(() => setLeido(true), lectura(paso))
    return () => window.clearTimeout(espera)
  }, [solo, leido, busqueda, paso])
  const avanzarSolo = useRef(avanzar)
  useEffect(() => { avanzarSolo.current = avanzar })
  useEffect(() => {
    if (!solo || !leido || !actuado || fuera) return
    if (enFinal || faltaCaso) return setSolo(false)
    avanzarSolo.current()
  }, [solo, leido, actuado, fuera, enFinal, faltaCaso])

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
    } else if (event.key === 'ArrowRight' && !faltaCaso && !enFinal && !esperando) avanzar()
    else if (event.key === 'ArrowLeft' && !faltaCaso && indice > 0) irAlPaso(indice - 1)
  }

  // En el teléfono, la tarjeta también se pasa con el dedo. Los botones hacen lo mismo.
  function alArrastrar(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== 'touch' || faltaCaso || enFinal || esperando || !escena.current) return
    const { clientX: x, clientY: y, pointerId } = event
    const actual = escena.current
    let corre = 0
    const mover = (e: globalThis.PointerEvent) => {
      if (e.pointerId !== pointerId) return
      corre = e.clientX - x
      actual.arrastre = Math.abs(corre) > 10 && Math.abs(corre) > Math.abs(e.clientY - y) ? corre * 0.45 : 0
    }
    const soltar = (e: globalThis.PointerEvent) => {
      if (e.pointerId !== pointerId) return
      window.removeEventListener('pointermove', mover)
      window.removeEventListener('pointerup', soltar)
      window.removeEventListener('pointercancel', soltar)
      const paso = actual.arrastre
      actual.arrastre = 0
      if (e.type === 'pointercancel' || Math.abs(paso) < 28) return
      if (paso < 0) avanzar()
      else if (indice > 0) irAlPaso(indice - 1)
    }
    window.addEventListener('pointermove', mover)
    window.addEventListener('pointerup', soltar)
    window.addEventListener('pointercancel', soltar)
  }

  return (
    <div ref={capa} className="guia no-print" data-modulo={modulo} data-busqueda={busqueda}>
      <div ref={luz} className="guia-luz" aria-hidden="true" />
      <svg className="guia-dibujo" aria-hidden="true" focusable="false"><rect ref={marco} className="guia-marco" rx="16" pathLength={1} /></svg>
      <div ref={tarjeta} role="dialog" aria-labelledby={idTitulo} aria-describedby={idTexto} className="guia-tarjeta" onKeyDown={alTeclado} onPointerDown={alArrastrar}>
        <div className="guia-cabeza">
          <span className="guia-nombre">{recorrido.titulo}{!faltaCaso && !enFinal && pasos.length > 1 && <span className="guia-cuenta">{numero} de {pasos.length}</span>}</span>
          <button type="button" className="guia-cerrar" aria-label="Terminar el recorrido" onClick={cerrar}><X aria-hidden="true" size={17} /></button>
        </div>
        {!faltaCaso && (
          <span className="guia-avance" aria-hidden="true">
            {pasos.map((uno, i) => (
              <span key={uno.titulo} data-corte={i > 0 && uno.capitulo !== pasos[i - 1].capitulo || undefined} data-hecho={i < indice || undefined}
                data-actual={(i === indice && (solo && !leido && busqueda === 'encontrado' ? 'corre' : 'lleno')) || undefined}
                style={i === indice && solo ? { '--lectura': `${lectura(uno)}ms` } as CSSProperties : undefined} />
            ))}
          </span>
        )}
        <div ref={cuerpo} key={`${indice}-${faltaCaso}`} className="guia-cuerpo">
          <h2 ref={titulo} id={idTitulo} tabIndex={-1}>{paso.titulo}</h2>
          <p id={idTexto}>
            {esperando ? paso.espera
              : busqueda === 'ausente' && paso.espera ? 'El resultado no llegó. Mirá el aviso en la pantalla y volvé a intentar.'
                : paso.texto}
          </p>
          {enFinal && (
            <svg className="guia-firma" viewBox="0 0 232 60" aria-hidden="true" focusable="false">
              <path ref={rubrica} pathLength={1} d="M8 40C22 8 38 4 35 26 32 50 12 53 20 36 28 18 52 14 55 29 57 41 45 45 49 33 53 20 69 21 72 31 75 41 84 38 88 29 94 15 107 8 104 26 101 46 86 47 95 33 106 17 127 18 136 28 146 40 184 34 212 17 224 9 222 25 202 32 154 48 94 47 42 53" />
            </svg>
          )}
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
              {pasos.length > 2 && (
                <button type="button" className="guia-reproducir" onClick={() => setSolo(!solo)}>
                  {solo ? <Pause aria-hidden="true" size={16} /> : <Play aria-hidden="true" size={16} />} <span>{solo ? 'Pausar' : 'Reproducir'}</span>
                </button>
              )}
              {indice > 0 && <button type="button" className="inicio-secundario" onClick={() => irAlPaso(indice - 1)}><ArrowLeft aria-hidden="true" size={15} /> Atrás</button>}
              <button type="button" className="inicio-primario" aria-disabled={esperando || undefined} onClick={() => { if (!esperando) avanzar() }}>
                {paso.tocar ?? (indice + 1 >= pasos.length && clave !== PRIMER_CASO ? 'Entendido' : 'Siguiente')}
                {!paso.tocar && indice + 1 < pasos.length && <ArrowRight aria-hidden="true" size={15} />}
              </button>
            </>
          )}
        </div>
      </div>
      <svg className="guia-dibujo guia-mano" aria-hidden="true" focusable="false">
        <path ref={estela} className="guia-estela" />
        <Pluma ref={pluma} />
      </svg>
    </div>
  )
}

/** La guía a la vista: ilumina una parte de la pantalla real y dice qué es, sin bloquear nada (DESIGN.md §11.20). */
export function GuiaViva() {
  const activa = useGuia()
  if (!activa || !recorridoDe(activa.recorrido)) return null
  return <Recorrer key={activa.recorrido} clave={activa.recorrido} indice={activa.paso} />
}
