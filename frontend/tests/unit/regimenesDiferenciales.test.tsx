import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import catalog from '../../../contracts/ejemplos/regimenes-diferenciales.json'
import constructionRequest from '../../../contracts/ejemplos/haber-inicial-construccion.solicitud.json'
import constructionResult from '../../../contracts/ejemplos/haber-inicial-construccion.resultado.json'
import hazardousRequest from '../../../contracts/ejemplos/haber-inicial-tareas-penosas.solicitud.json'
import hazardousResult from '../../../contracts/ejemplos/haber-inicial-tareas-penosas.resultado.json'
import ruralResult from '../../../contracts/ejemplos/haber-inicial-rural.resultado.json'
import { apiClient } from '../../src/api/client'
import type { components } from '../../src/api/schema'
import { detailsSchema, payDetailsSchema, prepareCase, servicesSchema, type CaseRequest } from '../../src/features/caso/caseDraft'
import { CaseWizard } from '../../src/features/caso/CaseWizard'
import { initialReport } from '../../src/features/exportacion/reportData'
import { HaberInicialPage } from '../../src/features/haber-inicial/HaberInicialPage'
import { initialExample } from '../../src/features/haber-inicial/initialCalculation'
import { CaseStore, CaseStoreContext } from '../../src/lib/caso/caseStore'

type Result = components['schemas']['HaberInicialResultado']

vi.mock('../../src/api/client', async (importOriginal) => {
  const catalogExample = await import('../../../contracts/ejemplos/regimenes-diferenciales.json')
  const result = await import('../../../contracts/ejemplos/haber-inicial-tareas-penosas.resultado.json')
  return {
    ...await importOriginal<typeof import('../../src/api/client')>(),
    apiEnv: { mode: 'mock' },
    apiClient: {
      GET: vi.fn(async () => ({ data: catalogExample.value })),
      POST: vi.fn(async () => ({ data: result.value })),
    },
  }
})

const construction = constructionResult.value as Result
const hazardous = hazardousResult.value as Result
const hazardousCase = hazardousRequest.value as CaseRequest

beforeEach(() => {
  vi.mocked(apiClient.GET).mockClear()
  vi.mocked(apiClient.POST).mockClear()
})

/** Arranca la carga en el paso Servicios, con los datos del caso y los servicios ya cargados en el caso. */
function renderServices(request: CaseRequest, fields: Record<string, unknown> = {}) {
  const store = new CaseStore()
  store.load({
    'carga.paso': 1,
    'carga.datos': {
      periodo_alta: request.periodo_alta, fecha_cese: request.fecha_cese, prestacion: request.prestacion,
      criterio_actualizacion: request.criterio_actualizacion, afiliado: request.afiliado,
    },
    'carga.servicios': request.servicios.map((service, id) => ({ ...service, id })),
    ...fields,
  })
  const onCalculated = vi.fn()
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <CaseStoreContext value={store}>
        <MemoryRouter><CaseWizard onCalculated={onCalculated} /></MemoryRouter>
      </CaseStoreContext>
    </QueryClientProvider>,
  )
  return { store, onCalculated }
}

const activity = () => screen.getByLabelText(/^Actividad del régimen/)
const next = (name = 'Continuar') => fireEvent.click(screen.getByRole('button', { name: new RegExp('^' + name) }))

/** Pasa de Servicios a la revisión con el promedio del ejemplo. */
async function reviewWithAverage() {
  next()
  fireEvent.click(await screen.findByLabelText('Simular con promedio ya actualizado'))
  fireEvent.change(screen.getByLabelText(/^Promedio actualizado/), { target: { value: '1000000' } })
  next('Revisar solicitud')
  return screen.findByRole('button', { name: /^Calcular haber inicial/ })
}

describe('T-55 · actividad del régimen diferencial en la carga', () => {
  it('ofrece las actividades del catálogo con sus reglas, normas y fuentes, y manda el ejemplo de minas subterráneas', async () => {
    renderServices(hazardousCase)
    // Las 8 actividades de tareas penosas del catálogo, más la carga manual.
    await waitFor(() => expect(within(activity()).getAllByRole('option')).toHaveLength(10))
    expect(apiClient.GET).toHaveBeenCalledWith('/v1/regimenes-diferenciales', expect.anything())
    expect(within(activity()).queryByRole('option', { name: /capacidad/ })).not.toBeInTheDocument()

    next()
    expect(activity()).toHaveAccessibleDescription(/Elegí la actividad del catálogo o «Otra actividad»/)

    fireEvent.change(activity(), { target: { value: 'decreto_4257_art2_b' } })
    const rules = screen.getByRole('region', { name: 'Reglas de la actividad: Minas subterráneas' })
    expect(within(rules).getByText('50 años')).toBeInTheDocument()
    expect(within(rules).getByText('25 años')).toBeInTheDocument()
    expect(within(rules).getByText('Prorrateo con los servicios comunes')).toBeInTheDocument()
    const detail = catalog.value.actividades.find(({ codigo }) => codigo === 'decreto_4257_art2_b')!
    const items = within(rules).getAllByRole('listitem')
    expect(items).toHaveLength(detail.reglas.length)
    items.forEach((item, index) => {
      const { regla, norma, fuente_url } = detail.reglas[index]
      expect(item).toHaveTextContent(regla)
      expect(item).toHaveTextContent(norma)
      expect(within(item).getByRole('link', { name: /Texto oficial/ })).toHaveAttribute('href', fuente_url)
    })
    expect(screen.queryByLabelText(/^Edad exigida por el régimen/)).not.toBeInTheDocument()
    // Sin ventana, no se pide la fecha de la solicitud.
    expect(screen.queryByLabelText(/^Fecha de la solicitud/)).not.toBeInTheDocument()

    await reviewWithAverage()
    expect(screen.getByText('Actividad del régimen').nextElementSibling).toHaveTextContent('Minas subterráneas (Decreto 4257/68 art. 2 inc. b)')
    expect(screen.getByText(/muestra el ejemplo de minas subterráneas, que cumple por el régimen general/)).toBeInTheDocument()
    next('Calcular haber inicial')
    await waitFor(() => expect(apiClient.POST).toHaveBeenCalledTimes(1))
    expect(apiClient.POST).toHaveBeenCalledWith('/v1/haber-inicial', {
      body: hazardousCase, headers: { Prefer: 'example=tareas_penosas_regimen_general' },
    })
  })

  it('marca un servicio del régimen de otra modalidad antes de llamar a la API', async () => {
    renderServices(hazardousCase)
    await waitFor(() => expect(within(activity()).getAllByRole('option')).toHaveLength(10))
    fireEvent.change(activity(), { target: { value: 'decreto_4257_art2_b' } })
    const service = screen.getByRole('group', { name: 'Servicio 2' })
    fireEvent.change(within(service).getByLabelText(/^Tipo de servicio/), { target: { value: 'autonomo' } })
    next()
    expect(within(service).getByLabelText('Régimen del servicio'))
      .toHaveAccessibleDescription('La actividad exige servicios en relación de dependencia.')
    expect(screen.getByRole('group', { name: /^Revisá estos campos/ })).toBeInTheDocument()
    // Cambiar el tipo borra la marca.
    fireEvent.change(within(service).getByLabelText(/^Tipo de servicio/), { target: { value: 'dependencia' } })
    expect(within(service).getByLabelText('Régimen del servicio')).not.toHaveAttribute('aria-invalid', 'true')
  })

  it('con «Otra actividad» manda solo los requisitos declarados', async () => {
    const manual = { ...hazardousCase, actividad_diferencial: undefined }
    renderServices(manual)
    await waitFor(() => expect(within(activity()).getAllByRole('option')).toHaveLength(10))
    fireEvent.change(activity(), { target: { value: 'otra' } })
    expect(screen.queryByRole('region', { name: /^Reglas de la actividad/ })).not.toBeInTheDocument()
    fireEvent.change(screen.getByLabelText(/^Edad exigida por el régimen/), { target: { value: '52' } })
    fireEvent.change(screen.getByLabelText(/^Años de servicios exigidos/), { target: { value: '25' } })
    await reviewWithAverage()
    expect(screen.getByText('Requisitos declarados del régimen').nextElementSibling).toHaveTextContent('Edad de 52 años · 25 años con aportes')
    expect(screen.queryByText('Actividad del régimen')).not.toBeInTheDocument()
    next('Calcular haber inicial')
    await waitFor(() => expect(apiClient.POST).toHaveBeenCalledTimes(1))
    const { body } = vi.mocked(apiClient.POST).mock.calls[0][1] as { body: CaseRequest }
    expect(body).not.toHaveProperty('actividad_diferencial')
    expect(body.requisitos_diferenciales).toEqual({ edad: 52, anios_servicios: 25 })
  })

  it('un borrador anterior con requisitos declarados sigue en la carga manual', async () => {
    renderServices(hazardousCase, { 'carga.requisitos': { tareas_penosas: { edad: '50', anios_servicios: '25' } } })
    await waitFor(() => expect(within(activity()).getAllByRole('option')).toHaveLength(10))
    expect(activity()).toHaveValue('otra')
    expect(screen.getByLabelText(/^Edad exigida por el régimen/)).toHaveValue('50')
  })

  it('sin el catálogo deja cargar los requisitos de la norma y ofrece volver a consultarlo', async () => {
    vi.mocked(apiClient.GET).mockRejectedValueOnce(new TypeError('Failed to fetch'))
    renderServices(hazardousCase)
    expect(await screen.findByText(/No pudimos leer el catálogo de actividades/)).toBeInTheDocument()
    expect(within(activity()).getAllByRole('option').map(({ textContent }) => textContent))
      .toEqual(['Elegí la actividad', 'Otra actividad: cargar la edad y los años de su norma'])
    fireEvent.click(screen.getByRole('button', { name: 'Volver a consultar el catálogo' }))
    await waitFor(() => expect(within(activity()).getAllByRole('option')).toHaveLength(10))
  })

  it('construcción muestra sus reglas sin elegir actividad y manda la fecha de la solicitud solo si se completó', async () => {
    renderServices(constructionRequest.value as CaseRequest)
    expect(await screen.findByRole('region', { name: /^Reglas de la actividad: Trabajador de la industria de la construcción/ })).toBeInTheDocument()
    expect(screen.queryByLabelText(/^Actividad del régimen/)).not.toBeInTheDocument()
    const requestDate = screen.getByLabelText(/^Fecha de la solicitud/)
    fireEvent.change(requestDate, { target: { value: '1960-01-01' } })
    next()
    expect(requestDate).toHaveAccessibleDescription(/La solicitud debe ser posterior al nacimiento/)
    fireEvent.change(requestDate, { target: { value: '' } })
    await reviewWithAverage()
    expect(screen.getByText(/muestra el ejemplo que no llega a los 144 meses/)).toBeInTheDocument()
    next('Calcular haber inicial')
    await waitFor(() => expect(apiClient.POST).toHaveBeenCalledTimes(1))
    expect(apiClient.POST).toHaveBeenCalledWith('/v1/haber-inicial', {
      body: constructionRequest.value, headers: { Prefer: 'example=construccion_prorrateo_subsidiario' },
    })
  })
})

describe('T-55 · solicitud', () => {
  const details = detailsSchema.parse(hazardousCase)
  const pay = payDetailsSchema.parse({ modo: 'simulacion', promedio_actualizado: '1000000' })

  it('arma la solicitud exacta del ejemplo con la actividad del catálogo', () => {
    const services = servicesSchema.parse({ servicios: hazardousCase.servicios, actividad_diferencial: 'decreto_4257_art2_b' })
    expect(prepareCase(details, services, pay)).toEqual(hazardousCase)
  })

  it('no manda la actividad y los requisitos a la vez, ni la actividad sin servicios diferenciales', () => {
    const both = { servicios: hazardousCase.servicios, actividad_diferencial: 'decreto_4257_art2_b', requisitos_diferenciales: { edad: '50', anios_servicios: '25' } }
    expect(servicesSchema.safeParse(both).success).toBe(false)
    expect(servicesSchema.safeParse({ servicios: [hazardousCase.servicios[0]], actividad_diferencial: 'ley_20888' }).success).toBe(false)
    expect(servicesSchema.safeParse({ servicios: hazardousCase.servicios }).success).toBe(false)
  })

  it('un período por moratoria no se marca como diferencial', () => {
    const issue = servicesSchema.safeParse({
      servicios: [{ ...hazardousCase.servicios[1], moratoria: true }], actividad_diferencial: 'decreto_4257_art2_b',
    }).error?.issues[0]
    expect(issue?.path).toEqual(['servicios', 0, 'regimen_diferencial'])
    expect(issue?.message).toBe('Un período por moratoria no acredita tareas del régimen diferencial.')
  })

  it('pide a Prism el ejemplo de cada régimen diferencial', () => {
    const withRegime = (regimen_diferencial?: 'construccion' | 'rural' | 'ceguera') => ({
      ...hazardousCase, servicios: [{ ...hazardousCase.servicios[1], regimen_diferencial }],
    })
    expect(initialExample(withRegime('construccion'))).toBe('construccion_prorrateo_subsidiario')
    expect(initialExample(withRegime('rural'))).toBe('regimen_diferencial_rural')
    expect(initialExample(withRegime('ceguera'))).toBe('tareas_penosas_regimen_general')
    expect(initialExample(hazardousCase)).toBe('tareas_penosas_regimen_general')
    expect(initialExample(withRegime(undefined))).toBeUndefined()
  })
})

describe('T-55 · resultado', () => {
  const renderResult = (result: Result) => render(<MemoryRouter><HaberInicialPage calculation={{ result }} /></MemoryRouter>)
  const kpi = (region: HTMLElement, label: string) => within(region).getByText(label).nextElementSibling

  it('construcción: prorrateo subsidiario y los meses en la ventana', () => {
    renderResult(construction)
    const region = screen.getByRole('region', { name: 'Régimen diferencial · Construcción' })
    expect(kpi(region, 'Método')).toHaveTextContent(/^Prorrateo subsidiario$/)
    expect(kpi(region, 'Requisitos aplicados')).toHaveTextContent(/^Del régimen diferencial$/)
    expect(kpi(region, 'Meses en el régimen dentro de la ventana')).toHaveTextContent(/^108 de 180$/)
    expect(kpi(region, 'Fin de la ventana')).toHaveTextContent(/^31\/10\/2026$/)
    expect(kpi(region, 'Años equivalentes')).toHaveTextContent(/^32,40$/)
    expect(within(region).queryByText('Actividad')).not.toBeInTheDocument()
    expect(within(region).queryByText(/art\. 19/)).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Requisitos del régimen diferencial' })).toBeInTheDocument()

    const rows = initialReport({ result: construction }, true).sheets[0].rows
    expect(rows).toContainEqual(['Método', 'Prorrateo subsidiario'])
    expect(rows).toContainEqual(['Meses en el régimen dentro de la ventana', '108 de 180'])
    expect(rows).toContainEqual(['Fin de la ventana', '31/10/2026'])
    expect(rows).toContainEqual(['Edad exigida (años)', expect.objectContaining({ decimal: '60.20' })])
  })

  it('tareas penosas: la actividad y los requisitos del art. 19, distintos de aplicar el régimen diferencial', () => {
    renderResult(hazardous)
    const region = screen.getByRole('region', { name: 'Régimen diferencial · Tareas penosas o insalubres' })
    expect(kpi(region, 'Actividad')).toHaveTextContent('Minas subterráneas (Decreto 4257/68 art. 2 inc. b)')
    expect(kpi(region, 'Método')).toHaveTextContent(/^Prorrateo$/)
    expect(kpi(region, 'Requisitos aplicados')).toHaveTextContent('Del régimen general (Ley 24.241 art. 19)')
    expect(region).toHaveTextContent(/No se cumplían los requisitos del régimen diferencial\. Se evaluaron los del régimen general/)
    expect(within(region).queryByText('Fin de la ventana')).not.toBeInTheDocument()
    const requirements = screen.getByRole('region', { name: 'Requisitos del régimen general (art. 19)' })
    expect(requirements).toHaveTextContent('27 años + 3 por exceso de edad; se exigen 30.')

    const rows = initialReport({ result: hazardous }, true).sheets[0].rows
    expect(rows).toContainEqual(['Actividad', 'Minas subterráneas (Decreto 4257/68 art. 2 inc. b)'])
    expect(rows).toContainEqual(['Requisitos aplicados', 'Del régimen general (Ley 24.241 art. 19)'])
  })

  it('rural: los años que compensa el exceso de edad', () => {
    const rural = ruralResult.value as Result
    renderResult({ ...rural, regimen_diferencial: { ...rural.regimen_diferencial!, anios_compensados: 1 } })
    const region = screen.getByRole('region', { name: 'Régimen diferencial · Rural' })
    expect(kpi(region, 'Años compensados por exceso de edad')).toHaveTextContent(/^1$/)
  })
})
