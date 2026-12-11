import { ChevronDown } from 'lucide-react'
import { AnimatePresence, m, useScroll, useTransform } from 'motion/react'
import { useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import compasEscalasSvg from '../../assets/grabados/landing/compas-escalas.svg?raw'
import { formatDecimal, formatPeriodo, formatPesos } from '../../lib/format'
import { movimientoPermitido } from '../../lib/movimiento'
import { FileteDeSeccion, GrabadoTrazado } from './OrnamentosLanding'
import { COMPARATIVO, LIQUIDACION } from './ejemplo'
import { EASE_IMPRENTA, RESORTE_TACTIL } from './movimientoLanding'
import { EncabezadoDeSeccion, Seccion } from './partes'
import { useEntraEnVista, usePausado } from './vista'

/** El lienzo del gráfico, en unidades del SVG. */
const ANCHO = 640
const ALTO = 260
const MARGEN = { arriba: 18, abajo: 34, izquierda: 78, derecha: 14 }

const MESES = LIQUIDACION.meses
const PRIMERO = MESES[0].periodo
const ULTIMO = MESES[MESES.length - 1].periodo
const PISO = ALTO - MARGEN.abajo
const PASO = (ANCHO - MARGEN.izquierda - MARGEN.derecha) / MESES.length

const VALORES = MESES.flatMap((mes) => [mes.haber_cobrado, mes.haber_reajustado])
const MINIMO_STR = VALORES.reduce((a, b) => (Number(a) <= Number(b) ? a : b))
const MAXIMO_STR = VALORES.reduce((a, b) => (Number(a) >= Number(b) ? a : b))
const MINIMO = Number(MINIMO_STR) * 0.9
const MAXIMO = Number(MAXIMO_STR) * 1.04

const yDe = (importe: number) => MARGEN.arriba + (1 - (importe - MINIMO) / (MAXIMO - MINIMO)) * (PISO - MARGEN.arriba)

/** Coordenadas visuales de cada mes; los importes que se leen salen literales del ejemplo dorado. */
const PUNTOS = MESES.map((mes, indice) => {
  const x0 = MARGEN.izquierda + indice * PASO
  const x1 = x0 + PASO
  return {
    x0,
    x1,
    xCentro: x0 + PASO / 2,
    yLegal: yDe(Number(mes.haber_cobrado)),
    yJudicial: yDe(Number(mes.haber_reajustado)),
  }
})

function trazadoEscalera(clave: 'yLegal' | 'yJudicial') {
  return PUNTOS.map((punto, indice) =>
    `${indice === 0 ? 'M' : 'L'}${punto.x0.toFixed(1)} ${punto[clave].toFixed(1)}H${punto.x1.toFixed(1)}`,
  ).join('')
}

const LEGAL = trazadoEscalera('yLegal')
const JUDICIAL = trazadoEscalera('yJudicial')
const BRECHA = [
  JUDICIAL,
  ...PUNTOS.slice().reverse().map((punto) => `L${punto.x1.toFixed(1)} ${punto.yLegal.toFixed(1)}H${punto.x0.toFixed(1)}`),
  'Z',
].join('')

const Y_MIN = yDe(Number(MINIMO_STR))
const Y_MAX = yDe(Number(MAXIMO_STR))

/** Los pasos de la traza que dan la norma de cada total, por su nombre. */
function normaDe(nombre: string) {
  return LIQUIDACION.trazabilidad.find((paso) => paso.paso === nombre)?.norma
}

const TOTALES = [
  { rotulo: 'Diferencias', monto: LIQUIDACION.totales.capital, norma: normaDe('Capital') },
  { rotulo: 'Intereses a tasa pasiva', monto: LIQUIDACION.totales.intereses, norma: normaDe('Intereses a tasa pasiva') },
  { rotulo: 'Total a cobrar', monto: LIQUIDACION.totales.total, norma: normaDe('Total a cobrar') },
]

const ESCENARIOS = COMPARATIVO.escenarios.filter((e) => e.disponible && e.totales)
const MAX_COMPARATIVO = Math.max(1, ...ESCENARIOS.map((e) => Number(e.totales?.total ?? 0)))
const ESCENARIO_INICIAL = Math.max(0, ESCENARIOS.findIndex((e) => e.nombre === COMPARATIVO.mayor_total))

type VistaOficial = 'liquidacion' | 'comparativo'

/**
 * «Oficial y judicial, lado a lado» (DESIGN.md §11.17): compás vivo ligado al scroll, curvas dibujadas con `pathLength`,
 * anillo sonar en el marcador judicial y selector segmentado (`layoutId`) hacia el comparativo de cuatro escenarios
 * reales (`contracts/ejemplos/comparativo.resultado.json`). Solo usa números para coordenadas y largos de barra.
 */
export function OficialYJudicial() {
  const baseId = useId().replace(/[^a-zA-Z0-9-]/g, '')
  const grillaRef = useRef<HTMLDivElement>(null)
  const enVista = useEntraEnVista(grillaRef, { umbral: 0.12 })
  const pausado = usePausado(grillaRef)
  const [puedeAnimar] = useState(
    () => typeof IntersectionObserver !== 'undefined' && typeof window.matchMedia === 'function' && movimientoPermitido(),
  )
  const { scrollYProgress } = useScroll({ target: grillaRef, offset: ['start end', 'end start'] })
  const yCompas = useTransform(scrollYProgress, [0, 1], [-14, 14])
  const rotarCompas = useTransform(scrollYProgress, [0, 1], [-4.5, 4.5])

  const [vista, setVista] = useState<VistaOficial>('liquidacion')
  const svgRef = useRef<SVGSVGElement>(null)
  const [activo, setActivo] = useState<number | null>(null)
  const [escenarioIdx, setEscenarioIdx] = useState<number>(ESCENARIO_INICIAL)

  const indiceVisible = activo ?? MESES.length - 1
  const mesVisible = MESES[indiceVisible]
  const puntoVisible = PUNTOS[indiceVisible]
  const escenarioActivo = ESCENARIOS[escenarioIdx] ?? ESCENARIOS[0]

  function indiceEn(clientX: number) {
    const rect = svgRef.current?.getBoundingClientRect()
    if (!rect || rect.width <= 0) return undefined
    const xSvg = ((clientX - rect.left) / rect.width) * ANCHO
    const fraccion = (xSvg - MARGEN.izquierda) / (ANCHO - MARGEN.izquierda - MARGEN.derecha)
    return Math.max(0, Math.min(MESES.length - 1, Math.floor(fraccion * MESES.length)))
  }

  function onPointer(event: PointerEvent<HTMLDivElement>) {
    const indice = indiceEn(event.clientX)
    if (indice !== undefined) setActivo(indice)
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape') {
      setActivo(null)
      return
    }
    const moves: Record<string, (indice: number) => number> = {
      ArrowRight: (indice) => Math.min(MESES.length - 1, indice + 1),
      ArrowLeft: (indice) => Math.max(0, indice - 1),
      Home: () => 0,
      End: () => MESES.length - 1,
    }
    const move = moves[event.key]
    if (!move) return
    event.preventDefault()
    setActivo((prev) => move(prev ?? MESES.length - 1))
  }

  function onTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, actual: VistaOficial) {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return
    event.preventDefault()
    const next: VistaOficial = actual === 'liquidacion' ? 'comparativo' : 'liquidacion'
    setVista(next)
    const otro = event.currentTarget.parentElement?.querySelector<HTMLButtonElement>(`[data-vista="${next}"]`)
    otro?.focus()
  }

  const lecturaViva = activo !== null
    ? `${formatPeriodo(mesVisible.periodo)}: cobrado ${formatPesos(mesVisible.haber_cobrado)}, sentencia ${formatPesos(mesVisible.haber_reajustado)}, diferencia ${formatPesos(mesVisible.diferencia)}`
    : ''

  return (
    <Seccion id="oficial-y-judicial" tono="noche" titulo="oficial-titulo" className="landing-oficial">
      <div ref={grillaRef} className="landing-contenedor landing-oficial-grilla">
        <div className="landing-oficial-texto">
          <m.div
            className="landing-oficial-compas"
            aria-hidden="true"
            style={puedeAnimar ? { y: yCompas, rotate: rotarCompas } : undefined}
          >
            <GrabadoTrazado svgRaw={compasEscalasSvg} viewBox="0 0 520 320" modo="revelado" />
          </m.div>
          <EncabezadoDeSeccion id="oficial-titulo" rotulo="Movilidad y liquidación de sentencias" titulo="Oficial y judicial, lado a lado">
            <p>
              Contrastá en el mismo caso lo que liquida ANSES con la movilidad legal y lo que ordena cada fallo judicial
              ({formatPeriodo(PRIMERO)} a {formatPeriodo(ULTIMO)} en Badaro, o cuatro escenarios con ISBIC y Ley 27.426).
            </p>
          </EncabezadoDeSeccion>
          <FileteDeSeccion tono="noche" />
        </div>

        <div className="landing-oficial-panel">
          <div className="landing-tabs" role="tablist" aria-label="Vista de ejemplo oficial y judicial">
            <button
              id={`${baseId}-tab-liq`}
              type="button"
              role="tab"
              data-vista="liquidacion"
              aria-selected={vista === 'liquidacion'}
              aria-controls={`${baseId}-panel-liq`}
              tabIndex={vista === 'liquidacion' ? 0 : -1}
              onClick={() => setVista('liquidacion')}
              onKeyDown={(e) => onTabKeyDown(e, 'liquidacion')}
            >
              {vista === 'liquidacion' && (
                <m.span layoutId="oficial-tab-indicador" className="landing-tabs-indicador" aria-hidden="true" transition={RESORTE_TACTIL} />
              )}
              <span className="landing-tab-texto">Liquidación mes a mes (Badaro)</span>
            </button>
            <button
              id={`${baseId}-tab-comp`}
              type="button"
              role="tab"
              data-vista="comparativo"
              aria-selected={vista === 'comparativo'}
              aria-controls={`${baseId}-panel-comp`}
              tabIndex={vista === 'comparativo' ? 0 : -1}
              onClick={() => setVista('comparativo')}
              onKeyDown={(e) => onTabKeyDown(e, 'comparativo')}
            >
              {vista === 'comparativo' && (
                <m.span layoutId="oficial-tab-indicador" className="landing-tabs-indicador" aria-hidden="true" transition={RESORTE_TACTIL} />
              )}
              <span className="landing-tab-texto">Comparar {ESCENARIOS.length} escenarios</span>
            </button>
          </div>

          <AnimatePresence mode="wait" initial={false}>
            {vista === 'liquidacion' ? (
              <m.figure
                key="liquidacion"
                id={`${baseId}-panel-liq`}
                role="tabpanel"
                aria-labelledby={`${baseId}-tab-liq`}
                className="landing-grafico"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.24, ease: EASE_IMPRENTA }}
              >
                <ul className="landing-grafico-leyenda">
                  <li data-serie="legal"><span aria-hidden="true" /> Lo cobrado · movilidad legal</li>
                  <li data-serie="judicial"><span aria-hidden="true" /> Lo que manda la sentencia</li>
                </ul>
                <div
                  className="landing-grafico-lienzo"
                  role="group"
                  tabIndex={0}
                  aria-label={`Evolución mensual de ${formatPeriodo(PRIMERO)} a ${formatPeriodo(ULTIMO)}. Usá las flechas izquierda y derecha o tocá un mes para ver sus importes.`}
                  onPointerMove={onPointer}
                  onPointerDown={onPointer}
                  onPointerLeave={(event) => { if (event.pointerType === 'mouse') setActivo(null) }}
                  onKeyDown={onKeyDown}
                  onBlur={() => setActivo(null)}
                >
                  <svg ref={svgRef} viewBox={`0 0 ${ANCHO} ${ALTO}`} aria-hidden="true" focusable="false">
                    <defs>
                      <clipPath id={`${baseId}-clip-judicial`}>
                        <m.rect
                          x={0}
                          y={0}
                          height={ALTO}
                          initial={puedeAnimar ? { width: 0 } : { width: ANCHO }}
                          animate={!puedeAnimar || enVista ? { width: ANCHO } : { width: 0 }}
                          transition={{ duration: 0.95, delay: 0.16, ease: EASE_IMPRENTA }}
                        />
                      </clipPath>
                    </defs>
                    <line className="landing-grafico-guia" x1={MARGEN.izquierda} x2={ANCHO - MARGEN.derecha} y1={Y_MAX} y2={Y_MAX} />
                    <line className="landing-grafico-guia" x1={MARGEN.izquierda} x2={ANCHO - MARGEN.derecha}
                      y1={(Y_MAX + Y_MIN) / 2} y2={(Y_MAX + Y_MIN) / 2} />
                    <line className="landing-grafico-guia" x1={MARGEN.izquierda} x2={ANCHO - MARGEN.derecha} y1={Y_MIN} y2={Y_MIN} />
                    <line className="landing-grafico-eje" x1={MARGEN.izquierda} x2={ANCHO - MARGEN.derecha} y1={PISO} y2={PISO} />

                    <text className="landing-grafico-y" x={MARGEN.izquierda - 8} y={Y_MAX + 4} textAnchor="end">{formatPesos(MAXIMO_STR)}</text>
                    <text className="landing-grafico-y" x={MARGEN.izquierda - 8} y={Y_MIN + 4} textAnchor="end">{formatPesos(MINIMO_STR)}</text>

                    {activo !== null && (
                      <rect className="landing-grafico-banda" x={puntoVisible.x0} y={MARGEN.arriba} width={PASO} height={PISO - MARGEN.arriba} />
                    )}

                    <path className="landing-grafico-area" d={`${LEGAL}V${PISO}H${MARGEN.izquierda}Z`} />
                    <m.path
                      className="landing-grafico-brecha"
                      d={BRECHA}
                      initial={puedeAnimar ? { opacity: 0 } : false}
                      animate={!puedeAnimar || enVista ? { opacity: 0.15 } : { opacity: 0 }}
                      transition={{ duration: 0.5, delay: 0.45, ease: EASE_IMPRENTA }}
                    />
                    <g className="landing-grafico-curvas">
                      <m.path
                        className="landing-grafico-legal"
                        d={LEGAL}
                        initial={puedeAnimar ? { pathLength: 0, opacity: 0.4 } : false}
                        animate={!puedeAnimar || enVista ? { pathLength: 1, opacity: 1 } : { pathLength: 0, opacity: 0.4 }}
                        transition={{ duration: 0.85, ease: EASE_IMPRENTA }}
                      />
                      <path
                        className="landing-grafico-judicial"
                        d={JUDICIAL}
                        clipPath={`url(#${baseId}-clip-judicial)`}
                      />
                      {puedeAnimar && (
                        <m.circle
                          className="landing-grafico-sonar"
                          cx={puntoVisible.xCentro}
                          cy={puntoVisible.yJudicial}
                          r={7}
                          initial={false}
                          animate={!pausado ? { scale: [1, 2.2], opacity: [0.65, 0] } : { scale: 1, opacity: 0 }}
                          transition={!pausado ? { duration: 1.8, repeat: Infinity, ease: 'easeOut' } : { duration: 0.2 }}
                        />
                      )}
                      <rect className="landing-grafico-punto is-judicial"
                        x={puntoVisible.xCentro - 4.5} y={puntoVisible.yJudicial - 4.5} width={9} height={9} rx={1.5} />
                      <circle className="landing-grafico-punto is-legal" cx={puntoVisible.xCentro} cy={puntoVisible.yLegal} r={4.5} />
                    </g>

                    <text className="landing-grafico-mes" x={MARGEN.izquierda} y={ALTO - 10}>{formatPeriodo(PRIMERO)}</text>
                    <text className="landing-grafico-mes" x={ANCHO - MARGEN.derecha} y={ALTO - 10} textAnchor="end">{formatPeriodo(ULTIMO)}</text>
                  </svg>
                  <p className="visually-hidden" aria-live="polite">{lecturaViva}</p>
                </div>

                <div className="landing-grafico-lectura">
                  <m.span
                    key={mesVisible.periodo}
                    className="landing-grafico-lectura-mes"
                    initial={puedeAnimar ? { opacity: 0.5, y: 3 } : false}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.16, ease: EASE_IMPRENTA }}
                  >
                    {activo === null ? `Último mes · ${formatPeriodo(mesVisible.periodo)}` : formatPeriodo(mesVisible.periodo)}
                  </m.span>
                  <dl className="landing-grafico-lectura-datos">
                    <div>
                      <dt>Cobrado</dt>
                      <dd className="tabular-amount">{formatPesos(mesVisible.haber_cobrado)}</dd>
                    </div>
                    <div>
                      <dt>Sentencia</dt>
                      <dd className="tabular-amount">{formatPesos(mesVisible.haber_reajustado)}</dd>
                    </div>
                    <div>
                      <dt>Diferencia</dt>
                      <dd className="tabular-amount">{formatPesos(mesVisible.diferencia)}</dd>
                    </div>
                    <div>
                      <dt>Interés</dt>
                      <dd className="tabular-amount">{formatPesos(mesVisible.interes)}</dd>
                    </div>
                  </dl>
                </div>
                <figcaption className="visually-hidden">Haber mensual de la liquidación de ejemplo</figcaption>

                <dl className="landing-totales">
                  {TOTALES.map(({ rotulo, monto, norma }) => (
                    <div key={rotulo}>
                      <dt>{rotulo}</dt>
                      <dd className="tabular-amount">{formatPesos(monto)}</dd>
                      {norma && <dd className="landing-totales-norma">{norma}</dd>}
                    </div>
                  ))}
                </dl>

                <details className="landing-meses">
                  <summary>
                    <ChevronDown aria-hidden="true" size={16} className="landing-meses-chevron" />
                    <span>Ver los {MESES.length} meses</span>
                  </summary>
                  <div className="landing-meses-marco">
                    <table>
                      <caption className="visually-hidden">Haber cobrado, haber de la sentencia y diferencia de cada mes</caption>
                      <thead>
                        <tr><th scope="col">Mes</th><th scope="col">Cobrado</th><th scope="col">Sentencia</th><th scope="col">Diferencia</th></tr>
                      </thead>
                      <tbody>
                        {MESES.map((mes) => (
                          <tr key={mes.periodo}>
                            <th scope="row">{formatPeriodo(mes.periodo)}</th>
                            <td className="tabular-amount">{formatPesos(mes.haber_cobrado)}</td>
                            <td className="tabular-amount">{formatPesos(mes.haber_reajustado)}</td>
                            <td className="tabular-amount">{formatPesos(mes.diferencia)}</td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr>
                          <th scope="row" colSpan={3}>Total diferencias (capital)</th>
                          <td className="tabular-amount">{formatPesos(LIQUIDACION.totales.capital)}</td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </details>
              </m.figure>
            ) : (
              <m.div
                key="comparativo"
                id={`${baseId}-panel-comp`}
                role="tabpanel"
                aria-labelledby={`${baseId}-tab-comp`}
                className="landing-comparativo"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.24, ease: EASE_IMPRENTA }}
              >
                <div className="landing-comparativo-cabeza">
                  <p className="landing-comparativo-caso">
                    Mismo caso de ejemplo ({formatPeriodo(COMPARATIVO.periodo_alta)} a {formatPeriodo(COMPARATIVO.periodo_hasta)})
                  </p>
                  <p className="landing-comparativo-cobrado">
                    Cobrado estimado ANSES: <strong className="tabular-amount">{formatPesos(COMPARATIVO.cobrado_final)}</strong>
                  </p>
                </div>

                <ul className="landing-escenarios" aria-label="Escenarios comparados">
                  {ESCENARIOS.map((escenario, indice) => {
                    const esOficial = escenario.criterio_actualizacion === 'oficial'
                    const esMayor = escenario.nombre === COMPARATIVO.mayor_total
                    const activoEsc = indice === escenarioIdx
                    const total = escenario.totales?.total ?? '0.00'
                    const haberFinal = escenario.haber_final ?? '0.00'
                    const proporcion = Number(total) / MAX_COMPARATIVO
                    const tieneDif = Boolean(escenario.diferencia_porcentual && escenario.diferencia_porcentual !== '0.00')
                    return (
                      <li key={escenario.nombre}>
                        <button
                          type="button"
                          className="landing-escenario-btn"
                          data-serie={esOficial ? 'legal' : 'judicial'}
                          data-activo={activoEsc || undefined}
                          aria-pressed={activoEsc}
                          onClick={() => setEscenarioIdx(indice)}
                        >
                          {activoEsc && (
                            <m.span
                              layoutId="escenario-activo-borde"
                              className="landing-escenario-borde"
                              aria-hidden="true"
                              transition={RESORTE_TACTIL}
                            />
                          )}
                          <div className="landing-escenario-top">
                            <span className="landing-escenario-nombre">
                              <span>{escenario.nombre}</span>
                              {esOficial && <span className="landing-escenario-tag is-oficial">Criterio legal</span>}
                              {esMayor && <span className="landing-escenario-tag is-mayor">Mayor retroactivo</span>}
                            </span>
                            <span className="landing-escenario-total tabular-amount">{formatPesos(total)}</span>
                          </div>
                          <div className="landing-escenario-pista" aria-hidden="true">
                            <m.span
                              className="landing-escenario-barra"
                              initial={{ scaleX: 0 }}
                              animate={{ scaleX: proporcion }}
                              transition={{ duration: 0.58, delay: indice * 0.07, ease: EASE_IMPRENTA }}
                            />
                            {esMayor && puedeAnimar && (
                              <m.span
                                className="landing-escenario-brillo"
                                aria-hidden="true"
                                initial={{ x: '-110%', opacity: 0 }}
                                animate={{ x: '130%', opacity: [0, 0.85, 0] }}
                                transition={{ duration: 0.9, delay: 0.72, ease: EASE_IMPRENTA }}
                              />
                            )}
                          </div>
                          <div className="landing-escenario-meta">
                            <span>Haber a {formatPeriodo(COMPARATIVO.periodo_hasta)}: <strong className="tabular-amount">{formatPesos(haberFinal)}</strong></span>
                            {tieneDif ? (
                              <span className="landing-escenario-pct tabular-amount">+{formatDecimal(escenario.diferencia_porcentual!)} %</span>
                            ) : (
                              <span>Sin retroactivo</span>
                            )}
                          </div>
                        </button>
                      </li>
                    )
                  })}
                </ul>

                <AnimatePresence mode="wait" initial={false}>
                  <m.article
                    key={escenarioActivo.nombre}
                    className="landing-escenario-detalle"
                    aria-live="polite"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.18, ease: EASE_IMPRENTA }}
                  >
                    <p className="landing-escenario-desc">{escenarioActivo.descripcion}</p>
                    <dl className="landing-escenario-desglose">
                      <div>
                        <dt>Capital</dt>
                        <dd className="tabular-amount">{formatPesos(escenarioActivo.totales?.capital ?? '0.00')}</dd>
                      </div>
                      <div>
                        <dt>Intereses</dt>
                        <dd className="tabular-amount">{formatPesos(escenarioActivo.totales?.intereses ?? '0.00')}</dd>
                      </div>
                      <div>
                        <dt>Diferencia mensual</dt>
                        <dd className="tabular-amount">{formatPesos(escenarioActivo.diferencia_mensual ?? '0.00')}</dd>
                      </div>
                      <div>
                        <dt>Haber inicial</dt>
                        <dd className="tabular-amount">{formatPesos(escenarioActivo.haber_inicial ?? '0.00')}</dd>
                      </div>
                    </dl>
                  </m.article>
                </AnimatePresence>

                {COMPARATIVO.no_aplican.length > 0 && (
                  <div className="landing-no-aplican">
                    <p className="landing-no-aplican-titulo">Escenarios que no aplican a este caso</p>
                    <ul>
                      {COMPARATIVO.no_aplican.map((item) => (
                        <li key={item.nombre}>
                          <strong>{item.nombre}:</strong> {item.motivo}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </m.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </Seccion>
  )
}
