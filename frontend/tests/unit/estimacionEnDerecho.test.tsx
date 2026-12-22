import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import haberDado from '../../../contracts/ejemplos/haber-inicial.resultado.json'
import derechoResultadoEjemplo from '../fixtures/derecho.resultado.json'
import type { components } from '../../src/api/schema'
import { DerechoPage } from '../../src/features/derecho/DerechoPage'
import { altaDespuesDe, prepararEstimacion } from '../../src/features/derecho/estimacion'
import { CaseStore, CaseStoreContext } from '../../src/lib/caso/caseStore'

/** B25: la consulta de derecho dice cuánto cobraría, con la misma operación del paso siguiente (T-216). */

type DerechoResultado = components['schemas']['DerechoResultado']
type Haber = components['schemas']['HaberInicialResultado']

const get = vi.hoisted(() => vi.fn())
const derecho = vi.hoisted(() => vi.fn())
const haber = vi.hoisted(() => vi.fn())
vi.mock('../../src/api/client', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../src/api/client')>()
  const POST = (ruta: string, { body }: { body: unknown }) => (ruta === '/v1/derecho' ? derecho : haber)(body)
  return { ...original, apiEnv: { mode: 'backend' }, apiClient: { ...original.apiClient, GET: get, POST } }
})

const CUMPLE = derechoResultadoEjemplo.value as DerechoResultado
const HABER = haberDado.value as Haber
const SUELDO = { id: 0, periodo: '2026-09', monto: '1500000', tipo: 'dependencia' as const }

function caso(campos: Record<string, unknown> = {}, datos: Record<string, unknown> = {}) {
  const store = new CaseStore()
  store.load({
    'derecho.fecha': '2026-10-31',
    'carga.datos': {
      periodo_alta: '', fecha_cese: '', prestacion: 'jubilacion_ordinaria', criterio_actualizacion: 'oficial',
      afiliado: { sexo: 'varon', fecha_nacimiento: '1961-05-20' }, ...datos,
    },
    'carga.servicios': [{ id: 0, desde: '1990-01-01', hasta: '2026-10-31', tipo: 'dependencia', con_aportes: true }],
    ...campos,
  })
  return store
}

async function evaluar(store: CaseStore) {
  const user = userEvent.setup()
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <CaseStoreContext value={store}>
        <MemoryRouter initialEntries={['/derecho']}>
          <Routes>
            <Route path="/derecho" element={<DerechoPage />} />
            <Route path="/caso" element={<h1>Pantalla carga del caso</h1>} />
          </Routes>
        </MemoryRouter>
      </CaseStoreContext>
    </QueryClientProvider>,
  )
  await user.click(screen.getByRole('button', { name: 'Evaluar derecho' }))
  await waitFor(() => expect(document.querySelector('#derecho-veredicto-titulo')).not.toBeNull())
  return user
}
const estimacion = () => screen.findByRole('region', { name: 'Haber estimado' })

beforeEach(() => {
  get.mockReset().mockResolvedValue({ data: { version_datos: '2026-12' } })
  derecho.mockReset().mockResolvedValue({ data: CUMPLE })
  haber.mockReset().mockResolvedValue({ data: HABER })
})

describe('El haber estimado', () => {
  it('sale solo si el caso ya tiene la base, con los datos evaluados', async () => {
    await evaluar(caso({ 'carga.remuneraciones': [SUELDO] }))
    const cuadro = await estimacion()
    expect(await within(cuadro).findByText('$ 1.253.182,22', { selector: '.derecho-estimacion-importe' })).toBeVisible()
    expect(within(cuadro).getByText(/Primer haber en 11\/2026, antes de descuentos/)).toBeVisible()
    expect(within(cuadro).getByText('$ 1.191.316,04')).toBeVisible()
    expect(haber).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      fecha_cese: '2026-10-31', periodo_alta: '2026-11', prestacion: 'jubilacion_ordinaria',
      remuneraciones: [{ periodo: '2026-09', monto: '1500000.00', tipo: 'dependencia' }],
    }))
    // Con remuneraciones no se pide un promedio.
    expect(within(cuadro).queryByLabelText(/promedio/i)).not.toBeInTheDocument()
  })

  it('no esconde ninguna advertencia del cálculo ni del neto', async () => {
    const delNeto = 'No descuenta Ganancias.'
    haber.mockResolvedValue({ data: { ...HABER, neto_estimado: { ...HABER.neto_estimado!, advertencias: [delNeto] } } })
    const user = await evaluar(caso({ 'carga.remuneraciones': [SUELDO] }))
    const cuadro = await estimacion()
    await user.click(await within(cuadro).findByText('Qué tener en cuenta'))
    for (const aviso of [...HABER.advertencias, delNeto]) expect(within(cuadro).getByText(aviso)).toBeVisible()
  })

  it('sin base la pide ahí, y lo escrito queda en el caso', async () => {
    const store = caso()
    const user = await evaluar(store)
    const cuadro = await estimacion()
    expect(within(cuadro).getByText(/Para saber cuánto cobraría falta la base/)).toBeVisible()
    expect(haber).not.toHaveBeenCalled()

    await user.type(within(cuadro).getByLabelText('Promedio actualizado'), 'mucho')
    await user.click(within(cuadro).getByRole('button', { name: 'Estimar el haber' }))
    expect(within(cuadro).getByLabelText('Promedio actualizado')).toHaveAttribute('aria-invalid', 'true')
    expect(haber).not.toHaveBeenCalled()

    await user.clear(within(cuadro).getByLabelText('Promedio actualizado'))
    await user.type(within(cuadro).getByLabelText('Promedio actualizado'), '2000000,00')
    await user.click(within(cuadro).getByRole('button', { name: 'Estimar el haber' }))
    expect(await within(cuadro).findByText('$ 1.253.182,22', { selector: '.derecho-estimacion-importe' })).toBeVisible()
    expect(haber).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ promedio_actualizado: '2000000.00' }))
    expect([store.get('carga.modo'), store.get('carga.promedio')]).toEqual(['simulacion', '2000000,00'])
    await user.click(screen.getByRole('button', { name: /Calcular primer haber con estos datos/ }))
    expect(store.get('carga.datos')).toMatchObject({ fecha_cese: '2026-10-31', periodo_alta: '2026-11' })
  })

  it('al cambiar el promedio no deja a la vista el importe anterior', async () => {
    const user = await evaluar(caso({ 'carga.modo': 'simulacion', 'carga.promedio': '2000000' }))
    const cuadro = await estimacion()
    await within(cuadro).findByText('$ 1.253.182,22', { selector: '.derecho-estimacion-importe' })
    haber.mockReturnValueOnce(new Promise(() => undefined))
    await user.clear(within(cuadro).getByLabelText('Probar con otro promedio'))
    await user.type(within(cuadro).getByLabelText('Probar con otro promedio'), '900000')
    await user.click(within(cuadro).getByRole('button', { name: 'Volver a estimar' }))
    expect(within(cuadro).getByText('Calculando el haber…')).toBeVisible()
    expect(within(cuadro).queryByText('$ 1.253.182,22')).not.toBeInTheDocument()
  })

  it('por edad avanzada estima esa vía y no la que se pidió', async () => {
    derecho.mockResolvedValue({ data: {
      ...CUMPLE, estado_derecho: 'solo_alternativa', cumple_prestacion: false, via_recomendada: 'edad_avanzada',
      requisitos: [{ requisito: 'Servicios con aportes', cumple: false, detalle: '12 años; se exigen 30.' }],
      alternativas: [{ prestacion: 'edad_avanzada', disponible: true, requisitos: [{ requisito: 'Edad', cumple: true, detalle: '71 años; se exigen 70.' }], a_confirmar: [], notas: [], norma: 'Ley 24.241 art. 34 bis' }],
    } })
    await evaluar(caso({ 'carga.remuneraciones': [SUELDO] }))
    const cuadro = await estimacion()
    expect(within(cuadro).getByText('Prestación por edad avanzada')).toBeVisible()
    await waitFor(() => expect(haber).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ prestacion: 'edad_avanzada' })))
  })

  it('si no se cumple ninguna vía no hay importe', async () => {
    derecho.mockResolvedValue({ data: { ...CUMPLE, estado_derecho: 'sin_derecho', tiene_derecho: false, cumple_prestacion: false, via_recomendada: undefined, alternativas: [] } })
    await evaluar(caso({ 'carga.remuneraciones': [SUELDO] }))
    expect(screen.queryByRole('region', { name: 'Haber estimado' })).not.toBeInTheDocument()
    expect(haber).not.toHaveBeenCalled()
  })

  it('un rechazo del cálculo se explica y lleva a la carga, sin tocar la evaluación', async () => {
    haber.mockResolvedValue({ error: { codigo: 'SIN_DATOS', mensaje: 'Los montos oficiales están cargados de 1995-04 a 2026-12; falta 2027-03.' } })
    const user = await evaluar(caso({ 'carga.remuneraciones': [SUELDO] }))
    const aviso = await within(await estimacion()).findByRole('alert')
    expect(aviso).toHaveTextContent('No se puede estimar con estos datos.')
    expect(aviso).toHaveTextContent('falta 2027-03')
    expect(screen.getByText('Cumple lo evaluado')).toBeVisible()
    await user.click(within(aviso).getByRole('button', { name: /Completar en la carga/ }))
    expect(await screen.findByRole('heading', { name: 'Pantalla carga del caso' })).toBeVisible()
  })

  it('sin conexión ofrece volver a intentar', async () => {
    haber.mockRejectedValueOnce(new Error('sin conexión'))
    const user = await evaluar(caso({ 'carga.remuneraciones': [SUELDO] }))
    const cuadro = await estimacion()
    await user.click(await within(cuadro).findByRole('button', { name: /Volver a intentar/ }))
    expect(await within(cuadro).findByText('$ 1.253.182,22', { selector: '.derecho-estimacion-importe' })).toBeVisible()
  })

  it('si el cálculo no confirma los requisitos, no muestra el importe', async () => {
    haber.mockResolvedValue({ data: { ...HABER, requisitos: [{ requisito: 'Edad', cumple: false, detalle: '64 años al cese; se exigen 65 (varón).' }] } })
    await evaluar(caso({ 'carga.remuneraciones': [SUELDO] }))
    const cuadro = await estimacion()
    expect(await within(cuadro).findByRole('alert')).toHaveTextContent('no se cumple «Edad»')
    expect(within(cuadro).queryByText('$ 1.253.182,22')).not.toBeInTheDocument()
  })

  it('con un régimen especial o una base a medio cargar, lo dice en lugar de calcular otra cosa', async () => {
    await evaluar(caso({ 'carga.remuneraciones': [SUELDO], 'carga.regimen': { regimen: 'docente' } }))
    expect(within(await estimacion()).getByText(/tiene cargado un régimen especial/)).toBeVisible()
    expect(haber).not.toHaveBeenCalled()
  })

  it('avisa si el caso tiene otra fecha de cese que la evaluada', async () => {
    await evaluar(caso({ 'carga.remuneraciones': [SUELDO] }, { fecha_cese: '2026-06-30', periodo_alta: '2026-07' }))
    const cuadro = await estimacion()
    expect(within(cuadro).getByText(/La estimación usa la fecha evaluada, 31\/10\/2026/)).toHaveTextContent('30/06/2026')
    await waitFor(() => expect(haber).toHaveBeenCalledWith(expect.objectContaining({ fecha_cese: '2026-10-31', periodo_alta: '2026-11' })))
  })
})

describe('Los datos de la estimación', () => {
  it.each([
    ['2026-10-31', '2026-12', '2026-11'],
    ['2026-10-15', '2026-12', '2026-10'],
    ['2026-12-31', '2026-12', '2026-12'],
    ['2026-12-31', '2027-01', '2027-01'],
    ['2028-02-29', '2026-12', '2028-03'],
    ['2026-12-31', undefined, '2027-01'],
    ['', '2026-12', ''],
  ])('cese el %s con montos hasta %s: cobra desde %s', (cese, ultimo, alta) => {
    expect(altaDespuesDe(cese, ultimo)).toBe(alta)
  })

  const base = { modo: 'mensual' as const, promedio: '', remuneraciones: [] }
  const pedido = {
    evaluada: { fecha_evaluacion: '2026-10-31', prestacion: 'jubilacion_ordinaria' as const, afiliado: { sexo: 'mujer' as const, fecha_nacimiento: '1966-01-10', hijos: { nacidos: 2 } }, servicios: [], otras_prestaciones: '0' },
    via: 'jubilacion_ordinaria' as const, alta: '2026-11', datos: { criterio_actualizacion: 'judicial_isbic' as const, zona_austral: 'chubut' }, base,
  }

  it('dice qué falta', () => {
    expect(prepararEstimacion(pedido).falta).toBe('base')
    expect(prepararEstimacion({ ...pedido, base: { ...base, modo: 'simulacion' } }).falta).toBe('base')
    expect(prepararEstimacion({ ...pedido, base: { ...base, remuneraciones: [{ periodo: '2026-09', monto: '', tipo: 'dependencia' }] } }).falta).toBe('incompleta')
    expect(prepararEstimacion({ ...pedido, regimen: 'magistrado' }).falta).toBe('regimen')
  })

  it('lleva todo lo que la carga mandaría: hijos, zona, criterio y otras prestaciones', () => {
    expect(prepararEstimacion({ ...pedido, base: { ...base, modo: 'simulacion', promedio: '900000' } }).solicitud).toEqual({
      periodo_alta: '2026-11', fecha_cese: '2026-10-31', prestacion: 'jubilacion_ordinaria', criterio_actualizacion: 'judicial_isbic',
      afiliado: { sexo: 'mujer', fecha_nacimiento: '1966-01-10', hijos: { nacidos: 2 } }, servicios: [], promedio_actualizado: '900000.00',
      otras_prestaciones: '0', zona_austral: 'chubut',
    })
  })

  it('en la Ley 27.675, la solicitud es la fecha evaluada', () => {
    const evaluada = { ...pedido.evaluada, prestacion: 'jubilacion_ley_27675' as const, fecha_diagnostico: '2010-03-01' }
    const { solicitud } = prepararEstimacion({ ...pedido, evaluada, via: 'jubilacion_ley_27675', base: { ...base, modo: 'simulacion', promedio: '900000' } })
    expect(solicitud).toMatchObject({ prestacion: 'jubilacion_ley_27675', fecha_solicitud: '2026-10-31', fecha_diagnostico: '2010-03-01' })
  })
})
