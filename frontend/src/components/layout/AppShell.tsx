import { useEffect, useId, useRef, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router'
import { Menu, Scale } from 'lucide-react'
import { apiEnv } from '../../api/client'

if (
  typeof HTMLElement !== 'undefined' &&
  !Object.hasOwn(HTMLElement.prototype, 'popover')
) {
  void import('@oddbird/popover-polyfill')
}

interface NavItem {
  to: string
  label: string
  pageTitle: string
}

const NAV_ITEMS: readonly NavItem[] = [
  {
    to: '/caso',
    label: 'Carga del caso',
    pageTitle: 'Carga del caso | Iusia',
  },
  {
    to: '/haber-inicial',
    label: 'Haber inicial',
    pageTitle: 'Haber inicial | Iusia',
  },
  {
    to: '/movilidad',
    label: 'Movilidad',
    pageTitle: 'Simulador de movilidad | Iusia',
  },
  {
    to: '/liquidacion',
    label: 'Liquidación de sentencias',
    pageTitle: 'Liquidación de sentencias | Iusia',
  },
]

export function AppShell() {
  const location = useLocation()
  const rawId = useId()
  const menuId = `site-menu-${rawId.replace(/:/g, '')}`

  const headerRef = useRef<HTMLElement>(null)
  const innerRef = useRef<HTMLDivElement>(null)
  const menuRef = useRef<HTMLUListElement>(null)
  const [isWide, setIsWide] = useState(true)

  useEffect(() => {
    const active = NAV_ITEMS.find((item) => location.pathname.startsWith(item.to))
    document.title = active?.pageTitle ?? 'Inicio | Iusia · Cálculo Previsional Argentino'
  }, [location.pathname])

  useEffect(() => {
    const header = headerRef.current
    const inner = innerRef.current
    const menu = menuRef.current
    if (!header || !inner || !menu) {
      return
    }

    let wideState = true
    let lastCollapsedWidth = 0
    let rafId = 0

    const syncNavigationLayout = (forceMeasure = false) => {
      const currentHeaderWidth = header.clientWidth
      if (!forceMeasure && !wideState && currentHeaderWidth <= lastCollapsedWidth) {
        lastCollapsedWidth = currentHeaderWidth
        return
      }

      const wasPopoverOpen = menu.matches(':popover-open, .\\:popover-open')
      header.classList.add('is-measuring', 'is-wide')
      menu.removeAttribute('popover')

      const fitsInline = inner.scrollWidth <= inner.clientWidth
      wideState = fitsInline

      if (fitsInline) {
        setIsWide(true)
      } else {
        lastCollapsedWidth = currentHeaderWidth
        header.classList.remove('is-wide')
        menu.setAttribute('popover', 'auto')
        setIsWide(false)
        if (wasPopoverOpen && typeof menu.showPopover === 'function') {
          try {
            menu.showPopover()
          } catch {
            // Ignorar si el polyfill aún está inicializando
          }
        }
      }

      cancelAnimationFrame(rafId)
      rafId = requestAnimationFrame(() => {
        header.classList.remove('is-measuring')
      })
    }

    syncNavigationLayout(true)

    if (typeof ResizeObserver === 'undefined') {
      return () => cancelAnimationFrame(rafId)
    }

    const observer = new ResizeObserver(() => {
      syncNavigationLayout(false)
    })
    observer.observe(header)
    observer.observe(menu)

    return () => {
      observer.disconnect()
      cancelAnimationFrame(rafId)
    }
  }, [])

  const closePopoverIfCollapsed = () => {
    const menu = menuRef.current
    if (!isWide && menu && typeof menu.hidePopover === 'function') {
      try {
        menu.hidePopover()
      } catch {
        // Sin acción si ya estaba cerrado
      }
    }
  }

  return (
    <div className="min-h-dvh flex flex-col">
      <a href="#main-heading" className="visually-hidden skip-link">
        Saltar al contenido principal
      </a>

      <header
        ref={headerRef}
        className={isWide ? 'site-header is-wide' : 'site-header'}
      >
        <div ref={innerRef} className="header-inner">
          <NavLink
            to="/caso"
            className="inline-flex items-center gap-2 text-slate-900 font-bold text-lg no-underline min-h-9"
          >
            <Scale aria-hidden="true" className="size-5 text-teal-800 shrink-0" />
            <span>Iusia</span>
          </NavLink>

          <nav className="site-nav" aria-label="Principal">
            <button
              type="button"
              className="menu-button"
              popoverTarget={menuId}
              popoverTargetAction="toggle"
              aria-controls={menuId}
            >
              <Menu aria-hidden="true" className="size-4 shrink-0" />
              <span>Menú</span>
            </button>

            <ul id={menuId} ref={menuRef} className="site-menu">
              {NAV_ITEMS.map((item) => (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    className="nav-link"
                    onClick={closePopoverIfCollapsed}
                  >
                    {item.label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>

          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-300 bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-800 min-h-7">
            <span
              aria-hidden="true"
              className={`size-2 rounded-full ${
                apiEnv.mode === 'mock' ? 'bg-amber-600' : 'bg-emerald-700'
              }`}
            />
            <span>
              {apiEnv.mode === 'mock' ? 'Modo Mock (:4010)' : 'Modo Integración'}
            </span>
          </span>
        </div>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-8 py-8">
        <Outlet />
      </main>

      <footer className="border-t border-slate-200 bg-white mt-auto">
        <div className="max-w-6xl mx-auto px-4 sm:px-8 py-4 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-600">
          <p className="m-0">
            Iusia · Herramienta previsional argentina. La interfaz presenta los resultados y su trazabilidad normativa sin realizar cálculos locales.
          </p>
          <details className="no-print">
            <summary className="cursor-pointer font-medium text-teal-900 min-h-6 inline-flex items-center">
              Conexión de contrato
            </summary>
            <p className="mt-1 mb-0 font-mono text-xs text-slate-700">
              IUSIA_API_URL = {apiEnv.baseUrl}
            </p>
          </details>
        </div>
      </footer>
    </div>
  )
}
