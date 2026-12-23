import { Calculator, CalendarClock, CalendarDays, ChartNoAxesCombined, ClipboardList, ContactRound, FileCheck2, GitCompareArrows, HeartPulse, FolderOpen, House, Scale, ShieldCheck, Signpost, TrendingUp, Users, WalletCards } from 'lucide-react'

/**
 * Módulos de Iusia. Cada uno tiene su denominación de color (DESIGN.md §5.6): solo en íconos,
 * navegación y ornamentos, nunca en datos ni estados.
 */
export type Modulo = 'inicio' | 'casos' | 'carga' | 'derecho' | 'haber' | 'retiro' | 'pension' | 'moratoria' | 'movilidad' | 'comparativo' | 'liquidacion' | 'calculadoras' | 'indices' | 'cuenta'

/** Pantallas de Iusia agrupadas por etapa del trabajo (DESIGN.md §7.2). */
export const navGroups = [
  {
    group: 'Inicio',
    items: [
      { to: '/inicio', modulo: 'inicio', label: 'Inicio', short: 'Inicio', pageTitle: 'Inicio', icon: House },
    ],
  },
  {
    group: 'Caso',
    items: [
      { to: '/agenda', modulo: 'casos', label: 'Agenda', short: 'Agenda', pageTitle: 'Agenda', icon: CalendarDays },
      { to: '/clientes', modulo: 'casos', label: 'Clientes', short: 'Clientes', pageTitle: 'Clientes', icon: ContactRound },
      { to: '/casos', modulo: 'casos', label: 'Casos guardados', short: 'Casos', pageTitle: 'Casos', icon: FolderOpen },
      { to: '/caso', modulo: 'carga', label: 'Carga del caso', short: 'Caso', pageTitle: 'Carga del caso', icon: ClipboardList },
    ],
  },
  {
    group: 'Cálculo inicial',
    items: [
      { to: '/derecho', modulo: 'derecho', label: 'Derecho a jubilarse', short: 'Derecho', pageTitle: 'Derecho a jubilarse', icon: ShieldCheck },
      { to: '/encuadre', modulo: 'derecho', label: 'En qué régimen encuadra', short: 'Régimen', pageTitle: 'En qué régimen encuadra', icon: Signpost },
      { to: '/haber-inicial', modulo: 'haber', label: 'Haber inicial', short: 'Haber', pageTitle: 'Haber inicial', icon: WalletCards },
      { to: '/conciliacion', modulo: 'haber', label: 'Comparar con ANSES', short: 'ANSES', pageTitle: 'Comparar con ANSES', icon: GitCompareArrows },
      { to: '/retiro-invalidez', modulo: 'retiro', label: 'Retiro por invalidez', short: 'Retiro', pageTitle: 'Retiro por invalidez', icon: HeartPulse },
      { to: '/pension', modulo: 'pension', label: 'Pensión por fallecimiento', short: 'Pensión', pageTitle: 'Pensión por fallecimiento', icon: Users },
      { to: '/moratoria', modulo: 'moratoria', label: 'Moratoria', short: 'Moratoria', pageTitle: 'Planificador de moratoria', icon: CalendarClock },
    ],
  },
  {
    group: 'Reajuste y cobro',
    items: [
      { to: '/movilidad', modulo: 'movilidad', label: 'Movilidad', short: 'Movilidad', pageTitle: 'Simulador de movilidad', icon: ChartNoAxesCombined },
      { to: '/comparativo', modulo: 'comparativo', label: 'Comparar escenarios', short: 'Comparar', pageTitle: 'Comparar escenarios', icon: Scale },
      { to: '/liquidacion', modulo: 'liquidacion', label: 'Liquidación de sentencias', short: 'Liquidación', pageTitle: 'Liquidación de sentencias', icon: FileCheck2 },
      { to: '/calculadoras', modulo: 'calculadoras', label: 'Calculadoras', short: 'Calcular', pageTitle: 'Calculadoras', icon: Calculator },
      { to: '/indices', modulo: 'indices', label: 'Índices oficiales', short: 'Índices', pageTitle: 'Índices oficiales', icon: TrendingUp },
    ],
  },
] as const

export const allNavItems = navGroups.flatMap(({ group, items }) =>
  items.map((item) => ({ ...item, group })),
)
