import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import comparativoSolicitud from '../../../contracts/ejemplos/comparativo-tope.solicitud.json'
import comparativoDorado from '../../../contracts/ejemplos/comparativo-tope.resultado.json'
import sinTopes from '../../../contracts/ejemplos/comparativo.resultado.json'
import docente from '../../../contracts/ejemplos/comparativo-docente.resultado.json'
import liquidacionSolicitud from '../../../contracts/ejemplos/liquidacion-tope.solicitud.json'
import liquidacionDorada from '../../../contracts/ejemplos/liquidacion-tope.resultado.json'
import galleta from '../../../contracts/ejemplos/liquidacion-galleta.resultado.json'
import { apiClient } from '../../src/api/client'
import { ejemploDelComparativo, type ComparativoResultado, type ComparativoSolicitud } from '../../src/features/comparativo/comparativoDraft'
import { ComparativoResults } from '../../src/features/comparativo/ComparativoResults'
import { liquidationReport } from '../../src/features/exportacion/reportData'
import { LiquidacionPage } from '../../src/features/liquidacion/LiquidacionPage'
import { LiquidationResults } from '../../src/features/liquidacion/LiquidationResults'
import { liquidacionVacia, liquidationExample, type LiquidationRequest, type LiquidationResult } from '../../src/features/liquidacion/liquidationDraft'
import { mesesConQuita } from '../../src/features/topes/topeLabels'
import { CaseStore, CaseStoreContext } from '../../src/lib/caso/caseStore'

vi.mock('../../src/api/client', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../src/api/client')>(),
  apiEnv: { mode: 'backend' },
  apiClient: { GET: vi.fn(async () => ({ data: undefined })), POST: vi.fn() },
}))

const comparativo = comparativoDorado.value as unknown as ComparativoResultado
const liquidacion = liquidacionDorada.value as unknown as LiquidationResult

const conRuta = (hijo: React.ReactNode, state?: unknown) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <CaseStoreContext value={new CaseStore()}>
      <MemoryRouter initialEntries={[{ pathname: '/', state }]}>{hijo}</MemoryRouter>
    </CaseStoreContext>
  </QueryClientProvider>
)
const comparar = (resultado: ComparativoResultado) => render(conRuta(<ComparativoResults resultado={resultado} />))
const fila = (tabla: HTMLElement, nombre: string) =>
  within(tabla).getByRole('rowheader', { name: new RegExp(`^${nombre}$`) }).closest('tr')!
const detalle = (nombre: string) =>
  [...document.querySelectorAll<HTMLElement>('details.comparativo-detalle')].find((d) => d.querySelector('summary')!.textContent!.startsWith(nombre))!

describe('Topes y quitas en el comparativo (T-197)', () => {
  it('junta la quita del alta, la del peor mes y la del último en cada alternativa', () => {
    comparar(comparativo)
    const tabla = screen.getByRole('table', { name: 'Topes y quitas' })

    // Sin la primera columna, esta alternativa parecería no perder nada.
    const legal = fila(tabla, 'Cálculo legal')
    expect(legal).toHaveTextContent('7,00 %Haber máximo')
    expect(legal).toHaveTextContent('Ninguno')
    expect(within(legal).getAllByText('Sin quita')).toHaveLength(2)

    const en2020 = fila(tabla, 'Ley 27.426 en 2020')
    expect(en2020).toHaveTextContent('12,56 %06/2024, $ 199.966,43')
    expect(en2020).toHaveTextContent('12,56 %11/2026, $ 429.209,41')
    expect(en2020).toHaveTextContent('33 meses, ninguno llega al 15 %')
    expect(en2020).not.toHaveTextContent('No se descuenta')

    const sinTope = fila(tabla, 'Sin tope del haber máximo')
    expect(sinTope).toHaveTextContent('15,01 %Suma de trabajos simultáneos')
    expect(sinTope).toHaveTextContent('7,00 %Haber máximo, invalidado')
    expect(sinTope).toHaveTextContent('No se descuenta')
  })

  it('en el detalle van los topes con efecto y, plegados, los demás con su motivo', () => {
    comparar(comparativo)
    const legal = detalle('Cálculo legal')
    const tabla = within(legal).getByRole('table', { name: 'Topes que cambian el haber inicial de Cálculo legal', hidden: true })
    expect(within(tabla).getAllByRole('row', { hidden: true })).toHaveLength(2)
    expect(tabla).toHaveTextContent('$ 110.816,49')
    expect(tabla).toHaveTextContent('$ 103.064,23')
    expect(tabla).toHaveTextContent('$ 7.752,26')
    expect(tabla).toHaveTextContent('límite de 12/2019')
    expect(within(legal).getByText('Los otros 4 topes no bajan el haber inicial')).toBeInTheDocument()
    expect(within(legal).getByText(/el haber inicial no sube sin este tope: lo fija el haber máximo/)).toBeInTheDocument()

    // El mismo tope, a la vista en la alternativa que invalida el máximo.
    const sinTope = within(detalle('Sin tope del haber máximo')).getByRole('table', { name: /Topes que cambian/, hidden: true })
    expect(sinTope).toHaveTextContent('Suma de trabajos simultáneos')
    expect(sinTope).toHaveTextContent('rigió en 12 meses')
    expect(sinTope).toHaveTextContent('Invalidado')
    expect(sinTope).toHaveTextContent('No se aplica')
  })

  it('ofrece liquidar la alternativa y abrir el mes de mayor quita', () => {
    comparar(comparativo)
    expect(within(detalle('Ley 27.426 en 2020')).getByRole('link', { name: 'Liquidar y abrir 06/2024', hidden: true })).toHaveAttribute('href', '/liquidacion')
    expect(within(detalle('Cálculo legal')).queryByRole('link', { name: /Liquidar y abrir/, hidden: true })).not.toBeInTheDocument()
  })

  it('si ningún tope recorta, lo dice en una línea y deja los motivos en cada detalle', () => {
    comparar(sinTopes.value as unknown as ComparativoResultado)
    expect(screen.queryByRole('table', { name: 'Topes y quitas' })).not.toBeInTheDocument()
    expect(screen.getByText(/Ningún tope recorta el haber en estos escenarios/)).toBeInTheDocument()
    expect(screen.getAllByText('Por qué no rige cada uno')).toHaveLength(4)
  })

  it('en un régimen especial explica que el haber no se forma con esos topes', () => {
    comparar(docente.value as unknown as ComparativoResultado)
    expect(screen.getAllByText(/no se forma con los topes del régimen general/)).toHaveLength(2)
  })

  it('un resultado guardado antes no inventa la medida', () => {
    const viejo = structuredClone(comparativo)
    for (const escenario of viejo.escenarios) {
      delete escenario.topes_del_haber
      escenario.tope = { quita_maxima: escenario.tope!.quita_maxima, supera_umbral: false, aplicado: escenario.tope!.aplicado }
    }
    comparar(viejo)
    expect(screen.queryByRole('heading', { name: 'Topes y quitas' })).not.toBeInTheDocument()
    expect(screen.queryByText(/no se forma con los topes/)).not.toBeInTheDocument()
    expect(detalle('Ley 27.426 en 2020')).toHaveTextContent('Mayor quita del tope12,56 %')
  })
})

describe('La quita de cada mes en Liquidación (T-197)', () => {
  it('dice el mes, los importes y en cuántos llega al 15 %, y abre el mes exacto', async () => {
    const user = userEvent.setup()
    render(conRuta(<LiquidationResults result={liquidacion} />))
    const veredicto = document.getElementById('liquidacion-veredicto')!
    expect(veredicto).toHaveTextContent('Mayor quita en 03/2024: $ 240.664,03 de $ 1.145.353,57.')
    expect(veredicto).toHaveTextContent('Último mes, 07/2024: $ 290.028,17 de $ 1.740.682,98 (16,66 %).')
    expect(veredicto).toHaveTextContent('Meses con quita: 6 meses, 4 llegan al 15 %.')

    await user.click(screen.getByRole('button', { name: '03/2024, ver el mes' }))
    const mes = screen.getByRole('dialog', { name: '03/2024' })
    expect(mes).toHaveTextContent('Haber antes del tope$ 1.145.353,57')
    expect(mes).toHaveTextContent('Haber máximo del mes$ 904.689,54')
    expect(mes).toHaveTextContent('Quita del tope$ 240.664,03')
    expect(mes).toHaveTextContent('Tope aplicado · 21,01 %')
  })

  it('si la sentencia invalida el tope, muestra lo que evita y no dice que se aplicó', async () => {
    const user = userEvent.setup()
    const invalidado = structuredClone(liquidacion)
    invalidado.tope.aplicado = false
    for (const mes of invalidado.meses) mes.tope_aplicado = false
    render(conRuta(<LiquidationResults result={invalidado} />))
    expect(screen.getAllByText('Tope invalidado · 21,01 %')).toHaveLength(1)
    expect(screen.queryByText(/Tope aplicado/)).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '07/2024, ver el mes' }))
    expect(screen.getByRole('dialog', { name: '07/2024' })).toHaveTextContent('Quita que evita la sentencia$ 290.028,17')
  })

  it('con el tope aplicado no dice que rige el piso legal, aunque los importes coincidan', async () => {
    const user = userEvent.setup()
    const coincide = structuredClone(liquidacion)
    coincide.meses[1].piso_legal = coincide.meses[1].haber_reajustado
    render(conRuta(<LiquidationResults result={coincide} />))
    await user.click(screen.getByRole('button', { name: '03/2024, ver el mes' }))
    expect(screen.getByRole('dialog', { name: '03/2024' })).toHaveTextContent('Piso legal$ 904.689,54')
    expect(screen.queryByText('Rige el piso legal')).not.toBeInTheDocument()
  })

  it('sin quita no agrega nada al resumen ni a la planilla', () => {
    const sinQuita = galleta.value as unknown as LiquidationResult
    render(conRuta(<LiquidationResults result={sinQuita} />))
    expect(document.getElementById('liquidacion-veredicto')).not.toHaveTextContent('Mayor quita en')
    const [resumen, meses] = liquidationReport(sinQuita, false).sheets
    expect(resumen.rows.flat()).not.toContain('Meses con quita')
    expect(meses.headers).not.toContain('Haber antes del tope')
  })

  it('la planilla lleva la base, el máximo y la pérdida de cada mes', () => {
    const [resumen, meses] = liquidationReport(liquidacion, false).sheets
    expect(resumen.rows.map(([rotulo]) => rotulo)).toEqual(expect.arrayContaining([
      'Mayor quita · mes', 'Mayor quita · haber antes del tope', 'Último mes · pérdida', 'Meses que llegan al 15 %',
    ]))
    const columna = meses.headers!.indexOf('Haber antes del tope')
    expect(meses.headers!.slice(columna, columna + 5)).toEqual(['Haber antes del tope', 'Haber máximo', 'Pérdida por el tope', 'Quita', 'Reajustado'])
    expect(meses.widths).toHaveLength(meses.headers!.length)
    for (const row of meses.rows) expect(row).toHaveLength(meses.headers!.length)
  })

  it('desde el comparativo, el primer cálculo abre el mes pedido y los siguientes no', async () => {
    const user = userEvent.setup()
    vi.mocked(apiClient.POST).mockResolvedValue({ data: liquidacion } as never)
    const pedido = liquidacionSolicitud.value as unknown as LiquidationRequest
    const store = new CaseStore()
    store.load({
      'liquidacion.borrador': {
        ...liquidacionVacia,
        periodo_alta: pedido.periodo_alta, fecha_reclamo: pedido.fecha_reclamo, fecha_liquidacion: pedido.fecha_liquidacion,
        haber_inicial_judicial: pedido.haber_inicial_judicial, cobrado: pedido.cobrado.map((mes, id) => ({ id, ...mes })),
      },
      'liquidacion.paso': 2,
    })
    const state = { mes: '2024-03' }
    render(
      <QueryClientProvider client={new QueryClient()}>
        <CaseStoreContext value={store}>
          <MemoryRouter initialEntries={[{ pathname: '/liquidacion', state }]}><LiquidacionPage /></MemoryRouter>
        </CaseStoreContext>
      </QueryClientProvider>,
    )
    await user.click(screen.getByRole('button', { name: 'Calcular liquidación' }))
    const mes = await screen.findByRole('dialog', { name: '03/2024' })
    await user.click(within(mes).getByRole('button', { name: /Cerrar/ }))
    await vi.waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())

    await user.click(screen.getByRole('button', { name: 'Calcular liquidación' }))
    await screen.findByRole('heading', { name: 'Resultado de liquidación' })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  }, 15_000)
})

describe('Textos y demostración (T-197)', () => {
  it.each([
    [undefined, undefined, undefined],
    [0, 0, 'Ninguno'],
    [1, 0, '1 mes, no llega al 15 %'],
    [1, 1, '1 mes, llega al 15 %'],
    [6, 0, '6 meses, ninguno llega al 15 %'],
    [6, 1, '6 meses, 1 llega al 15 %'],
    [6, 4, '6 meses, 4 llegan al 15 %'],
  ])('%s meses con quita y %s sobre el umbral: %s', (meses, umbral, texto) => {
    expect(mesesConQuita(meses, umbral)).toBe(texto)
  })

  it('elige el ejemplo con topes solo cuando el caso se le parece', () => {
    const solicitud = comparativoSolicitud.value as unknown as ComparativoSolicitud
    expect(ejemploDelComparativo(solicitud)).toBe('con_tope')
    const unTrabajo = solicitud.haber_inicial.remuneraciones!.filter((_, i) => i % 2 === 0)
    expect(ejemploDelComparativo({ haber_inicial: { ...solicitud.haber_inicial, remuneraciones: unTrabajo } })).toBeUndefined()
    const pedido = liquidacionSolicitud.value as unknown as LiquidationRequest
    expect(liquidationExample(pedido)).toBe('con_tope')
    expect(liquidationExample({ ...pedido, haber_inicial_judicial: '24000.00' })).toBeUndefined()
  })
})
