/** Las viñetas grabadas de las pantallas (src/assets/grabados/, DESIGN.md §3.3.2). */
export type GrabadoVineta =
  | 'abaco'
  | 'arbol'
  | 'balanza'
  | 'escudo'
  | 'faro'
  | 'legajos'
  | 'monedas'
  | 'pluma'
  | 'reloj'
  | 'reloj-arena'
  | 'sello'

/**
 * La viñeta grabada de una pantalla: un objeto del oficio dentro de un campo de líneas, como en los billetes
 * (DESIGN.md §3.3.2). Va detrás del encabezado, en el color del módulo, y es solo decoración.
 *
 * - Al entrar, la tinta se asienta desde el objeto hacia afuera y un brillo tornasolado la cruza una vez.
 * - Al bajar la página, flota un poco más lento que el contenido.
 * - Con movimiento reducido aparece quieta; no se imprime ni se dibuja con colores forzados.
 *
 * El contenedor tiene que llevar la clase `con-vineta` (PageHeader lo hace con su prop `vineta`).
 */
export function Vineta({ grabado, className }: { grabado: GrabadoVineta; className?: string }) {
  return <span aria-hidden="true" data-grabado={grabado} className={['vineta no-print', className].filter(Boolean).join(' ')} />
}
