import { Check, ChevronDown, Gavel } from 'lucide-react'
import { AnimatePresence, m } from 'motion/react'
import { useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import balanzaPliegoSvg from '../../assets/grabados/landing/balanza-pliego.svg?raw'
import { Mazo } from '../../components/brand/Mazo'
import { SelloSvg } from '../../components/motion/svgAssets'
import { NormBadge } from '../../components/ui/TraceabilityPrimitives'
import { formatDecimal, formatPeriodo, formatPesos } from '../../lib/format'
import { Esquineros, FileteDeSeccion, GrabadoTrazado } from './OrnamentosLanding'
import { valorDelPaso } from './ayudas'
import { HABER } from './ejemplo'
import { EASE_IMPRENTA, RESORTE_TACTIL, onPointerBrillo } from './movimientoLanding'
import { EncabezadoDeSeccion, Seccion } from './partes'
import { useEntraEnVista, usePausado, usePuedeAnimar } from './vista'

const TOPES = { ninguno: 'Ninguno', minimo: 'Sube al haber mínimo', maximo: 'Baja al haber máximo' } as const

const COMPONENTES = [
  { id: 'pbu', sigla: 'PBU', nombre: 'Prestación Básica Universal', valor: HABER.componentes.pbu, pasoIndice: 2 },
  { id: 'pc', sigla: 'PC', nombre: 'Prestación Compensatoria', valor: HABER.componentes.pc, pasoIndice: 3 },
  { id: 'pap', sigla: 'PAP', nombre: 'Prestación Adicional por Permanencia', valor: HABER.componentes.pap, pasoIndice: 4 },
] as const

function inclinacionBalanza(paso: number) {
  if (paso === 2) return { rotate: [0, -3, 1.4, 0], scale: 1 }
  if (paso === 3) return { rotate: [0, -1.8, 0.8, 0], scale: 1 }
  if (paso === 4) return { rotate: [0, 3, -1.4, 0], scale: 1 }
  if (paso === 6) return { rotate: 0, scale: [1, 1.03, 1] }
  return { rotate: 0, scale: 1 }
}

/**
 * «La cifra se dicta» (DESIGN.md §11.17): una lámina de emisión en dos paneles acoplados (veredicto nocturno y pliego
 * de trazabilidad en papel de valores). El mazo golpea en silencio al entrar en vista (con sonido solo al pulsar
 * «Dictar otra vez», §15.6). Balanza viva, doble eco, riel de progreso vertical y transición de foja.
 */
export function CifraDictada() {
  const veredictoRef = useRef<HTMLDivElement>(null)
  const enVista = useEntraEnVista(veredictoRef, { umbral: 0.15 })
  const pausado = usePausado(veredictoRef)
  const moverse = usePuedeAnimar({ conObservador: false })
  // El primer golpe llega con la vista; cada «Dictar otra vez» suma uno, ya con sonido.
  const [repeticiones, setRepeticiones] = useState(0)
  const golpe = (enVista ? 1 : 0) + repeticiones

  const pasos = HABER.trazabilidad
  const [pasoActivo, setPasoActivo] = useState(pasos.length - 1)
  const pasoVisible = pasos[pasoActivo] ?? pasos[pasos.length - 1]
  const esResultado = pasoActivo === pasos.length - 1
  const { pc, pap, total } = HABER.anios_computados

  function onPasoKeyDown(event: KeyboardEvent<HTMLButtonElement>, indice: number) {
    const moves: Record<string, number> = {
      ArrowDown: Math.min(pasos.length - 1, indice + 1),
      ArrowRight: Math.min(pasos.length - 1, indice + 1),
      ArrowUp: Math.max(0, indice - 1),
      ArrowLeft: Math.max(0, indice - 1),
      Home: 0,
      End: pasos.length - 1,
    }
    const next = moves[event.key]
    if (next === undefined) return
    event.preventDefault()
    setPasoActivo(next)
    const siguiente = event.currentTarget.closest('ol')?.querySelectorAll<HTMLButtonElement>('button')[next]
    siguiente?.focus()
  }

  return (
    <Seccion id="trazabilidad" tono="papel" titulo="cifra-titulo" className="landing-cifra">
      <div className="landing-contenedor">
        <div className="landing-cifra-cabeza">
          <EncabezadoDeSeccion id="cifra-titulo" rotulo="Un caso de ejemplo, ficticio" titulo="La cifra se dicta">
            <p>
              Una jubilación ordinaria con alta en {formatPeriodo(HABER.periodo_alta)}. Cada peso del haber se compone
              a la vista y queda respaldado por su fórmula, su norma y su fuente oficial.
            </p>
          </EncabezadoDeSeccion>
          <FileteDeSeccion />
        </div>

        <div className="landing-lamina">
          <Esquineros className="landing-lamina-esquineros" />

          <div
            ref={veredictoRef}
            className="landing-veredicto landing-lamina-veredicto result-primary"
            data-paused={pausado || undefined}
            onPointerMove={onPointerBrillo}
          >
            <span className="landing-lamina-brillo" aria-hidden="true" />
            <span className="landing-roseta-emision" aria-hidden="true" />
            {golpe > 0 && moverse && (
              <m.span
                key={`barrido-${golpe}`}
                className="landing-lamina-barrido"
                aria-hidden="true"
                initial={{ scaleX: 0, opacity: 0.85 }}
                animate={{ scaleX: 1, opacity: 0 }}
                transition={{ duration: 0.72, delay: 0.42, ease: EASE_IMPRENTA }}
              />
            )}

            <div className="landing-lamina-frontispicio" aria-hidden="true">
              <m.div
                className="landing-balanza-viva"
                animate={moverse ? inclinacionBalanza(pasoActivo) : undefined}
                transition={{ duration: 0.65, ease: EASE_IMPRENTA }}
              >
                <GrabadoTrazado svgRaw={balanzaPliegoSvg} viewBox="0 0 420 180" className="landing-balanza-pliego" />
              </m.div>
            </div>

            <div className="landing-lamina-cifra-bloque">
              <p className="landing-veredicto-rotulo">Haber inicial · jubilación ordinaria · {formatPeriodo(HABER.periodo_alta)}</p>
              {/* La cifra ya está en el documento con su valor final; solo se revela con el golpe. */}
              <span key={golpe} className="verdict-amount" data-arrive={golpe > 0 || undefined}
                data-espera={(moverse && golpe === 0) || undefined}>
                <m.span
                  key={`cifra-${golpe}`}
                  className="result-total tabular-amount"
                  initial={golpe > 0 && moverse ? { scale: 0.96 } : false}
                  animate={{ scale: 1 }}
                  transition={{ delay: 0.42, ...RESORTE_TACTIL }}
                >
                  {formatPesos(HABER.haber_inicial)}
                </m.span>
                <svg className="verdict-rubrica" viewBox="0 0 240 12" preserveAspectRatio="none" aria-hidden="true" focusable="false">
                  <path d="M2 8.5C38 3 70 10.5 108 6.5S176 2.5 238 7" pathLength={1} />
                </svg>
                {/* El sello va directo, sin `AnimatedAsset`: así el sitio no carga el runtime de los assets ni el elenco. */}
                <span className="animated-asset verdict-seal" data-asset="sello" data-state="impreso" aria-hidden="true">
                  <SelloSvg state="impreso" inputs={{}} text={`Datos de ${formatPeriodo(HABER.version_datos)}`} reduced={false} />
                </span>
              </span>
              {golpe > 0 && moverse && (
                <>
                  <m.span
                    key={`eco-1-${golpe}`}
                    className="landing-mazo-eco"
                    aria-hidden="true"
                    initial={{ scale: 0.35, opacity: 0.6 }}
                    animate={{ scale: 1.9, opacity: 0 }}
                    transition={{ duration: 0.72, delay: 0.42, ease: EASE_IMPRENTA }}
                  />
                  <m.span
                    key={`eco-2-${golpe}`}
                    className="landing-mazo-eco is-segundo"
                    aria-hidden="true"
                    initial={{ scale: 0.35, opacity: 0.42 }}
                    animate={{ scale: 2.35, opacity: 0 }}
                    transition={{ duration: 0.85, delay: 0.52, ease: EASE_IMPRENTA }}
                  />
                </>
              )}
              <Mazo golpe={golpe} sonar={repeticiones > 0} tamano={112} className="landing-mazo" />
            </div>

            <div className="landing-composicion-bloque">
              <div className="landing-composicion-cabeza">
                <span className="landing-composicion-titulo">Composición del haber</span>
                <span className="landing-composicion-ayuda">Elegí un tramo para inspeccionar su respaldo</span>
              </div>
              <div className="landing-composicion" role="group" aria-label="Componentes del haber inicial">
                {COMPONENTES.map((comp) => {
                  const activo = pasoActivo === comp.pasoIndice
                  return (
                    <m.button
                      key={comp.id}
                      type="button"
                      className="landing-composicion-tramo"
                      data-componente={comp.id}
                      data-activo={activo || undefined}
                      aria-pressed={activo}
                      aria-label={`${comp.nombre} (${comp.sigla}): ${formatPesos(comp.valor)}`}
                      style={{ '--tramo-peso': Number(comp.valor) } as CSSProperties}
                      whileHover={moverse ? { y: -2 } : undefined}
                      whileTap={moverse ? { scale: 0.98 } : undefined}
                      transition={RESORTE_TACTIL}
                      onClick={() => setPasoActivo(comp.pasoIndice)}
                    >
                      {activo && (
                        <m.span
                          layoutId="tramo-activo-halo"
                          className="landing-composicion-halo"
                          aria-hidden="true"
                          transition={RESORTE_TACTIL}
                        />
                      )}
                      <span className="landing-composicion-sigla">{comp.sigla}</span>
                      <span className="landing-composicion-monto tabular-amount">{formatPesos(comp.valor)}</span>
                    </m.button>
                  )
                })}
              </div>
            </div>

            <dl className="landing-veredicto-datos">
              <div>
                <dt>Promedio actualizado</dt>
                <dd className="tabular-amount">{formatPesos(HABER.promedio_actualizado)}</dd>
              </div>
              <div>
                <dt>Años computados</dt>
                <dd className="tabular-amount">{total} años: {pc} de PC y {pap} de PAP</dd>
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

            {HABER.neto_estimado && (
              <p className="landing-veredicto-neto">
                <span>Neto estimado:</span>{' '}
                <strong className="tabular-amount">{formatPesos(HABER.neto_estimado.neto)}</strong>{' '}
                <span>· descuenta <span className="tabular-amount">{formatPesos(HABER.neto_estimado.aporte_inssjp)}</span> de aporte al INSSJP</span>
              </p>
            )}

            <div className="landing-veredicto-pie">
              <ul className="landing-requisitos" aria-label="Requisitos">
                {HABER.requisitos.map((requisito) => (
                  <li key={requisito.requisito} data-cumple={requisito.cumple || undefined}>
                    {requisito.cumple && <Check aria-hidden="true" size={14} strokeWidth={2.4} />}
                    {requisito.requisito}: {requisito.cumple ? 'cumple' : 'no cumple'}
                  </li>
                ))}
              </ul>
              <m.button
                type="button"
                className="landing-secundario is-noche"
                whileTap={moverse ? { scale: 0.97 } : undefined}
                onClick={() => setRepeticiones((n) => n + 1)}
              >
                <Gavel aria-hidden="true" size={17} /> Dictar otra vez
              </m.button>
            </div>
          </div>

          <div className="landing-lamina-pliego">
            <div className="landing-pliego-cabeza">
              <div>
                <p className="landing-rotulo">Pliego de trazabilidad</p>
                <h3 className="landing-pliego-titulo">Cómo se llega al peso</h3>
              </div>
              <span className="landing-pliego-contador tabular-amount">
                Paso {String(pasoActivo + 1).padStart(2, '0')} de {String(pasos.length).padStart(2, '0')}
              </span>
            </div>

            <div className="landing-indice-marco">
              <span className="landing-indice-riel" aria-hidden="true">
                <m.span
                  className="landing-indice-riel-progreso"
                  animate={{ scaleY: (pasoActivo + 1) / pasos.length }}
                  transition={RESORTE_TACTIL}
                />
              </span>
              <ol className="landing-indice-pasos" aria-label="Pasos del cálculo">
                {pasos.map((paso, indice) => {
                  const activo = indice === pasoActivo
                  const ultimo = indice === pasos.length - 1
                  return (
                    <li key={paso.paso}>
                      <button
                        type="button"
                        className="landing-indice-item"
                        data-activo={activo || undefined}
                        data-resultado={ultimo || undefined}
                        aria-pressed={activo}
                        onClick={() => setPasoActivo(indice)}
                        onKeyDown={(event) => onPasoKeyDown(event, indice)}
                      >
                        {activo && (
                          <m.span
                            layoutId="paso-activo-indicador"
                            className="landing-indice-activo-bg"
                            data-resultado={ultimo || undefined}
                            aria-hidden="true"
                            transition={RESORTE_TACTIL}
                          />
                        )}
                        <span className="landing-indice-num tabular-amount">{String(indice + 1).padStart(2, '0')}</span>
                        <span className="landing-indice-nombre">
                          <span>{paso.paso}</span>
                          {ultimo && <span className="landing-paso-etiqueta">Resultado oficial</span>}
                        </span>
                        <span className="landing-indice-valor tabular-amount">{valorDelPaso(paso)}</span>
                      </button>
                    </li>
                  )
                })}
              </ol>
            </div>

            <AnimatePresence mode="wait" initial={false}>
              <m.article
                key={pasoActivo}
                className="landing-lamina-folio"
                aria-live="polite"
                aria-label={`Detalle del paso ${pasoActivo + 1}`}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2, ease: EASE_IMPRENTA }}
              >
                <m.span
                  className="landing-folio-barrido"
                  aria-hidden="true"
                  initial={{ scaleX: 0, opacity: 0.9 }}
                  animate={{ scaleX: 1, opacity: 0 }}
                  transition={{ duration: 0.55, ease: EASE_IMPRENTA }}
                />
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

            <details className="landing-pasos-todos">
              <summary>
                <ChevronDown aria-hidden="true" size={16} className="landing-pasos-chevron" />
                <span>Ver los {pasos.length} pasos desplegados</span>
              </summary>
              <ol className="landing-pasos landing-pasos-compacto">
                {pasos.map((paso, indice) => {
                  const ultimo = indice === pasos.length - 1
                  return (
                    <li key={paso.paso} className="landing-paso">
                      <span className="landing-paso-numero" aria-hidden="true">{String(indice + 1).padStart(2, '0')}</span>
                      <div className="landing-paso-cuerpo">
                        <div className="landing-paso-cabeza">
                          <div className="landing-paso-titulo-grupo">
                            <h4 className="landing-paso-nombre">{paso.paso}</h4>
                            {ultimo && <span className="landing-paso-etiqueta">Resultado oficial</span>}
                          </div>
                          <p className="landing-paso-valor tabular-amount">{valorDelPaso(paso)}</p>
                        </div>
                        <p className="landing-paso-formula"><code>{paso.formula}</code></p>
                        <NormBadge norma={paso.norma} fuente={paso.fuente} fuenteUrl={paso.fuente_url} />
                      </div>
                    </li>
                  )
                })}
              </ol>
            </details>
          </div>
        </div>
      </div>
    </Seccion>
  )
}
