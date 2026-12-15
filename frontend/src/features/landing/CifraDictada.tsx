import { Check, ChevronDown, Gavel } from 'lucide-react'
import { AnimatePresence, m } from 'motion/react'
import { memo, startTransition, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import balanzaQuietaUrl from '../../assets/grabados/landing/balanza-pliego.svg?url'
import { Mazo } from '../../components/brand/Mazo'
import { SelloSvg } from '../../components/motion/svgAssets'
import { NormBadge } from '../../components/ui/TraceabilityPrimitives'
import { formatDecimal, formatPeriodo, formatPesos } from '../../lib/format'
import { ObraGrabada, type EstadoObra } from './ObraGrabada'
import { Esquineros } from './OrnamentosLanding'
import { valorDelPaso } from './ayudas'
import { HABER } from './ejemplo'
import { EASE_IMPRENTA, RESORTE_TACTIL } from './movimientoLanding'
import { EncabezadoDeSeccion, Seccion } from './partes'
import { useEntraEnVista, usePausado, usePuedeAnimar } from './vista'

const TOPES = { ninguno: 'Ninguno', minimo: 'Sube al haber mínimo', maximo: 'Baja al haber máximo' } as const

/** La primera cita de un paso (la de la ley), para el billete del término: la cita completa va en la traza. */
const citaCorta = (indice: number) => HABER.trazabilidad[indice]?.norma.split(' · ')[0] ?? ''

/** Los términos de la ecuación, con los montos del ejemplo dorado y la norma de su paso. */
const TERMINOS = [
  { id: 'pbu', sigla: 'PBU', nombre: 'Prestación Básica Universal', valor: HABER.componentes.pbu, pasoIndice: 2 },
  { id: 'pc', sigla: 'PC', nombre: 'Prestación Compensatoria', valor: HABER.componentes.pc, pasoIndice: 3 },
  { id: 'pap', sigla: 'PAP', nombre: 'Prestación Adicional por Permanencia', valor: HABER.componentes.pap, pasoIndice: 4 },
].map((termino) => ({ ...termino, norma: citaCorta(termino.pasoIndice) }))

const PASO_RESULTADO = HABER.trazabilidad.length - 1

/** sitio-ecuacion: los términos se estampan de a uno (`--escalon` × 4), entra el «=» y golpea el mazo. */
const ESTAMPA_MS = 160
const GOLPE_TRAS_ESTAMPAR_MS = ESTAMPA_MS * (TERMINOS.length + 0.5)

function inclinacionDePaso(paso: number) {
  if (paso === 2) return 'izq'
  if (paso === 3) return 'centro-izq'
  if (paso === 4) return 'der'
  return 'centro'
}

const CAPAS_BALANZA = {
  fijo: ['contorno', 'pedestal', 'medallon', 'rayos'],
  travesano: ['travesano'],
  platilloIzq: ['platillo-izq'],
  platilloDer: ['platillo-der'],
} as const

const cargarBalanza = () =>
  import('../../assets/grabados/landing/balanza-pliego').then((modulo) => modulo.BALANZA_PLIEGO)

/**
 * La balanza de la v4: el contorno y el pedestal quedan fijos mientras un platillo sube y el otro baja levemente
 * hasta equilibrarse en el centro; al elegir un término, se inclina solo el travesaño con sus platillos.
 */
const Balanza = memo(function Balanza({ paso, moverse }: { paso: number; moverse: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  const enVista = useEntraEnVista(ref, { umbral: 0.2 })
  const [estado, setEstado] = useState<EstadoObra>('espera')
  const [equilibrando, setEquilibrando] = useState(false)
  const yaOscilo = useRef(false)

  useEffect(() => {
    if (paso !== PASO_RESULTADO) {
      yaOscilo.current = true
      setEquilibrando(false)
      return
    }
    if (moverse && enVista && estado === 'lista' && !yaOscilo.current) {
      yaOscilo.current = true
      setEquilibrando(true)
    }
  }, [paso, moverse, enVista, estado])

  return (
    <div ref={ref} className="landing-lamina-frontispicio" aria-hidden="true">
      <div
        className="landing-balanza-viva"
        data-equilibrando={equilibrando || undefined}
        data-inclinacion={moverse ? inclinacionDePaso(paso) : undefined}
      >
        <ObraGrabada cargar={cargarBalanza} ancho={420} alto={180} activa={enVista} capas={CAPAS_BALANZA}
          quieta={balanzaQuietaUrl} className="landing-balanza-pliego" onEstado={setEstado} />
      </div>
    </div>
  )
})

/**
 * Los siete pasos, plegados en «Ver los 7 pasos» (frontend/sitio/DESIGN.md §7, fila 3): el índice y la foja de la v4,
 * con la fórmula y las citas completas. Se memoriza para que el dictado no la vuelva a pintar.
 */
const Pliego = memo(function Pliego({ pasoActivo, elegir }: { pasoActivo: number; elegir: (paso: number) => void }) {
  const pasos = HABER.trazabilidad
  const pasoVisible = pasos[pasoActivo] ?? pasos[PASO_RESULTADO]
  const esResultado = pasoActivo === PASO_RESULTADO

  function onPasoKeyDown(event: KeyboardEvent<HTMLButtonElement>, indice: number) {
    const moves: Record<string, number> = {
      ArrowDown: Math.min(PASO_RESULTADO, indice + 1),
      ArrowRight: Math.min(PASO_RESULTADO, indice + 1),
      ArrowUp: Math.max(0, indice - 1),
      ArrowLeft: Math.max(0, indice - 1),
      Home: 0,
      End: PASO_RESULTADO,
    }
    const next = moves[event.key]
    if (next === undefined) return
    event.preventDefault()
    elegir(next)
    event.currentTarget.closest('ol')?.querySelectorAll<HTMLButtonElement>('button')[next]?.focus()
  }

  return (
    <details className="landing-pasos-todos s-pliego">
      <summary>
        <ChevronDown aria-hidden="true" size={16} className="landing-pasos-chevron" />
        <span>Ver los {pasos.length} pasos</span>
        <span className="s-pliego-resumen">con la fórmula, la norma y la fuente de cada uno</span>
      </summary>
      <div className="landing-lamina-pliego">
        <ol className="landing-indice-pasos" aria-label="Pasos del cálculo">
          {pasos.map((paso, indice) => {
            const activo = indice === pasoActivo
            const ultimo = indice === PASO_RESULTADO
            return (
              <li key={paso.paso}>
                <button type="button" className="landing-indice-item" data-activo={activo || undefined}
                  data-resultado={ultimo || undefined} aria-pressed={activo}
                  onClick={() => elegir(indice)} onKeyDown={(event) => onPasoKeyDown(event, indice)}>
                  <span className="landing-indice-num tabular-amount">{String(indice + 1).padStart(2, '0')}</span>
                  <span className="landing-indice-nombre">{paso.paso}</span>
                  <span className="landing-indice-valor tabular-amount">{valorDelPaso(paso)}</span>
                </button>
              </li>
            )
          })}
        </ol>
        <AnimatePresence mode="wait" initial={false}>
          <m.article key={pasoActivo} className="landing-lamina-folio" aria-live="polite"
            aria-label={`Detalle del paso ${pasoActivo + 1}`}
            initial={{ opacity: 0.4, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0.4, y: -4 }}
            transition={{ duration: 0.18, ease: EASE_IMPRENTA }}>
            <div className="landing-folio-cabeza">
              <div>
                <span className="landing-folio-paso tabular-amount">Paso {String(pasoActivo + 1).padStart(2, '0')}</span>
                <div className="landing-paso-titulo-grupo">
                  <h4 className="landing-folio-nombre">{pasoVisible.paso}</h4>
                  {esResultado && <span className="landing-paso-etiqueta">Resultado oficial</span>}
                </div>
              </div>
              <p className="landing-folio-valor tabular-amount">{valorDelPaso(pasoVisible)}</p>
            </div>
            <div className="landing-folio-formula-caja">
              <span className="landing-folio-rotulo">Fórmula aplicada</span>
              <p className="landing-paso-formula"><code>{pasoVisible.formula}</code></p>
            </div>
            <div className="landing-folio-norma">
              <NormBadge norma={pasoVisible.norma} fuente={pasoVisible.fuente} fuenteUrl={pasoVisible.fuente_url} />
            </div>
          </m.article>
        </AnimatePresence>
      </div>
    </details>
  )
})

/**
 * «La cifra se dicta» (frontend/sitio/DESIGN.md §7, fila 3, y §8 `sitio-ecuacion`): la lámina de la v4 en un panel
 * claro. Arriba, la ecuación del ejemplo `haber-inicial`, con cada término como un billete chico y su norma; al
 * elegirlo, la balanza se inclina hacia él y la foja del pliego lo muestra. Al entrar en vista, los términos se
 * estampan de a uno, entra el «=», golpea el mazo (en silencio) y el total se revela con su valor final. «Dictar otra
 * vez» repite, con sonido. Los montos salen tal cual del ejemplo dorado: nada se suma acá.
 */
export function CifraDictada() {
  const panelRef = useRef<HTMLDivElement>(null)
  const enVista = useEntraEnVista(panelRef, { umbral: 0.3 })
  const pausado = usePausado(panelRef)
  const moverse = usePuedeAnimar({ conObservador: false })
  // Cada dictado estampa los términos; el golpe llega después. El primero, con la vista y en silencio.
  const [dictados, setDictados] = useState(0)
  const [golpes, setGolpes] = useState(0)
  const [pasoActivo, setPasoActivo] = useState(PASO_RESULTADO)
  const { pc, pap, total } = HABER.anios_computados

  useEffect(() => {
    if (enVista && dictados === 0) setDictados(1)
  }, [enVista, dictados])

  useEffect(() => {
    if (dictados === 0) return
    if (!moverse) {
      setGolpes((g) => Math.max(g, dictados))
      return
    }
    const id = window.setTimeout(() => setGolpes(dictados), GOLPE_TRAS_ESTAMPAR_MS)
    return () => window.clearTimeout(id)
  }, [dictados, moverse])

  const pasoElegido = pasoActivo === PASO_RESULTADO ? null : HABER.trazabilidad[pasoActivo]

  function elegirTermino(paso: number) {
    setPasoActivo((actual) => (actual === paso ? PASO_RESULTADO : paso))
  }

  return (
    <Seccion id="trazabilidad" tono="papel" titulo="cifra-titulo" className="landing-cifra">
      <div className="landing-contenedor">
        <div className="s-reticula landing-cifra-cabeza">
          <div className="s-texto">
            <EncabezadoDeSeccion id="cifra-titulo" rotulo="Un caso de ejemplo, ficticio" titulo={<>La cifra <em>se dicta</em></>}>
              <p>
                Una jubilación ordinaria con alta en {formatPeriodo(HABER.periodo_alta)}. Elegí un término para ver de
                dónde sale cada peso.
              </p>
            </EncabezadoDeSeccion>
            <dl className="landing-veredicto-datos">
              <div>
                <dt>Promedio actualizado</dt>
                <dd className="tabular-amount">{formatPesos(HABER.promedio_actualizado)}</dd>
              </div>
              <div>
                <dt>Años computados</dt>
                <dd className="tabular-amount">{total}: {pc} de PC y {pap} de PAP</dd>
              </div>
              <div>
                <dt>Tope aplicado</dt>
                <dd>{TOPES[HABER.tope_aplicado]}</dd>
              </div>
              {HABER.tasa_sustitucion && (
                <div>
                  <dt>Sobre el promedio</dt>
                  <dd className="tabular-amount">{formatDecimal(HABER.tasa_sustitucion)} %</dd>
                </div>
              )}
            </dl>
          </div>
          <div className="s-pieza">
            <Balanza paso={pasoActivo} moverse={moverse} />
          </div>
        </div>

        <div ref={panelRef} className="landing-lamina landing-veredicto" data-paused={pausado || undefined}
          data-dictando={(moverse && dictados > golpes) || undefined}>
          <Esquineros className="landing-lamina-esquineros" />
          <div key={dictados} className="s-ecuacion" role="group" aria-label="Composición del haber inicial"
            data-estampa={(moverse && dictados > 0) || undefined}>
            {TERMINOS.map((termino, orden) => {
              const activo = pasoActivo === termino.pasoIndice
              return (
                <div key={termino.id} className="s-ecuacion-paso" style={{ '--orden': orden } as CSSProperties}>
                  {orden > 0 && <span className="s-ecuacion-signo" aria-hidden="true">+</span>}
                  <button type="button" className="s-termino landing-composicion-tramo" data-componente={termino.id}
                    data-activo={activo || undefined} aria-pressed={activo}
                    aria-label={`${termino.nombre} (${termino.sigla}): ${formatPesos(termino.valor)}`}
                    onClick={() => elegirTermino(termino.pasoIndice)}>
                    <span className="s-termino-sigla">{termino.sigla}</span>
                    <span className="s-termino-monto s-cifra">{formatPesos(termino.valor)}</span>
                    <span className="s-termino-norma">{termino.norma}</span>
                  </button>
                </div>
              )
            })}
            <div className="s-ecuacion-paso is-total" style={{ '--orden': TERMINOS.length } as CSSProperties}>
              <span className="s-ecuacion-signo is-igual" aria-hidden="true">=</span>
              <div className="s-ecuacion-total">
                <p className="landing-veredicto-rotulo">Haber inicial · {formatPeriodo(HABER.periodo_alta)}</p>
                {/* La cifra ya está en el documento con su valor final; solo se revela con el golpe. */}
                <span key={golpes} className="verdict-amount" data-arrive={golpes > 0 || undefined}
                  data-espera={(moverse && golpes === 0) || undefined}>
                  <span className="result-total tabular-amount s-cifra">{formatPesos(HABER.haber_inicial)}</span>
                  <svg className="verdict-rubrica" viewBox="0 0 240 12" preserveAspectRatio="none" aria-hidden="true" focusable="false">
                    <path d="M2 8.5C38 3 70 10.5 108 6.5S176 2.5 238 7" pathLength={1} />
                  </svg>
                  {/* El sello va directo, sin `AnimatedAsset`: así el sitio no carga el runtime de los assets ni el elenco. */}
                  <span className="animated-asset verdict-seal" data-asset="sello" data-state="impreso" aria-hidden="true">
                    <SelloSvg state="impreso" inputs={{}} text={`Datos de ${formatPeriodo(HABER.version_datos)}`} reduced={false} />
                  </span>
                </span>
              </div>
              <Mazo golpe={golpes} sonar={golpes > 1} tamano={96} className="landing-mazo" />
            </div>
          </div>

          {/* Lo que cuenta el término elegido: su fórmula y su cita, sin abrir el pliego. */}
          <div className="s-ecuacion-detalle" aria-live="polite">
            {pasoElegido && (
              <>
                <p className="s-ecuacion-detalle-paso">{pasoElegido.paso}</p>
                <p className="landing-paso-formula"><code>{pasoElegido.formula}</code></p>
                <NormBadge norma={pasoElegido.norma} fuente={pasoElegido.fuente} fuenteUrl={pasoElegido.fuente_url} />
              </>
            )}
          </div>

          <div className="s-ecuacion-pie">
            {HABER.neto_estimado && (
              <p className="landing-veredicto-neto">
                <span>Neto estimado:</span>{' '}
                <strong className="tabular-amount">{formatPesos(HABER.neto_estimado.neto)}</strong>{' '}
                <span>· descuenta <span className="tabular-amount">{formatPesos(HABER.neto_estimado.aporte_inssjp)}</span> de aporte al INSSJP</span>
              </p>
            )}
            <ul className="landing-requisitos" aria-label="Requisitos">
              {HABER.requisitos.map((requisito) => (
                <li key={requisito.requisito} data-cumple={requisito.cumple || undefined}>
                  {requisito.cumple && <Check aria-hidden="true" size={14} strokeWidth={2.4} />}
                  {requisito.requisito}: {requisito.cumple ? 'cumple' : 'no cumple'}
                </li>
              ))}
            </ul>
            <m.button type="button" className="landing-secundario" whileTap={moverse ? { scale: 0.97 } : undefined}
              transition={RESORTE_TACTIL}
              onClick={() => startTransition(() => setDictados((n) => n + 1))}>
              <Gavel aria-hidden="true" size={17} /> Dictar otra vez
            </m.button>
          </div>
        </div>

        <Pliego pasoActivo={pasoActivo} elegir={setPasoActivo} />
      </div>
    </Seccion>
  )
}
