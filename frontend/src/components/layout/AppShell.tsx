import { useEffect } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { ChartNoAxesCombined, ChevronDown, ClipboardList, FileCheck2, FolderCheck, HeartPulse, Scale, Users, WalletCards } from 'lucide-react'
import { apiEnv } from '../../api/client'
import { formatPeriodo } from '../../lib/format'
import { criteria } from '../../features/caso/caseDraft'
import type { InitialCalculation } from '../../features/haber-inicial/initialCalculation'

const navGroups = [
  {
    group: 'Caso',
    items: [
      { to: '/caso', label: 'Carga del caso', pageTitle: 'Carga del caso', icon: ClipboardList },
    ],
  },
  {
    group: 'Cálculo inicial',
    items: [
      { to: '/haber-inicial', label: 'Haber inicial', pageTitle: 'Haber inicial', icon: WalletCards },
      { to: '/retiro-invalidez', label: 'Retiro por invalidez', pageTitle: 'Retiro por invalidez', icon: HeartPulse },
      { to: '/pension', label: 'Pensión por fallecimiento', pageTitle: 'Pensión por fallecimiento', icon: Users },
    ],
  },
  {
    group: 'Reajuste y cobro',
    items: [
      { to: '/movilidad', label: 'Movilidad', pageTitle: 'Simulador de movilidad', icon: ChartNoAxesCombined },
      { to: '/liquidacion', label: 'Liquidación de sentencias', pageTitle: 'Liquidación de sentencias', icon: FileCheck2 },
    ],
  },
] as const

const allItems = navGroups.flatMap(({ group, items }) =>
  items.map((item) => ({ ...item, group })),
)

export function AppShell({ activeCalculation }: { activeCalculation?: InitialCalculation }) {
  const { pathname } = useLocation()
  const active = allItems.find(({ to }) => pathname === to)
  const isMock = apiEnv.mode === 'mock'
  const activeResult = activeCalculation?.result

  useEffect(() => {
    document.title = `${active?.pageTitle ?? 'Inicio'} | Iusia`
  }, [active])

  return (
    <div className="app-shell">
      <a href="#main-heading" className="visually-hidden skip-link">
        Saltar al contenido principal
      </a>

      <header className="app-rail">
        <div className="app-rail-inner">
          <div className="app-rail-header">
            <Link to="/caso" className="app-brand">
              <span className="brand-mark"><Scale aria-hidden="true" size={20} strokeWidth={1.75} /></span>
              <span>Iusia</span>
            </Link>
          </div>

          <nav aria-label="Principal" className="app-navigation">
            <div className="app-nav-groups">
              {navGroups.map(({ group, items }) => (
                <div key={group} className="app-nav-group">
                  <p className="app-nav-group-label">{group}</p>
                  <ul role="list" className="app-nav-list">
                    {items.map(({ to, label, icon: Icon }) => (
                      <li key={to}>
                        <NavLink to={to} className="app-nav-link">
                          <Icon aria-hidden="true" size={18} strokeWidth={1.75} />
                          <span>{label}</span>
                        </NavLink>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </nav>
        </div>
      </header>

      <div className="app-workspace">
        <div className="app-topbar no-print">
          <div className="app-frame app-topbar-inner">
            <div className="app-context">
              <span className="app-breadcrumb">
                <span>{active?.group ?? 'Cálculo previsional'}</span>
                <span aria-hidden="true">/</span>
                <strong>{active?.label ?? 'Inicio'}</strong>
              </span>
              {activeResult && pathname !== '/haber-inicial' && (
                <Link to="/haber-inicial" className="app-case-chip tabular-amount">
                  <FolderCheck aria-hidden="true" size={13} strokeWidth={1.9} />
                  <span>
                    Alta {formatPeriodo(activeResult.periodo_alta)}
                    {activeCalculation?.criterion ? ` · ${criteria[activeCalculation.criterion]}` : ''}
                  </span>
                </Link>
              )}
            </div>

            <details className={isMock ? 'app-connection is-mock' : 'app-connection'}>
              <summary>
                <span aria-hidden="true" className={isMock ? 'app-status-dot is-mock' : 'app-status-dot'} />
                {isMock ? 'Modo Mock (:4010)' : 'Modo Integración'}
                <ChevronDown aria-hidden="true" className="app-connection-chevron" size={14} />
              </summary>
              <p className="app-connection-detail">
                <strong>Servidor de cálculo</strong>
                <span className="font-mono text-xs">{apiEnv.baseUrl}</span>
              </p>
            </details>
          </div>
        </div>

        <main className="app-frame app-content">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
