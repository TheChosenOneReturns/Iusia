/** Las iniciales de un nombre: la primera letra de las dos primeras palabras («Laura Ficticia» → «LF»). */
function iniciales(nombre: string) {
  const palabras = nombre.trim().split(/\s+/).filter(Boolean)
  return (palabras.slice(0, 2).map((palabra) => palabra[0]).join('') || '?').toLocaleUpperCase('es-AR')
}

/**
 * La persona, como un sello: sus iniciales en la display de la casa, sobre el morado de Iusia (DESIGN.md §3.2).
 * Es decorativo: el nombre siempre está escrito al lado o en el nombre accesible del control que lo contiene.
 */
export function Avatar({ nombre, tamano = 'chico', className }: { nombre: string; tamano?: 'chico' | 'medio' | 'grande'; className?: string }) {
  return (
    <span aria-hidden="true" className={['avatar', `avatar-${tamano}`, className].filter(Boolean).join(' ')}>
      {iniciales(nombre)}
    </span>
  )
}
