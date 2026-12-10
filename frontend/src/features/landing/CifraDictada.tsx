import { Check, Gavel } from 'lucide-react'
import { useRef, useState } from 'react'
import { Mazo } from '../../components/brand/Mazo'
import { AnimatedAsset } from '../../components/motion/AnimatedAsset'
import { NormBadge } from '../../components/ui/TraceabilityPrimitives'
import { formatDecimal, formatPeriodo, formatPesos } from '../../lib/format'
import { movimientoPermitido } from '../../lib/movimiento'
import { HABER } from './ejemplo'
import { valorDelPaso } from './ayudas'
import { EncabezadoDeSeccion, Seccion } from './partes'
import { useEntraEnVista } from './vista'

const TOPES = { ninguno: 'Ninguno', minimo: 'Sube al haber mínimo', maximo: 'Baja al haber máximo' } as const

/**
 * «La cifra se dicta» (DESIGN.md §11.17): el haber del caso de ejemplo, que el mazo dicta al entrar en vista (en
 * silencio: el sonido solo con un gesto, §15.6), y debajo cada paso que lo forma, con su fórmula, su norma y su fuente.
 * Todo sale del ejemplo dorado del contrato: la landing no calcula.
 */
export function CifraDictada() {
  const veredicto = useRef<HTMLDivElement>(null)
  const enVista = useEntraEnVista(veredicto, { umbral: 0.55 })
  const [moverse] = useState(movimientoPermitido)
  // El primer golpe llega con la vista; cada «Dictar otra vez» suma uno, ya con sonido.
  const [repeticiones, setRepeticiones] = useState(0)
  const golpe = (enVista ? 1 : 0) + repeticiones
  const { pc, pap, total } = HABER.anios_computados

  return (
    <Seccion id="trazabilidad" tono="papel" titulo="cifra-titulo" className="landing-cifra">
      <div className="landing-contenedor landing-cifra-grilla">
        <EncabezadoDeSeccion id="cifra-titulo" rotulo="Un caso de ejemplo, ficticio" titulo="La cifra se dicta">
          <p>
            Una jubilación ordinaria con alta en {formatPeriodo(HABER.periodo_alta)}. Iusia devuelve el haber con cada
            paso que lo forma: la fórmula, la norma que la manda y la fuente oficial donde se lee.
          </p>
        </EncabezadoDeSeccion>

        <div ref={veredicto} className="landing-veredicto result-primary">
          <p className="landing-veredicto-rotulo">Haber inicial · jubilación ordinaria</p>
          {/* La cifra ya está en el documento con su valor final; solo se revela con el golpe. */}
          <span key={golpe} className="verdict-amount" data-arrive={golpe > 0 || undefined}
            data-espera={(moverse && golpe === 0) || undefined}>
            <span className="result-total tabular-amount">{formatPesos(HABER.haber_inicial)}</span>
            <svg className="verdict-rubrica" viewBox="0 0 240 12" preserveAspectRatio="none" aria-hidden="true" focusable="false">
              <path d="M2 8.5C38 3 70 10.5 108 6.5S176 2.5 238 7" pathLength={1} />
            </svg>
            <AnimatedAsset name="sello" state="impreso" text={`Datos de ${formatPeriodo(HABER.version_datos)}`} className="verdict-seal" />
          </span>
          <Mazo golpe={golpe} sonar={repeticiones > 0} tamano={120} className="landing-mazo" />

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

          <div className="landing-veredicto-pie">
            <ul className="landing-requisitos" aria-label="Requisitos">
              {HABER.requisitos.map((requisito) => (
                <li key={requisito.requisito} data-cumple={requisito.cumple || undefined}>
                  {requisito.cumple && <Check aria-hidden="true" size={14} strokeWidth={2.4} />}
                  {requisito.requisito}: {requisito.cumple ? 'cumple' : 'no cumple'}
                </li>
              ))}
            </ul>
            <button type="button" className="landing-secundario is-noche" onClick={() => setRepeticiones((n) => n + 1)}>
              <Gavel aria-hidden="true" size={17} /> Dictar otra vez
            </button>
          </div>
        </div>
      </div>

      <div className="landing-contenedor landing-pasos-marco">
        <p className="landing-pasos-rotulo">De dónde sale cada peso · {HABER.trazabilidad.length} pasos</p>
        <ol className="landing-pasos">
          {HABER.trazabilidad.map((paso, indice) => (
            <li key={paso.paso} className="landing-paso">
              <span className="landing-paso-numero" aria-hidden="true">{indice + 1}</span>
              <div className="landing-paso-cuerpo">
                <div className="landing-paso-cabeza">
                  <h3 className="landing-paso-nombre">{paso.paso}</h3>
                  <p className="landing-paso-valor tabular-amount">{valorDelPaso(paso)}</p>
                </div>
                <p className="landing-paso-formula"><code>{paso.formula}</code></p>
                <NormBadge norma={paso.norma} fuente={paso.fuente} fuenteUrl={paso.fuente_url} />
              </div>
            </li>
          ))}
        </ol>
      </div>
    </Seccion>
  )
}
