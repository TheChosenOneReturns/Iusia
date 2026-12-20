import { beforeAll, describe, expect, it, vi } from 'vitest'
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import haberResult from '../../../contracts/ejemplos/haber-inicial.resultado.json'
import movilidadResult from '../../../contracts/ejemplos/movilidad.resultado.json'
import liquidacionResult from '../../../contracts/ejemplos/liquidacion.resultado.json'
import type { components } from '../../src/api/schema'
import { ComparisonSteps } from '../../src/features/haber-inicial/ComparisonSteps'
import { caseFileWorkbook } from '../../src/features/exportacion/expediente'
import { EntregaPage } from '../../src/features/exportacion/EntregaPage'
import { MobilityResults } from '../../src/features/movilidad/MobilityResults'
import type { MovementResult } from '../../src/features/movilidad/movementDraft'
import type { LiquidationResult } from '../../src/features/liquidacion/liquidationDraft'
import { CaseStore, CaseStoreContext } from '../../src/lib/caso/caseStore'
import { ExportToolbar } from '../../src/features/exportacion/ExportToolbar'
import { initialReport } from '../../src/features/exportacion/reportData'
import { firma, separar } from '../../src/lib/casos/resultados'
import { SessionContext, type SessionValue } from '../../src/lib/casos/session'

const downloadWorkbook = vi.fn(async () => undefined)
vi.mock('../../src/features/exportacion/download', () => ({ downloadWorkbook: (...args: unknown[]) => downloadWorkbook(...(args as [])) }))
// Con cuentas reales el servidor sella: «Entregar» dice si el papel lleva el QR (la demostración no sella).
vi.mock('../../src/lib/casos', async (original) => ({ ...(await original<typeof import('../../src/lib/casos')>()), casosModo: 'api' }))

type Result = components['schemas']['HaberInicialResultado']
const haber = haberResult.value as Result
const judicial: Result = {
  ...haber,
  haber_inicial: '1300000.00',
  trazabilidad: haber.trazabilidad.map((step, index) => index === 0 ? { ...step, valor: '9999.99' } : step),
}

function caseStore() {
  const store = new CaseStore()
  store.load({
    'haber.calculo': { result: haber, criterion: 'oficial' },
    'movilidad.resultado': { legal: movilidadResult.value },
    'liquidacion.resultado': liquidacionResult.value,
  })
  return store
}

beforeAll(async () => {
  await import('../../src/features/exportacion/DeliveryPanel')
})

describe('Comparación de criterios paso a paso', () => {
  it('alinea los pasos por nombre y marca los que cambian sin restar nada', () => {
    render(<ComparisonSteps primary={haber} alternate={judicial} primaryCriterion="oficial" alternateCriterion="judicial_isbic" />)
    const table = screen.getByRole('table', { name: 'Trazabilidad de los dos criterios, paso por paso' })
    const first = within(table).getAllByRole('row')[1]
    expect(first).toHaveTextContent('Cambia')
    expect(first).toHaveTextContent('$ 9.999,99')
    expect(screen.getByRole('status')).toHaveTextContent(`1 de ${haber.trazabilidad.length} pasos cambian con el criterio.`)
  })

  it('en móvil alterna el criterio visible', async () => {
    const user = userEvent.setup()
    render(<ComparisonSteps primary={haber} alternate={judicial} primaryCriterion="oficial" alternateCriterion="judicial_isbic" />)
    const table = screen.getByRole('table', { name: /paso por paso/ })
    expect(table).toHaveAttribute('data-view', 'primary')
    await user.click(screen.getByRole('button', { name: 'Criterio judicial ISBIC' }))
    expect(table).toHaveAttribute('data-view', 'alternate')
  })
})

describe('Expediente completo', () => {
  it('la planilla conserva el motivo de desactualización solo en el resumen afectado', () => {
    const motivo = 'Cambió el escenario del comparativo del que proviene esta liquidación.'
    const report = caseFileWorkbook({
      haber: { result: haber, criterion: 'oficial' },
      liquidacion: liquidacionResult.value as LiquidationResult,
    }, false, 'expediente.xlsx', [{ etapa: 'liquidacion', titulo: 'Liquidación', ruta: '/liquidacion', motivo }])
    const avisos = report.sheets.filter(({ rows }) => rows.some(([campo]) => campo === 'Resultado desactualizado'))
    expect(avisos.map(({ name }) => name)).toEqual(['Liquidación · Resumen'])
    expect(avisos[0].rows[0]).toEqual(['Resultado desactualizado', motivo])
  })

  it('une las planillas con hojas de nombre único y de hasta 31 caracteres', () => {
    const report = caseFileWorkbook({
      haber: { result: haber, criterion: 'oficial' },
      movilidad: { legal: movilidadResult.value as MovementResult },
      liquidacion: liquidacionResult.value as LiquidationResult,
    }, false, 'iusia-expediente.xlsx')
    const names = report.sheets.map(({ name }) => name)
    expect(new Set(names).size).toBe(names.length)
    expect(names.every((name) => name.length <= 31)).toBe(true)
    expect(names).toEqual(expect.arrayContaining(['Haber · Resumen', 'Movilidad · Resumen', 'Liquidación · Resumen']))
  })

  it('la vista para imprimir lleva portada, índice y cada resultado en su sección', () => {
    render(
      <CaseStoreContext value={caseStore()}>
        <QueryClientProvider client={new QueryClient()}><MemoryRouter><EntregaPage /></MemoryRouter></QueryClientProvider>
      </CaseStoreContext>,
    )
    const index = screen.getByRole('navigation', { name: 'Índice del expediente' })
    expect(within(index).getAllByRole('link').map(({ textContent }) => textContent)).toEqual([
      '1. Haber inicial', '2. Movilidad', '3. Liquidación de sentencia',
    ])
    expect(screen.getByRole('heading', { name: '3. Liquidación de sentencia' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Cobro del mes de alta' })).toBeInTheDocument()
  })

  it('cada resultado sellado lleva el código de su constancia; uno recalculado sin guardar, no (T-58)', () => {
    const store = caseStore()
    const actuales = separar(store.snapshot()).resultados
    const citada = (id: string) => ({
      id, codigo_verificacion: `${id.slice(4).toUpperCase()}-P8ZBS996`, verificacion_url: `https://iusia.test/verificacion/${id}`,
      calculo: 'haber_inicial' as const, creada: '2026-12-06T11:40:00-03:00',
    })
    const sesion = {
      estado: 'activa', sesion: null, casoAbierto: {
        id: 'caso_7f3a9c2e41', nombre: 'Pérez Ficticio, Juan', version: 4,
        sellos: {
          haber_inicial: { firma: firma(actuales.haber_inicial!), constancias: [citada('cst_k3v9q2m8zt4a')] },
          movilidad: { firma: 'otra', constancias: [citada('cst_m0v1l1d4d000')] },
        },
      },
    } as unknown as SessionValue

    render(
      <CaseStoreContext value={store}>
        <SessionContext value={sesion}>
          <QueryClientProvider client={new QueryClient()}><MemoryRouter><EntregaPage /></MemoryRouter></QueryClientProvider>
        </SessionContext>
      </CaseStoreContext>,
    )

    const haberSeccion = screen.getByRole('region', { name: '1. Haber inicial' })
    expect(within(haberSeccion).getByText('K3V9Q2M8ZT4A-P8ZBS996')).toBeInTheDocument()
    expect(within(haberSeccion).getByText('https://iusia.test/verificacion/cst_k3v9q2m8zt4a')).toBeInTheDocument()
    expect(within(haberSeccion).getByRole('img', { name: 'QR para verificar la constancia K3V9Q2M8ZT4A-P8ZBS996' })).toBeInTheDocument()
    expect(screen.queryByText('M0V1L1D4D000-P8ZBS996')).not.toBeInTheDocument()
    expect(screen.getAllByRole('img', { name: /^QR para verificar/ })).toHaveLength(1)
    expect(screen.getByText(/Hay resultados sin constancia/)).toBeInTheDocument()
  })

  it('al imprimir un resultado suelto, su constancia vigente va arriba con el QR, solo en el papel', async () => {
    const user = userEvent.setup()
    const store = caseStore()
    const actuales = separar(store.snapshot()).resultados
    const constancia = {
      id: 'cst_m0v1l1d4d000', codigo_verificacion: 'M0V1L1D4D000-P8ZBS996', verificacion_url: 'https://iusia.test/verificacion/M0V1L1D4D000-P8ZBS996',
      calculo: 'movilidad' as const, creada: '2026-12-06T11:40:00-03:00',
    }
    const sesion = (firmaDeMovilidad: string) => ({
      estado: 'activa', sesion: null, casoAbierto: {
        id: 'caso_7f3a9c2e41', nombre: 'Pérez Ficticio, Juan', version: 4,
        sellos: { movilidad: { firma: firmaDeMovilidad, constancias: [constancia] } },
      },
    }) as unknown as SessionValue
    const pantalla = (valor: SessionValue) => (
      <CaseStoreContext value={store}>
        <SessionContext value={valor}>
          <MemoryRouter><MobilityResults legal={movilidadResult.value as MovementResult} focusResult={false} /></MemoryRouter>
        </SessionContext>
      </CaseStoreContext>
    )

    const { rerender } = render(pantalla(sesion(firma(actuales.movilidad!))))
    const qr = screen.getByRole('img', { name: 'QR para verificar la constancia M0V1L1D4D000-P8ZBS996' })
    // En pantalla no se ve (`.solo-impresion`); al imprimir va arriba, con el código y la dirección.
    expect(qr.closest('.solo-impresion')).not.toBeNull()
    expect(screen.getByText('https://iusia.test/verificacion/M0V1L1D4D000-P8ZBS996')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Entregar' }))
    expect(screen.getByRole('button', { name: 'Imprimir / Guardar PDF' })).toHaveTextContent('con el QR de su constancia')

    // Recalculado sin guardar: el papel no lleva el código del cálculo anterior, y el menú pide guardar.
    rerender(pantalla(sesion('otra')))
    expect(screen.queryByRole('img', { name: /^QR para verificar/ })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Imprimir / Guardar PDF' })).toHaveTextContent('Sin QR todavía: guardá el caso para que se selle')
  })

  it('el panel de entrega muestra la portada y confirma la planilla con el momento G', async () => {
    const user = userEvent.setup()
    render(
      <CaseStoreContext value={caseStore()}>
        <MemoryRouter>
          <ExportToolbar buildReport={() => initialReport({ result: haber }, false)} />
        </MemoryRouter>
      </CaseStoreContext>,
    )
    // v5.2: imprimir, Excel y el expediente viven en el menú «Entregar», junto al título.
    await user.click(screen.getByRole('button', { name: 'Entregar' }))
    await user.click(screen.getByRole('button', { name: 'Entregar el expediente' }))
    const panel = await screen.findByRole('dialog', { name: 'Entregar' })
    const cover = within(panel).getByRole('figure', { name: 'Vista previa de la portada' })
    expect(cover).toHaveTextContent('Caso sin guardar')
    expect(within(cover).getAllByRole('listitem').map(({ textContent }) => textContent)).toEqual(['Haber inicial', 'Movilidad', 'Liquidación de sentencia'])

    await user.click(within(panel).getByRole('radio', { name: 'Planilla de Excel' }))
    await user.click(within(panel).getByRole('button', { name: 'Descargar la planilla' }))
    expect(downloadWorkbook).toHaveBeenCalledWith(expect.objectContaining({ filename: expect.stringMatching(/^iusia-expediente-/) }))
    expect(await within(panel).findByText('Planilla descargada', { selector: 'p' })).toBeInTheDocument()
    expect(panel.querySelector('[data-asset="exportado"]')).toBeInTheDocument()
  })
})

describe('Fila anclada', () => {
  it('el mes que llega desde otra etapa se marca', () => {
    vi.useFakeTimers()
    const legal = movilidadResult.value as MovementResult
    const period = legal.meses[0].periodo
    const { container } = render(<MobilityResults legal={legal} focusResult={false} anchorPeriod={period} />)
    expect(container.querySelector(`#movilidad-mes-${period}`)).toHaveAttribute('data-anchored')
    act(() => vi.advanceTimersByTime(4000))
    expect(container.querySelector(`#movilidad-mes-${period}`)).not.toHaveAttribute('data-anchored')
    vi.useRealTimers()
  })
})
