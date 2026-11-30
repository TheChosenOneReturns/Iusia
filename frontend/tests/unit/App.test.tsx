import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import { AppRoutes } from '../../src/App'
import publishedAmounts from '../../../contracts/ejemplos/montos-2026-11.json'

vi.mock('../../src/api/client', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../src/api/client')>(),
  getLatestPublishedAmounts: vi.fn(async () => publishedAmounts.value),
}))

function renderRoutes(path: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <AppRoutes />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('AppShell y navegación principal', () => {
  it('renderiza landmarks accesibles, skip-link y redirige a /caso con aria-current="page"', async () => {
    renderRoutes('/')

    expect(
      screen.getByRole('link', { name: /saltar al contenido principal/i }),
    ).toBeInTheDocument()
    expect(await screen.findByRole('table', { name: 'Período 11/2026' })).toBeInTheDocument()

    const nav = screen.getByRole('navigation', { name: 'Principal' })
    expect(nav).toBeInTheDocument()

    const activeLink = screen.getByRole('link', { name: 'Carga del caso' })
    expect(activeLink).toHaveAttribute('aria-current', 'page')

    expect(
      screen.getByRole('heading', {
        level: 1,
        name: /carga del caso e historia laboral/i,
      }),
    ).toBeInTheDocument()
  })

  it('navega a Haber inicial y ofrece cargar el caso si todavía no hay un resultado', async () => {
    const user = userEvent.setup()

    renderRoutes('/caso')

    await user.click(screen.getByRole('link', { name: 'Haber inicial' }))

    expect(document.title).toBe('Haber inicial | Iusia')
    expect(screen.getByRole('link', { name: 'Ir a la carga del caso' })).toHaveAttribute('href', '/caso')
    expect(screen.queryByRole('table', { name: 'Componentes y topes' })).not.toBeInTheDocument()
  })
})
