import { ArrowRight, Fingerprint, ShieldCheck } from 'lucide-react'
import { lazy, Suspense } from 'react'
import { ShellLink } from '../../components/layout/ShellLink'
import { formatIsoDate, formatPeriodo } from '../../lib/format'
import { CONSTANCIA } from './ejemplo'
import { abreviarHuella } from './ayudas'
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

/**
 * «Una constancia que el juzgado puede comprobar» (DESIGN.md §11.17): la constancia sellada del caso de ejemplo
 * (`contracts/ejemplos/constancia.json`), con su código, su QR y el sello de lacre; la cadena de huellas, como un
 * guilloché que une los sellos. Lo que dice la página es lo que hace el servidor (backend/persistencia/constancias.py).
 */
export function ConstanciaDeEjemplo() {
  return (
    <Seccion id="constancia" tono="noche" titulo="constancia-titulo" className="landing-constancia">
      <div className="landing-contenedor landing-constancia-grilla">
        <div className="landing-constancia-texto">
          <EncabezadoDeSeccion id="constancia-titulo" rotulo="Constancias selladas" titulo="Una constancia que el juzgado puede comprobar">
            <p>
              Al guardar un cálculo, el servidor de Iusia lo vuelve a correr y emite una constancia: la fecha, las
              versiones del motor y de los datos, las huellas de lo que se pidió y de lo que se respondió, y una firma
              Ed25519. Cada constancia se encadena con la anterior del estudio, y el registro no admite cambios ni
              borrados.
            </p>
          </EncabezadoDeSeccion>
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
          <ShellLink to="/verificacion" className="landing-secundario is-noche">
            Verificar una constancia <ArrowRight aria-hidden="true" size={18} />
          </ShellLink>
        </div>

        <article className="landing-constancia-hoja" aria-label="Constancia de ejemplo">
          {/* El sello de lacre, con la columna de la marca en relieve. */}
          <span className="landing-constancia-lacre" aria-hidden="true">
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
                <dd className="landing-codigo">{CONSTANCIA.codigo_verificacion}</dd>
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
              <div>
                <dt>Firma</dt>
                <dd className="landing-codigo" title={CONSTANCIA.firma}>{abreviarHuella(CONSTANCIA.firma)}</dd>
              </div>
            </dl>
            <Suspense fallback={<span className="codigo-qr landing-constancia-qr" aria-hidden="true" />}>
              <CodigoQr valor={CONSTANCIA.verificacion_url} etiqueta={`Código QR para verificar la constancia ${CONSTANCIA.codigo_verificacion}`}
                className="landing-constancia-qr" />
            </Suspense>
          </div>

          <div className="landing-cadena">
            <p className="landing-cadena-rotulo">La cadena de huellas</p>
            <svg className="landing-cadena-guilloche" viewBox="0 0 600 40" preserveAspectRatio="none" aria-hidden="true" focusable="false">
              <path d="M0 20 C 25 2, 50 2, 75 20 S 125 38, 150 20 S 200 2, 225 20 S 275 38, 300 20 S 350 2, 375 20 S 425 38, 450 20 S 500 2, 525 20 S 575 38, 600 20" pathLength={1} />
              <path d="M0 20 C 25 38, 50 38, 75 20 S 125 2, 150 20 S 200 38, 225 20 S 275 2, 300 20 S 350 38, 375 20 S 425 2, 450 20 S 500 38, 525 20 S 575 2, 600 20" pathLength={1} />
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
                <span className="landing-cadena-nombre">La próxima</span>
                <span className="landing-cadena-nota">La encadena con esta huella</span>
              </li>
            </ol>
          </div>
        </article>
      </div>
    </Seccion>
  )
}
