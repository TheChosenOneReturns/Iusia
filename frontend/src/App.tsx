import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useCallback, useEffect, useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { AppShell } from './components/layout/AppShell'
import { InicioPage } from './features/inicio/InicioPage'
import { QuickCalculationPage } from './features/inicio/QuickCalculation'
import type { InitialCalculation } from './features/haber-inicial/initialCalculation'
import { CaseStore, CaseStoreContext } from './lib/caso/caseStore'
import {
  CasoPage,
  HaberInicialPage,
  LiquidacionPage,
  MovilidadPage,
  PensionPage,
  preloadAllRoutes,
  RetiroPage,
} from './routes'

const defaultQueryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000,
      retry: 1,
    },
  },
})

export function AppRoutes() {
  const [haberInicial, setHaberInicial] = useState<InitialCalculation>()
  const [store] = useState(() => new CaseStore())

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
  }, [store])

  useEffect(() => {
    const idle = window.requestIdleCallback ?? ((callback: () => void) => window.setTimeout(callback, 1200))
    idle(() => preloadAllRoutes())
  }, [])

  return (
    <CaseStoreContext value={store}>
    <Routes>
      <Route element={<AppShell activeCalculation={haberInicial} />}>
        <Route index element={<Navigate to="/inicio" replace />} />
        <Route path="/inicio" element={<InicioPage calculation={haberInicial} onCalculated={onCalculated} />} />
        <Route path="/calculo-rapido" element={<QuickCalculationPage onCalculated={onCalculated} />} />
        <Route path="/caso" element={<CasoPage onCalculated={onCalculated} />} />
        <Route path="/haber-inicial" element={<HaberInicialPage calculation={haberInicial} />} />
        <Route path="/retiro-invalidez" element={<RetiroPage />} />
        <Route path="/pension" element={<PensionPage />} />
        <Route path="/movilidad" element={<MovilidadPage />} />
        <Route path="/liquidacion" element={<LiquidacionPage />} />
        <Route path="*" element={<Navigate to="/inicio" replace />} />
      </Route>
    </Routes>
    </CaseStoreContext>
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
