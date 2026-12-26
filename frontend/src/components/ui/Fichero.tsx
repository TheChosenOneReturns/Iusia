import '../../styles/fichero.css'
import { ArrowRight, ChevronsDownUp, ChevronsUpDown } from 'lucide-react'
import { useId, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'

export interface Hoja {
  id: string
  nombre: ReactNode
  /** Lo que se lee en la lista, sin abrirla: el importe o el estado. */
  valor?: ReactNode
  cuerpo: ReactNode
  /** Al lado de la lista, la hoja abre con este nombre y este importe en grande. Es solo dibujo: ya están en su renglón. */
  cartel?: { nombre: string; valor?: string }
  /** Un renglón que no se abre. */
  fija?: boolean
  datos?: Record<`data-${string}`, string | undefined>
}

/**
 * Una lista y su lectura (DESIGN.md §21.1bu): a un lado, los renglones; al otro, el elegido entero. Reemplaza a las filas que se
 * abrían una debajo de la otra. En una pantalla angosta la lectura va debajo de su renglón; en papel, van todas.
 */
export function Fichero({ hojas, rotulo, intro, elegida: primera = 0, abajo = false, papel = false, numerada = false, verTodas, className = '' }: {
  hojas: readonly Hoja[]
  rotulo: string
  /** Una línea sobre la lista, solo en pantalla. */
  intro?: ReactNode
  /** Cuál empieza abierta; `-1`, ninguna. */
  elegida?: number
  /** La lectura debajo de toda la lista, a lo ancho. */
  abajo?: boolean
  /** La lectura sobre papel y no sobre tinta. */
  papel?: boolean
  numerada?: boolean
  /** Con este botón se leen todas a la vez. */
  verTodas?: { abrir: string; cerrar: string }
  className?: string
}) {
  const id = useId()
  const [elegida, setElegida] = useState(primera)
  const [todas, setTodas] = useState(false)
  // Con otra cuenta puede haber menos renglones.
  const lugar = elegida < hojas.length ? elegida : 0

  function conFlechas(event: KeyboardEvent<HTMLElement>) {
    const paso = { ArrowDown: 1, ArrowUp: -1 }[event.key]
    const cabezas = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('.fichero-cabeza:is(button)')]
    const actual = cabezas.indexOf(event.target as HTMLButtonElement)
    if (!paso || actual < 0) return
    event.preventDefault()
    cabezas[(actual + paso + cabezas.length) % cabezas.length].focus()
  }

  const Lista = numerada ? 'ol' : 'ul'
  return (
    <div className={`fichero ${className}`.trim()} data-abajo={abajo || undefined} data-papel={papel || undefined} data-todas={todas || undefined} data-sola={hojas.length === 1 || undefined}>
      {(intro || (verTodas && hojas.length > 1)) && (
        <div className="fichero-intro no-print">
          <span>{intro}</span>
          {verTodas && hojas.length > 1 && (
            <button type="button" className="boton-chico" aria-expanded={todas} onClick={() => setTodas(!todas)}>
              {todas ? <ChevronsDownUp aria-hidden="true" size={14} /> : <ChevronsUpDown aria-hidden="true" size={14} />}
              <span>{todas ? verTodas.cerrar : verTodas.abrir}</span>
            </button>
          )}
        </div>
      )}
      <Lista role="list" aria-label={rotulo} className="fichero-lista" style={{ '--renglones': hojas.length } as CSSProperties} onKeyDown={conFlechas}>
        {hojas.map(({ id: clave, nombre, valor, cuerpo, cartel, fija, datos }, i) => {
          const abierta = !todas && i === lugar && !fija
          const cabeza = (
            <>
              {numerada && <span className="fichero-numero" aria-hidden="true">{i + 1}</span>}
              <span className="fichero-nombre">{nombre}</span>
              {valor !== undefined && <span className="fichero-valor">{valor}</span>}
              {!numerada && !fija && !todas && <ArrowRight aria-hidden="true" size={16} className="fichero-ir" />}
            </>
          )
          return (
            <li key={clave} data-elegida={abierta || undefined} {...datos}>
              {fija || todas ? <div className="fichero-cabeza">{cabeza}</div> : (
                <button type="button" className="fichero-cabeza" aria-expanded={abierta} aria-controls={`${id}-${i}`} onClick={() => setElegida(abierta && (abajo || hojas.length === 1) ? -1 : i)}>{cabeza}</button>
              )}
              <div id={`${id}-${i}`} className="fichero-hoja" inert={!abierta && !todas && !fija}>
                {cartel && (
                  <div className="fichero-cartel" aria-hidden="true">
                    {numerada && hojas.length > 1 && <span data-texto={`Paso ${i + 1} de ${hojas.length}`} />}
                    <b data-texto={cartel.nombre} />
                    {cartel.valor && <i data-texto={cartel.valor} />}
                  </div>
                )}
                {cuerpo}
                {numerada && i + 1 < hojas.length && (
                  <button type="button" className="boton-texto fichero-sigue no-print" onClick={() => setElegida(i + 1)}>
                    <span className="sr-only">Siguiente paso: </span>{hojas[i + 1].nombre} <ArrowRight aria-hidden="true" size={15} />
                  </button>
                )}
              </div>
            </li>
          )
        })}
      </Lista>
    </div>
  )
}
