import { ArrowRight, Check, Copy, FileSpreadsheet, FileText, ShieldAlert, ShieldCheck, ShieldQuestion, Stamp } from 'lucide-react'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import entregaQuietaUrl from '../../assets/grabados/landing/lamina-entrega.svg?url'
import { formatIsoDate, formatPeriodo } from '../../lib/format'
import { movimientoPermitido } from '../../lib/movimiento'
import { firmaEnElNavegador } from '../verificacion/codigo'
import { LAMINAS } from './ComoFunciona'
import { BotonMagnetico, TarjetaInclinada } from './MotionLanding'
import { ObraGrabada } from './ObraGrabada'
import { Esquineros } from './OrnamentosLanding'
import { abreviarHuella } from './ayudas'
import { useEntorno } from './entorno'
import { CLAVE_PUBLICA, CONSTANCIA } from './ejemplo'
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

/**
 * Lo que se entrega, verificado en el código de la app: el expediente de `/entrega` (DESIGN.md de la app §11.10), el
 * libro de Excel con una hoja por cálculo (`reportData.ts`) y la constancia sellada (T-58, T-59).
 */
const ENTREGABLES = [
  {
    icono: FileText,
    titulo: 'El expediente, en A4',
    texto: 'Portada, índice y cada cálculo con su trazabilidad, el encabezado en cada hoja y el código de verificación de cada etapa sellada. Se imprime o se guarda en PDF.',
  },
  {
    icono: FileSpreadsheet,
    titulo: 'El Excel',
    texto: 'El haber, la movilidad, la liquidación y las calculadoras se descargan en Excel, con los importes tal como los da el cálculo.',
  },
  {
    icono: Stamp,
    titulo: 'La constancia sellada',
    texto: 'Al guardar, el servidor vuelve a correr el cálculo y lo sella: la fecha, las versiones del motor y de los datos, las huellas y una firma Ed25519, encadenada con la anterior del estudio.',
  },
] as const

/** La fecha y la hora de la constancia, como las escribe el servidor (ISO con su huso): solo se reordenan. */
function emitida(creada: string) {
  return `${formatIsoDate(creada.slice(0, 10))}, ${creada.slice(11, 16)} h`
}

/** Si la constancia es la primera del estudio, su huella anterior es todo ceros. */
const ES_LA_PRIMERA = /^sha256:0+$/.test(CONSTANCIA.huella_anterior)

type Comprobacion = 'reposo' | 'comprobando' | 'valida' | 'invalida' | 'sin-soporte'

const RESULTADOS: Record<Exclude<Comprobacion, 'reposo' | 'comprobando'>, { icono: typeof ShieldCheck; titulo: string; texto: string }> = {
  valida: {
    icono: ShieldCheck,
    titulo: 'La firma Ed25519 es válida',
    texto: 'Corresponde a la huella del registro y a la clave pública de ejemplo: la constancia no se alteró desde que se emitió. Se comprobó en tu navegador.',
  },
  invalida: {
    icono: ShieldAlert,
    titulo: 'La firma no corresponde',
    texto: 'La firma no respalda esta huella con la clave pública de ejemplo.',
  },
  'sin-soporte': {
    icono: ShieldQuestion,
    titulo: 'Este navegador no sabe comprobar Ed25519',
    texto: 'La comprobación usa WebCrypto. Probá con una versión reciente de Chrome, Edge, Firefox o Safari.',
  },
}

/** sitio-firma: la línea de lectura recorre el QR al menos este tiempo, para que se vea qué se está comprobando. */
const LECTURA_MS = 900

/**
 * «Lo que llevás al juzgado» (frontend/sitio/DESIGN.md §7, fila 6, y §8 `sitio-entrega` y `sitio-firma`): el
 * expediente, el Excel y la constancia de ejemplo de la v4. «Comprobar la firma de este ejemplo» hace la cuenta de
 * verdad, en el navegador, con la clave pública de ejemplo del contrato (`firmaEnElNavegador`, la misma de la
 * verificación pública). El lacre se asienta solo si la firma es válida.
 */
export function ConstanciaDeEjemplo() {
  const { Enlace } = useEntorno()
  const [copiado, setCopiado] = useState(false)
  const [comprobacion, setComprobacion] = useState<Comprobacion>('reposo')
  const temporizadorCopia = useRef<number | undefined>(undefined)
  const vigente = useRef(0)

  useEffect(() => () => window.clearTimeout(temporizadorCopia.current), [])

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

  async function comprobarFirma() {
    const esta = ++vigente.current
    setComprobacion('comprobando')
    const espera = movimientoPermitido() ? new Promise((listo) => window.setTimeout(listo, LECTURA_MS)) : Promise.resolve()
    const [valida] = await Promise.all([
      firmaEnElNavegador({ huella_registro: CONSTANCIA.huella_registro, firma: CONSTANCIA.firma }, CLAVE_PUBLICA),
      espera,
    ])
    if (esta !== vigente.current) return
    setComprobacion(valida === null ? 'sin-soporte' : valida ? 'valida' : 'invalida')
  }

  const resultado = comprobacion === 'reposo' || comprobacion === 'comprobando' ? null : RESULTADOS[comprobacion]
  const IconoResultado = resultado?.icono

  return (
    <Seccion id="entrega" tono="hondo" titulo="entrega-titulo" className="landing-constancia">
      <div className="landing-contenedor">
        <div className="s-reticula s-entrega">
          <div className="s-texto">
            <EncabezadoDeSeccion id="entrega-titulo" rotulo="La entrega" titulo={<>Lo que llevás <em>al juzgado</em></>}>
              <p>Un caso calculado se entrega de tres maneras, y las tres dicen lo mismo.</p>
            </EncabezadoDeSeccion>
            <ul className="s-entregables">
              {ENTREGABLES.map(({ icono: Icono, titulo, texto }) => (
                <li key={titulo}>
                  <span className="s-entregable-icono" aria-hidden="true"><Icono size={20} strokeWidth={1.7} /></span>
                  <div>
                    <h3 className="s-entregable-titulo">{titulo}</h3>
                    <p>{texto}</p>
                  </div>
                </li>
              ))}
            </ul>
            <div className="s-entrega-lamina">
              <ObraGrabada cargar={LAMINAS.entrega} ancho={480} alto={360} quieta={entregaQuietaUrl} margen="-10% 0px" />
            </div>
          </div>
          <div className="s-pieza">
            <TarjetaInclinada maxGrados={2.4} className="landing-constancia-tilt">
              <article className="landing-constancia-hoja" aria-label="Constancia de ejemplo" data-comprobacion={comprobacion}>
                <span className="landing-constancia-foil" aria-hidden="true" />
                <Esquineros className="landing-constancia-esquineros" />
                {/* El lacre, con la columna de la marca en relieve: se asienta solo con la firma válida. */}
                <span className="landing-constancia-lacre" aria-hidden="true" data-verificada={comprobacion === 'valida' || undefined}>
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
                  <p className="landing-rotulo">Constancia de cálculo · ejemplo ficticio</p>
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
                  <div className="landing-constancia-qr-marco" data-escaneando={comprobacion === 'comprobando' || undefined}>
                    {comprobacion === 'comprobando' && <span className="landing-qr-visor" aria-hidden="true" />}
                    <Suspense fallback={<span className="codigo-qr landing-constancia-qr" aria-hidden="true" />}>
                      <CodigoQr valor={CONSTANCIA.verificacion_url} etiqueta={`Código QR para verificar la constancia ${CONSTANCIA.codigo_verificacion}`}
                        className="landing-constancia-qr" />
                    </Suspense>
                  </div>
                </div>

                <div className="landing-cadena" data-encadenando={comprobacion === 'valida' || undefined}>
                  <p className="landing-cadena-rotulo">La cadena de huellas</p>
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
                      <span className="landing-cadena-nota">Sobre los 32 bytes de la huella del registro</span>
                    </li>
                  </ol>
                </div>

                <div className="landing-constancia-comprobacion">
                  <div className="landing-constancia-acciones">
                    <button type="button" className="landing-simular-btn" onClick={() => void comprobarFirma()}
                      disabled={comprobacion === 'comprobando'}>
                      <ShieldCheck aria-hidden="true" size={15} />
                      {comprobacion === 'comprobando' ? 'Comprobando la firma…' : comprobacion === 'reposo' ? 'Comprobar la firma de este ejemplo' : 'Comprobar otra vez'}
                    </button>
                    <span className="landing-constancia-ejemplo-aviso">Con la clave pública de ejemplo del contrato</span>
                  </div>
                  <div className="landing-verificacion-vivo" role="status" aria-live="polite">
                    {resultado && (
                      <div className="landing-verificacion-resultado" data-estado={comprobacion}>
                        <p className="landing-verificacion-estado">
                          {IconoResultado && <IconoResultado aria-hidden="true" size={17} />}
                          <span>{resultado.titulo}</span>
                        </p>
                        <p className="landing-verificacion-pie">{resultado.texto}</p>
                      </div>
                    )}
                  </div>
                </div>
              </article>
            </TarjetaInclinada>
          </div>
        </div>

        <div className="s-entrega-pie">
          <BotonMagnetico>
            <Enlace to="/verificacion" className="landing-secundario">
              Verificar una constancia <ArrowRight aria-hidden="true" size={18} />
            </Enlace>
          </BotonMagnetico>
          <p>Con el código o el QR, cualquiera la comprueba sin cuenta. La verificación no muestra datos de la persona ni importes.</p>
        </div>
      </div>
    </Seccion>
  )
}
