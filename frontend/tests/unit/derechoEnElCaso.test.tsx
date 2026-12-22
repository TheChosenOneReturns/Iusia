import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import derechoResultadoEjemplo from '../fixtures/derecho.resultado.json'
import type { components } from '../../src/api/schema'
import { CaseThread } from '../../src/components/layout/CaseThread'
import { caseEntryPath } from '../../src/features/casos/caseActions'
import { DerechoPage } from '../../src/features/derecho/DerechoPage'
import { CaseStore, CaseStoreContext } from '../../src/lib/caso/caseStore'
import { caseThreadRoutes, etapasDelCaso, threadStages } from '../../src/lib/caso/caseThreadRoutes'
import { derechoDesactualizado } from '../../src/lib/caso/estadoBase'

/** B30: la consulta de derecho es parte del caso (T-217). */

type DerechoResultado = components['schemas']['DerechoResultado']

const derecho = vi.hoisted(() => vi.fn())
vi.mock('../../src/api/client', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../src/api/client')>()
  return {
    ...original,
    apiEnv: { mode: 'backend' },
    apiClient: {
      ...original.apiClient,
      GET: vi.fn().mockResolvedValue({ data: { version_datos: '2026-12' } }),
      POST: (ruta: string, { body }: { body: unknown }) => (ruta === '/v1/derecho' ? derecho(body) : Promise.resolve({ error: { mensaje: 'Sin datos.' } })),
    },
  }
})

const CUMPLE = derechoResultadoEjemplo.value as DerechoResultado
const SERVICIO = { id: 0, desde: '1990-01-01', hasta: '2026-10-31', tipo: 'dependencia', con_aportes: true }
const DATOS = {
  periodo_alta: '', fecha_cese: '', prestacion: 'jubilacion_ordinaria', criterio_actualizacion: 'oficial',
  afiliado: { sexo: 'varon', fecha_nacimiento: '1961-05-20' } as Record<string, unknown>,
}
const HECHA = { at: '2026-12-22T10:00:00-03:00', path: '/derecho' }

function caso(campos: Record<string, unknown> = {}) {
  const store = new CaseStore()
  store.load({ 'derecho.fecha': '2026-10-31', 'carga.datos': DATOS, 'carga.servicios': [SERVICIO], ...campos })
  return store
}

function abrir(store: CaseStore, ruta = '/derecho') {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <CaseStoreContext value={store}>
        <MemoryRouter initialEntries={[ruta]}>
          <CaseThread pathname={ruta} />
          <Routes>
            <Route path="/derecho" element={<DerechoPage />} />
            <Route path="/caso" element={<h1>Pantalla carga del caso</h1>} />
          </Routes>
        </MemoryRouter>
      </CaseStoreContext>
    </QueryClientProvider>,
  )
}
const veredicto = () => document.querySelector('#derecho-veredicto-titulo')
const hilo = () => screen.getByRole('navigation', { name: 'Etapas del caso' })

beforeEach(() => { derecho.mockReset().mockResolvedValue({ data: CUMPLE }) })

describe('La etapa «Derecho»', () => {
  it('es opcional: figura si se hizo o si se está ahí, y va primera', () => {
    const sin = threadStages('/caso', {}).map(({ stage }) => stage)
    expect(sin).toEqual(['carga', 'haber', 'comparacion', 'movilidad', 'liquidacion', 'entrega'])
    expect(threadStages('/derecho', {}).map(({ stage }) => stage)).toEqual(['derecho', ...sin])
    expect(threadStages('/caso', { derecho: HECHA }).map(({ stage }) => stage)).toEqual(['derecho', ...sin])
    // El retiro y la pensión no pasan por la consulta.
    expect(threadStages('/pension', { derecho: HECHA }).map(({ stage }) => stage)).not.toContain('derecho')
    expect(etapasDelCaso({})).toEqual(sin)
    expect(etapasDelCaso({ derecho: HECHA })[0]).toBe('derecho')
  })

  it('la barra del caso está en todas las pantallas que usan sus datos', () => {
    for (const ruta of ['/derecho', '/encuadre', '/moratoria', '/conciliacion']) expect(caseThreadRoutes.has(ruta), ruta).toBe(true)
    expect(caseThreadRoutes.has('/calculadoras')).toBe(false)
  })

  it('se marca al evaluar, sin adelantar ninguna otra', async () => {
    const store = caso()
    abrir(store)
    expect(within(hilo()).getByRole('button', { name: 'Derecho · 1 de 7' })).toBeInTheDocument()
    expect(within(hilo()).getByRole('link', { name: /Carga.*Siguiente/ })).toHaveAttribute('href', '/caso')
    await userEvent.click(screen.getByRole('button', { name: 'Evaluar derecho' }))
    await waitFor(() => expect(veredicto()).not.toBeNull())
    expect(Object.keys(store.getStages())).toEqual(['derecho'])
    expect(store.getStages().derecho?.path).toBe('/derecho')
    expect(within(hilo()).queryByText('Desactualizado')).not.toBeInTheDocument()
  })

  it('si no hubo respuesta, no queda como hecha', async () => {
    derecho.mockResolvedValue({ error: { codigo: 'SOLICITUD_INVALIDA', mensaje: 'Falta un dato.' }, response: { status: 422 } })
    const store = caso()
    store.markStage('derecho', HECHA)
    abrir(store)
    await userEvent.click(screen.getByRole('button', { name: 'Evaluar derecho' }))
    expect(await screen.findByText('Falta un dato.')).toBeVisible()
    expect(store.getStages().derecho).toBeUndefined()
  })

  it('desde una pantalla de apoyo se puede volver a la de su etapa', () => {
    const store = caso()
    store.markStage('haber', { at: HECHA.at, path: '/haber-inicial' })
    abrir(store, '/encuadre')
    const enlace = within(hilo()).getByRole('link', { name: /^Haber inicial/ })
    expect(enlace).toHaveAttribute('href', '/haber-inicial')
    expect(enlace).toHaveAttribute('aria-current', 'step')
  })
})

describe('La consulta que ya no vale', () => {
  const evaluada = {
    fecha_evaluacion: '2026-10-31', prestacion: 'jubilacion_ordinaria',
    afiliado: { sexo: 'varon', fecha_nacimiento: '1961-05-20' },
    servicios: [{ desde: '1990-01-01', hasta: '2026-10-31', tipo: 'dependencia', con_aportes: true }],
  }
  const con = (campos: Record<string, unknown> = {}) =>
    derechoDesactualizado(caso({ 'derecho.solicitud': evaluada, 'derecho.resultado': CUMPLE, ...campos }))

  it('sigue valiendo si no cambió nada que decida el derecho', () => {
    expect(con()).toBeUndefined()
    // De dónde salió un servicio, el alta, la prestación elegida o las remuneraciones no cambian lo evaluado.
    expect(con({ 'carga.servicios': [{ ...SERVICIO, id: 9, procedencia: { version: 1 }, moratoria: false }] })).toBeUndefined()
    expect(con({ 'carga.datos': { ...DATOS, prestacion: 'edad_avanzada', fecha_cese: '2026-10-31', periodo_alta: '2026-11' } })).toBeUndefined()
    expect(con({ 'carga.remuneraciones': [{ id: 0, periodo: '2026-09', monto: '1' }] })).toBeUndefined()
  })

  it.each([
    ['otra fecha de nacimiento', { 'carga.datos': { ...DATOS, afiliado: { sexo: 'varon', fecha_nacimiento: '1962-05-20' } } }, /datos de la persona/],
    ['otro sexo', { 'carga.datos': { ...DATOS, afiliado: { sexo: 'mujer', fecha_nacimiento: '1961-05-20' } } }, /datos de la persona/],
    ['un servicio más', { 'carga.servicios': [SERVICIO, { ...SERVICIO, id: 1, desde: '1985-01-01', hasta: '1989-12-31' }] }, /servicios/],
    ['un servicio sin aportes', { 'carga.servicios': [{ ...SERVICIO, con_aportes: false }] }, /servicios/],
    ['un servicio diferencial', { 'carga.servicios': [{ ...SERVICIO, regimen_diferencial: 'rural' }] }, /servicios/],
    ['ningún servicio', { 'carga.servicios': [] }, /servicios/],
    ['otra fecha de evaluación', { 'derecho.fecha': '2027-01-31' }, /fecha/],
  ])('avisa con %s', (_nombre, campos, motivo) => {
    expect(con(campos)).toMatch(motivo)
  })

  it('cuenta los hijos solo cuando viajan', () => {
    const mujer = { sexo: 'mujer', fecha_nacimiento: '1966-05-20' }
    const conHijos = (hijos: Record<string, number>, servicio: Record<string, unknown> = SERVICIO) => con({
      'derecho.solicitud': { ...evaluada, afiliado: { ...mujer, hijos: { nacidos: 2 } }, servicios: [servicio] },
      'carga.datos': { ...DATOS, afiliado: { ...mujer, hijos } }, 'carga.servicios': [servicio],
    })
    expect(conHijos({ nacidos: 2, adoptados: 0 })).toBeUndefined()
    expect(conHijos({ nacidos: 3 })).toMatch(/datos de la persona/)
    expect(conHijos({ nacidos: 3 }, { ...SERVICIO, regimen_diferencial: 'rural' })).toBeUndefined()
  })

  it('la barra lo dice, en cualquier pantalla del caso', () => {
    const store = caso({ 'derecho.solicitud': evaluada, 'derecho.resultado': CUMPLE, 'carga.servicios': [] })
    store.markStage('derecho', HECHA)
    abrir(store, '/caso')
    expect(within(hilo()).getByRole('link', { name: /^Derecho.*cambiaron los servicios después de evaluarlo/ })).toHaveTextContent('Desactualizado')
  })
})

describe('Volver a la consulta', () => {
  const POR_EDAD = {
    ...CUMPLE, estado_derecho: 'solo_alternativa', cumple_prestacion: false, via_recomendada: 'edad_avanzada',
    alternativas: [{
      prestacion: 'edad_avanzada', nombre: 'Prestación por edad avanzada', disponible: true, requisitos: [], a_confirmar: [], notas: [],
      norma: 'Ley 24.241 art. 34 bis', fuente_url: 'https://www.argentina.gob.ar/',
    }],
  } as unknown as DerechoResultado

  it('después de seguir por la edad avanzada, la evaluación sigue ahí', async () => {
    derecho.mockResolvedValue({ data: POR_EDAD })
    const store = caso()
    const primera = abrir(store)
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Evaluar derecho' }))
    await waitFor(() => expect(veredicto()).not.toBeNull())
    await user.click(screen.getAllByRole('button', { name: /edad avanzada/i })[0])
    expect(await screen.findByRole('heading', { name: 'Pantalla carga del caso' })).toBeVisible()
    expect(store.get<{ prestacion: string }>('carga.datos').prestacion).toBe('edad_avanzada')
    primera.unmount()

    abrir(store)
    expect(veredicto()).not.toBeNull()
    expect(screen.queryByText(/La evaluación anterior no corresponde/)).not.toBeInTheDocument()
    expect(screen.getByLabelText(/Prestación a evaluar/)).toHaveValue('jubilacion_ordinaria')
    expect(derechoDesactualizado(store)).toBeUndefined()

    // Elegir otra prestación acá vuelve a ser la del caso.
    await user.selectOptions(screen.getByLabelText(/Prestación a evaluar/), 'edad_avanzada')
    expect(store.get('derecho.prestacion')).toBeUndefined()
    expect(screen.getByText(/La evaluación anterior no corresponde/)).toBeVisible()
  })

  it('un caso con solo la consulta se abre en ella; si siguió con la carga, en la carga', () => {
    const abre = (fields: Record<string, unknown>, stages = { derecho: HECHA }) => caseEntryPath({ snapshot: { fields, stages } })
    expect(abre({ 'derecho.resultado': CUMPLE })).toBe('/derecho')
    expect(abre({ 'derecho.resultado': CUMPLE, 'carga.paso': 1 })).toBe('/derecho')
    expect(abre({ 'derecho.resultado': CUMPLE, 'carga.paso': 2 })).toBe('/caso')
    expect(abre({ 'derecho.resultado': CUMPLE, 'carga.paso': 3, 'haber.calculo': {} })).toBe('/haber-inicial')
  })
})
