import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import deductionRequest from '../../../contracts/ejemplos/haber-inicial-docente-deduccion.solicitud.json'
import deductionResult from '../../../contracts/ejemplos/haber-inicial-docente-deduccion.resultado.json'
import titleRequest from '../../../contracts/ejemplos/haber-inicial-docente-titulo.solicitud.json'
import titleResult from '../../../contracts/ejemplos/haber-inicial-docente-titulo.resultado.json'
import magistrateRequest from '../../../contracts/ejemplos/haber-inicial-magistrado.solicitud.json'
import magistrateResult from '../../../contracts/ejemplos/haber-inicial-magistrado.resultado.json'
import simultaneityRequest from '../../../contracts/ejemplos/haber-inicial-universitaria-simultanea.solicitud.json'
import simultaneityResult from '../../../contracts/ejemplos/haber-inicial-universitaria-simultanea.resultado.json'
import teacherRequest from '../../../contracts/ejemplos/haber-inicial-docente.solicitud.json'
import differentialRequest from '../../../contracts/ejemplos/haber-inicial-docente-diferencial.solicitud.json'
import bonusRequest from '../../../contracts/ejemplos/haber-inicial-docente-bonificacion.solicitud.json'
import bonusResult from '../../../contracts/ejemplos/haber-inicial-docente-bonificacion.resultado.json'
import prorationRequest from '../../../contracts/ejemplos/haber-inicial-docente-prorrateo.solicitud.json'
import prorationResult from '../../../contracts/ejemplos/haber-inicial-docente-prorrateo.resultado.json'
import { apiClient } from '../../src/api/client'
import type { components } from '../../src/api/schema'
import { detailsSchema, payDetailsSchema, prepareCase, servicesSchema, type CaseRequest } from '../../src/features/caso/caseDraft'
import { CaseWizard } from '../../src/features/caso/CaseWizard'
import { initialRegimeDraft, normalizeRegimeDraft, parseRegime, type RegimeDraft } from '../../src/features/caso/specialRegime'
import { initialReport } from '../../src/features/exportacion/reportData'
import { HaberInicialPage } from '../../src/features/haber-inicial/HaberInicialPage'
import { initialExample } from '../../src/features/haber-inicial/initialCalculation'
import { CaseStore, CaseStoreContext } from '../../src/lib/caso/caseStore'

type Result = components['schemas']['HaberInicialResultado']
type Special = components['schemas']['RegimenEspecialSolicitud']

vi.mock('../../src/api/client', async (importOriginal) => {
  const result = await import('../../../contracts/ejemplos/haber-inicial-docente-titulo.resultado.json')
  return {
    ...await importOriginal<typeof import('../../src/api/client')>(),
    apiEnv: { mode: 'mock' },
    apiClient: { GET: vi.fn(), POST: vi.fn(async () => ({ data: result.value })) },
  }
})

beforeEach(() => vi.mocked(apiClient.POST).mockClear())

const requests = {
  deduction: deductionRequest.value as CaseRequest,
  title: titleRequest.value as CaseRequest,
  magistrate: magistrateRequest.value as CaseRequest,
  simultaneity: simultaneityRequest.value as CaseRequest,
  proration: prorationRequest.value as CaseRequest,
  bonus: bonusRequest.value as CaseRequest,
}
const special = (request: CaseRequest) => request.regimen_especial as Required<Special>
const cargoRows = (request: CaseRequest) => special(request).cargos.map((cargo, id) => ({ id, ...cargo }))

/** Borradores que el wizard arma para los ejemplos, con datos de otras modalidades que no tienen que viajar. */
const drafts = {
  deduction: {
    ...initialRegimeDraft, regimen: 'docente', base: 'cargos', cargos: cargoRows(requests.deduction),
    anios_servicios_regimen: '32', anios_frente_a_alumnos: '20', remuneracion_cargo: '1600000',
  },
  title: {
    ...initialRegimeDraft, regimen: 'docente', base: 'cargos', cargos: cargoRows(requests.title),
    anios_servicios_regimen: '32', anios_frente_a_alumnos: '20',
    titulo: true, titulo_ejecucion: { ...special(requests.title).titulo_ejecucion, alcance: 'sin_deduccion' },
  },
  magistrate: {
    ...initialRegimeDraft, regimen: 'magistrado', base: 'cargos', cargos: cargoRows(requests.magistrate),
    anios_servicios_regimen: '12', anios_continuos_regimen: '12', ultimo_cese_en_regimen: 'si', promedio_remuneraciones: '3000000',
  },
  simultaneity: {
    ...initialRegimeDraft, regimen: 'docente_universitario', base: 'simultaneidad',
    anios_servicios_regimen: '27', anios_frente_a_alumnos: '27', ultimo_cese_en_regimen: 'si',
    simultaneidad: {
      cargo: 'Profesora adjunta, dedicación simple', desde: '2006-03-01', hasta: '2026-10-31', remuneracion: '700000',
      horas_semanales: '10', periodos: [{ id: 0, desde: '1999-03-01', hasta: '2026-10-31' }],
    },
  },
  proration: {
    ...initialRegimeDraft, regimen: 'docente', remuneracion_cargo: '1600000',
    anios_servicios_regimen: '15', anios_frente_a_alumnos: '12',
  },
  bonus: {
    ...initialRegimeDraft, regimen: 'docente', remuneracion_cargo: '1600000',
    anios_servicios_regimen: '23', anios_frente_a_alumnos: '23', anios_escuelas_desfavorables: '6',
  },
} satisfies Record<keyof typeof requests, RegimeDraft>

function buildCase(request: CaseRequest, draft: RegimeDraft) {
  const regime = parseRegime(draft, request.fecha_cese)
  if (!regime.success) throw new Error(JSON.stringify(regime.issues))
  return prepareCase(
    detailsSchema.parse(request), servicesSchema.parse(request), payDetailsSchema.parse({ ...request, modo: 'simulacion' }), regime.data,
  )
}

const paths = (draft: RegimeDraft, cessation = '2026-10-31') => {
  const parsed = parseRegime(draft, cessation)
  return parsed.success ? [] : parsed.issues.map(({ path, message }) => [path.join('.'), message])
}

describe('T-56 · solicitud del régimen especial', () => {
  it('arma exactas las solicitudes de los ejemplos con cargos, título y magistratura', () => {
    expect(buildCase(requests.deduction, drafts.deduction)).toEqual(requests.deduction)
    expect(buildCase(requests.title, drafts.title)).toEqual(requests.title)
    expect(buildCase(requests.magistrate, drafts.magistrate)).toEqual(requests.magistrate)
  })

  it('con simultaneidad no manda el último cese, que la API no evalúa', () => {
    const expected = Object.fromEntries(Object.entries(special(requests.simultaneity)).filter(([key]) => key !== 'ultimo_cese_en_regimen'))
    expect(buildCase(requests.simultaneity, drafts.simultaneity)).toEqual({ ...requests.simultaneity, regimen_especial: expected })
  })

  it('al cambiar de modalidad no arrastra los campos de la anterior', () => {
    expect(parseRegime({ ...drafts.deduction, base: 'manual' }, '2026-10-31')).toEqual({
      success: true, data: { regimen: 'docente', remuneracion_cargo: '1600000.00', anios_servicios_regimen: 32, anios_frente_a_alumnos: 20 },
    })
    // Magistratura con el promedio: la remuneración del cargo viaja solo como límite, y los cargos no.
    expect(parseRegime({ ...drafts.magistrate, base: 'manual', remuneracion_cargo: '11000000' }, '2026-10-31')).toEqual({
      success: true,
      data: {
        regimen: 'magistrado', promedio_remuneraciones: '3000000.00', remuneracion_cargo: '11000000.00',
        anios_servicios_regimen: 12, anios_continuos_regimen: 12, ultimo_cese_en_regimen: true,
      },
    })
    // Sin la casilla, el título de ejecución no viaja aunque esté cargado.
    expect(parseRegime({ ...drafts.title, titulo: false }, '2026-10-31')).toMatchObject({ success: true })
    expect(buildCase(requests.title, { ...drafts.title, titulo: false })).toEqual(requests.deduction)
  })

  it('marca las remuneraciones en cero antes de llamar a la API', () => {
    const teacher = { ...initialRegimeDraft, regimen: 'docente' as const, anios_servicios_regimen: '27', anios_frente_a_alumnos: '18' }
    expect(paths({ ...teacher, remuneracion_cargo: '0' })).toEqual([['remuneracion_cargo', 'Ingresá un importe mayor que cero.']])
    expect(paths({ ...drafts.magistrate, base: 'manual', remuneracion_cargo: '0,00' }))
      .toEqual([['remuneracion_cargo', 'Ingresá un importe mayor que cero.']])
    expect(paths({ ...drafts.magistrate, cargos: [{ ...drafts.magistrate.cargos[0], remuneracion: '0' }, drafts.magistrate.cargos[1]] }))
      .toEqual([['cargos.0.remuneracion', 'Ingresá un importe mayor que cero.']])
    expect(paths({ ...drafts.simultaneity, simultaneidad: { ...drafts.simultaneity.simultaneidad, remuneracion: '-5' } }))
      .toEqual([['simultaneidad.remuneracion', 'Ingresá un importe mayor que cero.']])
  })

  it('controla los cargos contra el cese y entre sí, como la API', () => {
    const [judge, chamber] = drafts.magistrate.cargos
    expect(paths({ ...drafts.magistrate, cargos: [judge, { ...chamber, hasta: '2026-11-30' }] }))
      .toEqual([['cargos.1.hasta', 'El cargo no puede terminar después del cese.']])
    expect(paths({ ...drafts.magistrate, cargos: [judge, { ...chamber, desde: '2026-11-01', hasta: '2026-10-31' }] }))
      .toEqual([['cargos.1.hasta', 'El cargo tiene que terminar después de empezar.']])
    expect(paths({ ...drafts.magistrate, cargos: [judge, { ...chamber, cargo: judge.cargo, desde: '2020-10-15' }] }))
      .toEqual([['cargos.1.desde', 'Otra fila del mismo cargo comparte meses con esta.']])
    expect(paths({ ...drafts.magistrate, cargos: [judge, { ...chamber, hasta: '2026-09-30' }] }))
      .toEqual([['cargos.1.hasta', 'Ningún cargo llega al mes del cese: al menos uno tiene que terminar ese mes.']])
    expect(paths({ ...drafts.simultaneity, simultaneidad: {
      ...drafts.simultaneity.simultaneidad, periodos: [{ id: 0, desde: '1999-03-01', hasta: '2026-11-15' }],
    } })).toEqual([['simultaneidad.periodos.0.hasta', 'El período no puede terminar después del cese.']])
  })

  it('valida los datos de cada régimen y del título', () => {
    expect(paths({ ...drafts.magistrate, anios_continuos_regimen: '13' }))
      .toEqual([['anios_continuos_regimen', 'Los años continuos no pueden superar los del régimen.']])
    expect(paths({ ...drafts.title, titulo_ejecucion: { ...drafts.title.titulo_ejecucion, fecha_firmeza: '2026-05-14' } }))
      .toEqual([['titulo_ejecucion.fecha_firmeza', 'La sentencia no puede quedar firme antes de dictarse.']])
    expect(paths({ ...drafts.title, titulo_ejecucion: { ...drafts.title.titulo_ejecucion, alcance: '', tribunal: ' ' } })).toEqual([
      ['titulo_ejecucion.tribunal', 'Ingresá el tribunal que dictó la sentencia.'],
      ['titulo_ejecucion.alcance', 'Elegí qué excluye la sentencia.'],
    ])
    // Magistratura no tiene deducción: la sentencia solo excluye el haber máximo.
    expect(paths({ ...drafts.magistrate, titulo: true, titulo_ejecucion: { ...drafts.title.titulo_ejecucion, alcance: 'ambos' } }))
      .toEqual([['titulo_ejecucion.alcance', 'Elegí qué excluye la sentencia.']])
    expect(parseRegime({ ...drafts.title, titulo_ejecucion: { ...drafts.title.titulo_ejecucion, alcance: 'ambos' } }, '2026-10-31'))
      .toMatchObject({ success: true, data: { titulo_ejecucion: { alcance: ['sin_deduccion', 'sin_tope_maximo'] } } })
    // El docente universitario sin simultaneidad exige el último cese; el investigador lo deja opcional.
    expect(paths({ ...drafts.simultaneity, base: 'manual', remuneracion_cargo: '700000', ultimo_cese_en_regimen: '' }))
      .toEqual([['ultimo_cese_en_regimen', 'Indicá dónde ocurrió el último cese.']])
    expect(parseRegime({
      ...initialRegimeDraft, regimen: 'investigador', remuneracion_cargo: '900000', ultimos_cinco_anios_en_el_pais: 'no',
    })).toEqual({ success: true, data: { regimen: 'investigador', remuneracion_cargo: '900000.00', ultimos_cinco_anios_en_el_pais: false } })
  })

  it('pide a Prism el ejemplo de cada modalidad', () => {
    expect(initialExample(teacherRequest.value as CaseRequest)).toBe('regimen_docente')
    expect(initialExample(requests.deduction)).toBe('docente_con_deduccion')
    expect(initialExample(requests.title)).toBe('docente_con_titulo')
    expect(initialExample(requests.magistrate)).toBe('magistrado_por_cargos')
    expect(initialExample(requests.simultaneity)).toBe('universitaria_simultanea')
    expect(initialExample(requests.proration)).toBe('docente_con_prorrateo')
    expect(initialExample(requests.bonus)).toBe('docente_con_bonificacion')
    expect(initialExample(differentialRequest.value as CaseRequest)).toBe('docente_con_diferenciales')
  })
})

describe('T-132 · prorrateo docente y bonificación de 4 por 3', () => {
  it('arma exactas las solicitudes de los dos ejemplos', () => {
    expect(buildCase(requests.proration, drafts.proration)).toEqual(requests.proration)
    expect(buildCase(requests.bonus, drafts.bonus)).toEqual(requests.bonus)
  })

  it('los años en escuelas muy desfavorables no superan los del régimen y viajan solo en el docente', () => {
    expect(paths({ ...drafts.bonus, anios_escuelas_desfavorables: '24' }))
      .toEqual([['anios_escuelas_desfavorables', 'Los años en esas escuelas no pueden superar los del régimen.']])
    expect(paths({ ...drafts.bonus, anios_escuelas_desfavorables: '2,5' }))
      .toEqual([['anios_escuelas_desfavorables', 'Ingresá años completos, mayores o iguales a cero.']])
    const university = parseRegime({ ...drafts.bonus, regimen: 'docente_universitario', ultimo_cese_en_regimen: 'si' }, '2026-10-31')
    expect(university).toMatchObject({ success: true })
    expect(university.success && university.data).not.toHaveProperty('anios_escuelas_desfavorables')
  })

  it('un borrador anterior, sin el campo, se abre y se envía igual que antes', () => {
    const old = Object.fromEntries(Object.entries(drafts.proration).filter(([key]) => key !== 'anios_escuelas_desfavorables'))
    expect(buildCase(requests.proration, normalizeRegimeDraft(old))).toEqual(requests.proration)
  })
})

function renderWizard(fields: Record<string, unknown>) {
  const store = new CaseStore()
  store.load(fields)
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <CaseStoreContext value={store}>
        <MemoryRouter><CaseWizard onCalculated={vi.fn()} /></MemoryRouter>
      </CaseStoreContext>
    </QueryClientProvider>,
  )
  return store
}

const caseData = (request: CaseRequest) => ({
  periodo_alta: request.periodo_alta, fecha_cese: request.fecha_cese, prestacion: request.prestacion,
  criterio_actualizacion: request.criterio_actualizacion, afiliado: request.afiliado,
})
const next = (name = 'Continuar') => fireEvent.click(screen.getByRole('button', { name: new RegExp('^' + name) }))

describe('T-168 · servicios diferenciales con un régimen especial', () => {
  const request = differentialRequest.value as CaseRequest
  const draft = { ...initialRegimeDraft, regimen: 'docente' as const, remuneracion_cargo: '1600000', anios_servicios_regimen: '12', anios_frente_a_alumnos: '10' }

  it('arma exacta la solicitud del ejemplo', () => {
    expect(buildCase(request, draft)).toEqual(request)
  })

  it.each([
    ['docente', /se prorratean con ellos, con la edad y los años de su régimen/],
    ['magistrado', /cuentan como cualquier otro con aportes/],
  ] as const)('en %s dice qué efecto tienen y deja seguir', (regimen, note) => {
    renderWizard({
      'carga.paso': 1, 'carga.datos': caseData(request),
      'carga.regimen': regimen === 'docente' ? draft : { ...drafts.magistrate },
      'carga.servicios': request.servicios.map((service, id) => ({ ...service, id, regimen_diferencial: service.regimen_diferencial && 'rural' })),
    })
    expect(screen.getByText(note)).toBeInTheDocument()
    next()
    expect(screen.getByRole('heading', { name: 'Remuneraciones' })).toBeInTheDocument()
  })
})

describe('T-56 · régimen especial en la carga', () => {
  it('cambia de modalidad sin dejar errores de la anterior y sigue al paso Servicios', async () => {
    const { cargos } = drafts.magistrate
    renderWizard({
      'carga.datos': caseData(requests.magistrate),
      'carga.regimen': { ...drafts.magistrate, cargos: [cargos[0], { ...cargos[1], remuneracion: '0' }] },
    })
    // v5.2: con régimen especial, sus datos van en su propio paso, entre los datos del caso y los servicios.
    next()
    expect(screen.getByRole('heading', { name: 'Régimen' })).toBeInTheDocument()
    expect(screen.getByRole('list', { name: 'Pasos de carga' })).toHaveTextContent(/Datos del caso.*Régimen.*Servicios/)
    next()
    const chamber = screen.getByRole('group', { name: 'Cargo 2' })
    expect(within(chamber).getByLabelText(/^Remuneración al valor del cese/)).toHaveAccessibleDescription('Ingresá un importe mayor que cero.')
    expect(screen.getByRole('group', { name: /^Revisá estos campos/ })).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText(/^Base del haber del régimen/), { target: { value: 'manual' } })
    expect(screen.queryByRole('group', { name: 'Cargo 2' })).not.toBeInTheDocument()
    expect(screen.queryByRole('group', { name: /^Revisá estos campos/ })).not.toBeInTheDocument()
    expect(screen.getByLabelText(/^Promedio de las últimas 120 remuneraciones/)).toHaveValue('3000000')
    expect(screen.getByLabelText(/^Remuneración del cargo al cese \(opcional\)/)).toHaveAccessibleDescription(/Fija el límite del haber/)
    // Magistratura pide los años continuos y el último cese; no los años frente a alumnos.
    expect(screen.getByLabelText(/^Años continuos en el régimen/)).toHaveAccessibleDescription(/10 años continuos o 15 discontinuos/)
    expect(screen.queryByLabelText(/^Años frente a alumnos/)).not.toBeInTheDocument()
    next()
    expect(await screen.findByRole('heading', { name: 'Servicios' })).toBeInTheDocument()
  })

  it('agrega y quita cargos, y el título de ejecución abre sus datos', () => {
    renderWizard({
      'carga.datos': caseData(requests.deduction),
      'carga.regimen': { ...initialRegimeDraft, regimen: 'docente' },
    })
    expect(screen.queryByLabelText(/^Base del haber del régimen/)).not.toBeInTheDocument()
    next()
    expect(screen.queryByLabelText(/^Nombre del cargo/)).not.toBeInTheDocument()
    fireEvent.change(screen.getByLabelText(/^Base del haber del régimen/), { target: { value: 'cargos' } })
    expect(screen.getByText(/Se suman los cargos y las horas que terminan en el mes del cese/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Quitar cargo/ })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Agregar cargo' }))
    expect(screen.getAllByLabelText(/^Nombre del cargo/)).toHaveLength(2)
    fireEvent.click(screen.getByRole('button', { name: 'Quitar cargo 1' }))
    expect(screen.getAllByLabelText(/^Nombre del cargo/)).toHaveLength(1)
    // Solo el docente universitario ofrece la simultaneidad.
    expect(within(screen.getByLabelText(/^Base del haber del régimen/)).queryByRole('option', { name: /^Simultaneidad/ })).not.toBeInTheDocument()

    expect(screen.queryByLabelText(/^Tribunal/)).not.toBeInTheDocument()
    fireEvent.click(screen.getByLabelText(/título de ejecución/))
    expect(within(screen.getByLabelText(/^Alcance de la sentencia/)).getAllByRole('option')).toHaveLength(4)
    next()
    expect(screen.getByLabelText(/^Tribunal/)).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByLabelText(/^Alcance de la sentencia/)).toHaveAccessibleDescription('Elegí qué excluye la sentencia.')
  })

  it('pide los años en escuelas muy desfavorables solo al docente', async () => {
    renderWizard({ 'carga.datos': caseData(requests.bonus), 'carga.regimen': { ...drafts.bonus, anios_escuelas_desfavorables: '24' } })
    next()
    expect(screen.getByLabelText(/^Años de servicios en el régimen/)).toHaveAccessibleDescription(/se prorratean con los demás servicios/)
    const field = screen.getByLabelText(/^Años en escuelas muy desfavorables o de educación especial \(opcional\)/)
    expect(field).toHaveAccessibleDescription(/4 por cada 3/)
    next()
    expect(field).toHaveAttribute('aria-invalid', 'true')
    // Corregir los años del régimen también limpia el error de este campo.
    fireEvent.change(screen.getByLabelText(/^Años de servicios en el régimen/), { target: { value: '25' } })
    expect(field).not.toHaveAttribute('aria-invalid', 'true')
    next()
    expect(await screen.findByRole('heading', { name: 'Servicios' })).toBeInTheDocument()
  })

  it('el docente universitario no pide los años en escuelas muy desfavorables', () => {
    renderWizard({
      'carga.datos': caseData(requests.simultaneity),
      'carga.regimen': { ...drafts.simultaneity, base: 'manual', remuneracion_cargo: '700000' },
    })
    next()
    expect(screen.getByLabelText(/^Años frente a alumnos/)).toBeInTheDocument()
    expect(screen.queryByLabelText(/^Años en escuelas muy desfavorables/)).not.toBeInTheDocument()
  })

  it('revisa los años bonificados y avisa qué ejemplo muestra la demostración', () => {
    renderWizard({ 'carga.paso': 3, 'carga.datos': caseData(requests.bonus), 'carga.solicitud': requests.bonus })
    expect(screen.getByText('Años en escuelas muy desfavorables o de educación especial', { exact: true }).nextElementSibling)
      .toHaveTextContent('6')
    expect(screen.getByText(/muestra el ejemplo de 23 años docentes que cuentan 25/)).toBeInTheDocument()
  })

  it('revisa los cargos y el título, y pide a Prism el ejemplo con título', async () => {
    renderWizard({ 'carga.paso': 3, 'carga.datos': caseData(requests.title), 'carga.solicitud': requests.title })
    const review = (label: string) => screen.getByText(label, { exact: true }).nextElementSibling
    expect(review('Base del haber del régimen')).toHaveTextContent('Cargos con sus períodos')
    expect(review('Alcance de la sentencia')).toHaveTextContent('Sin la deducción del art. 9 ap. 2 de la Ley 24.463')
    expect(review('Sentencia')).toHaveTextContent('Dictada el 15/05/2026, firme el 03/08/2026')
    const cargos = within(screen.getByRole('list', { name: 'Cargos del régimen' })).getAllByRole('listitem')
    expect(cargos[0]).toHaveTextContent('Directora de escuela secundaria · 01/03/2016 a 31/10/2026 · $ 3.100.000,00')
    expect(screen.getByText(/Con título de ejecución, muestra el ejemplo docente/)).toBeInTheDocument()
    next('Calcular haber inicial')
    await waitFor(() => expect(apiClient.POST).toHaveBeenCalledTimes(1))
    expect(apiClient.POST).toHaveBeenCalledWith('/v1/haber-inicial', {
      body: requests.title, headers: { Prefer: 'example=docente_con_titulo' },
    })
  })
})

const results = {
  deduction: deductionResult.value as Result,
  title: titleResult.value as Result,
  magistrate: magistrateResult.value as Result,
  simultaneity: simultaneityResult.value as Result,
  proration: prorationResult.value as Result,
  bonus: bonusResult.value as Result,
}

function renderResult(result: Result) {
  render(<MemoryRouter><HaberInicialPage calculation={{ result }} /></MemoryRouter>)
  return screen.getByRole('region', { name: /^Régimen especial · / })
}
const kpi = (region: HTMLElement, label: string) => within(region).getByText(label, { selector: 'dt' }).nextElementSibling

describe('T-56 · resultado del régimen especial', () => {
  it('muestra la deducción del art. 9 ap. 2 con su escala', () => {
    const region = renderResult(results.deduction)
    expect(kpi(region, 'Deducción del art. 9 ap. 2 (Ley 24.463)')).toHaveTextContent('$ 43.685,13')
    expect(kpi(region, 'Escala de la deducción')).toHaveTextContent('Res. SSS 6/2009 (altas desde marzo 2009)')
    expect(kpi(region, 'Suplemento del régimen especial')).toHaveTextContent('$ 2.116.817,78')
    expect(within(region).queryByText(/^Título de ejecución/)).not.toBeInTheDocument()
  })

  it('dice qué excluye el título de ejecución', () => {
    const region = renderResult(results.title)
    expect(region).toHaveTextContent('Título de ejecución: sin la deducción del art. 9 ap. 2 de la Ley 24.463. El resto del cálculo sigue la ley.')
    expect(kpi(region, 'Deducción del art. 9 ap. 2 (Ley 24.463)')).toHaveTextContent('$ 0,00')
  })

  it('muestra el límite del cargo en magistratura, sin deducción', () => {
    const region = renderResult(results.magistrate)
    expect(kpi(region, 'Promedio de las últimas 120 remuneraciones')).toHaveTextContent('$ 10.200.000,00')
    expect(kpi(region, 'Límite del cargo (remuneración al cese menos el 18 % de aporte)')).toHaveTextContent('$ 9.020.000,00')
    expect(within(region).queryByText(/^Deducción/)).not.toBeInTheDocument()
  })

  it('desglosa la simultaneidad en lugar del suplemento', () => {
    const region = renderResult(results.simultaneity)
    // La etiqueta del encabezado y la del importe.
    expect(within(region).getAllByText('Adicional por simultaneidad')).toHaveLength(2)
    expect(kpi(region, 'Años de servicios simultáneos')).toHaveTextContent('27')
    expect(kpi(region, 'Porcentaje del adicional')).toHaveTextContent('60,515262 %')
    expect(kpi(region, 'Remuneración del mejor cargo')).toHaveTextContent('$ 700.000,00')
    expect(kpi(region, 'Adicional por simultaneidad')).toHaveTextContent('$ 423.606,83')
    expect(within(region).queryByText('Suplemento del régimen especial')).not.toBeInTheDocument()
    expect(within(region).queryByText('Porcentaje del régimen')).not.toBeInTheDocument()
  })

  it('muestra el haber general otorgado cuando difiere del calculado', () => {
    const result = results.deduction
    const region = renderResult({ ...result, regimen_especial: { ...result.regimen_especial!, haber_general_otorgado: '1200000.00' } })
    expect(kpi(region, 'Haber general otorgado, con el mínimo y el máximo')).toHaveTextContent('$ 1.200.000,00')
  })

  it('exporta al Excel las mismas filas', () => {
    const rows = (result: Result) => initialReport({ result }, true).sheets[0].rows
    expect(rows(results.deduction)).toContainEqual(['Deducción del art. 9 ap. 2 (Ley 24.463)', expect.objectContaining({ decimal: '43685.13' })])
    expect(rows(results.deduction)).toContainEqual(['Escala de la deducción', 'Res. SSS 6/2009 (altas desde marzo 2009)'])
    expect(rows(results.title)).toContainEqual(['Título de ejecución', 'Sin la deducción del art. 9 ap. 2 de la Ley 24.463'])
    expect(rows(results.magistrate)).toContainEqual([
      'Límite del cargo (remuneración al cese menos el 18 % de aporte)', expect.objectContaining({ decimal: '9020000.00' }),
    ])
    expect(rows(results.simultaneity)).toContainEqual(['Método', 'Adicional por simultaneidad'])
    expect(rows(results.simultaneity)).toContainEqual(['Porcentaje del adicional', { decimal: '60.515262', format: '0.000000" %"' }])
  })
})

describe('T-132 · resultado del prorrateo docente', () => {
  it('muestra los requisitos, los pasos, el aviso del 82 % y el criterio pendiente', () => {
    renderResult(results.proration)
    const requirements = screen.getByRole('region', { name: 'Requisitos' })
    expect(requirements).toHaveTextContent('14 comunes + 15 docentes × 30 / 25 = 32 años equivalentes; se exigen 30.')
    expect(requirements).toHaveTextContent('se exigen 58 años y 2 meses por el prorrateo')
    expect(requirements).not.toHaveTextContent('No cumple')
    const steps = screen.getByRole('list', { name: 'Pasos del cálculo' })
    expect(steps).toHaveTextContent('Años equivalentes (prorrateo docente)')
    expect(steps).toHaveTextContent('Edad exigida (prorrateo docente)')
    expect(screen.getByText(/Cambian los requisitos, no el porcentaje/)).toBeInTheDocument()
    expect(screen.getAllByText('Prorrateo de servicios docentes y comunes').length).toBeGreaterThan(0)
  })

  it('lleva la bonificación de 4 por 3 al resultado y al Excel', () => {
    renderResult(results.bonus)
    expect(screen.getByRole('region', { name: 'Requisitos' })).toHaveTextContent('en escuelas muy desfavorables o de educación especial: 25 años')
    const sheets = initialReport({ result: results.bonus }, true).sheets
    expect(sheets.flatMap(({ rows }) => rows).flat()).toContain('Años docentes con la bonificación de 4 por 3')
  })
})
