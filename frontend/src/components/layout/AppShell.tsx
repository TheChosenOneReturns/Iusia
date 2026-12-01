import { useEffect } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { ChartNoAxesCombined, ChevronDown, ClipboardList, FileCheck2, HeartPulse, Scale, Users, WalletCards } from 'lucide-react'
import { apiEnv } from '../../api/client'

const navItems = [
  { to: '/caso', label: 'Carga del caso', pageTitle: 'Carga del caso', icon: ClipboardList },
  { to: '/haber-inicial', label: 'Haber inicial', pageTitle: 'Haber inicial', icon: WalletCards },
  { to: '/retiro-invalidez', label: 'Retiro por invalidez', pageTitle: 'Retiro por invalidez', icon: HeartPulse },
  { to: '/pension', label: 'Pensión por fallecimiento', pageTitle: 'Pensión por fallecimiento', icon: Users },
  { to: '/movilidad', label: 'Movilidad', pageTitle: 'Simulador de movilidad', icon: ChartNoAxesCombined },
  { to: '/liquidacion', label: 'Liquidación de sentencias', pageTitle: 'Liquidación de sentencias', icon: FileCheck2 },
] as const

export function AppShell() {
  const { pathname } = useLocation()
  const active = navItems.find(({ to }) => pathname === to)
  const isMock = apiEnv.mode === 'mock'

  useEffect(() => {
    document.title = `${active?.pageTitle ?? 'Inicio'} | Iusia`
  }, [active])

  return (
    <div className="app-shell">
      <a href="#main-heading" className="visually-hidden skip-link">
        Saltar al contenido principal
      </a>

      <header className="app-rail">
        <Link to="/caso" className="app-brand">
          <span className="brand-mark"><Scale aria-hidden="true" size={21} strokeWidth={1.7} /></span>
          <span>Iusia</span>
        </Link>

        <nav aria-label="Principal" className="app-navigation">
          <ul role="list" className="app-nav-list">
            {navItems.map(({ to, label, icon: Icon }) => (
              <li key={to}>
                <NavLink to={to} className="app-nav-link">
                  <Icon aria-hidden="true" size={19} strokeWidth={1.7} />
                  <span>{label}</span>
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      </header>

      <div className="app-workspace">
        <div className="app-topbar no-print">
          <div className="app-frame app-topbar-inner">
            <span className="app-product">Cálculo previsional</span>
            <details className="app-connection">
              <summary>
                <span aria-hidden="true" className={isMock ? 'app-status-dot is-mock' : 'app-status-dot'} />
                {isMock ? 'Modo Mock (:4010)' : 'Modo Integración'}
                <ChevronDown aria-hidden="true" className="app-connection-chevron" size={14} />
              </summary>
              <p className="app-connection-detail">
                <strong>Servidor de cálculo</strong>
                <span>{apiEnv.baseUrl}</span>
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
