import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import comparativoResultado from '../../../contracts/ejemplos/comparativo.resultado.json'
import fechasResultado from '../../../contracts/ejemplos/fechas-de-cese.resultado.json'
import haberDorado from '../../../contracts/ejemplos/haber-inicial.resultado.json'
import haberTopes from '../../../contracts/ejemplos/haber-inicial-topes.resultado.json'
import liquidacionDorada from '../../../contracts/ejemplos/liquidacion-badaro.resultado.json'
import movilidadLegal from '../../../contracts/ejemplos/movilidad.resultado.json'
import movilidadBadaro from '../../../contracts/ejemplos/movilidad-badaro.resultado.json'
import type { components } from '../../src/api/schema'
import { AppRoutes } from '../../src/App'
import { ComparativoChart } from '../../src/features/comparativo/ComparativoChart'
import type { ComparativoResultado } from '../../src/features/comparativo/comparativoDraft'
import { FechasDeCeseChart, HaberCompositionChart, HaberCriteriaChart } from '../../src/features/haber-inicial/HaberCharts'
import type { FechasDeCese } from '../../src/features/haber-inicial/fechasDeCese'
import { LiquidationChart } from '../../src/features/liquidacion/LiquidationChart'
import type { LiquidationResult } from '../../src/features/liquidacion/liquidationDraft'
import { MobilityChart } from '../../src/features/movilidad/MobilityChart'
import type { MovementResult } from '../../src/features/movilidad/movementDraft'
import { createMockRepositorio, MOCK_CUENTA } from '../../src/lib/casos/mock'
import { preloadRoute } from '../../src/routes'

const pedidas = vi.hoisted(() => [] as string[])
vi.mock('../../src/api/client', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../src/api/client')>()
  const GET = vi.fn(async (ruta: string, opciones?: { params?: { path?: { serie?: string } } }) => {
    if (ruta !== '/v1/indices/{serie}') return { data: { version_datos: '2026-12' }, response: new Response(null) }
    const serie = opciones?.params?.path?.serie ?? ''
    pedidas.push(serie)
    const offset = serie === 'ripte' ? 500 : serie === 'remuneraciones' ? 1200 : 100
    const puntos = Array.from({ length: 18 }, (_, i) => {
      const mes = new Date(Date.UTC(2025, i, 1))
      const periodo = `${mes.getUTCFullYear()}-${String(mes.getUTCMonth() + 1).padStart(2, '0')}`
      const variacion = i === 0 ? undefined : serie === 'ripte' ? '2.40' : '2.15'
      return { periodo, valor: `${offset + i * 10}.25`, ...(variacion ? { variacion_mensual: variacion } : {}) }
    })
    return {
      data: {
        serie,
        descripcion: `Serie ${serie}`,
        unidad: 'índice',
        fuente: 'Fuente oficial ficticia',
        puntos,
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

describe('Gráficos integrados y comparativos', () => {
  it('en /indices compara IPC con RIPTE bajo demanda, cambia entre variación % y nivel, y navega con teclado', async () => {
    const user = userEvent.setup()
    await renderIndices()

    expect(await screen.findByRole('heading', { name: 'Serie ipc' })).toBeInTheDocument()
    expect(pedidas).toEqual(['ipc'])

    await user.click(screen.getByRole('button', { name: 'Variación mensual (%)' }))
    expect(screen.getByRole('group', { name: /Variación mensual porcentual de IPC/ })).toBeInTheDocument()

    const chipRipte = within(screen.getByRole('group', { name: 'Comparar en el gráfico' })).getByRole('button', { name: 'Comparar con RIPTE' })
    await user.click(chipRipte)
    expect(pedidas).toEqual(['ipc', 'ripte'])

    const graficoComparado = await screen.findByRole('group', { name: /Gráfico comparativo de IPC y RIPTE/ })
    graficoComparado.focus()
    await user.keyboard('{ArrowLeft}')
    expect(graficoComparado).toHaveTextContent(/IPC 2,15 %/)
    expect(graficoComparado).toHaveTextContent(/RIPTE 2,40 %/)

    await user.click(screen.getByRole('button', { name: 'Nivel (doble eje)' }))
    expect(screen.getByRole('group', { name: /Gráfico comparativo de IPC y RIPTE/ })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Remuneraciones' }))
    expect(await screen.findByRole('heading', { name: 'Serie remuneraciones' })).toBeInTheDocument()
  })

  it('LiquidationChart alterna entre Haberes mes a mes y Retroactivo apilado', async () => {
    const user = userEvent.setup()
    const res = liquidacionDorada.value as unknown as LiquidationResult
    render(<LiquidationChart result={res} />)

    expect(screen.getByText('Evolución de la liquidación')).toBeInTheDocument()
    const graficoLineas = screen.getByRole('group', { name: /Gráfico comparativo de haberes percibido y reajustado/ })
    expect(graficoLineas).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Retroactivo: capital e intereses' }))
    expect(screen.getByRole('group', { name: /Gráfico apilado de diferencia de capital e intereses/ })).toBeInTheDocument()
  })

  it('MobilityChart muestra la brecha, tramos y detalle al recorrer con teclado', async () => {
    const user = userEvent.setup()
    render(
      <MobilityChart
        legal={movilidadLegal.value as unknown as MovementResult}
        judicial={movilidadBadaro.value as unknown as MovementResult}
      />,
    )

    const grafico = screen.getByRole('group', { name: /Gráfico de la evolución mensual/ })
    grafico.focus()
    await user.keyboard('{End}')
    expect(grafico).toHaveTextContent(/Legal/)
  })

  it('ComparativoChart alterna entre retroactivo apilado y haber final vs ANSES', async () => {
    const user = userEvent.setup()
    render(<ComparativoChart resultado={comparativoResultado.value as unknown as ComparativoResultado} />)

    expect(screen.getByRole('group', { name: /Comparación gráfica del retroactivo/ })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Haber en .* vs ANSES/ }))
    expect(screen.getByRole('group', { name: /Comparación gráfica del haber/ })).toBeInTheDocument()
    expect(screen.getByText(/Lo que pagó ANSES/)).toBeInTheDocument()
  })

  it('HaberCharts muestra composición PBU/PC/PAP, comparativa de criterios y fechas de cese', () => {
    const primary = haberDorado.value as components['schemas']['HaberInicialResultado']
    const alternate = haberTopes.value as components['schemas']['HaberInicialResultado']
    render(
      <>
        <HaberCompositionChart result={primary} />
        <HaberCriteriaChart
          primary={primary}
          alternate={alternate}
          primaryLabel="Oficial ANSES"
          altLabel="Judicial ISBIC"
          primaryIsJudicial={false}
        />
        <FechasDeCeseChart resultado={fechasResultado.value as unknown as FechasDeCese} />
      </>,
    )

    expect(screen.getByRole('group', { name: /Composición proporcional de PBU, PC y PAP/ })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: /Comparación gráfica por componentes/ })).toBeInTheDocument()
    expect(screen.getByRole('group', { name: /Gráfico comparativo de diferencia mensual/ })).toBeInTheDocument()
  })
})
