import { CalendarClock, ChartNoAxesCombined, ClipboardList, FileCheck2, HeartPulse, FolderOpen, House, Users, WalletCards, Zap } from 'lucide-react'

/** Pantallas de Iusia agrupadas por etapa del trabajo (DESIGN.md §7.2). */
export const navGroups = [
  {
    group: 'Inicio',
    items: [
      { to: '/inicio', label: 'Inicio', short: 'Inicio', pageTitle: 'Inicio', icon: House },
    ],
  },
  {
    group: 'Caso',
    items: [
      { to: '/casos', label: 'Casos guardados', short: 'Casos', pageTitle: 'Casos', icon: FolderOpen },
      { to: '/caso', label: 'Carga del caso', short: 'Caso', pageTitle: 'Carga del caso', icon: ClipboardList },
    ],
  },
  {
    group: 'Cálculo inicial',
    items: [
      { to: '/calculo-rapido', label: 'Cálculo rápido', short: 'Rápido', pageTitle: 'Cálculo rápido', icon: Zap },
      { to: '/haber-inicial', label: 'Haber inicial', short: 'Haber', pageTitle: 'Haber inicial', icon: WalletCards },
      { to: '/retiro-invalidez', label: 'Retiro por invalidez', short: 'Retiro', pageTitle: 'Retiro por invalidez', icon: HeartPulse },
      { to: '/pension', label: 'Pensión por fallecimiento', short: 'Pensión', pageTitle: 'Pensión por fallecimiento', icon: Users },
      { to: '/moratoria', label: 'Moratoria', short: 'Moratoria', pageTitle: 'Planificador de moratoria', icon: CalendarClock },
    ],
  },
  {
    group: 'Reajuste y cobro',
    items: [
      { to: '/movilidad', label: 'Movilidad', short: 'Movilidad', pageTitle: 'Simulador de movilidad', icon: ChartNoAxesCombined },
      { to: '/liquidacion', label: 'Liquidación de sentencias', short: 'Liquidación', pageTitle: 'Liquidación de sentencias', icon: FileCheck2 },
    ],
  },
] as const

export const allNavItems = navGroups.flatMap(({ group, items }) =>
  items.map((item) => ({ ...item, group })),
)
