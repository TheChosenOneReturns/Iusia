import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import montos2005 from '../../../contracts/ejemplos/montos-2005-09.json'
import montos2020 from '../../../contracts/ejemplos/montos-2020-04.json'
import montos2026 from '../../../contracts/ejemplos/montos-2026-11.json'
import { AmountsByPeriod, PeriodAmounts, type Amounts } from '../../src/features/calculadoras/MontosDelPeriodo'

// T-96: «Montos de un período» contra los ejemplos dorados de T-94. La pantalla no calcula.

const ejemplos: Record<string, Amounts> = {
  '2005-09': montos2005.value,
  '2020-04': montos2020.value,
  '2026-11': montos2026.value,
}

const pedidos = vi.hoisted(() => [] as string[])
vi.mock('../../src/api/client', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../src/api/client')>()
  const GET = vi.fn(async (_ruta: string, opciones: { params: { path: { periodo: string } } }) => {
    const { periodo } = opciones.params.path
    pedidos.push(periodo)
    const data = ejemplos[periodo]
    if (data) return { data, response: new Response(null) }
    return {
      error: { codigo: 'SIN_DATOS', mensaje: `Los montos oficiales están cargados de 1995-04 a 2026-12; falta ${periodo}.` },
      response: new Response(null, { status: 404 }),
    }
  })
  return { ...original, apiClient: { ...original.apiClient, GET } }
})

beforeEach(() => {
  pedidos.length = 0
})

const filas = () => within(screen.getByRole('table')).getAllByRole('row').slice(1)
const fila = (concepto: string) => filas().find((row) => within(row).queryByRole('rowheader', { name: new RegExp(`^${concepto}`) }))!

function renderConsulta() {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { mutations: { retry: false } } })}>
      <AmountsByPeriod />
    </QueryClientProvider>,
  )
}

describe('T-96 · montos de un mes', () => {
  it('antes de 2009 muestra una norma por monto, desde cuándo rige y las notas, sin la PUAM', () => {
    render(<PeriodAmounts amounts={ejemplos['2005-09']} />)

    expect(screen.getByRole('heading', { name: 'Montos de 09/2005' })).toBeInTheDocument()
    expect(filas()).toHaveLength(5)
    expect(screen.queryByText(/PUAM/)).not.toBeInTheDocument()
    expect(fila('Haber máximo')).toHaveTextContent('3.100,00')
    expect(fila('Haber máximo')).toHaveTextContent('04/1995')
    // La misma norma va en su columna y, para el teléfono, debajo del concepto.
    for (const link of within(fila('Haber máximo')).getAllByRole('link')) {
      expect(link).toHaveAttribute('href', ejemplos['2005-09'].normas.haber_maximo.fuente_url)
    }
    expect(fila('Haber mínimo')).toHaveTextContent('07/2005')
    expect(fila('Prestación Básica Universal')).toHaveTextContent('2,5 MOPRE de $ 80')
    expect(fila('Prestación Básica Universal')).toHaveTextContent('04/1997')
    expect(fila('Base imponible máxima')).toHaveTextContent('01/2000')
    expect(screen.getByText(/Decreto 1273\/2005/)).toBeInTheDocument()
    expect(screen.queryByText('Movilidad del mes')).not.toBeInTheDocument()
  })

  it('desde 2024-07 suma la movilidad con su IPC, el bono y el SMVM', () => {
    render(<PeriodAmounts amounts={ejemplos['2026-11']} />)

    expect(filas()).toHaveLength(9)
    expect(fila('Movilidad del mes')).toHaveTextContent('1,93 %')
    expect(fila('Movilidad del mes')).toHaveTextContent('IPC de 09/2026')
    expect(fila('Pensión Universal')).toHaveTextContent('Res. ANSES 304/2026')
    expect(fila('Bono previsional')).toHaveTextContent('Decreto 1296/2026 art. 1')
    expect(fila('Salario mínimo')).toHaveTextContent('398.800,00')
    expect(screen.getByText(/Boletín Oficial, 28\/10\/2026/)).toBeInTheDocument()
  })

  it('consulta el mes elegido y muestra lo que informa la API', async () => {
    const user = userEvent.setup()
    renderConsulta()

    fireEvent.change(screen.getByLabelText(/^Período/), { target: { value: '2020-04' } })
    await user.click(screen.getByRole('button', { name: 'Consultar montos' }))

    expect(await screen.findByRole('heading', { name: 'Montos de 04/2020' })).toBeInTheDocument()
    expect(pedidos).toEqual(['2020-04'])
    expect(fila('Pensión Universal')).toHaveTextContent('12.713,19')
    expect(fila('Pensión Universal')).toHaveTextContent('Ley 27.260 art. 14: 80 % del haber mínimo')
    expect(fila('Pensión Universal')).toHaveTextContent('03/2020')
    expect(screen.queryByText('Movilidad del mes')).not.toBeInTheDocument()
  })

  it('sin período no consulta, y fuera de la cobertura muestra el aviso de la API', async () => {
    const user = userEvent.setup()
    renderConsulta()

    await user.click(screen.getByRole('button', { name: 'Consultar montos' }))
    expect(await screen.findByText('Revisá este campo antes de consultar')).toBeInTheDocument()
    expect(pedidos).toEqual([])

    fireEvent.change(screen.getByLabelText(/^Período/), { target: { value: '1994-12' } })
    await user.click(screen.getByRole('button', { name: 'Consultar montos' }))
    expect(await screen.findByText(/falta 1994-12/)).toBeInTheDocument()
    expect(screen.getByText('Faltan datos oficiales para este cálculo')).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })
})
