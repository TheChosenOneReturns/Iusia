import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import { AppRoutes } from '../../src/App'
import { createMockRepositorio, MOCK_CUENTA } from '../../src/lib/casos/mock'
import { formatDecimal } from '../../src/lib/format'
import { preloadRoute } from '../../src/routes'

/** Una serie ficticia por pedido, con 30 meses, para ver el recorte del período y el «ver todos». */
const pedidas = vi.hoisted(() => [] as string[])
vi.mock('../../src/api/client', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../src/api/client')>()
  const GET = vi.fn(async (ruta: string, opciones?: { params?: { path?: { serie?: string } } }) => {
    if (ruta !== '/v1/indices/{serie}') return { data: { version_datos: '2026-12' }, response: new Response(null) }
    const serie = opciones?.params?.path?.serie ?? ''
    pedidas.push(serie)
    const puntos = Array.from({ length: 30 }, (_, i) => {
      const mes = new Date(Date.UTC(2024, 5 + i, 1))
      const periodo = `${mes.getUTCFullYear()}-${String(mes.getUTCMonth() + 1).padStart(2, '0')}`
      return { periodo, valor: `${1000 + i}.5`, ...(i > 0 ? { variacion_mensual: '0.10' } : {}) }
    })
    return {
      data: {
        serie, descripcion: `Serie ficticia ${serie}`, unidad: 'índice', fuente: 'Fuente ficticia',
        fuente_url: 'https://www.ejemplo.test/serie', puntos, ...(serie.startsWith('salarios') ? { nota: `Nota ficticia de ${serie}` } : {}),
      },
      response: new Response(null),
    }
  })
  return { ...original, apiClient: { ...original.apiClient, GET } }
})

async function renderIndices() {
  const repo = createMockRepositorio({ latencia: [0, 0] })
  await repo.sesion.ingresar(MOCK_CUENTA.correo, MOCK_CUENTA.contrasena)
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/indices']}>
        <AppRoutes repositorio={repo} />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeAll(async () => {
  await preloadRoute('/indices')
})

beforeEach(() => {
  pedidas.length = 0
})

describe('Formato de un decimal del contrato', () => {
  it('agrupa los miles y conserva todos los decimales, sin pasar por un número', () => {
    expect(formatDecimal('28194.8218')).toBe('28.194,8218')
    expect(formatDecimal('2022244.09')).toBe('2.022.244,09')
    expect(formatDecimal('-0.5')).toBe('-0,5')
    expect(formatDecimal('12345678901234567890.123')).toBe('12.345.678.901.234.567.890,123')
  })
})

describe('Índices oficiales (§11.14)', () => {
  it('muestra la serie con su fuente y los últimos 24 meses, de lo más nuevo a lo más viejo', async () => {
    const user = userEvent.setup()
    await renderIndices()

    expect(await screen.findByRole('heading', { name: 'Serie ficticia ipc' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Fuente ficticia' })).toHaveAttribute('href', 'https://www.ejemplo.test/serie')
    const tabla = screen.getByRole('table', { name: 'Mes por mes' })
    const filas = within(tabla).getAllByRole('row').slice(1)
    expect(filas).toHaveLength(12)
    expect(filas[0]).toHaveTextContent('11/2026')
    expect(filas[0]).toHaveTextContent('1.029,5')
    expect(filas[0]).toHaveTextContent('0,10 %')

    await user.click(screen.getByRole('button', { name: 'Ver los 24 meses' }))
    expect(within(tabla).getAllByRole('row')).toHaveLength(25)

    await user.selectOptions(screen.getByRole('combobox', { name: 'Período' }), 'Toda la serie')
    await user.click(screen.getByRole('button', { name: 'Ver los 30 meses' }))
    expect(within(tabla).getAllByRole('row').at(-1)).toHaveTextContent('—')
  })

  it('cambia de serie con los botones y pide cada una una sola vez', async () => {
    const user = userEvent.setup()
    await renderIndices()
    await screen.findByRole('heading', { name: 'Serie ficticia ipc' })

    await user.click(screen.getByRole('button', { name: 'Tasa pasiva' }))

    expect(await screen.findByRole('heading', { name: 'Serie ficticia tasa_pasiva_bcra' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Tasa pasiva' })).toHaveAttribute('aria-pressed', 'true')
    await user.click(screen.getByRole('button', { name: 'IPC' }))
    expect(await screen.findByRole('heading', { name: 'Serie ficticia ipc' })).toBeInTheDocument()
    // Volver a una serie ya leída no la pide de nuevo.
    expect(pedidas).toEqual(['ipc', 'tasa_pasiva_bcra'])
  })

  it('muestra las dos series del índice de salarios con la nota que manda la API (T-245)', async () => {
    const user = userEvent.setup()
    await renderIndices()
    await screen.findByRole('heading', { name: 'Serie ficticia ipc' })
    expect(screen.queryByText(/Nota ficticia/)).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Salarios' }))
    expect(await screen.findByText('Nota ficticia de salarios_indec')).toBeInTheDocument()
    expect(screen.getByText(/Ningún haber se calcula con esta serie/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Salarios 2001-2015' }))
    expect(await screen.findByText('Nota ficticia de salarios_indec_2001')).toBeInTheDocument()
    expect(screen.getByText(/que fijó la Corte en Badaro/)).toBeInTheDocument()
    expect(pedidas).toEqual(['ipc', 'salarios_indec', 'salarios_indec_2001'])
  })
})
