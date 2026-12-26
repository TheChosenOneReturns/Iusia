import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, within } from '@testing-library/react'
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
import { Reparto } from '../../src/components/ui/Reparto'
import { ComparativoResults } from '../../src/features/comparativo/ComparativoResults'
import type { ComparativoResultado } from '../../src/features/comparativo/comparativoDraft'
import { FechasDeCeseGrafico } from '../../src/features/haber-inicial/FechasDeCeseGrafico'
import { HaberCriteriaChart } from '../../src/features/haber-inicial/HaberCharts'
import { partesDelHaber, pieDelHaber } from '../../src/features/haber-inicial/partesDelHaber'
import { formatIsoDate } from '../../src/lib/format'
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

    await user.click(screen.getByRole('button', { name: 'Nivel de cada una' }))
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

  it('los escenarios son renglones que se abren, con el que más paga marcado', async () => {
    const user = userEvent.setup()
    const resultado = comparativoResultado.value as unknown as ComparativoResultado
    render(<MemoryRouter><ComparativoResults resultado={resultado} /></MemoryRouter>)

    const disponibles = resultado.escenarios.filter((e) => e.disponible)
    const renglones = [...document.querySelectorAll<HTMLButtonElement>('button.carrera-resumen')]
    expect(renglones).toHaveLength(disponibles.length)
    expect(document.querySelector('.carrera-fila[data-mayor]')).toHaveTextContent(resultado.mayor_total!)
    // Tocar uno lo elige en «Cada escenario, por dentro».
    const otro = disponibles.find((e) => e.nombre !== resultado.mayor_total)!
    await user.click(renglones[disponibles.indexOf(otro)])
    const escenarios = within(screen.getByRole('group', { name: 'Escenario' }))
    expect(escenarios.getByRole('button', { name: otro.nombre })).toHaveAttribute('aria-pressed', 'true')
    // Los mismos números, en tabla para quien los quiere uno al lado del otro.
    await user.click(within(screen.getByRole('group', { name: 'Cómo ver los escenarios' })).getByRole('button', { name: 'Tabla' }))
    expect(screen.getByRole('table', { name: 'Escenarios' })).toBeInTheDocument()
  })

  it('las partes del haber se tocan y muestran su cuenta, su norma y su fuente', async () => {
    const user = userEvent.setup()
    const haber = haberDorado.value as components['schemas']['HaberInicialResultado']
    render(<Reparto rotulo="De qué está hecho el haber" partes={partesDelHaber(haber)} pie={pieDelHaber(haber)} />)

    const partes = screen.getByRole('list', { name: 'De qué está hecho el haber' })
    expect(within(partes).getAllByRole('listitem')).toHaveLength(3)
    const pap = within(partes).getByRole('button', { name: /^PAP/ })
    expect(pap).toHaveTextContent('$ 750.000,00')
    await user.click(pap)
    expect(pap).toHaveAttribute('aria-expanded', 'true')
    const paso = haber.trazabilidad.find((p) => p.paso.startsWith('Prestación Adicional'))!
    expect(screen.getByText(paso.formula)).toBeInTheDocument()
    expect(screen.getByText('La norma').nextElementSibling).toHaveTextContent(paso.norma)
    await user.click(pap)
    expect(screen.queryByText(paso.formula)).not.toBeInTheDocument()
  })

  it('con un tope, dice cuánto suman las partes sin él', () => {
    const conTope = haberTopes.value as components['schemas']['HaberInicialResultado']
    expect(pieDelHaber(conTope).replaceAll('\u00a0', ' ')).toBe('Las partes suman $ 3.939.531,82 antes de los topes. Haber mínimo $ 444.158,46 · máximo $ 2.988.765,82.')
  })

  it('la comparativa de criterios y las fechas de cese se leen con el teclado', () => {
    const primary = haberDorado.value as components['schemas']['HaberInicialResultado']
    const alternate = haberTopes.value as components['schemas']['HaberInicialResultado']
    const fechas = fechasResultado.value as unknown as FechasDeCese
    render(
      <>
        <HaberCriteriaChart
          primary={primary}
          alternate={alternate}
          primaryLabel="Oficial ANSES"
          altLabel="Judicial ISBIC"
          primaryIsJudicial={false}
        />
        <FechasDeCeseGrafico resultado={fechas} />
      </>,
    )

    expect(screen.getByRole('group', { name: /Comparación gráfica por componentes/ })).toBeInTheDocument()
    const control = screen.getByRole('slider', { name: 'Fecha de cese para mirar' })
    const mejor = fechas.fechas.findIndex((f) => f.mejor)
    expect(control).toHaveValue(String(mejor))
    expect(control).toHaveAttribute('aria-valuetext', expect.stringMatching(/Es la que más paga/))
    fireEvent.change(control, { target: { value: '0' } })
    expect(control).toHaveAttribute('aria-valuetext', expect.stringContaining(formatIsoDate(fechas.fechas[0]!.fecha_cese)))
  })
})
