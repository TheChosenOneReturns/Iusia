import { beforeAll, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import { AppRoutes } from '../../src/App'
import publishedAmounts from '../../../contracts/ejemplos/montos-2026-11.json'
import haberRequest from '../../../contracts/ejemplos/haber-inicial.solicitud.json'
import haberResult from '../../../contracts/ejemplos/haber-inicial.resultado.json'
import { preloadRoute } from '../../src/routes'

vi.mock('../../src/api/client', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../src/api/client')>(),
  getLatestPublishedAmounts: vi.fn(async () => publishedAmounts.value),
}))

const calculateInitial = vi.fn()
vi.mock('../../src/features/haber-inicial/initialCalculation', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../src/features/haber-inicial/initialCalculation')>(),
  calculateInitial: (...args: unknown[]) => calculateInitial(...args),
}))

async function renderAt(path: string) {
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

const jsonFile = (name: string, content: string) => new File([content], name, { type: 'application/json' })

// Las pantallas se cargan de forma diferida: se precargan antes de las pruebas,
// como hace la app al quedar libre el navegador, para no depender de tiempos.
beforeAll(async () => {
  await Promise.all(['/caso', '/haber-inicial', '/retiro-invalidez', '/pension', '/movilidad', '/liquidacion'].map(preloadRoute))
})

describe('Inicio (DESIGN.md §3.3)', () => {
  it('sin caso calculado invita a cargar uno y ofrece los trámites', async () => {
    await renderAt('/inicio')
    expect(screen.getByRole('heading', { name: 'Todavía no calculaste un caso en esta sesión' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Cargar un caso' })).toHaveAttribute('href', '/caso')
    const procedures = screen.getByRole('region', { name: 'Empezar un trámite' })
    expect(within(procedures).getByRole('link', { name: /Liquidación de sentencia/ })).toHaveAttribute('href', '/liquidacion')
  })

  it('rechaza un archivo que no es una solicitud de haber inicial', async () => {
    const user = userEvent.setup({ applyAccept: false })
    const { container } = await renderAt('/inicio')
    const input = container.querySelector<HTMLInputElement>('input[type="file"]')!

    await user.upload(input, jsonFile('notas.json', '{"hola": 1}'))
    expect(await screen.findByRole('alert')).toHaveTextContent('«notas.json» no parece una solicitud de haber inicial')
    expect(calculateInitial).not.toHaveBeenCalled()
  })

  it('abre una solicitud guardada, la calcula y muestra el resultado', async () => {
    const user = userEvent.setup()
    calculateInitial.mockResolvedValueOnce({ calculation: { result: haberResult.value, criterion: 'oficial' } })
    const { container } = await renderAt('/inicio')
    const input = container.querySelector<HTMLInputElement>('input[type="file"]')!

    await user.upload(input, jsonFile('caso.json', JSON.stringify(haberRequest.value)))
    await vi.waitFor(() => expect(document.title).toBe('Haber inicial | Iusia'))
    expect(calculateInitial).toHaveBeenCalledWith(haberRequest.value, false)
    expect(screen.getByRole('status', { name: 'Avisos' })).toHaveTextContent('Solicitud abierta: caso.json')
  })
})
