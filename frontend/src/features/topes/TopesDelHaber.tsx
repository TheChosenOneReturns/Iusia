import { ChevronDown } from 'lucide-react'
import { StatusPill } from '../../components/ui/StatusPill'
import { MoneyDisplay } from '../../components/ui/TraceabilityPrimitives'
import { formatPeriodo, formatPesos } from '../../lib/format'
import { percentText } from '../haber-inicial/haberLabels'
import { conEfecto, topeLabels, type TopeDelHaber } from './topeLabels'

/** De dónde sale el límite, y en cuántos meses limitó la cuenta si es un tope del promedio. */
function alcance({ componente, periodo, meses }: TopeDelHaber) {
  return [
    componente === 'pc' ? 'Se mide sobre la PC' : 'Se mide sobre el haber',
    ...(periodo ? [`límite de ${formatPeriodo(periodo)}`] : []),
    ...(meses ? [meses === 1 ? 'rigió en 1 mes' : `rigió en ${meses} meses`] : []),
  ].join(' · ')
}

function Fila({ tope }: { tope: TopeDelHaber }) {
  const { nombre, norma } = topeLabels[tope.tope]
  return (
    <tr>
      <th scope="row">
        <span className="comparativo-nombre">
          {nombre}
          {tope.situacion === 'invalidado' && <StatusPill tone="judicial">Invalidado</StatusPill>}
          {tope.alcanza_umbral && <StatusPill tone="warning">{tope.tope === 'haber_maximo' ? 'Llega al 15 %' : 'Supera el 15 %'}</StatusPill>}
        </span>
        <span className="comparativo-descripcion">{norma}. {alcance(tope)}.</span>
      </th>
      <td className="tabular-amount" data-label="Sin el tope">{formatPesos(tope.base!)}</td>
      <td className="tabular-amount" data-label="Con el tope">{formatPesos(tope.limite!)}</td>
      <td className="tabular-amount" data-label="Pérdida">
        <span className="font-semibold">{formatPesos(tope.perdida!)}</span>
        {tope.porcentaje && <span className="comparativo-porcentaje">{percentText(tope.porcentaje)}</span>}
      </td>
      <td data-label="Baja el haber en">
        {tope.situacion === 'invalidado'
          ? <span className="text-slate-700">No se aplica</span>
          : <MoneyDisplay amount={tope.efecto_en_haber!} weight="semibold" />}
      </td>
    </tr>
  )
}

/**
 * Los topes del haber inicial de una alternativa (T-197, DESIGN.md §21.1ax): arriba los que tienen efecto y, plegados,
 * los demás con su motivo. Los importes y los motivos llegan de la API.
 */
export function TopesDelHaber({ topes, alternativa }: { topes: readonly TopeDelHaber[]; alternativa: string }) {
  const visibles = conEfecto(topes)
  const otros = topes.filter((tope) => !visibles.includes(tope))
  return (
    <section className="grid min-w-0 gap-2.5" aria-label={`Topes del haber inicial de ${alternativa}`}>
      <h3 className="m-0 text-base font-semibold text-slate-900">Topes del haber inicial</h3>
      {visibles.length > 0 ? (
        <>
          <p className="m-0 text-xs text-slate-600">Cada tope se mide sacándolo y dejando los demás: las pérdidas no se suman entre sí.</p>
          <div className="comparativo-tabla-wrap">
            <table className="data-table comparativo-tabla">
              <caption className="sr-only">Topes que cambian el haber inicial de {alternativa}</caption>
              <thead>
                <tr>
                  <th scope="col">Tope</th>
                  <th scope="col">Sin el tope</th>
                  <th scope="col">Con el tope</th>
                  <th scope="col">Pérdida</th>
                  <th scope="col">Baja el haber en</th>
                </tr>
              </thead>
              <tbody>{visibles.map((tope) => <Fila key={tope.tope} tope={tope} />)}</tbody>
            </table>
          </div>
        </>
      ) : (
        <p className="m-0 text-sm text-slate-700">Ningún tope baja el haber inicial de esta alternativa.</p>
      )}
      {otros.length > 0 && (
        <details className="topes-otros">
          <summary>
            {visibles.length > 0
              ? otros.length === 1 ? 'El otro tope no baja el haber inicial' : `Los otros ${otros.length} topes no bajan el haber inicial`
              : 'Por qué no rige cada uno'}
            <ChevronDown aria-hidden="true" size={14} className="campo-opcional-chevron" />
          </summary>
          <dl className="m-0 grid gap-1.5 text-sm">
            {otros.map((tope) => (
              <div key={tope.tope}>
                <dt className="font-medium text-slate-900">{topeLabels[tope.tope].nombre}</dt>
                <dd className="m-0 text-slate-700">{tope.motivo}</dd>
              </div>
            ))}
          </dl>
        </details>
      )}
    </section>
  )
}
