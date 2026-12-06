/**
 * El nombre de la casa en mayúsculas romanas, con IUS resaltado: ius es el derecho, en latín (DESIGN.md §3.2). Va
 * siempre sobre tinta. El lector de pantalla lee «Iusia» de corrido, no letra por letra.
 */
export function NombreIusia({ className }: { className?: string }) {
  return (
    <span className={['nombre-iusia', className].filter(Boolean).join(' ')}>
      <span className="visually-hidden">Iusia</span>
      <span aria-hidden="true" className="nombre-iusia-ius">IUS</span>
      <span aria-hidden="true" className="nombre-iusia-ia">IA</span>
    </span>
  )
}
