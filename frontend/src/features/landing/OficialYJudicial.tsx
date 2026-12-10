import { formatPeriodo, formatPesos } from '../../lib/format'
import { LIQUIDACION } from './ejemplo'
import { EncabezadoDeSeccion, Seccion } from './partes'

/** El lienzo del gráfico, en unidades del SVG. */
const ANCHO = 640
const ALTO = 260
const MARGEN = { arriba: 18, abajo: 34, izquierda: 12, derecha: 12 }

const MESES = LIQUIDACION.meses
const PRIMERO = MESES[0].periodo
const ULTIMO = MESES[MESES.length - 1].periodo

/**
 * Las dos curvas en coordenadas del lienzo. `Number()` solo ubica los puntos en la pantalla, como el gráfico de
 * Movilidad: los importes que se leen salen tal cual del ejemplo dorado.
 */
function trazado(valor: (mes: (typeof MESES)[number]) => string) {
  const todos = MESES.flatMap((mes) => [Number(mes.haber_cobrado), Number(mes.haber_reajustado)])
  const minimo = Math.min(...todos) * 0.9
  const maximo = Math.max(...todos) * 1.04
  const paso = (ANCHO - MARGEN.izquierda - MARGEN.derecha) / MESES.length
  const y = (importe: number) => MARGEN.arriba + (1 - (importe - minimo) / (maximo - minimo)) * (ALTO - MARGEN.arriba - MARGEN.abajo)
  // Un haber rige el mes entero: la curva es escalonada.
  return MESES.map((mes, indice) => {
    const x0 = MARGEN.izquierda + indice * paso
    const altura = y(Number(valor(mes))).toFixed(1)
    return `${indice === 0 ? 'M' : 'L'}${x0.toFixed(1)} ${altura}H${(x0 + paso).toFixed(1)}`
  }).join('')
}

const LEGAL = trazado((mes) => mes.haber_cobrado)
const JUDICIAL = trazado((mes) => mes.haber_reajustado)
const PISO = ALTO - MARGEN.abajo

/** Los pasos de la traza que dan la norma de cada total, por su nombre. */
function normaDe(nombre: string) {
  return LIQUIDACION.trazabilidad.find((paso) => paso.paso === nombre)?.norma
}

const TOTALES = [
  { rotulo: 'Diferencias', monto: LIQUIDACION.totales.capital, norma: normaDe('Capital') },
  { rotulo: 'Intereses a tasa pasiva', monto: LIQUIDACION.totales.intereses, norma: normaDe('Intereses a tasa pasiva') },
  { rotulo: 'Total a cobrar', monto: LIQUIDACION.totales.total, norma: normaDe('Total a cobrar') },
]

/**
 * «Oficial y judicial, lado a lado» (DESIGN.md §11.17): una liquidación «Badaro» de ejemplo, con lo cobrado por la
 * movilidad legal (jade, continua) y el haber que manda la sentencia (azul de sello, punteada). Las curvas se imprimen
 * al bajar; la tabla de los meses queda a un clic, para quien no ve el gráfico.
 */
export function OficialYJudicial() {
  return (
    <Seccion id="oficial-y-judicial" tono="noche" titulo="oficial-titulo" className="landing-oficial">
      <div className="landing-contenedor landing-oficial-grilla">
        <EncabezadoDeSeccion id="oficial-titulo" rotulo="Movilidad y liquidación de sentencias" titulo="Oficial y judicial, lado a lado">
          <p>
            Una liquidación de ejemplo por «Badaro», con el índice del INDEC: lo que se cobró con la movilidad legal y
            lo que manda la sentencia, mes a mes, de {formatPeriodo(PRIMERO)} a {formatPeriodo(ULTIMO)}. Cada diferencia
            lleva su aguinaldo, su prescripción y sus intereses.
          </p>
        </EncabezadoDeSeccion>

        <figure className="landing-grafico">
          <ul className="landing-grafico-leyenda">
            <li data-serie="legal"><span aria-hidden="true" /> Lo cobrado · movilidad legal</li>
            <li data-serie="judicial"><span aria-hidden="true" /> Lo que manda la sentencia</li>
          </ul>
          <svg viewBox={`0 0 ${ANCHO} ${ALTO}`} role="img" focusable="false"
            aria-label={`Lo cobrado y lo que manda la sentencia, mes a mes, de ${formatPeriodo(PRIMERO)} a ${formatPeriodo(ULTIMO)}. Los importes están en la tabla de los meses.`}>
            {[0.25, 0.5, 0.75].map((fraccion) => (
              <line key={fraccion} className="landing-grafico-guia" x1={MARGEN.izquierda} x2={ANCHO - MARGEN.derecha}
                y1={MARGEN.arriba + fraccion * (PISO - MARGEN.arriba)} y2={MARGEN.arriba + fraccion * (PISO - MARGEN.arriba)} />
            ))}
            <line className="landing-grafico-eje" x1={MARGEN.izquierda} x2={ANCHO - MARGEN.derecha} y1={PISO} y2={PISO} />
            <path className="landing-grafico-area" d={`${LEGAL}V${PISO}H${MARGEN.izquierda}Z`} />
            <g className="landing-grafico-curvas">
              <path className="landing-grafico-legal" d={LEGAL} />
              <path className="landing-grafico-judicial" d={JUDICIAL} />
            </g>
            <text className="landing-grafico-mes" x={MARGEN.izquierda} y={ALTO - 10}>{formatPeriodo(PRIMERO)}</text>
            <text className="landing-grafico-mes" x={ANCHO - MARGEN.derecha} y={ALTO - 10} textAnchor="end">{formatPeriodo(ULTIMO)}</text>
          </svg>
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
            <summary>Ver los {MESES.length} meses</summary>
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
              </table>
            </div>
          </details>
        </figure>
      </div>
    </Seccion>
  )
}
