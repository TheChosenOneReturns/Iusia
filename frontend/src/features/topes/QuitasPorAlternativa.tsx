import type { components } from '../../api/schema'
import { StatusPill } from '../../components/ui/StatusPill'
import { formatPeriodo, formatPesos } from '../../lib/format'
import { percentText } from '../haber-inicial/haberLabels'
import { conEfecto, mesesConQuita, sinPerdida, topeLabels, type QuitaDelTope } from './topeLabels'

type Escenario = components['schemas']['EscenarioComparado']

/** Un porcentaje con el importe que se pierde y su mes. Sin porcentaje, la base es cero y se dice. */
function Quita({ quita }: { quita: QuitaDelTope }) {
  return (
    <>
      <span className="font-semibold tabular-amount">{quita.porcentaje ? percentText(quita.porcentaje) : 'Sin porcentaje: la base es cero'}</span>
      <span className="comparativo-porcentaje tabular-amount">{formatPeriodo(quita.periodo)}, <span className="whitespace-nowrap">{formatPesos(quita.perdida)}</span></span>
    </>
  )
}

function EnElAlta({ escenario }: { escenario: Escenario }) {
  if (!escenario.topes_del_haber) return <span className="text-slate-700">No se forma con estos topes</span>
  const visibles = conEfecto(escenario.topes_del_haber)
  if (visibles.length === 0) return <span className="text-slate-700">Sin quita</span>
  return (
    <ul className="topes-en-el-alta">
      {visibles.map((tope) => (
        <li key={tope.tope}>
          <span className="font-semibold tabular-amount">{percentText(tope.porcentaje!)}</span>
          <span className="comparativo-porcentaje">
            {topeLabels[tope.tope].nombre}{tope.situacion === 'invalidado' && ', invalidado'}
          </span>
        </li>
      ))}
    </ul>
  )
}

/**
 * La quita de cada alternativa (T-197, DESIGN.md §21.1ax): la del haber inicial, la del mes en que más se pierde y la
 * del último mes. Van juntas porque una alternativa puede tener 0 % por mes y haber perdido todo en el alta.
 */
export function QuitasPorAlternativa({ escenarios }: { escenarios: readonly Escenario[] }) {
  // Un resultado guardado antes de T-195 no trae el detalle: queda la quita máxima de siempre en cada escenario.
  const medidos = escenarios.filter((e) => e.disponible && e.tope?.meses_con_quita !== undefined)
  if (medidos.length === 0) return null
  const hayQuita = medidos.some((e) => e.tope!.maxima || conEfecto(e.topes_del_haber ?? []).length > 0)
  return (
    <section aria-labelledby="comparativo-quitas" className="surface grid min-w-0 gap-3 p-4 sm:p-6">
      <h2 id="comparativo-quitas" className="surface-heading m-0">Topes y quitas</h2>
      {!hayQuita ? (
        <p className="m-0 text-sm text-slate-700">Ningún tope recorta el haber en estos escenarios. El detalle de cada uno dice por qué.</p>
      ) : (
        <>
          <p className="m-0 text-sm text-slate-700 prose-measure">
            La quita de cada mes parte del haber inicial de la alternativa. Si ese haber ya sale recortado, la pérdida está en la primera columna.
          </p>
          <div className="comparativo-tabla-wrap">
            <table className="data-table comparativo-tabla" aria-labelledby="comparativo-quitas">
              <thead>
                <tr>
                  <th scope="col">Escenario</th>
                  <th scope="col">En el haber inicial</th>
                  <th scope="col">Mayor quita mensual</th>
                  <th scope="col">Último mes</th>
                  <th scope="col">Meses con quita</th>
                </tr>
              </thead>
              <tbody>
                {medidos.map((escenario) => {
                  const { maxima, ultima, supera_umbral, aplicado, meses_con_quita, meses_sobre_umbral } = escenario.tope!
                  return (
                    <tr key={escenario.nombre}>
                      <th scope="row"><span className="comparativo-nombre">{escenario.nombre}</span></th>
                      <td data-label="En el haber inicial"><EnElAlta escenario={escenario} /></td>
                      <td data-label="Mayor quita mensual">
                        {maxima ? <Quita quita={maxima} /> : <span className="text-slate-700">Sin quita</span>}
                        {maxima && !aplicado && <span className="comparativo-porcentaje">No se descuenta</span>}
                        {supera_umbral && <span className="topes-umbral"><StatusPill tone="warning">Llega al 15 %</StatusPill></span>}
                      </td>
                      <td data-label="Último mes">
                        {ultima && !sinPerdida(ultima) ? <Quita quita={ultima} /> : <span className="text-slate-700">Sin quita</span>}
                      </td>
                      <td data-label="Meses con quita" className="text-slate-700">{mesesConQuita(meses_con_quita, meses_sobre_umbral)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  )
}
