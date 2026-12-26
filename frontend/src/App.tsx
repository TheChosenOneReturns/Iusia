import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { lazy, Suspense, useCallback, useEffect, useState, type ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { AppShell } from './components/layout/AppShell'
import { RequireSession } from './components/layout/RequireSession'
import { Toaster } from './components/ui/Toaster'
import { InicioPage } from './features/inicio/InicioPage'
import type { InitialCalculation } from './features/haber-inicial/initialCalculation'
import { CaseStore, CaseStoreContext, useCaseField } from './lib/caso/caseStore'
import { esDemostracion } from './lib/casos'
import { SessionProvider } from './lib/casos/SessionProvider'
import type { Repositorio } from './lib/casos/types'
import {
  CasoPage,
  CasoPortadaPage,
  CasosPage,
  ClientePage,
  AgendaPage,
  ClientesPage,
  CrearCuentaPage,
  CuentaPage,
  DerechoPage,
  ConciliacionPage,
  EncuadrePage,
  EntregadaPage,
  EntregaPage,
  GuiaPage,
  IngresarPage,
  IngresoGooglePage,
  InvitacionPage,
  VerificacionPage,
  IndicesPage,
  RecuperarPage,
  VerificarPage,
  HaberInicialPage,
  LiquidacionPage,
  MoratoriaPage,
  ComparativoPage,
  CalculadorasPage,
  MovilidadPage,
  PensionPage,
  preloadAllRoutes,
  RetiroPage,
} from './routes'

/** Las piezas comunes, todas juntas (DESIGN.md §21.1bt). Solo en desarrollo: el compilado no la incluye. */
const PiezasPage = import.meta.env.DEV ? lazy(() => import('./features/dev/PiezasPage')) : undefined

const defaultQueryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000,
      retry: 1,
    },
  },
})

export function AppRoutes({ repositorio }: { repositorio?: Repositorio } = {}) {
  const [store] = useState(() => new CaseStore())

  useEffect(() => {
    // Se espera a que pasen las primeras animaciones de entrada antes de precargar chunks.
    const timer = window.setTimeout(() => {
      if (typeof window.requestIdleCallback === 'function') {
        window.requestIdleCallback(() => preloadAllRoutes())
      } else {
        preloadAllRoutes()
      }
    }, 2500)
    return () => window.clearTimeout(timer)
  }, [])

  return (
    <CaseStoreContext value={store}>
      <SessionProvider repositorio={repositorio}>
        <CaseRoutes store={store} />
        {/* Fuera del marco: el aviso de «Saliste de tu cuenta» se ve ya en el acceso. */}
        <Toaster />
      </SessionProvider>
    </CaseStoreContext>
  )
}

function CaseRoutes({ store }: { store: CaseStore }) {
  // El haber inicial vive en el caso, como el resto: abrir un caso guardado lo restaura (DESIGN.md §3.7).
  const [haberInicial, setHaberInicial] = useCaseField<InitialCalculation | undefined>('haber.calculo', undefined)

  /** Cada haber calculado completa la carga y la etapa del haber del hilo; la comparación, si vino. */
  const onCalculated = useCallback((calculation: InitialCalculation) => {
    setHaberInicial(calculation)
    const at = new Date().toISOString()
    const versionDatos = calculation.result.version_datos
    store.markStage('carga', { at, path: '/caso' })
    store.markStage('haber', { at, versionDatos, path: '/haber-inicial' })
    if (calculation.comparison?.result) {
      store.markStage('comparacion', { at, versionDatos, path: '/haber-inicial' })
    } else {
      store.clearStages('comparacion')
    }
  }, [store, setHaberInicial])

  const bare = (element: ReactNode) => <Suspense fallback={null}>{element}</Suspense>

  return (
    <Routes>
      <Route path="/ingresar" element={bare(<IngresarPage />)} />
      <Route path="/crear-cuenta" element={esDemostracion() ? <Navigate to="/ingresar" replace /> : bare(<CrearCuentaPage />)} />
      <Route path="/recuperar" element={bare(<RecuperarPage />)} />
      {/* Los enlaces de los correos: andan con o sin sesión (el token viene en el fragmento). */}
      <Route path="/verificar" element={bare(<VerificarPage />)} />
      <Route path="/invitacion" element={bare(<InvitacionPage />)} />
      {/* La ventana aparte del reingreso con Google vuelve acá, avisa a la pestaña y se cierra (T-90). */}
      <Route path="/ingreso-google" element={bare(<IngresoGooglePage />)} />
      {/* Pública: un juzgado o un perito comprueban una constancia sin cuenta (T-58). */}
      <Route path="/verificacion" element={bare(<VerificacionPage />)} />
      <Route path="/verificacion/:codigo" element={bare(<VerificacionPage />)} />
      {/* La presentación pública es otro proyecto (sitio/): acá la raíz va a Inicio y, sin sesión, al ingreso. */}
      <Route path="/" element={<Navigate to="/inicio" replace />} />
      {/* Todo lo demás exige cuenta. */}
      <Route element={<RequireSession />}>
        <Route element={<AppShell activeCalculation={haberInicial} />}>
          <Route path="/inicio" element={<InicioPage calculation={haberInicial} onCalculated={onCalculated} />} />
          {/* El cálculo rápido se retiró: hacía lo mismo que el modo simulación de la carga. Los enlaces viejos van ahí. */}
          <Route path="/calculo-rapido" element={<Navigate to="/caso" replace />} />
          <Route path="/derecho" element={<DerechoPage />} />
          <Route path="/encuadre" element={<EncuadrePage onCalculated={onCalculated} />} />
          <Route path="/caso" element={<CasoPage onCalculated={onCalculated} />} />
          <Route path="/haber-inicial" element={<HaberInicialPage calculation={haberInicial} onCalculated={onCalculated} />} />
          <Route path="/conciliacion" element={<ConciliacionPage />} />
          <Route path="/retiro-invalidez" element={<RetiroPage />} />
          <Route path="/pension" element={<PensionPage />} />
          <Route path="/movilidad" element={<MovilidadPage />} />
          <Route path="/moratoria" element={<MoratoriaPage />} />
          <Route path="/comparativo" element={<ComparativoPage />} />
          <Route path="/liquidacion" element={<LiquidacionPage />} />
          <Route path="/calculadoras" element={<CalculadorasPage />} />
          <Route path="/indices" element={<IndicesPage />} />
          <Route path="/guia" element={<GuiaPage />} />
          <Route path="/casos" element={<CasosPage />} />
          <Route path="/casos/:id" element={<CasoPortadaPage />} />
          <Route path="/casos/:id/entregas/:entregaId" element={<EntregadaPage />} />
          <Route path="/agenda" element={<AgendaPage />} />
          <Route path="/clientes" element={<ClientesPage />} />
          <Route path="/clientes/:id" element={<ClientePage />} />
          <Route path="/cuenta" element={<CuentaPage />} />
          <Route path="/entrega" element={<EntregaPage />} />
          {PiezasPage && <Route path="/dev/piezas" element={<PiezasPage />} />}
          <Route path="*" element={<Navigate to="/inicio" replace />} />
        </Route>
      </Route>
    </Routes>
  )
}

export function App() {
  return (
    <QueryClientProvider client={defaultQueryClient}>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </QueryClientProvider>
  )
}
