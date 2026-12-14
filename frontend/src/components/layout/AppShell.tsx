import { Suspense, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react'
import { Outlet, useLocation } from 'react-router'
import {
  AlertTriangle,
  ChevronDown,
  ChevronLeft,
  FolderCheck,
  LayoutGrid,
  Menu,
  Search,
  UserRound,
  X,
} from 'lucide-react'
import { apiEnv } from '../../api/client'
import { formatPeriodo } from '../../lib/format'
import { criteria } from '../../features/caso/caseLabels'
import type { InitialCalculation } from '../../features/haber-inicial/initialCalculation'
import { ThemeSwitcher } from '../ui/ThemeSwitcher'
import { Marca } from '../brand/Marca'
import { NombreIusia } from '../brand/NombreIusia'
import { CommandPalette } from './CommandPalette'
import { AccountMenu } from './AccountMenu'
import { allNavItems, navGroups, type Modulo } from './navigation'
import { ShellLink, ShellNavLink } from './ShellLink'
import { CaseThread } from './CaseThread'
import { caseThreadRoutes } from '../../lib/caso/caseThreadRoutes'
import { useRestoreFocus } from '../../lib/useRestoreFocus'
import { useDialogExit } from '../../lib/useDialogExit'
import { CalculatingState } from '../ui/StateIllustration'
import { useSession } from '../../lib/casos/session'
import { useDataVersion, useDatosVencidos, useVersionesDelServidor } from '../../api/useDataVersion'
import { SaveCase } from '../../features/casos/SaveCase'
import { useAutoguardado } from '../../lib/casos/autoguardado'

/** Destinos de la barra inferior en móvil (DESIGN.md §7.2). El resto vive en «Más». */
const bottomItems = ['/inicio', '/caso', '/liquidacion'] as const

const railStorageKey = 'iusia-rail'

function readRailCollapsed() {
  try {
    return window.localStorage.getItem(railStorageKey) === 'colapsado'
  } catch {
    return false
  }
}

function NavGroups({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <div className="app-nav-groups">
      {navGroups.map(({ group, items }) => (
        <div key={group} className="app-nav-group">
          {/* Un grupo de un solo ítem con el mismo nombre no necesita rótulo. */}
          {!(items.length === 1 && items[0].label === group) && <p className="app-nav-group-label">{group}</p>}
          <ul role="list" className="app-nav-list">
            {items.map(({ to, label, icon: Icon, modulo }) => (
              <li key={to}>
                <ShellNavLink to={to} className="app-nav-link" data-label={label} data-modulo={modulo} onClick={onNavigate}>
                  <Icon aria-hidden="true" size={18} strokeWidth={1.75} />
                  <span className="app-nav-text">{label}</span>
                </ShellNavLink>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  )
}

/**
 * Deslizador del ítem activo en el rail (DESIGN.md §9.3): un solo fondo que
 * se mueve entre opciones, detrás del texto, en vez de aparecer y desaparecer.
 */
function useRailSlider(pathname: string, collapsed: boolean) {
  const nav = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const element = nav.current
    if (!element) return
    const place = () => {
      const active = element.querySelector<HTMLElement>('.app-nav-link[aria-current="page"]')
      if (!active) {
        element.style.removeProperty('--slider-h')
        return
      }
      const navBox = element.getBoundingClientRect()
      const box = active.getBoundingClientRect()
      element.style.setProperty('--slider-y', `${box.top - navBox.top + element.scrollTop}px`)
      element.style.setProperty('--slider-x', `${box.left - navBox.left}px`)
      element.style.setProperty('--slider-w', `${box.width}px`)
      element.style.setProperty('--slider-h', `${box.height}px`)
    }
    place()
    const frame = requestAnimationFrame(() => element.setAttribute('data-slider-ready', ''))
    // El ancho del rail se anima al colapsar: el deslizador se vuelve a medir mientras cambia.
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(place) : undefined
    observer?.observe(element)
    window.addEventListener('resize', place)
    return () => {
      cancelAnimationFrame(frame)
      observer?.disconnect()
      window.removeEventListener('resize', place)
    }
  }, [pathname, collapsed])
  return nav
}

const GRABADO_MINIMO = 144
const GRABADO_MAXIMO = 272

/**
 * La columna grabada al pie del riel (DESIGN.md §9.3.1) va entera o no va: mide el lugar libre debajo del menú y la
 * muestra solo si entra con al menos 9rem. Al ocultarse conserva su tamaño, así se desvanece sin encogerse.
 */
function useGrabadoDelRiel(interior: RefObject<HTMLDivElement | null>, menu: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const contenedor = interior.current
    const navegacion = menu.current
    if (!contenedor || !navegacion) return
    const medir = () => {
      const libre = contenedor.getBoundingClientRect().bottom - navegacion.getBoundingClientRect().bottom - 16
      const alto = Math.min(Math.max(libre, 0), GRABADO_MAXIMO)
      const entra = alto >= GRABADO_MINIMO
      if (entra) contenedor.style.setProperty('--grabado-h', `${Math.round(alto)}px`)
      contenedor.dataset.grabado = entra ? 'si' : 'no'
    }
    medir()
    // Plegar o abrir el riel cambia el alto del menú (los títulos de grupo): se vuelve a medir.
    const observador = typeof ResizeObserver === 'function' ? new ResizeObserver(medir) : undefined
    observador?.observe(navegacion)
    observador?.observe(contenedor)
    window.addEventListener('resize', medir)
    return () => {
      observador?.disconnect()
      window.removeEventListener('resize', medir)
    }
  }, [interior, menu])
}

function NavDrawer({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useRestoreFocus()
  const { closing, requestClose } = useDialogExit(dialog, onClose)

  useEffect(() => {
    const element = dialog.current
    if (!element) return
    if (typeof element.showModal === 'function') {
      if (!element.open) element.showModal()
    } else {
      element.setAttribute('open', '')
    }
  }, [])

  return (
    <dialog
      ref={dialog}
      className="nav-drawer"
      aria-label="Menú de Iusia"
      data-closing={closing || undefined}
      onCancel={(event) => {
        event.preventDefault()
        requestClose()
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) requestClose()
      }}
    >
      <div className="nav-drawer-body">
        <span aria-hidden="true" className="nav-drawer-handle" />
        <div className="app-rail-header">
          <ShellLink to="/inicio" className="app-brand" onClick={onClose}>
            <span className="brand-mark"><Marca tamano={38} /></span>
            <NombreIusia />
          </ShellLink>
          <button type="button" className="nav-drawer-close" onClick={requestClose} aria-label="Cerrar menú">
            <X aria-hidden="true" size={20} strokeWidth={1.9} />
          </button>
        </div>
        <nav aria-label="Menú" className="app-navigation">
          <NavGroups onNavigate={onClose} />
        </nav>
        <div className="nav-drawer-theme">
          <span>Tema</span>
          <ThemeSwitcher />
        </div>
      </div>
    </dialog>
  )
}

export function AppShell({ activeCalculation }: { activeCalculation?: InitialCalculation }) {
  const { pathname } = useLocation()
  // Pantallas fuera del menú: la miga de pan dice dónde se está, no «Inicio».
  const extraPages: Record<string, { group: string; label: string; pageTitle: string; modulo: Modulo }> = {
    '/entrega': { group: 'Caso', label: 'Entrega del expediente', pageTitle: 'Entrega del expediente', modulo: 'carga' },
    '/cuenta': { group: 'Cuenta', label: 'Cuenta', pageTitle: 'Cuenta', modulo: 'cuenta' },
  }
  const active = allNavItems.find(({ to }) => pathname === to)
    ?? extraPages[pathname]
    ?? (pathname.startsWith('/casos/') ? { group: 'Caso', label: 'Portada del caso', pageTitle: 'Portada del caso', modulo: 'casos' as const } : undefined)
  const pageTitle = active?.pageTitle ?? 'Inicio'
  const isMock = apiEnv.mode === 'mock'
  const activeResult = activeCalculation?.result
  const session = useSession()
  // La carga se guarda sola como borrador mientras haya sesión (T-65).
  useAutoguardado()
  const vigente = useDataVersion()
  const datosVencidos = useDatosVencidos()
  const versiones = useVersionesDelServidor()
  const [railCollapsed, setRailCollapsed] = useState(readRailCollapsed)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const railNav = useRailSlider(pathname, railCollapsed)
  const railInner = useRef<HTMLDivElement>(null)
  useGrabadoDelRiel(railInner, railNav)
  // Las navegaciones sin View Transition (atrás y adelante del navegador, enlaces dentro de una pantalla) igual
  // cambian de hoja: la pantalla nueva entra con una animación propia. La primera carga no se anima.
  const [pantalla, setPantalla] = useState({ path: pathname, entra: false })
  if (pantalla.path !== pathname) {
    setPantalla({ path: pathname, entra: !('navDirection' in document.documentElement.dataset) })
  }
  const bottomIndex = bottomItems.findIndex((to) => to === pathname)

  useEffect(() => {
    document.title = `${pageTitle} | Iusia`
  }, [pageTitle])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setPaletteOpen((open) => !open)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const shell = useRef<HTMLDivElement>(null)
  const toggleRail = () => {
    // Mientras el ancho se anima, el rail recorta su contenido y la manija da su empujón (DESIGN.md §7.2).
    const element = shell.current
    if (element) {
      element.dataset.railMoving = ''
      window.clearTimeout(Number(element.dataset.railTimer))
      element.dataset.railTimer = String(window.setTimeout(() => {
        delete element.dataset.railMoving
        delete element.dataset.railTimer
      }, 480))
    }
    setRailCollapsed((collapsed) => {
      const next = !collapsed
      try {
        window.localStorage.setItem(railStorageKey, next ? 'colapsado' : 'expandido')
      } catch {
        // Sin almacenamiento: el estado vale para esta visita.
      }
      return next
    })
  }

  return (
    <div ref={shell} className="app-shell" data-rail={railCollapsed ? 'collapsed' : 'expanded'}>
      <a href="#main-heading" className="visually-hidden skip-link">
        Saltar al contenido principal
      </a>

      <header className="app-rail">
        <div ref={railInner} className="app-rail-inner">
          <div className="app-rail-header">
            <ShellLink to="/inicio" className="app-brand" aria-label="Iusia, ir al inicio">
              <span className="brand-mark"><Marca tamano={38} /></span>
              <NombreIusia className="app-brand-name" />
            </ShellLink>
          </div>

          <nav ref={railNav} aria-label="Principal" className="app-navigation">
            <span aria-hidden="true" className="app-nav-slider" />
            <NavGroups />
          </nav>

          {/* La columna de ius, grabada, al pie del menú: llena el riel sin decir nada más. */}
          <span aria-hidden="true" className="app-rail-grabado" />

          {/* La manija: sobre el borde del riel, a la altura de la marca; la flecha gira hacia donde va el menú. */}
          <button
            type="button"
            className="app-rail-toggle"
            aria-pressed={railCollapsed}
            onClick={toggleRail}
            aria-label={railCollapsed ? 'Expandir menú lateral' : 'Colapsar menú lateral'}
            data-label={railCollapsed ? 'Expandir menú' : 'Colapsar menú'}
          >
            <ChevronLeft aria-hidden="true" size={14} strokeWidth={2.5} />
          </button>
        </div>
      </header>

      <div className="app-workspace">
        <div className="app-topbar no-print">
          <div className="app-frame app-topbar-inner">
            <div className="app-context">
              <button type="button" className="app-menu-btn" onClick={() => setDrawerOpen(true)} aria-label="Abrir menú">
                <Menu aria-hidden="true" size={20} strokeWidth={1.9} />
              </button>
              <ShellLink to="/inicio" className="app-topbar-brand" aria-label="Iusia, ir al inicio">
                <span className="brand-mark"><Marca tamano={32} /></span>
              </ShellLink>
              <span className="app-breadcrumb">
                {active?.group !== active?.label && (
                  <>
                    <span className="app-breadcrumb-group">{active?.group ?? 'Cálculo previsional'}</span>
                    <span aria-hidden="true" className="app-breadcrumb-group">/</span>
                  </>
                )}
                <strong>{active?.label ?? 'Inicio'}</strong>
              </span>
              {session.casoAbierto && (
                <ShellLink to={`/casos/${session.casoAbierto.id}`} className="app-case-chip">
                  <FolderCheck aria-hidden="true" size={13} strokeWidth={1.9} />
                  <span>{session.casoAbierto.nombre}</span>
                </ShellLink>
              )}
              {session.privado && <span className="status-pill tone-warning">Modo privado</span>}
              {!session.casoAbierto && activeResult && pathname !== '/haber-inicial' && (
                <ShellLink to="/haber-inicial" className="app-case-chip tabular-amount">
                  <FolderCheck aria-hidden="true" size={13} strokeWidth={1.9} />
                  <span>
                    Alta {formatPeriodo(activeResult.periodo_alta)}
                    {activeCalculation?.criterion ? ` · ${criteria[activeCalculation.criterion]}` : ''}
                  </span>
                </ShellLink>
              )}
            </div>

            <div className="app-topbar-actions">
              <button type="button" className="app-search-btn" onClick={() => setPaletteOpen(true)} aria-keyshortcuts="Control+K Meta+K">
                <Search aria-hidden="true" size={15} strokeWidth={1.9} />
                <span className="app-search-label">Buscar</span>
                <kbd className="app-search-kbd">Ctrl K</kbd>
              </button>
              {/* El tema, siempre a mano, junto a quien soy (v5.5). */}
              <ThemeSwitcher barra />
              {session.estado === 'activa' && session.sesion ? (
                <AccountMenu onSearch={() => setPaletteOpen(true)} />
              ) : session.estado === 'sin-sesion' ? (
                <ShellLink to={`/ingresar?volver=${encodeURIComponent(pathname)}`} className="app-account">
                  <UserRound aria-hidden="true" size={16} strokeWidth={1.9} />
                  <span>Ingresar</span>
                </ShellLink>
              ) : (
                // Mientras carga la sesión se reserva el lugar: la topbar no cambia de alto (CLS).
                <span className="app-account is-placeholder" aria-hidden="true">
                  <UserRound size={16} strokeWidth={1.9} />
                  <span>Ingresar</span>
                </span>
              )}
              <details className={isMock ? 'app-connection is-mock' : 'app-connection'}>
                <summary aria-label={isMock ? 'Modo Mock (:4010)' : 'Modo Integración'} title={isMock ? undefined : 'Conectado al servidor de cálculo'}>
                  <span aria-hidden="true" className={isMock ? 'app-status-dot is-mock' : 'app-status-dot'} />
                  {/* Con el servidor real alcanza el punto; el modo de demostración se nombra siempre. */}
                  {isMock && <span className="app-connection-label">Modo Mock (:4010)</span>}
                  {/* En móvil el color no alcanza como única señal: el modo de demostración se nombra. */}
                  {isMock && <span aria-hidden="true" className="app-connection-short">Mock</span>}
                  <ChevronDown aria-hidden="true" className="app-connection-chevron" size={14} />
                </summary>
                <p className="app-connection-detail">
                  <strong>Servidor de cálculo</strong>
                  <span className="font-mono text-xs">{apiEnv.baseUrl || window.location.origin}</span>
                  {versiones.motor && <span className="text-xs">Motor {versiones.motor}</span>}
                  {versiones.huella && (
                    <span className="text-xs" title={versiones.huella}>
                      Datos <span className="font-mono">{versiones.huella.replace('sha256:', '').slice(0, 12)}</span>
                    </span>
                  )}
                </p>
              </details>
            </div>
          </div>
        </div>

        {caseThreadRoutes.has(pathname) && <CaseThread pathname={pathname} vigente={vigente} actions={<SaveCase />} />}

        <main className="app-frame app-content">
          {datosVencidos && (
            <p role="status" className="callout-banner is-warning aviso-datos-vencidos no-print">
              <AlertTriangle aria-hidden="true" size={16} className="shrink-0" />
              <span>
                Algunos datos oficiales no están al día. Iusia calcula con los últimos publicados
                {vigente ? ` (${formatPeriodo(vigente)})` : ''}: revisá los montos antes de entregarlos.
              </span>
            </p>
          )}
          <Suspense fallback={<CalculatingState label="Cargando la pantalla…" />}>
            <div key={pathname} className="pantalla" data-modulo={active?.modulo ?? 'inicio'} data-entra={pantalla.entra || undefined}>
              <Outlet />
            </div>
          </Suspense>
        </main>
      </div>

      <nav
        aria-label="Accesos rápidos"
        className="app-bottom-bar no-print"
        style={{ '--bottom-index': Math.max(bottomIndex, 0) } as CSSProperties}
        data-has-active={bottomIndex >= 0 || undefined}
      >
        <span aria-hidden="true" className="app-bottom-slider" />
        <div className="app-bottom-items">
          {bottomItems.map((to) => {
            const item = allNavItems.find((navItem) => navItem.to === to)!
            const Icon = item.icon
            return (
              <ShellNavLink key={to} to={to} className="app-bottom-link" data-modulo={item.modulo}>
                <Icon aria-hidden="true" size={20} strokeWidth={1.75} />
                <span>{item.short}</span>
              </ShellNavLink>
            )
          })}
          <button type="button" className="app-bottom-link" onClick={() => setDrawerOpen(true)} aria-haspopup="dialog">
            <LayoutGrid aria-hidden="true" size={20} strokeWidth={1.75} />
            <span>Más</span>
          </button>
        </div>
      </nav>

      {drawerOpen && <NavDrawer onClose={() => setDrawerOpen(false)} />}
      {paletteOpen && <CommandPalette onClose={() => setPaletteOpen(false)} />}
    </div>
  )
}
