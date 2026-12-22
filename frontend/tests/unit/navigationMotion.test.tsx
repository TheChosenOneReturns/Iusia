import { beforeAll, describe, expect, it, vi } from 'vitest'
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import { AppRoutes } from '../../src/App'
import { Toaster } from '../../src/components/ui/Toaster'
import { VerdictAmount } from '../../src/components/ui/VerdictAmount'
import { showToast } from '../../src/lib/toast'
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

describe('Navegación y motion (DESIGN.md §7.2 y §9)', () => {
  it('abre la paleta con Ctrl+K, filtra sin acentos y navega con Enter', async () => {
    const user = userEvent.setup()
    await renderRoutes('/caso')

    await user.keyboard('{Control>}k{/Control}')
    const palette = await screen.findByRole('dialog', { name: 'Buscar pantallas y acciones' })
    const input = within(palette).getByRole('combobox', { name: 'Buscar' })

    await user.type(input, 'liquidacion')
    const options = within(palette).getAllByRole('option')
    expect(options).toHaveLength(1)
    expect(options[0]).toHaveTextContent('Liquidación de sentencias')
    expect(options[0]).toHaveAttribute('aria-selected', 'true')

    await user.keyboard('{Enter}')
    await vi.waitFor(() => expect(document.title).toBe('Liquidación de sentencias | Iusia'))
    expect(screen.queryByRole('dialog', { name: 'Buscar pantallas y acciones' })).not.toBeInTheDocument()
  })

  it('el botón «Más» abre el menú completo y se cierra al navegar', async () => {
    const user = userEvent.setup()
    await renderRoutes('/caso')

    const quick = screen.getByRole('navigation', { name: 'Accesos rápidos' })
    expect(within(quick).getByRole('link', { name: 'Caso' })).toHaveAttribute('aria-current', 'page')

    await user.click(within(quick).getByRole('button', { name: 'Más' }))
    const menu = screen.getByRole('dialog', { name: 'Menú de Iusia' })
    await user.click(within(menu).getByRole('link', { name: 'Pensión por fallecimiento' }))

    await vi.waitFor(() => expect(document.title).toBe('Pensión por fallecimiento | Iusia'))
    expect(screen.queryByRole('dialog', { name: 'Menú de Iusia' })).not.toBeInTheDocument()
  })

  it('muestra un aviso y lo cierra a pedido', async () => {
    const user = userEvent.setup()
    render(<Toaster />)

    act(() => {
      showToast('Planilla descargada: liquidacion.xlsx')
    })
    const region = screen.getByRole('status', { name: 'Avisos' })
    expect(within(region).getByText('Planilla descargada: liquidacion.xlsx')).toBeInTheDocument()

    await user.click(within(region).getByRole('button', { name: 'Cerrar aviso' }))
    await act(() => new Promise((resolve) => setTimeout(resolve, 300)))
    expect(within(region).queryByText(/Planilla descargada/)).not.toBeInTheDocument()
  })

  it('anima el veredicto solo la primera vez que se presenta un resultado', () => {
    const result = { total: '1500.00' }
    const first = render(<VerdictAmount amount={result.total} source={result} />)
    expect(first.container.querySelector('.verdict-amount')).toHaveAttribute('data-arrive')
    expect(first.container).toHaveTextContent('$ 1.500,00')
    first.unmount()

    const again = render(<VerdictAmount amount={result.total} source={result} />)
    expect(again.container.querySelector('.verdict-amount')).not.toHaveAttribute('data-arrive')
  })
})
