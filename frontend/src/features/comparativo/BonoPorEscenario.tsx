import { ChevronDown } from 'lucide-react'
import { MoneyDisplay } from '../../components/ui/TraceabilityPrimitives'
import { formatPeriodo, formatPesos } from '../../lib/format'
import type { ComparativoResultado, EscenarioComparado } from './comparativoDraft'
import { conSigno, esCero } from './importes'

const cuantosMeses = (meses: number) => (meses === 1 ? 'el mes' : `los ${meses} meses`)
const Importe = ({ children }: { children: string }) => <span className="whitespace-nowrap">{children}</span>

/** El importe que cambia, o que no cambia: cero se dice con palabras, para que no parezca un dato que falta. */
function Cambio({ monto }: { monto: string }) {
  return esCero(monto) ? <span className="font-semibold">Sin cambios</span> : <span className="font-semibold">{conSigno(monto)}</span>
}

/**
 * El bono previsional en las dos partes de la comparación (T-223, DESIGN.md §21.1bi): con lo que pagó ANSES y con el
 * haber de cada escenario. Los importes llegan de la API; la pantalla no suma el bono a la diferencia.
 */
export function BonoPorEscenario({ resultado }: { resultado: ComparativoResultado }) {
  const { bono, escenarios } = resultado
  const conBono = escenarios.filter((escenario) => escenario.bono)
  if (!bono || conBono.length === 0) return null
  const hasta = formatPeriodo(resultado.periodo_hasta)
  const hayBono = !esCero(bono.total) || conBono.some((escenario) => !esCero(escenario.bono!.total))
  const enElMes = `Se cobra en ${hasta}`
  return (
    <section aria-labelledby="comparativo-bono" className="surface grid min-w-0 gap-3 p-4 sm:p-6">
      <h2 id="comparativo-bono" className="surface-heading m-0">El bono en las dos partes</h2>
      {!hayBono ? (
        <p className="m-0 text-sm text-slate-700 prose-measure">
          En {cuantosMeses(bono.meses.length)} que se {bono.meses.length === 1 ? 'reclama' : 'reclaman'} con bono, el haber pasa el límite del decreto, con lo que
          paga ANSES y con cada escenario. No hay bono que cambie.
        </p>
      ) : (
        <>
          <p className="m-0 text-sm text-slate-700 prose-measure">
            Cerca del haber mínimo, si el haber sube, el bono baja: una parte del aumento puede no notarse en lo que se cobra. El
            bono no entra en la diferencia ni en el retroactivo, porque cada decreto dice que no se computa para ningún otro concepto.
          </p>
          <div className="comparativo-tabla-wrap">
            <table className="data-table comparativo-tabla" aria-labelledby="comparativo-bono">
              <thead>
                <tr>
                  <th scope="col">Escenario</th>
                  <th scope="col">Bono de {cuantosMeses(bono.meses.length)}</th>
                  <th scope="col">Cambio del bono</th>
                  <th scope="col">{enElMes}</th>
                  <th scope="col">Cambio en lo que se cobra</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row"><span className="comparativo-nombre">Lo que pagó ANSES</span></th>
                  <td className="tabular-amount" data-label="Bono">{formatPesos(bono.total)}</td>
                  <td data-label="Cambio del bono"><span aria-hidden="true">—</span><span className="sr-only">Es la referencia</span></td>
                  <td className="tabular-amount" data-label={enElMes}>{bono.total_mensual ? formatPesos(bono.total_mensual) : 'Sin el decreto'}</td>
                  <td data-label="Cambio en lo que se cobra"><span aria-hidden="true">—</span><span className="sr-only">Es la referencia</span></td>
                </tr>
                {conBono.map(({ nombre, diferencia_mensual, bono: propio }) => (
                  <tr key={nombre}>
                    <th scope="row"><span className="comparativo-nombre">{nombre}</span></th>
                    <td className="tabular-amount" data-label="Bono">{formatPesos(propio!.total)}</td>
                    <td className="tabular-amount" data-label="Cambio del bono"><Cambio monto={propio!.diferencia} /></td>
                    <td className="tabular-amount" data-label={enElMes}>{propio!.total_mensual ? formatPesos(propio!.total_mensual) : 'Sin el decreto'}</td>
                    <td className="tabular-amount" data-label="Cambio en lo que se cobra">
                      {propio!.diferencia_total_mensual ? <Cambio monto={propio!.diferencia_total_mensual} /> : 'Sin el decreto'}
                      {!esCero(diferencia_mensual!) && <span className="comparativo-porcentaje">Solo el haber: <Importe>{conSigno(diferencia_mensual!)}</Importe></span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="m-0 text-sm text-slate-600">
            El bono es el que corresponde por decreto con cada haber; el que pagó ANSES está en el recibo. «Se cobra» suma el haber,
            el suplemento del 82 % del salario mínimo y el bono, en bruto. Si la sentencia manda descontar los bonos ya cobrados, se carga en Liquidación.
          </p>
        </>
      )}
    </section>
  )
}

/**
 * El bono de un escenario, mes por mes, al lado del que corresponde con lo que pagó ANSES y con su decreto. Si ningún mes
 * cambia, una frase: la tabla repetiría lo mismo de los dos lados.
 */
export function BonoMesPorMes({ resultado, escenario }: { resultado: ComparativoResultado; escenario: EscenarioComparado }) {
  const deAnses = new Map(resultado.bono?.meses.map((mes) => [mes.periodo, mes]))
  const meses = (escenario.bono?.meses ?? []).filter(({ periodo }) => deAnses.has(periodo))
  if (meses.length === 0) return null
  if (meses.every(({ diferencia }) => esCero(diferencia))) {
    return <p className="m-0 text-sm text-slate-700">Con este escenario, el bono de cada mes es el mismo que con lo que pagó ANSES.</p>
  }
  return (
    <details className="topes-otros">
      <summary>
        El bono, mes por mes
        <ChevronDown aria-hidden="true" size={14} className="campo-opcional-chevron" />
      </summary>
      <div className="comparativo-tabla-wrap">
        <table className="data-table comparativo-tabla">
          <caption className="sr-only">El bono de cada mes en {escenario.nombre}</caption>
          <thead>
            <tr>
              <th scope="col">Mes y decreto</th>
              <th scope="col">Con lo que pagó ANSES</th>
              <th scope="col">Con este escenario</th>
              <th scope="col">Cambio del bono</th>
              <th scope="col">No hay bono desde</th>
            </tr>
          </thead>
          <tbody>
            {meses.map(({ periodo, monto, haber_considerado, diferencia }) => {
              const { bono, limite } = deAnses.get(periodo)!
              return (
                <tr key={periodo}>
                  <th scope="row">
                    <span className="comparativo-nombre">{formatPeriodo(periodo)}</span>
                    <span className="comparativo-descripcion">
                      <a className="text-link" href={bono.fuente_url} target="_blank" rel="noreferrer">{bono.norma}</a>: hasta <Importe>{formatPesos(bono.maximo)}</Importe>
                    </span>
                  </th>
                  <td className="tabular-amount" data-label="Con lo que pagó ANSES">
                    <MoneyDisplay amount={bono.monto} weight="semibold" />
                    {bono.haber_considerado && <span className="comparativo-porcentaje">Haber {formatPesos(bono.haber_considerado)}</span>}
                  </td>
                  <td className="tabular-amount" data-label="Con este escenario">
                    <MoneyDisplay amount={monto} weight="semibold" />
                    <span className="comparativo-porcentaje">Haber {formatPesos(haber_considerado)}</span>
                  </td>
                  <td className="tabular-amount" data-label="Cambio del bono"><Cambio monto={diferencia} /></td>
                  <td className="tabular-amount" data-label="No hay bono desde">{formatPesos(limite)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </details>
  )
}
