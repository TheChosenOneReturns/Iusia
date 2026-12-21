import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import plainRequest from '../../../contracts/ejemplos/haber-inicial-ley-27675.solicitud.json'
import plainResult from '../../../contracts/ejemplos/haber-inicial-ley-27675.resultado.json'
import childrenRequest from '../../../contracts/ejemplos/haber-inicial-ley-27675-hijos.solicitud.json'
import childrenResult from '../../../contracts/ejemplos/haber-inicial-ley-27675-hijos.resultado.json'
import teacherRequest from '../../../contracts/ejemplos/haber-inicial-ley-27675-docente.solicitud.json'
import teacherResult from '../../../contracts/ejemplos/haber-inicial-ley-27675-docente.resultado.json'
import { apiClient } from '../../src/api/client'
import type { components } from '../../src/api/schema'
import { detailsSchema, payDetailsSchema, prepareCase, servicesSchema, type CaseRequest } from '../../src/features/caso/caseDraft'
import { CaseWizard } from '../../src/features/caso/CaseWizard'
import { HaberInicialPage } from '../../src/features/haber-inicial/HaberInicialPage'
import { initialExample } from '../../src/features/haber-inicial/initialCalculation'
import { CaseStore, CaseStoreContext } from '../../src/lib/caso/caseStore'

type Result = components['schemas']['HaberInicialResultado']

vi.mock('../../src/api/client', async (importOriginal) => {
  const result = await import('../../../contracts/ejemplos/haber-inicial-ley-27675.resultado.json')
  return {
    ...await importOriginal<typeof import('../../src/api/client')>(),
    apiEnv: { mode: 'mock' },
    apiClient: { GET: vi.fn(async () => ({ data: undefined })), POST: vi.fn(async () => ({ data: result.value })) },
  }
})

beforeEach(() => vi.mocked(apiClient.POST).mockClear())

const plain = plainRequest.value as CaseRequest
const children = childrenRequest.value as CaseRequest
const teacher = teacherRequest.value as CaseRequest
const inputDetails = (request: CaseRequest) => ({
  ...request,
  afiliado: {
    ...request.afiliado,
    hijos: request.afiliado.hijos && { nacidos: String(request.afiliado.hijos.nacidos), adoptados: '', con_discapacidad: '', con_auh: '' },
  },
})
const build = (request: CaseRequest) => prepareCase(
  detailsSchema.parse(inputDetails(request)),
  servicesSchema.parse({ servicios: request.servicios }),
  payDetailsSchema.parse({ modo: 'simulacion', promedio_actualizado: request.promedio_actualizado }),
)
const problems = (change: Partial<CaseRequest>) => {
  const parsed = detailsSchema.safeParse({ ...inputDetails(plain), ...change })
  return parsed.success ? [] : parsed.error.issues.map(({ path, message }) => [path.join('.'), message])
}

describe('T-135 · solicitud de la jubilación de la Ley 27.675', () => {
  it('arma exactas las solicitudes de los dos ejemplos y elige cada uno en la demostración', () => {
    expect(build(plain)).toEqual(plain)
    expect(build(children)).toEqual(children)
    expect(initialExample(plain)).toBe('jubilacion_ley_27675')
    expect(initialExample(children)).toBe('jubilacion_ley_27675_con_hijos')
    expect(initialExample(teacher)).toBe('jubilacion_ley_27675_docente')
  })

  it('marca antes de enviar lo que la API rechaza con 422', () => {
    expect(problems({})).toEqual([])
    expect(problems({ fecha_solicitud: undefined, fecha_diagnostico: undefined })).toEqual([
      ['fecha_solicitud', 'Ingresá la fecha de la solicitud.'], ['fecha_diagnostico', 'Ingresá la fecha del diagnóstico.'],
    ])
    expect(problems({ fecha_diagnostico: '2026-11-01' })).toEqual([['fecha_diagnostico', 'El diagnóstico no puede ser posterior a la solicitud.']])
    expect(problems({ fecha_diagnostico: '1974-05-19' })).toEqual([['fecha_diagnostico', 'El diagnóstico no puede ser anterior al nacimiento.']])
    expect(problems({ fecha_solicitud: '1974-05-20' })[0]).toEqual(['fecha_solicitud', 'La solicitud debe ser posterior al nacimiento.'])
    // El diagnóstico el mismo día de la solicitud o del nacimiento es válido: los años los cuenta la API.
    expect(problems({ fecha_diagnostico: plain.fecha_solicitud })).toEqual([])
    expect(problems({ fecha_diagnostico: plain.afiliado.fecha_nacimiento })).toEqual([])
  })
})

function renderWizard(fields: Record<string, unknown>) {
  const store = new CaseStore()
  store.load(fields)
  render(
    <QueryClientProvider client={new QueryClient()}>
      <CaseStoreContext value={store}>
        <MemoryRouter><CaseWizard onCalculated={vi.fn()} /></MemoryRouter>
      </CaseStoreContext>
    </QueryClientProvider>,
  )
  return store
}

const caseData = (request: CaseRequest, prestacion: CaseRequest['prestacion'] = request.prestacion) => {
  const { periodo_alta, fecha_cese, criterio_actualizacion, afiliado } = inputDetails(request)
  return { periodo_alta, fecha_cese, prestacion, criterio_actualizacion, afiliado }
}
const services = (request: CaseRequest) => request.servicios.map((service, id) => ({ ...service, id }))
const benefit = () => screen.getByLabelText(/^Prestación/, { selector: 'select' })
const next = (name = 'Continuar') => fireEvent.click(screen.getByRole('button', { name: new RegExp('^' + name) }))

describe('T-168 · años por hijos con un servicio diferencial', () => {
  it('viajan en la Ley 27.675, que los cuenta, y no en la ordinaria diferencial', () => {
    const rural = { ...children, servicios: children.servicios.map((service) => ({ ...service, regimen_diferencial: 'rural' as const })) }
    expect(build(rural).afiliado.hijos).toEqual(children.afiliado.hijos)
    expect(build({ ...rural, prestacion: 'jubilacion_ordinaria', fecha_diagnostico: undefined }).afiliado.hijos).toBeUndefined()
  })
})

describe('T-135 · carga de la jubilación de la Ley 27.675', () => {
  it('pide las dos fechas solo con esa prestación y deja elegir un régimen especial (T-178)', () => {
    renderWizard({ 'carga.datos': caseData(plain, 'jubilacion_ordinaria') })
    expect(screen.queryByLabelText(/^Fecha del diagnóstico/)).not.toBeInTheDocument()
    expect(screen.getByText('Régimen de jubilación')).toBeInTheDocument()

    fireEvent.change(benefit(), { target: { value: 'jubilacion_ley_27675' } })
    expect(benefit()).toHaveAccessibleDescription(/50 años de edad, 20 de servicios y 10 desde el diagnóstico/)
    expect(screen.getByLabelText(/^Fecha de la solicitud/)).toHaveAccessibleDescription(/no al cese/)
    expect(screen.getByLabelText(/^Fecha del diagnóstico/)).toHaveAccessibleDescription(/no hace falta decir cuál es la enfermedad/)
    expect(benefit()).toHaveAccessibleDescription(/con un régimen especial suma su suplemento/)
    expect(screen.getByText('Régimen de jubilación')).toBeInTheDocument()

    next()
    expect(screen.getByLabelText(/^Fecha de la solicitud/)).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByLabelText(/^Fecha del diagnóstico/)).toHaveAttribute('aria-invalid', 'true')
  })

  it('no nombra ninguna enfermedad en la carga', () => {
    renderWizard({ 'carga.datos': { ...caseData(plain), fecha_diagnostico: plain.fecha_diagnostico }, 'carga.fechaSolicitud': plain.fecha_solicitud })
    expect(document.body).not.toHaveTextContent(/VIH|hepatitis|sida/i)
  })

  it('al cambiar de prestación, el diagnóstico sale del borrador y no viaja', () => {
    const store = renderWizard({
      'carga.datos': { ...caseData(plain), fecha_diagnostico: plain.fecha_diagnostico }, 'carga.fechaSolicitud': plain.fecha_solicitud,
      'carga.solicitud': plain,
    })
    fireEvent.change(benefit(), { target: { value: 'edad_avanzada' } })
    expect(JSON.stringify(store.snapshot())).not.toContain(plain.fecha_diagnostico)
    fireEvent.change(benefit(), { target: { value: 'jubilacion_ley_27675' } })
    expect(screen.getByLabelText(/^Fecha del diagnóstico/)).not.toHaveDisplayValue(/2014/)
  })

  it('acepta un servicio diferencial y dice que cuenta como cualquier otro (T-168)', async () => {
    renderWizard({
      'carga.paso': 1, 'carga.datos': { ...caseData(plain), fecha_diagnostico: plain.fecha_diagnostico },
      'carga.fechaSolicitud': plain.fecha_solicitud,
      'carga.servicios': [{ ...services(plain)[0], regimen_diferencial: 'rural' }],
    })
    expect(screen.getByText(/estos servicios cuentan como cualquier otro con aportes/)).toBeInTheDocument()
    next()
    expect(await screen.findByRole('heading', { name: 'Remuneraciones' })).toBeInTheDocument()
  })

  it('con una mujer pide las tareas de cuidado y manda la solicitud del ejemplo con hijos', async () => {
    renderWizard({
      'carga.datos': { ...caseData(children), fecha_diagnostico: children.fecha_diagnostico },
      'carga.fechaSolicitud': children.fecha_solicitud,
      'carga.servicios': services(children), 'carga.modo': 'simulacion', 'carga.promedio': children.promedio_actualizado,
    })
    expect(screen.getByLabelText(/^Hijos nacidos con vida/)).toHaveValue('2')
    next()
    next()
    next('Revisar solicitud')
    const review = (label: string) => screen.getByText(label, { exact: true }).nextElementSibling
    expect(review('Prestación')).toHaveTextContent('Jubilación especial (Ley 27.675)')
    expect(review('Fecha de la solicitud')).toHaveTextContent('31/10/2026')
    expect(review('Fecha del diagnóstico')).toHaveTextContent('15/03/2011')
    expect(screen.getByText(/muestra el ejemplo de una mujer con 18 años de servicios y dos hijos/)).toBeInTheDocument()
    next('Calcular haber inicial')
    await waitFor(() => expect(apiClient.POST).toHaveBeenCalledTimes(1))
    expect(apiClient.POST).toHaveBeenCalledWith('/v1/haber-inicial', {
      body: children, headers: { Prefer: 'example=jubilacion_ley_27675_con_hijos' },
    })
  })
})

describe('T-135 · resultado de la jubilación de la Ley 27.675', () => {
  it('muestra los tres requisitos, los avisos y el haber, sin la fecha del diagnóstico', () => {
    render(<MemoryRouter><HaberInicialPage calculation={{ result: plainResult.value as Result, request: plain }} /></MemoryRouter>)
    const requirements = screen.getByRole('region', { name: 'Requisitos' })
    expect(requirements).toHaveTextContent('52 años al 31/10/2026; se exigen 50 al pedirla (Ley 27.675 art. 25 inc. a).')
    expect(requirements).toHaveTextContent('22 años; se exigen 20 (inc. b).')
    expect(requirements).toHaveTextContent('12 años al 31/10/2026; se exigen 10 al pedirla (inc. c).')
    expect(requirements).not.toHaveTextContent('No cumple')
    expect(screen.getByText(/incompatible con el trabajo en relación de dependencia/)).toBeInTheDocument()
    expect(screen.getAllByText(/599\.182,22/).length).toBeGreaterThan(0)
    expect(document.body).not.toHaveTextContent('15/03/2014')
  })

  it('con años por hijos, avisa que ninguna norma lo confirma y muestra el criterio pendiente', () => {
    render(<MemoryRouter><HaberInicialPage calculation={{ result: childrenResult.value as Result, request: children }} /></MemoryRouter>)
    expect(screen.getByRole('region', { name: 'Requisitos' })).toHaveTextContent('18 años + 2 por hijos; se exigen 20')
    expect(screen.getByText(/confirmalo antes de iniciar el trámite/)).toBeInTheDocument()
    expect(screen.getAllByText('Años por hijos en la jubilación de la Ley 27.675').length).toBeGreaterThan(0)
  })

  it('con un régimen especial suma su suplemento sin la edad del régimen y muestra el criterio pendiente (T-178)', () => {
    render(<MemoryRouter><HaberInicialPage calculation={{ result: teacherResult.value as Result, request: teacher }} /></MemoryRouter>)
    const requirements = screen.getByRole('region', { name: 'Requisitos' })
    expect(requirements).toHaveTextContent('Antigüedad del diagnóstico')
    expect(requirements).toHaveTextContent('Servicios docentes')
    expect(requirements).not.toHaveTextContent('No cumple')
    expect(screen.getAllByText(/1\.312\.000,00/).length).toBeGreaterThan(0)
    expect(screen.getByText(/Iusia exige los del régimen salvo la edad/)).toBeInTheDocument()
    expect(screen.getAllByText('La Ley 27.675 con el suplemento de un régimen especial').length).toBeGreaterThan(0)
  })
})
