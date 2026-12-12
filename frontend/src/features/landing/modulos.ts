import type { Modulo } from '../../components/layout/navigation'

/** La viñeta grabada de cada módulo: la misma que lleva su pantalla (DESIGN.md §3.3.2). */
export type Grabado = 'balanza' | 'faro' | 'arbol' | 'reloj-arena' | 'reloj' | 'monedas' | 'sello' | 'abaco'

export interface ModuloPublico {
  /** La dirección de su página en el sitio: `/funciones/<slug>/`. */
  slug: string
  /** El módulo de la plataforma: da el nombre, el ícono, la pantalla y el color de denominación. */
  modulo: Modulo
  grabado: Grabado
  /** Una línea, verificada en el código, que dice qué calcula. */
  linea: string
}

/**
 * Los módulos que el sitio presenta, en el orden del riel de la plataforma. Cada línea dice solo lo que hace el
 * motor; el detalle de cada uno está en su página (`frontend/sitio/src/contenido/modulos.ts`).
 */
export const MODULOS = [
  { slug: 'haber-inicial', modulo: 'haber', grabado: 'balanza', linea: 'PBU, PC y PAP de la Ley 24.241, con los regímenes especiales y diferenciales.' },
  { slug: 'retiro-por-invalidez', modulo: 'retiro', grabado: 'faro', linea: 'El retiro sobre el ingreso base, con sus requisitos y garantías.' },
  { slug: 'pension-por-fallecimiento', modulo: 'pension', grabado: 'arbol', linea: 'La pensión del grupo y la parte de cada beneficiario, con la prorrata cuando pasa del 100 %.' },
  { slug: 'moratoria', modulo: 'moratoria', grabado: 'reloj-arena', linea: 'Qué meses faltan y cuáles se pueden regularizar con las Leyes 24.476 y 27.705.' },
  { slug: 'movilidad', modulo: 'movilidad', grabado: 'reloj', linea: 'El haber mes a mes desde 1995, con la ley de cada período o los tramos de una sentencia.' },
  { slug: 'comparar-escenarios', modulo: 'comparativo', grabado: 'sello', linea: 'Qué paga cada criterio y cada fallo para el mismo caso, en un solo cuadro.' },
  { slug: 'liquidacion-de-sentencias', modulo: 'liquidacion', grabado: 'monedas', linea: 'Diferencias, aguinaldo, prescripción e intereses a tasa pasiva, con los pagos a cuenta.' },
  { slug: 'calculadoras', modulo: 'calculadoras', grabado: 'abaco', linea: 'Intereses y actualización de importes con las series oficiales.' },
  { slug: 'indices-oficiales', modulo: 'indices', grabado: 'abaco', linea: 'IPC, RIPTE, tasa pasiva del BCRA e ISBIC, mes a mes y con su fuente.' },
] as const satisfies readonly ModuloPublico[]

export type SlugDeModulo = (typeof MODULOS)[number]['slug']

/** Las tres familias de «Qué calcula» (frontend/sitio/DESIGN.md §7, fila 4), con los módulos en el orden del riel. */
export const FAMILIAS = [
  { id: 'primer-haber', nombre: 'El primer haber', modulos: ['haber-inicial', 'retiro-por-invalidez', 'pension-por-fallecimiento', 'moratoria'] },
  { id: 'reajuste', nombre: 'Reajuste y cobro', modulos: ['movilidad', 'comparar-escenarios', 'liquidacion-de-sentencias'] },
  { id: 'herramientas', nombre: 'Herramientas', modulos: ['calculadoras', 'indices-oficiales'] },
] as const satisfies readonly { id: string; nombre: string; modulos: readonly SlugDeModulo[] }[]

/** La página del módulo en el sitio. */
export function rutaDelModulo(slug: string) {
  return `/funciones/${slug}/`
}
