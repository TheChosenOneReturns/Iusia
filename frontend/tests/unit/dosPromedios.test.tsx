import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import dosResultado from '../../../contracts/ejemplos/haber-inicial-dos-promedios.resultado.json'
import dosSolicitud from '../../../contracts/ejemplos/haber-inicial-dos-promedios.solicitud.json'
import haberResultado from '../../../contracts/ejemplos/haber-inicial.resultado.json'
import simultaneosResultado from '../../../contracts/ejemplos/haber-inicial-simultaneos.resultado.json'
import derechoResultadoEjemplo from '../fixtures/derecho.resultado.json'
import type { components } from '../../src/api/schema'
import { CaseWizard } from '../../src/features/caso/CaseWizard'
import { pagosDeLaBase, tieneLasDosClases } from '../../src/features/caso/dosPromedios'
import { payDetailsSchema, type CaseRequest } from '../../src/features/caso/caseDraft'
import { DerechoPage } from '../../src/features/derecho/DerechoPage'
import { initialReport } from '../../src/features/exportacion/reportData'
import { CaseSummary } from '../../src/features/haber-inicial/CaseSummary'
import { HaberChain } from '../../src/features/haber-inicial/HaberAnalysis'
import { initialExample } from '../../src/features/haber-inicial/initialCalculation'
import { loadIntoWizard } from '../../src/features/inicio/quickCase'
import { CaseStore, CaseStoreContext } from '../../src/lib/caso/caseStore'

/** B14: un promedio en dependencia y otro de autónomo, sin cargar los meses (T-218). */

type Haber = components['schemas']['HaberInicialResultado']
const DOS = dosResultado.value as Haber
const SOLICITUD = dosSolicitud.value as CaseRequest

const calculateInitial = vi.hoisted(() => vi.fn())
vi.mock('../../src/features/haber-inicial/initialCalculation', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../src/features/haber-inicial/initialCalculation')>(),
  calculateInitial,
}))
const derecho = vi.hoisted(() => vi.fn())
const haber = vi.hoisted(() => vi.fn())
vi.mock('../../src/api/client', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../src/api/client')>()
  const POST = (ruta: string, { body }: { body: unknown }) => (ruta === '/v1/derecho' ? derecho : haber)(body)
  return { ...original, apiEnv: { mode: 'backend' }, apiClient: { ...original.apiClient, GET: async () => ({ data: { version_datos: '2026-12' } }), POST } }
})

function conCaso(pantalla: React.ReactNode, store: CaseStore) {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <CaseStoreContext value={store}><MemoryRouter>{pantalla}</MemoryRouter></CaseStoreContext>
    </QueryClientProvider>,
  )
  return userEvent.setup()
}

/** El caso del ejemplo, en el paso de los importes. */
function enLosImportes(cambios: Record<string, unknown> = {}) {
  const store = new CaseStore()
  loadIntoWizard(store, SOLICITUD)
  store.load({ ...store.snapshot(), 'carga.paso': 2, ...cambios })
  return store
}
const dependencia = () => screen.getByLabelText(/^Promedio en dependencia/)
const autonomo = () => screen.queryByLabelText(/^Promedio de autónomo/)

beforeEach(() => {
  calculateInitial.mockReset().mockResolvedValue({ calculation: { result: DOS } })
  derecho.mockReset().mockResolvedValue({ data: derechoResultadoEjemplo.value })
  haber.mockReset().mockResolvedValue({ data: DOS })
})

describe('Cuándo se pide el promedio de autónomo', () => {
  const dep = { tipo: 'dependencia', con_aportes: true }
  const aut = { tipo: 'autonomo', con_aportes: true }
  it.each([
    ['las dos clases', [dep, aut], true],
    ['sin decir si tienen aportes, que es con aportes', [{ tipo: 'dependencia' }, { tipo: 'autonomo' }], true],
    ['una sola clase', [dep, dep], false],
    ['autónomo sin aportes', [dep, { ...aut, con_aportes: false }], false],
    ['autónomo solo por moratoria, que no entra en la PC ni en la PAP', [dep, { ...aut, moratoria: true, regimen_moratoria: 'ley_27705' }], false],
    ['autónomo solo en una caja profesional', [dep, { ...aut, caja: 'profesional' }], false],
    ['una fila sin tipo', [dep, { tipo: '' }], false],
  ])('%s', (_, servicios, esperado) => {
    expect(tieneLasDosClases(servicios)).toBe(esperado)
  })

  it('no viaja si los servicios ya no son de las dos clases, aunque siga en el borrador', () => {
    const base = { modo: 'simulacion' as const, promedio: '2000000', promedioAutonomo: 'algo viejo', remuneraciones: [] }
    expect(payDetailsSchema.parse(pagosDeLaBase(base, [dep]))).toEqual({ modo: 'simulacion', promedio_actualizado: '2000000.00' })
    expect(payDetailsSchema.safeParse(pagosDeLaBase(base, [dep, aut])).success).toBe(false)
  })
})

describe('En la carga', () => {
  it('manda los dos promedios y los muestra en la revisión', async () => {
    const store = enLosImportes({ 'carga.promedio': '', 'carga.promedio_autonomo': '' })
    const user = conCaso(<CaseWizard onCalculated={() => undefined} />, store)
    expect(screen.getByLabelText(/^Promedio en dependencia/)).toBeVisible()
    await user.type(dependencia(), '3567017')
    await user.type(autonomo()!, '1411159,49')
    await user.click(screen.getByRole('button', { name: /^Revisar/ }))

    expect(await screen.findByText('Simulación · $ 3.567.017,00 en dependencia y $ 1.411.159,49 como autónomo')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Calcular haber inicial' }))
    const { criterio_actualizacion, servicios, ...enviada } = calculateInitial.mock.calls[0][0] as CaseRequest
    expect(criterio_actualizacion).toBe('oficial')
    expect(servicios.map(({ tipo }) => tipo)).toEqual(['dependencia', 'autonomo'])
    const { servicios: cargados, ...esperada } = SOLICITUD
    expect(cargados).toHaveLength(servicios.length)
    expect(enviada).toEqual(esperada)
  })

  it('vacío, el primero vale para las dos y no se manda otro', async () => {
    const user = conCaso(<CaseWizard onCalculated={() => undefined} />, enLosImportes({ 'carga.promedio_autonomo': '' }))
    expect(autonomo()).toHaveAccessibleDescription(/Vacío, el promedio en dependencia vale también para los años como autónomo/)
    await user.click(screen.getByRole('button', { name: /^Revisar/ }))
    expect(await screen.findByText('Simulación · $ 3.567.017,00')).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Calcular haber inicial' }))
    expect(calculateInitial.mock.calls[0][0]).not.toHaveProperty('promedio_autonomo')
  })

  it('un importe con signo se marca y no avanza', async () => {
    const user = conCaso(<CaseWizard onCalculated={() => undefined} />, enLosImportes({ 'carga.promedio_autonomo': '-5' }))
    await user.click(screen.getByRole('button', { name: /^Revisar/ }))
    expect(autonomo()).toHaveAttribute('aria-invalid', 'true')
    expect(autonomo()).toHaveAccessibleDescription(/Ingresá un importe de cero o más/)
  })

  it('con una sola clase de servicios hay un solo promedio', async () => {
    const store = enLosImportes({ 'carga.servicios': [{ id: 0, desde: '1990-07-01', hasta: '2026-10-31', tipo: 'dependencia', con_aportes: true }] })
    const user = conCaso(<CaseWizard onCalculated={() => undefined} />, store)
    expect(autonomo()).not.toBeInTheDocument()
    expect(screen.queryByLabelText(/en dependencia/)).not.toBeInTheDocument()
    expect(screen.getByLabelText(/^Promedio actualizado/)).toBeVisible()
    await user.click(screen.getByRole('button', { name: /^Revisar/ }))
    await user.click(await screen.findByRole('button', { name: 'Calcular haber inicial' }))
    expect(calculateInitial.mock.calls[0][0]).not.toHaveProperty('promedio_autonomo')
  })

  it('si el motor lo rechaza, lleva a ese campo', async () => {
    calculateInitial.mockResolvedValue({ error: { codigo: 'SOLICITUD_INVALIDA', mensaje: 'Revisá la solicitud.', detalles: [{ campo: 'promedio_autonomo', problema: 'Revisá este importe.' }] } })
    const user = conCaso(<CaseWizard onCalculated={() => undefined} />, enLosImportes({ 'carga.paso': 3, 'carga.solicitud': SOLICITUD }))
    await user.click(screen.getByRole('button', { name: 'Calcular haber inicial' }))
    await user.click(await screen.findByRole('button', { name: 'Corregir «Promedio de autónomo»' }))
    await waitFor(() => expect(autonomo()).toHaveFocus())
    expect(autonomo()).toHaveValue('1411159.49')
  })
})

describe('En «Derecho a jubilarse»', () => {
  const SERVICIOS = SOLICITUD.servicios.map((servicio, id) => ({ ...servicio, id, con_aportes: true }))
  async function evaluar(campos: Record<string, unknown> = {}) {
    const store = new CaseStore()
    store.load({
      'derecho.fecha': '2026-10-31',
      'carga.datos': { periodo_alta: '', fecha_cese: '', prestacion: 'jubilacion_ordinaria', criterio_actualizacion: 'oficial', afiliado: SOLICITUD.afiliado },
      'carga.servicios': SERVICIOS, ...campos,
    })
    const user = conCaso(<DerechoPage />, store)
    await user.click(screen.getByRole('button', { name: 'Evaluar derecho' }))
    return { store, user, cuadro: await screen.findByRole('region', { name: 'Haber estimado' }) }
  }

  it('estima con los dos promedios y quedan en el caso', async () => {
    const { store, user, cuadro } = await evaluar()
    await user.type(within(cuadro).getByLabelText('Promedio en dependencia'), '3567017')
    await user.type(within(cuadro).getByLabelText(/^Promedio de autónomo/), '1411159,49')
    await user.click(within(cuadro).getByRole('button', { name: 'Estimar el haber' }))

    expect(await within(cuadro).findByText('$ 2.171.269,74', { selector: '.derecho-estimacion-importe' })).toBeVisible()
    expect(haber).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ promedio_actualizado: '3567017.00', promedio_autonomo: '1411159.49' }))
    expect(cuadro).toHaveTextContent('Es el de dependencia; el de autónomo es $ 1.411.159,49')
    expect(cuadro).toHaveTextContent('del promedio en dependencia')
    expect([store.get('carga.promedio'), store.get('carga.promedio_autonomo')]).toEqual(['3567017', '1411159,49'])
  })

  it('un segundo importe inválido no estima ni cambia el caso', async () => {
    const { store, user, cuadro } = await evaluar()
    await user.type(within(cuadro).getByLabelText('Promedio en dependencia'), '3567017')
    await user.type(within(cuadro).getByLabelText(/^Promedio de autónomo/), 'mucho')
    await user.click(within(cuadro).getByRole('button', { name: 'Estimar el haber' }))
    expect(within(cuadro).getByLabelText(/^Promedio de autónomo/)).toHaveAttribute('aria-invalid', 'true')
    expect(within(cuadro).getByLabelText('Promedio en dependencia')).not.toHaveAttribute('aria-invalid', 'true')
    expect(haber).not.toHaveBeenCalled()
    expect(store.get('carga.promedio')).toBeFalsy()
  })

  it('con una sola clase no lo pide, y uno guardado antes no viaja', async () => {
    const { cuadro } = await evaluar({ 'carga.servicios': [SERVICIOS[0]], 'carga.modo': 'simulacion', 'carga.promedio': '2000000', 'carga.promedio_autonomo': '900000' })
    await waitFor(() => expect(haber).toHaveBeenCalled())
    expect(within(cuadro).queryByLabelText(/autónomo/)).not.toBeInTheDocument()
    expect(haber.mock.calls[0][0]).not.toHaveProperty('promedio_autonomo')
  })
})

describe('En el resultado', () => {
  it.each([['simulado', DOS, 'Informado para la simulación'], ['mes por mes', simultaneosResultado.value as Haber, /36 remuneraciones de 11\/2023 a 10\/2026/]])(
    '%s, dice de quién es cada promedio', (_, resultado, origen) => {
      render(<CaseSummary result={resultado} />)
      const ficha = screen.getByRole('region', { name: 'Ficha del caso' })
      expect(ficha).toHaveTextContent('$ 3.567.017,00')
      expect(ficha).toHaveTextContent(origen)
      expect(ficha).toHaveTextContent('Es el de dependencia; el de autónomo es $ 1.411.159,49')
    })

  it('la parte del haber sobre el promedio aclara sobre cuál', () => {
    const { rerender } = render(<MemoryRouter><HaberChain result={DOS} /></MemoryRouter>)
    expect(screen.getByText('Del promedio en dependencia')).toBeVisible()
    rerender(<MemoryRouter><HaberChain result={haberResultado.value as Haber} /></MemoryRouter>)
    expect(screen.getByText('Del promedio actualizado')).toBeVisible()
  })

  it('la planilla lleva los dos, y con uno solo queda como estaba', () => {
    const filas = (result: Haber) => initialReport({ result }, false).sheets[0].rows.map(([nombre, valor]) => [nombre, (valor as { decimal?: string })?.decimal])
    expect(filas(DOS)).toEqual(expect.arrayContaining([
      ['Promedio actualizado en dependencia', '3567017.00'], ['Promedio de autónomo', '1411159.49'],
    ]))
    const uno = filas(haberResultado.value as Haber).map(([nombre]) => nombre)
    expect(uno).toContain('Promedio actualizado')
    expect(uno).not.toContain('Promedio de autónomo')
  })

  it('la demostración pide su ejemplo', () => {
    expect(initialExample(SOLICITUD)).toBe('dos_promedios')
  })
})
