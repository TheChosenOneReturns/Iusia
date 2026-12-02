import { Elenco, Personaje, type Animo, type Quien } from '../components/elenco/Elenco'

const quienes: Quien[] = ['ines', 'bruno', 'elsa', 'ramiro', 'folio']
const animos: Animo[] = ['neutral', 'feliz', 'pensando', 'festejando', 'preocupado']

/** Galería del elenco, solo en desarrollo (`/dev/elenco`): todos los personajes en sus cinco ánimos. */
export function ElencoGaleria() {
  return (
    <div className="grid gap-8">
      <h1 id="main-heading" tabIndex={-1} className="display-heading m-0">Elenco</h1>
      <Elenco alto={220} />
      <table className="data-table">
        <caption className="sr-only">Personajes y ánimos</caption>
        <thead>
          <tr><th scope="col">Personaje</th>{animos.map((animo) => <th key={animo} scope="col">{animo}</th>)}</tr>
        </thead>
        <tbody>
          {quienes.map((quien) => (
            <tr key={quien}>
              <th scope="row">{quien}</th>
              {animos.map((animo) => <td key={animo}><Personaje quien={quien} animo={animo} alto={120} /></td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
