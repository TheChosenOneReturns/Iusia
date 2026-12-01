import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { AppShell } from './components/layout/AppShell'
import { CasoPage } from './features/caso/CasoPage'
import { HaberInicialPage } from './features/haber-inicial/HaberInicialPage'
import { InicioPage } from './features/inicio/InicioPage'
import type { InitialCalculation } from './features/haber-inicial/initialCalculation'
import { MovilidadPage } from './features/movilidad/MovilidadPage'
import { LiquidacionPage } from './features/liquidacion/LiquidacionPage'
import { RetiroPage } from './features/prestaciones/RetiroPage'
import { PensionPage } from './features/prestaciones/PensionPage'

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

  return (
    <Routes>
      <Route element={<AppShell activeCalculation={haberInicial} />}>
        <Route index element={<Navigate to="/inicio" replace />} />
        <Route path="/inicio" element={<InicioPage calculation={haberInicial} onCalculated={setHaberInicial} />} />
        <Route path="/caso" element={<CasoPage onCalculated={setHaberInicial} />} />
        <Route path="/haber-inicial" element={<HaberInicialPage calculation={haberInicial} />} />
        <Route path="/retiro-invalidez" element={<RetiroPage />} />
        <Route path="/pension" element={<PensionPage />} />
        <Route path="/movilidad" element={<MovilidadPage />} />
        <Route path="/liquidacion" element={<LiquidacionPage />} />
        <Route path="*" element={<Navigate to="/inicio" replace />} />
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
