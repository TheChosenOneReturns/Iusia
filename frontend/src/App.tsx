import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { AppShell } from './components/layout/AppShell'
import { CasoPage } from './features/caso/CasoPage'
import { HaberInicialPage } from './features/haber-inicial/HaberInicialPage'
import { MovilidadPage } from './features/movilidad/MovilidadPage'
import { LiquidacionPage } from './features/liquidacion/LiquidacionPage'

const defaultQueryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000,
      retry: 1,
    },
  },
})

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<Navigate to="/caso" replace />} />
        <Route path="/caso" element={<CasoPage />} />
        <Route path="/haber-inicial" element={<HaberInicialPage />} />
        <Route path="/movilidad" element={<MovilidadPage />} />
        <Route path="/liquidacion" element={<LiquidacionPage />} />
        <Route path="*" element={<Navigate to="/caso" replace />} />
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
