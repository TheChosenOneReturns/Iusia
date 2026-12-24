import { ArrowLeft, ArrowRight, Pause, Play, X } from 'lucide-react'
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { Vineta, type GrabadoVineta } from '../../components/brand/Vineta'
import { allNavItems } from '../../components/layout/navigation'
import { useCaseField, useCaseStore } from '../../lib/caso/caseStore'
import { cerrarGuia, empezarGuia, irAlPaso, marcarVisto, recorridosVistos, useGuia } from '../../lib/guia'
import { useAdornos } from '../../lib/movimiento'
import { navigateWithTransition } from '../../lib/viewTransition'
import { useEmpezarCaso } from '../casos/caseActions'
import type { CaseRequest } from '../caso/caseDraft'
import type { InitialCalculation } from '../haber-inicial/initialCalculation'
import { preguntaDe } from '../inicio/preguntas'
import { showToast } from '../../lib/toast'
import { casoCon, casoEntero, completarPantalla, parteEntera, preparar, trazosDe } from './demostracion'
import { devolverLoPropio, esElEjemplo, hayAlgoPropio, useCasoDeEjemplo } from './ejemplo'
import { buscar, cambiarDeHoja, Escena, estaElegida } from './escena'
import { escenas } from './escenas'
import { Escenita } from './Escenita'
import { Lacre } from './Lacre'
import { Pluma } from './Pluma'
import { Probar } from './Probar'
import { enVivo, pantallaDe, PRIMER_CASO, recorridoDe, type Paso } from './recorridos'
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

/** El grabado de cada momento del caso y de cada herramienta: el mismo de su pantalla. */
const grabados: Record<string, GrabadoVineta> = {
  Cargar: 'pluma', Calcular: 'abaco', Entender: 'balanza', Seguir: 'reloj', Entregar: 'sello',
  '/derecho': 'escudo', '/encuadre': 'escudo', '/movilidad': 'reloj', '/comparativo': 'sello', '/liquidacion': 'monedas', '/calculadoras': 'abaco',
  '/haber-inicial': 'balanza', '/conciliacion': 'balanza', '/retiro-invalidez': 'faro', '/pension': 'arbol', '/moratoria': 'reloj-arena', '/indices': 'abaco',
  '/casos': 'legajos', '/casos/:id': 'legajos', '/casos/:id/entregas/:entrega': 'sello', '/clientes': 'legajos', '/clientes/:id': 'legajos', '/agenda': 'reloj', '/entrega': 'sello',
}

/** Con qué seguir al terminar: dos herramientas que todavía no se vieron funcionando. */
/** Con qué sigue el trabajo después de cada una. */
const despuesDe: Record<string, string[]> = {
  '/derecho': ['/encuadre', '/moratoria'], '/encuadre': ['/haber-inicial', '/derecho'], '/moratoria': ['/derecho', '/haber-inicial'],
  '/haber-inicial': ['/conciliacion', '/movilidad'], '/conciliacion': ['/comparativo', '/liquidacion'], '/movilidad': ['/comparativo', '/liquidacion'],
  '/comparativo': ['/liquidacion', '/movilidad'], '/liquidacion': ['/calculadoras', '/comparativo'], '/calculadoras': ['/indices', '/liquidacion'],
  '/retiro-invalidez': ['/pension', '/derecho'], '/pension': ['/retiro-invalidez', '/movilidad'],
}
const sugeridas = (clave: string) => {
  const vistos = recorridosVistos()
  return [...new Set([...despuesDe[clave] ?? [], '/liquidacion', '/derecho', '/conciliacion', '/haber-inicial', '/comparativo', '/pension', '/movilidad', '/moratoria', '/encuadre', '/retiro-invalidez', '/calculadoras', '/indices'])]
    .filter((ruta) => ruta in enVivo && ruta !== clave && !vistos.includes(ruta)).slice(0, 2)
}

function Recorrer({ clave, indice }: { clave: string; indice: number }) {
  const store = useCaseStore()
  // Se decide una vez, al empezar: con algo propio cargado, la guía señala y no escribe.
  const [vivo] = useState(() => !hayAlgoPropio(store))
  const recorrido = recorridoDe(clave, vivo)!
  /** Se retoma un recorrido a medio hacer: el ejemplo sigue cargado. */
  const [retoma] = useState(() => indice > 0 && Boolean(recorrido.ejemplo) && esElEjemplo(store))
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const suave = useAdornos()
  const cargarEjemplo = useCasoDeEjemplo()
  const empezarCaso = useEmpezarCaso()
  const [solicitud] = useCaseField<CaseRequest | undefined>('carga.solicitud', undefined)
  const [calculo] = useCaseField<InitialCalculation | undefined>('haber.calculo', undefined)
  const [listo, setListo] = useState(!recorrido.ejemplo || retoma)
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
  const lacre = useRef<HTMLSpanElement>(null)
  const tarjeta = useRef<HTMLDivElement>(null)
  const cuerpo = useRef<HTMLDivElement>(null)
  const escena = useRef<Escena>(null)
  /** Las partes del ejemplo que ya se escribieron: al volver atrás no se vuelven a escribir. */
  const [escritas] = useState(() => new Set(retoma ? recorrido.pasos.slice(0, indice).flatMap(({ escribe }) => escribe ?? []) : []))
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
  const completo = clave === PRIMER_CASO
  const paso = useMemo<Paso>(() => faltaCaso
    ? { ruta: clave, titulo: 'Primero hace falta un caso', texto: 'Esta herramienta usa lo que ya cargaste. Para verla funcionando podés usar un caso de ejemplo, que no se guarda.' }
    : enFinal
      ? completo
        ? { titulo: 'Listo: ya hiciste el recorrido completo', texto: 'Lo que viste sirve para cualquier jubilación. Ahora probalo con un caso tuyo.' }
        : { titulo: 'Así funciona', texto: 'Los datos eran de ejemplo y no se guardan. Con los tuyos es igual.' }
      : pasos[indice], [faltaCaso, enFinal, completo, pasos, indice, clave])
  /** Los pasos que van antes del resultado: ahí los datos de ejemplo se ven como van quedando. */
  const antesDelResultado = useMemo(() => {
    const calculo = recorrido.pasos.findIndex(({ espera }) => espera)
    return new Set(calculo < 0 ? recorrido.pasos : recorrido.pasos.slice(0, calculo))
  }, [recorrido])

  const cerrar = useCallback(() => {
    devolverLoPropio(store)
    cerrarGuia()
    const destino = origen?.isConnected ? origen : document.getElementById('main-heading')
    requestAnimationFrame(() => destino?.focus({ preventScroll: true }))
  }, [origen, store])

  const siguiente = () => {
    // Con la pantalla ya armada, un paso opcional que no está se saltea antes de mostrarlo: su título no llega a parpadear.
    const faltan: Paso[] = []
    if (asentada.current === pathname) {
      for (const proximo of pasos.slice(indice + 1)) {
        const { opcional, objetivo, abre, vista, lleva, ruta, campos } = proximo
        const enEsta = !ruta || ruta === pathname
        if (!opcional || !objetivo || !enEsta || abre || vista || lleva || campos || buscar(objetivo)) break
        faltan.push(proximo)
      }
      if (faltan.length) setAusentes((antes) => new Set([...antes, ...faltan]))
    }
    if (indice + 1 >= pasos.length - faltan.length) {
      // Lo que se mostró con datos de ejemplo tiene un cierre con salidas; lo demás termina en su último paso.
      if (!recorrido.ejemplo) {
        cerrar()
        return marcarVisto(pantallaDe(clave))
      }
      marcarVisto(clave)
    }
    irAlPaso(indice + 1)
  }

  // Si lo que faltaba era opcional y no está en la pantalla, un recorrido sin ejemplo termina ahí: no tiene cierre propio.
  const seAcabo = enFinal && !recorrido.ejemplo
  useLayoutEffect(() => {
    if (!seAcabo) return
    marcarVisto(pantallaDe(clave))
    cerrar()
  }, [seAcabo, cerrar, clave])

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
    void (async () => {
      // Primero se calcula: si no llega, no queda un ejemplo a medio cargar.
      const calculado = await preparar(clave)
      if (!calculado) showToast('No llegó el cálculo del ejemplo. Probá de nuevo en un momento.', 'error')
      if (!calculado || !(await cargarEjemplo())) return cerrarGuia()
      store?.load({ ...casoEntero(clave), ...calculado })
      setListo(true)
    })()
  }, [listo, cargarEjemplo, clave, store])

  /** Lo que tocó la guía en cada grupo de pestañas u opciones, y la que estaba elegida. */
  const [tocadas] = useState(() => new Map<Element, { tocada: HTMLElement; antes?: HTMLElement }>())
  // Al cerrarse, la pantalla queda como estaba: vuelve la que había o, si era una opción suelta, se saca.
  useEffect(() => () => {
    for (const { tocada, antes } of tocadas.values()) {
      const vuelve = antes ?? tocada
      if (vuelve.isConnected && estaElegida(vuelve) === !antes) vuelve.click()
    }
    tocadas.clear()
  }, [tocadas])

  // Llega a la pantalla del paso. Si la persona se va sola después de haber llegado, la guía queda en pausa.
  useEffect(() => {
    if (!listo) return
    const aca = !paso.ruta || paso.ruta === pathname
    if (aca) {
      llegado.current = indice
      setFuera(false)
      if (!store) return
      // Quien avanza muy rápido (un doble clic en «Siguiente») no le da tiempo a la pluma: lo que faltaba queda escrito.
      if (esElEjemplo(store)) for (const { escribe } of recorrido.pasos.slice(0, indice)) {
        if (!escribe || escritas.has(escribe)) continue
        escritas.add(escribe)
        store.load(parteEntera(clave, escribe))
        completarPantalla(clave, escribe)
      }
      // El ejemplo se escribe delante de la persona: lo que todavía no pasó está vacío. Sin adornos, está entero.
      if (recorrido.ejemplo && antesDelResultado.has(paso)) store.load({ ...paso.campos, ...(suave ? casoCon(clave, escritas) : casoEntero(clave)) })
      else if (paso.campos) store.load(paso.campos)
    } else if (llegado.current === indice) {
      setFuera(true)
    } else if (!paso.espera) {
      navigateWithTransition((to) => void navigate(to), pathname, paso.ruta!)
    }
  }, [listo, indice, paso, pathname, navigate, store, recorrido, antesDelResultado, clave, escritas, suave])

  // Si la guía se cierra o queda en pausa a mitad de camino, el ejemplo queda completo. Un caso propio no se toca.
  useEffect(() => {
    if (!recorrido.ejemplo || !listo || fuera || !store) return
    return () => { if (esElEjemplo(store)) store.load(casoEntero(clave)) }
  }, [recorrido, clave, listo, fuera, store])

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
    const { objetivo, escribe, incluye, tocar, recorre, lleva, abre, muestra, prueba, hoja, vista, escenita } = paso
    setActuado(false)
    let vigente = true
    let cuadro = 0
    let empezo = 0
    let desde = performance.now()
    let enSuPestana = !vista
    const limite = paso.espera ? ESPERA_CALCULO_MS : !paso.opcional ? ESPERA_NORMAL_MS : asentada.current === pathname ? ESPERA_ASENTADA_MS : ESPERA_OPCIONAL_MS

    async function actuar(selector: string) {
      empezo = performance.now()
      actual!.iluminar(selector, incluye)
      const falta = Boolean(escribe && !escritas.has(escribe))
      const guion = {
        trazos: falta ? trazosDe(clave, escribe!) : undefined,
        recorre, lleva, abre, muestra, invita: Boolean(tocar),
        // La hoja se lee una vez: al volver atrás, lo que trajo ya está.
        hoja: hoja && (!escribe || falta),
        prueba: prueba ? '.guia-opcion:nth-of-type(2)[aria-pressed="false"]' : undefined,
        actos: escenita && escenas[escenita],
      }
      // Sin la pluma, lo que va en la pantalla se completa de una vez; lo del caso ya está.
      if (!suave && escribe) completarPantalla(clave, escribe)
      const completa = await actual!.actuar(guion, (campos) => { if (vigente) store?.load(campos) },
        // Lo que se abre se lleva el foco: vuelve a la tarjeta, que es desde donde se sigue.
        () => window.setTimeout(() => { if (vigente) titulo.current?.focus({ preventScroll: true }) }, 60))
      if (!vigente) return
      if (escribe && completa) terminarDeEscribir(escribe)
      setActuado(true)
    }

    function terminarDeEscribir(parte: string) {
      if (escritas.has(parte) || !store || !esElEjemplo(store)) return
      escritas.add(parte)
      store.load(parteEntera(clave, parte))
      completarPantalla(clave, parte)
    }

    /** Si lo del paso está en otra pestaña, la pluma la toca. */
    async function irASuPestana(boton: HTMLElement) {
      if (!estaElegida(boton)) {
        // Si la persona toca la pantalla, la pluma se corre, pero la pestaña se abre igual.
        await actual!.pulsar(vista!)
        if (!vigente) return
        const grupo = boton.parentElement!
        const antes = [...grupo.children].find(estaElegida) as HTMLElement | undefined
        if (!tocadas.has(grupo)) tocadas.set(grupo, { tocada: boton, antes })
        boton.click()
        // Una sección que se despliega crece de a poco: se la mira cuando ya está entera.
        if (suave && boton.hasAttribute('aria-expanded')) await new Promise((sigue) => window.setTimeout(sigue, 420))
        if (!vigente) return
      }
      enSuPestana = true
      desde = performance.now()
      cuadro = requestAnimationFrame(mirar)
    }

    const mirar = () => {
      const aca = !paso.ruta || paso.ruta === window.location.pathname || paso.ruta === pathname
      const pestana = aca && !enSuPestana ? buscar(vista!) : undefined
      if (pestana) return void irASuPestana(pestana)
      if (objetivo && aca && enSuPestana && buscar(objetivo)) {
        asentada.current = pathname
        setBusqueda('encontrado')
        void actuar(objetivo)
        return
      }
      if (!objetivo) {
        actual.apagar()
        void actual.descansar()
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
    if (!(objetivo && buscar(objetivo)) && enSuPestana) actual.apagar()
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
      if (muestra) buscar(muestra)?.dispatchEvent(new Event('cancel', { cancelable: true }))
    }
  }, [listo, fuera, paso, pathname, store, suave, clave, escritas, tocadas])

  // El texto entra desde el lado hacia el que se avanza.
  const anterior = useRef({ indice: -1, alto: 0 })
  useLayoutEffect(() => {
    if (!listo || fuera || !tarjeta.current || !cuerpo.current) return
    const { indice: antes, alto } = anterior.current
    if (suave && antes !== -1 && antes !== indice) cambiarDeHoja(tarjeta.current, cuerpo.current, alto, indice > antes)
    anterior.current = { indice, alto: tarjeta.current.offsetHeight }
  }, [listo, fuera, indice, suave])
  useEffect(() => { if (enFinal && listo && !fuera && rubrica.current && lacre.current) void escena.current?.firmar(rubrica.current, lacre.current) }, [enFinal, listo, fuera])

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

  const siguen = useMemo(() => enFinal ? sugeridas(clave) : [], [enFinal, clave])

  if (!listo) return <p role="status" className="guia-pausa guia-preparando no-print">Preparando el ejemplo…</p>

  if (fuera) {
    return (
      <div className="guia-pausa no-print" role="group" aria-label="Recorrido en pausa">
        <span className="guia-pausa-titulo">Recorrido en pausa</span>
        <button type="button" onClick={() => { llegado.current = -1; navigateWithTransition((to) => void navigate(to), pathname, paso.ruta!) }}>Volver al recorrido</button>
        {recorridoDe(pathname) && <button type="button" onClick={() => empezarGuia(pathname)}>Ver esta pantalla</button>}
        <button type="button" className="guia-cerrar" aria-label="Terminar el recorrido" onClick={cerrar}><X aria-hidden="true" size={17} /></button>
      </div>
    )
  }

  const esperando = busqueda === 'buscando' && Boolean(paso.espera)
  const modulo = allNavItems.find(({ to }) => paso.ruta === to || paso.ruta?.startsWith(`${to}/`))?.modulo ?? 'inicio'
  const numero = Math.min(indice + 1, pasos.length)
  const momento = faltaCaso || enFinal ? undefined : paso.capitulo
  const grabado = grabados[momento ?? (enFinal && completo ? 'Entregar' : pantallaDe(clave))]

  /** Saca los datos de ejemplo y deja la pantalla lista para los propios. */
  /** El haber sale de la carga: con lo propio, se empieza por ahí. */
  const desdeLaCarga = completo || clave === '/haber-inicial'
  async function conLoMio() {
    if (!(await empezarCaso({ descartar: true }))) return
    devolverLoPropio(store)
    cerrarGuia()
    if (desdeLaCarga) navigateWithTransition((to, opciones) => void navigate(to, opciones), pathname, '/caso')
    else requestAnimationFrame(() => document.getElementById('main-heading')?.focus({ preventScroll: true }))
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
        {grabado && <Vineta key={grabado} grabado={grabado} className="guia-grabado" />}
        <div className="guia-cabeza">
          <span className="guia-nombre">{momento ?? recorrido.titulo}{!faltaCaso && !enFinal && pasos.length > 1 && <span className="guia-cuenta">{numero} de {pasos.length}</span>}</span>
          <button type="button" className="guia-cerrar" aria-label="Terminar el recorrido" onClick={cerrar}><X aria-hidden="true" size={17} /></button>
        </div>
        {!faltaCaso && (
          <span className="guia-avance" aria-hidden="true">
            {pasos.map((uno, i) => (
              <span key={uno.titulo} title={uno.titulo} onClick={i < indice ? () => irAlPaso(i) : undefined} data-corte={i > 0 && uno.capitulo !== pasos[i - 1].capitulo || undefined} data-hecho={i < indice || undefined}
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
          {paso.prueba && <Probar />}
          {paso.escenita && <Escenita key={paso.escenita} nombre={paso.escenita} />}
          {enFinal && completo && (
            <div className="guia-cierre">
            <svg className="guia-firma" viewBox="0 0 232 60" aria-hidden="true" focusable="false">
              <path ref={rubrica} pathLength={1} d="M8 40C22 8 38 4 35 26 32 50 12 53 20 36 28 18 52 14 55 29 57 41 45 45 49 33 53 20 69 21 72 31 75 41 84 38 88 29 94 15 107 8 104 26 101 46 86 47 95 33 106 17 127 18 136 28 146 40 184 34 212 17 224 9 222 25 202 32 154 48 94 47 42 53" />
            </svg>
            <Lacre ref={lacre} />
            </div>
          )}
          {enFinal && siguen.length > 0 && (
            <div className="guia-siguen">
              <span>También se ven funcionando</span>
              {siguen.map((ruta) => {
                const { icon: Icono, modulo: color } = allNavItems.find(({ to }) => to === ruta)!
                return (
                  <button key={ruta} type="button" data-modulo={color} onClick={() => empezarGuia(ruta)}>
                    <Icono aria-hidden="true" size={17} strokeWidth={1.8} /> {preguntaDe(ruta)?.pregunta} <ArrowRight aria-hidden="true" size={15} />
                  </button>
                )
              })}
            </div>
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
              <button type="button" className="inicio-primario" onClick={() => void conLoMio()}>{desdeLaCarga ? 'Empezar un caso mío' : 'Usarla con lo mío'}</button>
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
                {paso.tocar ?? (indice + 1 >= pasos.length && !recorrido.ejemplo ? 'Entendido' : 'Siguiente')}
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
