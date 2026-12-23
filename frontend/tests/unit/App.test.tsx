import { beforeAll, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import { AppRoutes } from '../../src/App'
import publishedAmounts from '../../../contracts/ejemplos/montos-2026-11.json'
import { preloadRoute } from '../../src/routes'

vi.mock('../../src/api/client', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../src/api/client')>(),
  getLatestPublishedAmounts: vi.fn(async () => publishedAmounts.value),
}))

async function renderRoutes(path: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const utils = render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <AppRoutes />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  // La plataforma consulta la sesión antes de mostrarse (RequireSession).
  await screen.findByRole('navigation', { name: 'Principal' })
  return utils
}

// Las pantallas se cargan de forma diferida: se precargan antes de las pruebas,
// como hace la app al quedar libre el navegador, para no depender de tiempos.
beforeAll(async () => {
  await Promise.all(['/caso', '/haber-inicial', '/retiro-invalidez', '/pension', '/movilidad', '/liquidacion'].map(preloadRoute))
})

describe('AppShell y navegación principal', () => {
  it('renderiza landmarks accesibles, skip-link e Inicio con aria-current="page"', async () => {
    await renderRoutes('/inicio')

    expect(
      screen.getByRole('link', { name: /saltar al contenido principal/i }),
    ).toBeInTheDocument()
    // Inicio casi limpio (DESIGN.md §11.2): el pórtico con la pregunta del día; los montos viven en la carga.
    expect(await screen.findByRole('heading', { level: 1, name: '¿Qué caso trabajamos hoy?' })).toBeInTheDocument()

    const nav = screen.getByRole('navigation', { name: 'Principal' })
    expect(nav).toBeInTheDocument()

    const activeLink = within(nav).getByRole('link', { name: 'Inicio' })
    expect(activeLink).toHaveAttribute('aria-current', 'page')

    expect(
      screen.getByRole('heading', {
        level: 1,
        name: '¿Qué caso trabajamos hoy?',
      }),
    ).toBeInTheDocument()
  })

  it('la raíz lleva a Inicio: la presentación pública es otro proyecto (sitio/)', async () => {
    await renderRoutes('/')
    expect(await screen.findByRole('heading', { level: 1, name: '¿Qué caso trabajamos hoy?' })).toBeInTheDocument()
  })

  it('navega a Haber inicial y ofrece cargar el caso si todavía no hay un resultado', async () => {
    const user = userEvent.setup()

    await renderRoutes('/caso')

    await user.click(screen.getByRole('link', { name: 'Haber inicial' }))

    await vi.waitFor(() => expect(document.title).toBe('Haber inicial | Iusia'))
    expect(await screen.findByRole('link', { name: 'Ir a la carga del caso' })).toHaveAttribute('href', '/caso')
    expect(screen.queryByRole('table', { name: 'Componentes y topes' })).not.toBeInTheDocument()
  })
})
