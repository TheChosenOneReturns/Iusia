import { NormBadge } from '../../components/ui/TraceabilityPrimitives'
import { valorDelPaso } from './ayudas'
import type { Paso } from './ejemplo'

/**
 * Los pasos de un cálculo como los devuelve la API, cada uno con su valor, su fórmula, su norma y su fuente. Los usan
 * la portada y las páginas de cada módulo del sitio. Solo da formato: los valores salen tal cual del ejemplo dorado.
 */
export function PasosDeTrazabilidad({ pasos, rotulo, nivel = 3 }: {
  pasos: readonly Paso[]
  rotulo?: string
  /** El nivel del título de cada paso: debajo del `h2` de la pieza, o del `h3` de un bloque. */
  nivel?: 3 | 4
}) {
  const Titulo = nivel === 4 ? 'h4' : 'h3'
  return (
    <div className="landing-pasos-marco">
      <p className="landing-pasos-rotulo">{rotulo ?? `De dónde sale cada peso · ${pasos.length} pasos`}</p>
      <ol className="landing-pasos">
        {pasos.map((paso, indice) => (
          <li key={`${indice}-${paso.paso}`} className="landing-paso">
            <span className="landing-paso-numero" aria-hidden="true">{indice + 1}</span>
            <div className="landing-paso-cuerpo">
              <div className="landing-paso-cabeza">
                <Titulo className="landing-paso-nombre">{paso.paso}</Titulo>
                <p className="landing-paso-valor tabular-amount">{valorDelPaso(paso)}</p>
              </div>
              <p className="landing-paso-formula"><code>{paso.formula}</code></p>
              <NormBadge norma={paso.norma} fuente={paso.fuente} fuenteUrl={paso.fuente_url} />
            </div>
          </li>
        ))}
      </ol>
    </div>
  )
}
