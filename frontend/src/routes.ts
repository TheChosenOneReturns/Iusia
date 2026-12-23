import { lazy } from 'react'

/**
 * Pantallas en chunks propios (Inicio va en el paquete principal). Cada
 * cargador es una promesa que el navegador guarda: precargar dos veces no
 * baja nada de nuevo.
 */
const loaders = {
  '/': () => import('./features/landing/LandingPage'),
  '/derecho': () => import('./features/derecho/DerechoPage'),
  '/encuadre': () => import('./features/encuadre/EncuadrePage'),
  '/caso': () => import('./features/caso/CasoPage'),
  '/haber-inicial': () => import('./features/haber-inicial/HaberInicialPage'),
  '/conciliacion': () => import('./features/conciliacion/ConciliacionPage'),
  '/retiro-invalidez': () => import('./features/prestaciones/RetiroPage'),
  '/pension': () => import('./features/prestaciones/PensionPage'),
  '/movilidad': () => import('./features/movilidad/MovilidadPage'),
  '/moratoria': () => import('./features/moratoria/MoratoriaPage'),
  '/liquidacion': () => import('./features/liquidacion/LiquidacionPage'),
  '/ingresar': () => import('./features/acceso/AccesoPages'),
  '/guia': () => import('./features/guia/GuiaPage'),
  '/casos': () => import('./features/casos/CasosPages'),
  '/clientes': () => import('./features/clientes/ClientesPages'),
  '/agenda': () => import('./features/agenda/AgendaPage'),
  '/cuenta': () => import('./features/cuenta/CuentaPage'),
  '/entrega': () => import('./features/exportacion/EntregaPage'),
  '/entregas': () => import('./features/exportacion/EntregadaPage'),
  '/verificacion': () => import('./features/verificacion/VerificacionPage'),
  '/indices': () => import('./features/indices/IndicesPage'),
  '/comparativo': () => import('./features/comparativo/ComparativoPage'),
  '/calculadoras': () => import('./features/calculadoras/CalculadorasPage'),
} as const

// La landing exporta su pantalla por defecto: la carga diferida no necesita envoltorio y el paquete principal suma menos.
export const LandingPage = lazy(loaders['/'])
export const DerechoPage = lazy(() => loaders['/derecho']().then((m) => ({ default: m.DerechoPage })))
export const EncuadrePage = lazy(() => loaders['/encuadre']().then((m) => ({ default: m.EncuadrePage })))
export const CasoPage = lazy(() => loaders['/caso']().then((m) => ({ default: m.CasoPage })))
export const HaberInicialPage = lazy(() => loaders['/haber-inicial']().then((m) => ({ default: m.HaberInicialPage })))
export const ConciliacionPage = lazy(() => loaders['/conciliacion']().then((m) => ({ default: m.ConciliacionPage })))
export const RetiroPage = lazy(() => loaders['/retiro-invalidez']().then((m) => ({ default: m.RetiroPage })))
export const PensionPage = lazy(() => loaders['/pension']().then((m) => ({ default: m.PensionPage })))
export const MovilidadPage = lazy(() => loaders['/movilidad']().then((m) => ({ default: m.MovilidadPage })))
export const MoratoriaPage = lazy(() => loaders['/moratoria']().then((m) => ({ default: m.MoratoriaPage })))
export const IngresarPage = lazy(() => loaders['/ingresar']().then((m) => ({ default: m.IngresarPage })))
export const CrearCuentaPage = lazy(() => loaders['/ingresar']().then((m) => ({ default: m.CrearCuentaPage })))
export const RecuperarPage = lazy(() => loaders['/ingresar']().then((m) => ({ default: m.RecuperarPage })))
export const VerificarPage = lazy(() => loaders['/ingresar']().then((m) => ({ default: m.VerificarPage })))
export const InvitacionPage = lazy(() => loaders['/ingresar']().then((m) => ({ default: m.InvitacionPage })))
export const IngresoGooglePage = lazy(() => loaders['/ingresar']().then((m) => ({ default: m.IngresoGooglePage })))
export const GuiaPage = lazy(() => loaders['/guia']().then((m) => ({ default: m.GuiaPage })))
export const CasosPage = lazy(() => loaders['/casos']().then((m) => ({ default: m.CasosPage })))
export const CasoPortadaPage = lazy(() => loaders['/casos']().then((m) => ({ default: m.CasoPortadaPage })))
export const ClientesPage = lazy(() => loaders['/clientes']().then((m) => ({ default: m.ClientesPage })))
export const ClientePage = lazy(() => loaders['/clientes']().then((m) => ({ default: m.ClientePage })))
export const AgendaPage = lazy(() => loaders['/agenda']().then((m) => ({ default: m.AgendaPage })))
export const CuentaPage = lazy(() => loaders['/cuenta']().then((m) => ({ default: m.CuentaPage })))
export const EntregaPage = lazy(() => loaders['/entrega']().then((m) => ({ default: m.EntregaPage })))
export const EntregadaPage = lazy(() => loaders['/entregas']().then((m) => ({ default: m.EntregadaPage })))
export const LiquidacionPage = lazy(() => loaders['/liquidacion']().then((m) => ({ default: m.LiquidacionPage })))
export const VerificacionPage = lazy(() => loaders['/verificacion']().then((m) => ({ default: m.VerificacionPage })))
export const IndicesPage = lazy(() => loaders['/indices']().then((m) => ({ default: m.IndicesPage })))
export const ComparativoPage = lazy(() => loaders['/comparativo']().then((m) => ({ default: m.ComparativoPage })))
export const CalculadorasPage = lazy(() => loaders['/calculadoras']().then((m) => ({ default: m.CalculadorasPage })))

/** Los diálogos que cuidan el caso (conflicto y salida, E1-06): se precargan, porque hacen falta justo sin conexión. */
const dialogosDelCaso = () => import('./features/casos/DialogosDelCaso')
export const DialogosDelCaso = lazy(() => dialogosDelCaso().then((m) => ({ default: m.DialogosDelCaso })))

/** Volver a ingresar cuando la sesión venció: se precarga, porque aparece encima de lo que se está cargando. */
const reingreso = () => import('./lib/casos/ReauthDialog')
export const ReauthDialog = lazy(() => reingreso().then((m) => ({ default: m.ReauthDialog })))

/** Guardar, al pie del caso: aparte del paquete principal, con su lugar reservado mientras llega. */
const guardarCasoAlPie = () => import('./features/casos/SaveCase')
export const SaveCase = lazy(() => guardarCasoAlPie().then((m) => ({ default: m.SaveCase })))

/** La guía (DESIGN.md §11.18): el menú de la barra y la que ilumina la pantalla. */
const guiaViva = () => import('./features/guia/GuiaViva')
const ayudaMenu = () => import('./features/guia/AyudaMenu')
export const GuiaViva = lazy(() => guiaViva().then((m) => ({ default: m.GuiaViva })))
export const AyudaMenu = lazy(() => ayudaMenu().then((m) => ({ default: m.AyudaMenu })))

/** Lo que Inicio muestra después: abrir una solicitud descargada y los casos del estudio. */
export const AbrirSolicitud = lazy(() => import('./features/inicio/AbrirSolicitud').then((m) => ({ default: m.AbrirSolicitud })))
export const ResumenDeAgenda = lazy(() => import('./features/agenda/ResumenDeAgenda').then((m) => ({ default: m.ResumenDeAgenda })))
export const TusCasos = lazy(() => import('./features/casos/RecentCases').then((m) => ({ default: m.TusCasos })))

/** Ctrl+K: se precarga con el resto, así abre sin espera. */
const paleta = () => import('./components/layout/CommandPalette')
export const CommandPalette = lazy(() => paleta().then((m) => ({ default: m.CommandPalette })))

const routeAliases: Record<string, keyof typeof loaders> = {
  '/crear-cuenta': '/ingresar',
  '/recuperar': '/ingresar',
  '/verificar': '/ingresar',
  '/invitacion': '/ingresar',
  '/ingreso-google': '/ingresar',
}

/** Carga el chunk de una ruta antes de navegar, para que la transición no muestre la espera. */
export function preloadRoute(path: string) {
  const clean = path.split(/[?#]/)[0]
  const conId = /\/entregas(?=\/)/.exec(clean)?.[0] ?? /^\/(casos|clientes|verificacion)(?=\/)/.exec(clean)?.[0]
  const key = conId ?? routeAliases[clean] ?? clean
  const loader = loaders[key as keyof typeof loaders]
  return loader ? loader().then(() => undefined, () => undefined) : Promise.resolve()
}

const publicRoutes = new Set<string>(['/', '/ingresar', '/verificacion'])

/** Precarga solo las pantallas de trabajo cuando el navegador queda libre (sin bajar la landing ni acceso). */
export function preloadAllRoutes() {
  Object.entries(loaders).forEach(([route, loader]) => {
    if (!publicRoutes.has(route)) void loader().catch(() => undefined)
  })
  void dialogosDelCaso().catch(() => undefined)
  void reingreso().catch(() => undefined)
  void guardarCasoAlPie().catch(() => undefined)
  void paleta().catch(() => undefined)
  void guiaViva().catch(() => undefined)
  void ayudaMenu().catch(() => undefined)
}
