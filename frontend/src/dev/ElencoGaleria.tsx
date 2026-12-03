import { useState } from 'react'
import { Elenco, Personaje, type Animo, type Escena, type Gesto, type Quien } from '../components/elenco/Elenco'
import { reiniciarEntradas } from '../components/elenco/entradas'

const quienes: Quien[] = ['ines', 'bruno', 'elsa', 'ramiro']
const animos: Animo[] = ['neutral', 'feliz', 'pensando', 'festejando', 'preocupado']
const escenas: { escena: Escena; quien: Quien; animo: Animo; gesto?: Gesto }[] = [
  { escena: 'bienvenida', quien: 'ines', animo: 'feliz', gesto: 'saluda' },
  { escena: 'busqueda', quien: 'bruno', animo: 'pensando' },
  { escena: 'calendario', quien: 'elsa', animo: 'preocupado' },
  { escena: 'conexion', quien: 'ramiro', animo: 'preocupado' },
  { escena: 'entrega', quien: 'ines', animo: 'festejando' },
]

/** Galería del elenco, solo en desarrollo (`/dev/elenco`): el grupo, las escenas y los cinco ánimos. */
export function ElencoGaleria() {
  const [vuelta, setVuelta] = useState(0)
  return (
    <div className="grid gap-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 id="main-heading" tabIndex={-1} className="display-heading m-0">Elenco</h1>
        <button type="button" className="inicio-secundario" onClick={() => { reiniciarEntradas(); setVuelta((n) => n + 1) }}>
          Repetir las entradas
        </button>
      </div>
      <Elenco key={`grupo-${vuelta}`} alto={220} />
      <section key={`escenas-${vuelta}`} aria-label="Escenas" className="flex flex-wrap items-end gap-6">
        {escenas.map(({ escena, quien, animo, gesto }) => (
          <figure key={escena} className="m-0 grid justify-items-center gap-2 text-sm text-slate-700">
            <Personaje quien={quien} animo={animo} gesto={gesto} escena={escena} alto={150} />
            <figcaption>{escena}</figcaption>
          </figure>
        ))}
        <figure className="m-0 grid justify-items-center gap-2 text-sm text-slate-700">
          <Personaje quien="bruno" animo="pensando" gesto="calcula" alto={150} />
          <figcaption>calcula</figcaption>
        </figure>
      </section>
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
