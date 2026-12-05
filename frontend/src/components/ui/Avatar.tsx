import type { Retrato } from '../../lib/retrato'

/** Las iniciales de un nombre: la primera letra de las dos primeras palabras («Laura Ficticia» → «LF»). */
function iniciales(nombre: string) {
  const palabras = nombre.trim().split(/\s+/).filter(Boolean)
  return (palabras.slice(0, 2).map((palabra) => palabra[0]).join('') || '?').toLocaleUpperCase('es-AR')
}

/**
 * La persona, como un sello sobre el morado de Iusia (DESIGN.md §3.2 y §3.3.3): un retrato grabado (un busto genérico
 * dentro de un medallón, en tinta clara) o sus iniciales en la display de la casa.
 *
 * Es decorativo: el nombre siempre está escrito al lado o en el nombre accesible del control que lo contiene. Con
 * colores forzados, el retrato deja paso a las iniciales.
 */
export function Avatar({ nombre, tamano = 'chico', retrato = 'iniciales', className }: {
  nombre: string
  tamano?: 'chico' | 'medio' | 'grande'
  retrato?: Retrato
  className?: string
}) {
  const conRetrato = retrato !== 'iniciales'
  return (
    <span aria-hidden="true" data-retrato={conRetrato ? retrato : undefined}
      className={['avatar', `avatar-${tamano}`, className].filter(Boolean).join(' ')}>
      <span className="avatar-iniciales">{iniciales(nombre)}</span>
    </span>
  )
}
