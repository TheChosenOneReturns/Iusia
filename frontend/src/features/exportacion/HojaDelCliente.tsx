import { Scale } from 'lucide-react'
import { AvisoResultadosDesactualizados } from '../../components/ui/PropuestaDeBase'
import type { ResultadoDesactualizado } from '../../lib/caso/estadoBase'
import { formatPeriodo, formatPesos } from '../../lib/format'
import { densidadDe, type Cifra, type ResumenCliente as Resumen } from './resumenCliente'

/** El signo y su importe, siempre en el mismo renglón. */
const sinCortar = (texto: string) => texto.replace(/\$ (?=\d)/g, '$\u00a0')

function Cifras({ cifras, className }: { cifras: Cifra[]; className: string }) {
  return (
    <dl className={className}>
      {cifras.map(({ rotulo, monto, nota }) => (
        <div key={rotulo + monto}>
          <dt>{rotulo}{nota && <small> ({nota})</small>}</dt>
          <dd className="tabular-amount">{formatPesos(monto)}</dd>
        </div>
      ))}
    </dl>
  )
}

/**
 * Una hoja para quien no sabe de cálculo previsional (E3-07, DESIGN.md §16.4): el importe, qué se tuvo en cuenta y qué
 * hay que saber. Sale del mismo cálculo que el expediente técnico y lleva su misma versión.
 */
export function HojaDelCliente({
  resumen, titulo: Titulo, caso, estudio, emitido, datos, version, recomendacion, avisos, demostracion, copia = false,
}: {
  resumen: Resumen
  titulo: 'h1' | 'h2'
  caso: string
  estudio?: string
  emitido: string
  datos?: string
  version?: string
  recomendacion: string
  avisos: readonly ResultadoDesactualizado[]
  demostracion: boolean
  /** Es lo que ya se entregó (E4-03). */
  copia?: boolean
}) {
  const { principal, porMes, otros, aplicado, alternativas, advertencias, criteriosPendientes } = resumen
  const nota = recomendacion.trim()
  return (
    <article className="hoja-resumen" aria-labelledby="resumen-caso" data-densidad={densidadDe(resumen, nota)}>
      <div className="entrega-banda" aria-hidden="true" />
      <header>
        <p className="entrega-marca">
          <span className="marca-ficha is-chica" aria-hidden="true"><Scale size={11} strokeWidth={2} /></span>
          Resumen para el cliente{estudio && ` · ${estudio}`}
        </p>
        <Titulo id="resumen-caso" tabIndex={-1} className="display-heading m-0">{caso}</Titulo>
        <p className="hoja-resumen-datos">{emitido}{datos && ` · datos oficiales de ${formatPeriodo(datos)}`}{version && ` · versión ${version}`}</p>
      </header>

      {demostracion && <p className="callout-banner is-warning m-0" role="note">Demostración: los importes son de un ejemplo, no de este caso.</p>}
      <AvisoResultadosDesactualizados items={avisos} rutaActual="/entrega" sinEnlaces={copia} />

      {principal && (
        <section aria-labelledby="resumen-principal" className="hoja-resumen-principal">
          <h3 id="resumen-principal">{principal.titulo}</h3>
          <p className="hoja-resumen-importe tabular-amount">{formatPesos(principal.monto)}</p>
          {principal.partes.length > 0 && <Cifras cifras={principal.partes} className="hoja-resumen-partes" />}
          {principal.notas.map((texto) => <p key={texto}>{sinCortar(texto)}</p>)}
        </section>
      )}

      {porMes && (
        <section aria-labelledby="resumen-mes" className="hoja-resumen-mes">
          <h3 id="resumen-mes">El haber de {porMes.periodo}</h3>
          <Cifras cifras={porMes.cifras} className="hoja-resumen-lista" />
        </section>
      )}

      {otros.length > 0 && (
        <section aria-labelledby="resumen-otros" className="hoja-resumen-otros">
          <h3 id="resumen-otros">Otros importes del cálculo</h3>
          <Cifras cifras={otros} className="hoja-resumen-lista" />
        </section>
      )}

      {aplicado.length > 0 && (
        <section aria-labelledby="resumen-aplicado">
          <h3 id="resumen-aplicado">Qué se tuvo en cuenta</h3>
          <ul>{aplicado.map(({ titulo, valor }) => <li key={titulo}><strong>{titulo}:</strong> {valor}</li>)}</ul>
        </section>
      )}

      {alternativas && alternativas.filas.length > 0 && (
        <section aria-labelledby="resumen-alternativas">
          <h3 id="resumen-alternativas">Alternativas comparadas</h3>
          <p>{sinCortar(alternativas.referencia)}</p>
          <table className="hoja-resumen-tabla" aria-labelledby="resumen-alternativas">
            <thead><tr><th scope="col">Alternativa</th><th scope="col">Haber en {alternativas.hasta}</th><th scope="col">Retroactivo</th></tr></thead>
            <tbody>
              {alternativas.filas.map(({ nombre, haber, total, mayor }) => (
                <tr key={nombre} data-mayor={mayor || undefined}>
                  <th scope="row">{nombre}{mayor && <small> (mayor importe)</small>}</th>
                  <td className="tabular-amount">{formatPesos(haber)}</td>
                  <td className="tabular-amount">{formatPesos(total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {alternativas.conElBono && <p>{sinCortar(alternativas.conElBono)}</p>}
          <p>
            El mayor importe no es una recomendación: cuál conviene reclamar lo define el profesional.
            {alternativas.sinCalcular > 0 && ` ${alternativas.sinCalcular === 1 ? 'Una alternativa no se pudo calcular' : `${alternativas.sinCalcular} alternativas no se pudieron calcular`}: el motivo está en el expediente técnico.`}
          </p>
        </section>
      )}

      {nota && (
        <section aria-labelledby="resumen-recomendacion" className="hoja-resumen-recomendacion">
          <h3 id="resumen-recomendacion">Recomendación del estudio</h3>
          <p className="whitespace-pre-line">{nota}</p>
        </section>
      )}

      {(advertencias.length > 0 || criteriosPendientes > 0) && (
        <section aria-labelledby="resumen-advertencias" className="hoja-resumen-advertencias">
          <h3 id="resumen-advertencias">Qué hay que saber</h3>
          <ul>
            {advertencias.map((texto) => <li key={texto}>{sinCortar(texto)}</li>)}
            {criteriosPendientes > 0 && (
              <li>
                {criteriosPendientes === 1 ? 'Usa un criterio de interpretación' : `Usa ${criteriosPendientes} criterios de interpretación`} que
                todavía no validó un previsionalista. {criteriosPendientes === 1 ? 'Está' : 'Están'} en el expediente técnico, con su norma.
              </li>
            )}
          </ul>
        </section>
      )}

      <footer>
        Cada cuenta, con su norma y su fuente, está en el expediente técnico{version && ` de la misma versión, ${version}`}. Es un cálculo
        con los datos cargados: no asegura el resultado de un trámite ni de un juicio.
      </footer>
    </article>
  )
}
