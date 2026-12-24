import type { allNavItems } from '../../components/layout/navigation'

export type RutaDelMenu = (typeof allNavItems)[number]['to']

export interface Pregunta {
  to: RutaDelMenu
  pregunta: string
  /** Parte de un caso cargado: sin él, la pantalla solo puede pedir que se cargue. */
  conCaso?: boolean
}

/**
 * Cada herramienta, por la pregunta que responde (DESIGN.md §11.2). Es la única lista: la usan Inicio, el buscador
 * (Ctrl K) y la guía de herramientas. El nombre, el ícono y el color salen del menú.
 */
export const preguntas: readonly { momento: string; items: readonly Pregunta[] }[] = [
  {
    momento: 'Antes de pedir el beneficio',
    items: [
      { to: '/derecho', pregunta: '¿Ya se puede jubilar?' },
      { to: '/haber-inicial', pregunta: '¿Cuánto va a cobrar?' },
      { to: '/encuadre', pregunta: '¿Qué régimen le conviene?', conCaso: true },
      { to: '/moratoria', pregunta: '¿Le faltan aportes?' },
      { to: '/retiro-invalidez', pregunta: '¿No puede seguir trabajando?' },
      { to: '/pension', pregunta: '¿Cuánto le toca a cada familiar?' },
    ],
  },
  {
    momento: 'Cuando ya cobra',
    items: [
      { to: '/conciliacion', pregunta: '¿ANSES lo calculó bien?', conCaso: true },
      { to: '/movilidad', pregunta: '¿Cuánto tendría que cobrar hoy?' },
      { to: '/comparativo', pregunta: '¿Conviene reclamar?', conCaso: true },
      { to: '/liquidacion', pregunta: '¿Cuánto le deben?' },
    ],
  },
  {
    momento: 'Para una consulta suelta',
    items: [
      { to: '/calculadoras', pregunta: '¿Cuánto es ese importe hoy?' },
      { to: '/indices', pregunta: '¿Cuánto valía el índice?' },
    ],
  },
]

export const preguntaDe = (ruta: string) => preguntas.flatMap(({ items }) => items).find(({ to }) => to === ruta)
