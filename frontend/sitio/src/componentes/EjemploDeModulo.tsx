import { ExternalLink } from 'lucide-react'
import { PasosDeTrazabilidad } from '../../../src/features/landing/PasosDeTrazabilidad'
import type { Bloque, Ejemplo } from '../contenido/ejemplos'

/**
 * El ejemplo de una página de módulo, armado al construir el sitio (sin JavaScript en el navegador): las cifras, la
 * tabla y los pasos de un ejemplo dorado del contrato, y lo que la respuesta advierte. Solo da formato.
 */
function BloqueDelEjemplo({ bloque, indice }: { bloque: Bloque; indice: number }) {
  const id = `ejemplo-${indice + 1}`
  return (
    <article className="sitio-ejemplo" aria-labelledby={id} data-bloque="ejemplo">
      <h3 id={id} className="sitio-ejemplo-titulo">{bloque.titulo}</h3>
      {bloque.bajada && <p className="sitio-ejemplo-bajada">{bloque.bajada}</p>}

      {bloque.cifras && bloque.cifras.length > 0 && (
        <dl className="sitio-cifras">
          {bloque.cifras.map(({ rotulo, valor }) => (
            <div key={rotulo}>
              <dt>{rotulo}</dt>
              <dd className="tabular-amount">{valor}</dd>
            </div>
          ))}
        </dl>
      )}

      {bloque.tabla && (
        // La tabla puede ser más ancha que el teléfono: se desplaza sola, sin correr la página.
        <div className="sitio-tabla" role="region" aria-label={bloque.tabla.leyenda} tabIndex={0}>
          <table>
            <caption className="visually-hidden">{bloque.tabla.leyenda}</caption>
            <thead>
              <tr>
                {bloque.tabla.columnas.map(({ titulo, numero }) => (
                  <th key={titulo} scope="col" data-numero={numero || undefined}>{titulo}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {bloque.tabla.filas.map((fila, numeroDeFila) => (
                <tr key={numeroDeFila}>
                  {fila.map((celda, columna) => columna === 0
                    ? <th key={columna} scope="row">{celda}</th>
                    : <td key={columna} data-numero={bloque.tabla!.columnas[columna].numero || undefined}
                        className={bloque.tabla!.columnas[columna].numero ? 'tabular-amount' : undefined}>{celda}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {bloque.lista && bloque.lista.length > 0 && (
        <ul className="sitio-ejemplo-lista">
          {bloque.lista.map((linea) => <li key={linea}>{linea}</li>)}
        </ul>
      )}

      {bloque.pasos && bloque.pasos.length > 0 && <PasosDeTrazabilidad pasos={bloque.pasos} nivel={4} rotulo={`La trazabilidad · ${bloque.pasos.length} ${bloque.pasos.length === 1 ? 'paso' : 'pasos'}`} />}
    </article>
  )
}

export function EjemploDeModulo({ ejemplo }: { ejemplo: Ejemplo }) {
  return (
    <div className="sitio-ejemplos">
      {ejemplo.bloques.map((bloque, indice) => <BloqueDelEjemplo key={bloque.titulo} bloque={bloque} indice={indice} />)}

      {ejemplo.advertencias.length > 0 && (
        <aside className="sitio-advertencias" aria-labelledby="advertencias-titulo">
          <h3 id="advertencias-titulo">Lo que advierte la respuesta</h3>
          <ul>
            {ejemplo.advertencias.map((advertencia) => <li key={advertencia}>{advertencia}</li>)}
          </ul>
        </aside>
      )}

      <p className="sitio-origen">
        Sale de {ejemplo.archivos.map((archivo, indice) => (
          <span key={archivo}>{indice > 0 && ' y '}<code>contracts/ejemplos/{archivo}</code></span>
        ))}: un ejemplo del contrato de la API que el motor reproduce exacto en sus pruebas.
      </p>
    </div>
  )
}

/** Las normas que cita el ejemplo y sus fuentes oficiales. */
export function NormasDelEjemplo({ ejemplo }: { ejemplo: Ejemplo }) {
  return (
    <div className="sitio-normas">
      <ul className="sitio-normas-lista">
        {ejemplo.normas.map((norma) => <li key={norma}>{norma}</li>)}
      </ul>
      {ejemplo.fuentes.length > 0 && (
        <>
          <h3 className="sitio-normas-subtitulo">Fuentes oficiales</h3>
          <ul className="sitio-fuentes">
            {ejemplo.fuentes.map(({ texto, url }) => (
              <li key={url}>
                <a href={url} rel="noopener noreferrer">{texto} <ExternalLink aria-hidden="true" size={13} /></a>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}
