import { ArrowRight, Check, Copy, Fingerprint, RotateCcw, ShieldCheck } from 'lucide-react'
import { AnimatePresence, m } from 'motion/react'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { ShellLink } from '../../components/layout/ShellLink'
import { formatIsoDate, formatPeriodo } from '../../lib/format'
import { movimientoPermitido } from '../../lib/movimiento'
import { BotonMagnetico, RevelaBloque, TarjetaInclinada } from './MotionLanding'
import { Esquineros, FileteDeSeccion } from './OrnamentosLanding'
import { abreviarHuella } from './ayudas'
import { CONSTANCIA, VERIFICACION } from './ejemplo'
import { EASE_IMPRENTA } from './movimientoLanding'
import { EncabezadoDeSeccion, Seccion } from './partes'

// El QR (con su codificador) llega aparte: está lejos del héroe y su lugar queda reservado.
const CodigoQr = lazy(() => import('../../components/ui/CodigoQr').then((m) => ({ default: m.CodigoQr })))

const CALCULOS: Record<string, string> = {
  haber_inicial: 'Haber inicial',
  movilidad: 'Movilidad',
  liquidacion: 'Liquidación de sentencia',
  retiro_invalidez: 'Retiro por invalidez',
  pension: 'Pensión por fallecimiento',
  moratoria: 'Moratoria',
}

/** La fecha y la hora de la constancia, como las escribe el servidor (ISO con su huso): solo se reordenan. */
function emitida(creada: string) {
  return `${formatIsoDate(creada.slice(0, 10))}, ${creada.slice(11, 16)} h`
}

/** Si la constancia es la primera del estudio, su huella anterior es todo ceros. */
const ES_LA_PRIMERA = /^sha256:0+$/.test(CONSTANCIA.huella_anterior)

type FaseComprobacion = 'reposo' | 'escaneando' | 'encadenando' | 'verificada'

/**
 * «Una constancia que el juzgado puede comprobar» (DESIGN.md §11.17): certificado 3D foil con visor QR, pulso
 * viajero en la cadena de huellas, sello de lacre reactivo y apertura trazada de `contracts/ejemplos/verificacion.json`.
 */
export function ConstanciaDeEjemplo() {
  const [copiado, setCopiado] = useState(false)
  const [fase, setFase] = useState<FaseComprobacion>('reposo')
  const temporizadorCopia = useRef<number | undefined>(undefined)
  const timersVerificacion = useRef<number[]>([])

  function limpiarTimersVerificacion() {
    for (const id of timersVerificacion.current) window.clearTimeout(id)
    timersVerificacion.current = []
  }

  useEffect(() => () => {
    window.clearTimeout(temporizadorCopia.current)
    limpiarTimersVerificacion()
  }, [])

  async function copiarCodigo() {
    try {
      await navigator.clipboard?.writeText(CONSTANCIA.codigo_verificacion)
      setCopiado(true)
      window.clearTimeout(temporizadorCopia.current)
      temporizadorCopia.current = window.setTimeout(() => setCopiado(false), 2000)
    } catch {
      // Sin acceso al portapapeles en este entorno.
    }
  }

  function simularComprobacion() {
    limpiarTimersVerificacion()
    if (!movimientoPermitido()) {
      setFase('verificada')
      return
    }
    setFase('escaneando')
    const t1 = window.setTimeout(() => setFase('encadenando'), 450)
    const t2 = window.setTimeout(() => setFase('verificada'), 1100)
    timersVerificacion.current = [t1, t2]
  }

  const firmaVerificada = VERIFICACION.registro_integro && VERIFICACION.firma_valida

  return (
    <Seccion id="constancia" tono="noche" titulo="constancia-titulo" className="landing-constancia">
      <div className="landing-contenedor landing-constancia-grilla">
        <div className="landing-constancia-texto">
          <div className="landing-constancia-cabeza-sec">
            <EncabezadoDeSeccion id="constancia-titulo" rotulo="Constancias selladas" titulo="Una constancia que el juzgado puede comprobar">
              <p>
                Al guardar un cálculo, el servidor de Iusia lo vuelve a correr y emite una constancia: la fecha, las
                versiones del motor y de los datos, las huellas de lo que se pidió y de lo que se respondió, y una firma
                Ed25519. Cada constancia se encadena con la anterior del estudio, y el registro no admite cambios ni
                borrados.
              </p>
            </EncabezadoDeSeccion>
            <FileteDeSeccion tono="noche" />
          </div>
          <ul className="landing-garantias">
            <li>
              <ShieldCheck aria-hidden="true" size={18} />
              <span>Con el código o el QR, un juzgado, un perito o la contraparte la comprueban en Iusia, sin cuenta.</span>
            </li>
            <li>
              <Fingerprint aria-hidden="true" size={18} />
              <span>La verificación no muestra datos de la persona ni importes: la fecha, el cálculo, las versiones, las huellas y si la firma es válida.</span>
            </li>
          </ul>
          <BotonMagnetico>
            <ShellLink to="/verificacion" className="landing-secundario is-noche">
              Verificar una constancia <ArrowRight aria-hidden="true" size={18} />
            </ShellLink>
          </BotonMagnetico>
        </div>

        <RevelaBloque delay={0.08} y={18}>
          <TarjetaInclinada maxGrados={3.2} className="landing-constancia-tilt">
            <article className="landing-constancia-hoja" aria-label="Constancia de ejemplo" data-comprobacion={fase}>
              <span className="landing-constancia-foil" aria-hidden="true" />
              <Esquineros className="landing-constancia-esquineros" />
              {/* El sello de lacre, con la columna de la marca en relieve. */}
              <span className="landing-constancia-lacre" aria-hidden="true" data-verificada={fase === 'verificada' || undefined}>
                <svg viewBox="0 0 64 64" focusable="false">
                  <circle cx="32" cy="32" r="27" className="landing-lacre-cordon" />
                  <rect x="18" y="45" width="28" height="4" rx="1" />
                  <path d="M22.5 41h19l1.8 4H20.7z" />
                  <rect x="24.2" y="22.6" width="15.6" height="18.4" />
                  <path d="M21.3 19.4h21.4l-2.6 3.2H23.9z" />
                  <rect x="18" y="15" width="28" height="4.4" rx="1" />
                </svg>
              </span>
              <div className="landing-constancia-cabeza">
                <p className="landing-rotulo">Constancia de cálculo · ejemplo</p>
                <p className="landing-constancia-calculo">{CALCULOS[CONSTANCIA.calculo] ?? CONSTANCIA.calculo}</p>
              </div>
              <div className="landing-constancia-cuerpo">
                <dl className="landing-constancia-datos">
                  <div>
                    <dt>Código de verificación</dt>
                    <dd className="landing-constancia-codigo-fila">
                      <span className="landing-codigo">{CONSTANCIA.codigo_verificacion}</span>
                      <button type="button" className="landing-copiar" onClick={copiarCodigo} data-copiado={copiado || undefined}>
                        {copiado ? <Check aria-hidden="true" size={14} /> : <Copy aria-hidden="true" size={14} />}
                        <span>{copiado ? 'Copiado' : 'Copiar código'}</span>
                      </button>
                    </dd>
                  </div>
                  <div>
                    <dt>Emitida</dt>
                    <dd>{emitida(CONSTANCIA.creada)}</dd>
                  </div>
                  <div>
                    <dt>Motor</dt>
                    <dd>{CONSTANCIA.version_motor} · {CONSTANCIA.commit}</dd>
                  </div>
                  <div>
                    <dt>Datos</dt>
                    <dd>{formatPeriodo(CONSTANCIA.version_datos)}</dd>
                  </div>
                  <div className="landing-constancia-firma-bloque">
                    <dt>Firma</dt>
                    <dd className="landing-codigo landing-constancia-firma" title={CONSTANCIA.firma}>{abreviarHuella(CONSTANCIA.firma)}</dd>
                  </div>
                </dl>
                <div className="landing-constancia-qr-marco" data-escaneando={fase === 'escaneando' || undefined}>
                  {fase === 'escaneando' && <span className="landing-qr-visor" aria-hidden="true" />}
                  <Suspense fallback={<span className="codigo-qr landing-constancia-qr" aria-hidden="true" />}>
                    <CodigoQr valor={CONSTANCIA.verificacion_url} etiqueta={`Código QR para verificar la constancia ${CONSTANCIA.codigo_verificacion}`}
                      className="landing-constancia-qr" />
                  </Suspense>
                </div>
              </div>

              <div className="landing-cadena" data-encadenando={(fase === 'encadenando' || fase === 'verificada') || undefined}>
                <p className="landing-cadena-rotulo">La cadena de huellas</p>
                <svg className="landing-cadena-guilloche" viewBox="0 0 600 40" preserveAspectRatio="none" aria-hidden="true" focusable="false">
                  <path d="M0 20 C 25 2, 50 2, 75 20 S 125 38, 150 20 S 200 2, 225 20 S 275 38, 300 20 S 350 2, 375 20 S 425 38, 450 20 S 500 2, 525 20 S 575 38, 600 20" pathLength={1} />
                  <path d="M0 20 C 25 38, 50 38, 75 20 S 125 2, 150 20 S 200 38, 225 20 S 275 2, 300 20 S 350 38, 375 20 S 425 2, 450 20 S 500 38, 525 20 S 575 2, 600 20" pathLength={1} />
                  <path className="landing-cadena-pulso" d="M0 20 C 25 2, 50 2, 75 20 S 125 38, 150 20 S 200 2, 225 20 S 275 38, 300 20 S 350 2, 375 20 S 425 38, 450 20 S 500 2, 525 20 S 575 38, 600 20" pathLength={1} />
                </svg>
                <ol className="landing-cadena-eslabones">
                  <li>
                    <span className="landing-cadena-sello" aria-hidden="true" />
                    <span className="landing-cadena-nombre">Anterior</span>
                    <code title={CONSTANCIA.huella_anterior}>{abreviarHuella(CONSTANCIA.huella_anterior)}</code>
                    {ES_LA_PRIMERA && <span className="landing-cadena-nota">Es la primera del estudio</span>}
                  </li>
                  <li data-actual>
                    <span className="landing-cadena-sello" aria-hidden="true" />
                    <span className="landing-cadena-nombre">Esta constancia</span>
                    <code title={CONSTANCIA.huella_registro}>{abreviarHuella(CONSTANCIA.huella_registro)}</code>
                  </li>
                  <li data-proxima>
                    <span className="landing-cadena-sello" aria-hidden="true" />
                    <span className="landing-cadena-nombre">Firma Ed25519</span>
                    <span className="landing-cadena-nota">
                      {fase === 'verificada' ? 'Integridad y clave pública verificadas' : 'Encadena la próxima emisión'}
                    </span>
                  </li>
                </ol>
              </div>

              <div className="landing-constancia-comprobacion">
                <div className="landing-constancia-acciones">
                  <button
                    type="button"
                    className="landing-simular-btn"
                    onClick={simularComprobacion}
                    disabled={fase === 'escaneando' || fase === 'encadenando'}
                  >
                    {fase === 'verificada'
                      ? <><RotateCcw aria-hidden="true" size={15} /> Volver a simular comprobación</>
                      : <><ShieldCheck aria-hidden="true" size={15} /> {fase === 'reposo' ? 'Simular comprobación' : 'Comprobando huellas…'}</>}
                  </button>
                  <span className="landing-constancia-ejemplo-aviso">Ejemplo ficticio del contrato</span>
                </div>

                <AnimatePresence initial={false}>
                  {fase === 'verificada' && (
                    <m.div
                      key="verificada"
                      className="landing-verificacion-resultado"
                      role="status"
                      aria-live="polite"
                      initial={{ opacity: 0, height: 0, y: 6 }}
                      animate={{ opacity: 1, height: 'auto', y: 0 }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.32, ease: EASE_IMPRENTA }}
                    >
                      <div className="landing-verificacion-estado">
                        <m.svg
                          viewBox="0 0 24 24"
                          width={16}
                          height={16}
                          fill="none"
                          stroke="currentColor"
                          strokeWidth={2.5}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                        >
                          <m.path
                            d="M20 6 9 17l-5-5"
                            initial={{ pathLength: 0 }}
                            animate={{ pathLength: 1 }}
                            transition={{ duration: 0.42, delay: 0.1, ease: EASE_IMPRENTA }}
                          />
                        </m.svg>
                        <span>
                          {firmaVerificada ? 'Registro íntegro · Firma Ed25519 válida' : 'Resultado de verificación'}
                        </span>
                      </div>
                      <dl className="landing-verificacion-campos">
                        <div>
                          <dt>Código</dt>
                          <dd className="landing-codigo">{VERIFICACION.codigo_verificacion}</dd>
                        </div>
                        <div>
                          <dt>Motor</dt>
                          <dd>v{VERIFICACION.version_motor}{VERIFICACION.commit ? ` · ${VERIFICACION.commit}` : ''}</dd>
                        </div>
                        <div>
                          <dt>Datos oficiales</dt>
                          <dd>{formatPeriodo(VERIFICACION.version_datos)}</dd>
                        </div>
                        <div>
                          <dt>Huella del registro</dt>
                          <dd className="landing-codigo" title={VERIFICACION.huella_registro}>
                            {abreviarHuella(VERIFICACION.huella_registro)}
                          </dd>
                        </div>
                      </dl>
                      <p className="landing-verificacion-pie">
                        Simulación local sobre el ejemplo ficticio.{' '}
                        <ShellLink to="/verificacion">Comprobar una constancia real</ShellLink>
                      </p>
                    </m.div>
                  )}
                </AnimatePresence>
              </div>
            </article>
          </TarjetaInclinada>
        </RevelaBloque>
      </div>
    </Seccion>
  )
}
