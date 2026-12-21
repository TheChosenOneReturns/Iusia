import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import retiroDocente from '../../../contracts/ejemplos/retiro-invalidez-docente.solicitud.json'
import retiroDocenteResultado from '../../../contracts/ejemplos/retiro-invalidez-docente.resultado.json'
import retiroMagistrado from '../../../contracts/ejemplos/retiro-invalidez-magistrado.solicitud.json'
import retiroMagistradoResultado from '../../../contracts/ejemplos/retiro-invalidez-magistrado.resultado.json'
import pensionDocente from '../../../contracts/ejemplos/pension-docente.solicitud.json'
import pensionDocenteResultado from '../../../contracts/ejemplos/pension-docente.resultado.json'
import pensionMagistrado from '../../../contracts/ejemplos/pension-magistrado.solicitud.json'
import pensionMagistradoResultado from '../../../contracts/ejemplos/pension-magistrado.resultado.json'
import pensionGeneralResultado from '../../../contracts/ejemplos/pension.resultado.json'
import { apiClient } from '../../src/api/client'
import type { components } from '../../src/api/schema'
import { emptyIncomeBase } from '../../src/features/prestaciones/incomeBase'
import {
  changeContingency, initialContingencyDraft, parseContingency, type Contingency, type ContingencyDraft,
} from '../../src/features/prestaciones/contingencyRegime'
import { emptyBeneficiary, pensionExample } from '../../src/features/prestaciones/pensionDraft'
import { PensionPage } from '../../src/features/prestaciones/PensionPage'
import { PensionResult } from '../../src/features/prestaciones/PensionResult'
import { retiroExample } from '../../src/features/prestaciones/retiroDraft'
import { RetiroPage, RetiroResult } from '../../src/features/prestaciones/RetiroPage'
import { CaseStore, CaseStoreContext } from '../../src/lib/caso/caseStore'

type RetiroRequest = components['schemas']['RetiroInvalidezSolicitud']
type Retiro = components['schemas']['RetiroInvalidezResultado']
type Pension = components['schemas']['PensionResultado']

vi.mock('../../src/api/client', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../src/api/client')>(),
  apiEnv: { mode: 'mock' },
  apiClient: { GET: vi.fn(async () => ({ data: undefined })), POST: vi.fn() },
}))

beforeEach(() => vi.mocked(apiClient.POST).mockReset())

const draft = (fields: Partial<ContingencyDraft>): ContingencyDraft => ({ ...initialContingencyDraft, ...fields })
const cargos = (rows: { cargo: string; desde: string; hasta: string; remuneracion: string }[]) => rows.map((row, id) => ({ ...row, id }))
const drafts = {
  retiroDocente: draft({ regimen: 'docente', en_funciones: 'si', remuneracion_cargo: '1600000' }),
  retiroMagistrado: draft({
    regimen: 'magistrado', en_funciones: 'si', base: 'cargos', fecha_cese: '2026-10-31',
    cargos: cargos(retiroMagistrado.value.regimen_especial.cargos),
  }),
  pensionDocente: draft({
    regimen: 'docente', en_funciones: 'si', base: 'cargos', cargos: cargos(pensionDocente.value.causante.regimen_especial.cargos),
  }),
  pensionMagistrado: draft({ regimen: 'magistrado' }),
}
const parsed = (fields: ContingencyDraft, contingency: Contingency, fecha = '2026-09-30') => {
  const result = parseContingency(fields, contingency, fecha)
  return result.success ? result.data : result.issues.map(({ path, message }) => [path.join('.'), message])
}
const title = {
  tribunal: 'Juzgado (ficticio)', autos: 'Expte. 1/2026', fecha_sentencia: '2026-03-01', fecha_firmeza: '2026-04-01',
  alcance: 'sin_deduccion' as const, fuente: 'Considerando 4',
}

describe('T-138 · solicitud del régimen especial en el retiro y la pensión', () => {
  it('arma el régimen de los cuatro ejemplos y elige cada uno en la demostración', () => {
    for (const [fields, contingency, fecha, { regimen, regimen_especial }] of [
      [drafts.retiroDocente, 'retiro', '2026-09-30', retiroDocente.value],
      [drafts.retiroMagistrado, 'retiro', '2026-08-20', retiroMagistrado.value],
      [drafts.pensionDocente, 'en_actividad', '2026-10-15', pensionDocente.value.causante],
      [drafts.pensionMagistrado, 'jubilado', '2026-10-15', { ...pensionMagistrado.value.causante, regimen_especial: undefined }],
    ] as const) {
      expect(parsed(fields, contingency, fecha)).toEqual(JSON.parse(JSON.stringify({ regimen, regimen_especial })))
    }
    expect(retiroExample(retiroDocente.value as RetiroRequest)).toBe('regimen_docente')
    expect(retiroExample(retiroMagistrado.value as RetiroRequest)).toBe('regimen_magistrado')
    expect(pensionExample(pensionDocente.value as components['schemas']['PensionSolicitud'])).toBe('regimen_docente')
    expect(pensionExample(pensionMagistrado.value as components['schemas']['PensionSolicitud'])).toBe('regimen_magistrado')
  })

  it('en el régimen general no manda nada, y fuera de funciones solo manda eso', () => {
    expect(parsed(draft({ remuneracion_cargo: '100' }), 'retiro')).toEqual({})
    const outside = parsed({ ...drafts.retiroDocente, en_funciones: 'no', titulo: true }, 'retiro')
    expect(outside).toEqual({ regimen: 'docente', regimen_especial: { en_funciones: false } })
    expect(retiroExample(outside as RetiroRequest)).toBeUndefined()
  })

  it('marca antes de enviar lo que la API rechaza con 422', () => {
    expect(parsed(draft({ regimen: 'magistrado' }), 'retiro')).toEqual([
      ['en_funciones', 'Indicá si estaba en funciones.'],
      ['promedio_remuneraciones', expect.stringMatching(/^Ingresá un importe/)],
    ])
    expect(parsed({ ...drafts.retiroMagistrado, fecha_cese: '2026-08-19' }, 'retiro', '2026-08-20'))
      .toEqual([['fecha_cese', 'El cese no puede ser anterior a la invalidez.']])
    // Sin la fecha de cese, los cargos tienen que llegar a la invalidez y no pasarla.
    expect(parsed({ ...drafts.retiroMagistrado, fecha_cese: '' }, 'retiro', '2026-08-20'))
      .toEqual([['cargos.1.hasta', 'El cargo no puede terminar después de la invalidez.']])
    expect(parsed(drafts.pensionDocente, 'en_actividad', '2026-11-15'))
      .toEqual([['cargos.0.hasta', 'Ningún cargo llega al mes del fallecimiento: al menos uno tiene que terminar ese mes.']])
  })

  it('con un causante jubilado pide el suplemento donde va aparte, y la sentencia solo puede sacar la deducción', () => {
    expect(parsed(draft({ regimen: 'investigador' }), 'jubilado')).toEqual([['suplemento', 'Ingresá el suplemento que cobraba, aparte del haber.']])
    expect(parsed(draft({ regimen: 'investigador', suplemento: '0' }), 'jubilado')).toEqual([['suplemento', 'Ingresá un importe mayor que cero.']])
    expect(parsed(draft({ regimen: 'servicio_exterior', suplemento: '250000,5' }), 'jubilado'))
      .toEqual({ regimen: 'servicio_exterior', regimen_especial: { suplemento: '250000.50' } })
    // Lo que se cargó como en actividad queda en el borrador, pero no viaja.
    const teacher = { ...drafts.retiroDocente, suplemento: '192000', titulo: true, titulo_ejecucion: title }
    expect(parsed(teacher, 'jubilado')).toEqual({
      regimen: 'docente', regimen_especial: { suplemento: '192000.00', titulo_ejecucion: { ...title, alcance: ['sin_deduccion'] } },
    })
    expect(parsed({ ...teacher, titulo_ejecucion: { ...title, alcance: 'ambos' } }, 'jubilado'))
      .toEqual([['titulo_ejecucion.alcance', 'Elegí qué excluye la sentencia.']])
    // En magistrados no hay deducción ni haber máximo que sacar: un título viejo no viaja.
    expect(parsed(draft({ regimen: 'magistrado', titulo: true, titulo_ejecucion: title }), 'jubilado')).toEqual({ regimen: 'magistrado' })
  })

  it('otro régimen empieza de cero, y conserva si estaba en funciones', () => {
    expect(changeContingency(drafts.retiroMagistrado, 'regimen', 'docente')).toEqual(draft({ regimen: 'docente', en_funciones: 'si' }))
  })
})

function Destination() {
  const { state } = useLocation()
  return <output data-testid="destino">{JSON.stringify(state)}</output>
}

function renderPage(page: 'retiro' | 'pension', fields: Record<string, unknown>) {
  const store = new CaseStore()
  store.load(fields)
  render(
    <QueryClientProvider client={new QueryClient()}>
      <CaseStoreContext value={store}>
        <MemoryRouter initialEntries={['/']}>
          <Routes>
            <Route path="/" element={page === 'retiro' ? <RetiroPage /> : <PensionPage />} />
            <Route path="/movilidad" element={<Destination />} />
          </Routes>
        </MemoryRouter>
      </CaseStoreContext>
    </QueryClientProvider>,
  )
  return store
}

const fill = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
const respond = (value: unknown) => vi.mocked(apiClient.POST).mockResolvedValue({ data: value } as never)
const kpi = (region: HTMLElement, label: string) => within(region).getByText(label).parentElement!.querySelector('dd')

const retiroFields = (request: typeof retiroDocente.value | typeof retiroMagistrado.value) => ({
  'retiro.datos': {
    periodo_alta: request.periodo_alta, fecha_invalidez: request.fecha_invalidez, porcentaje_incapacidad: request.porcentaje_incapacidad,
    afiliado: request.afiliado, otras_prestaciones: '', zona_austral: '',
  },
  'retiro.ingreso': { ...emptyIncomeBase, mode: 'simulacion', condicion_aportante: request.condicion_aportante, ingreso_base: request.ingreso_base },
})

describe('T-138 · retiro por invalidez', () => {
  it('carga el régimen docente, manda la solicitud del ejemplo y proyecta con su movilidad', async () => {
    respond(retiroDocenteResultado.value)
    renderPage('retiro', retiroFields(retiroDocente.value))
    expect(screen.queryByLabelText(/^¿Se incapacitó en funciones/)).not.toBeInTheDocument()
    fill(/^Régimen del cargo/, 'docente')
    press('Continuar')

    const condition = () => screen.getByLabelText(/^Condición del aportante/)
    expect(condition()).toHaveAccessibleDescription(/En la Ley 27\.675, con 20 años de servicios cuenta como regular; con 10, los meses exigidos bajan a 12/)
    press('Calcular retiro')
    expect(screen.getByLabelText(/^¿Se incapacitó en funciones/)).toHaveAttribute('aria-invalid', 'true')
    expect(apiClient.POST).not.toHaveBeenCalled()
    fill(/^¿Se incapacitó en funciones/, 'si')
    expect(screen.getByLabelText(/^¿Se incapacitó en funciones/)).toHaveAttribute('aria-invalid', 'false')
    expect(condition()).toHaveAccessibleDescription(/cuenta como regular \(Res\. SSS 33\/2005 art\. 6\)/)
    fill(/^Remuneración del cargo al cese/, '1600000')
    press('Calcular retiro')

    const region = await screen.findByRole('region', { name: 'Régimen especial · Docente' })
    expect(apiClient.POST).toHaveBeenCalledWith('/v1/retiro-invalidez', {
      body: retiroDocente.value, headers: { Prefer: 'example=regimen_docente' },
    })
    expect(kpi(region, 'Remuneración del cargo al cese')).toHaveTextContent('$ 1.600.000,00')
    expect(kpi(region, 'Suplemento del régimen especial')).toHaveTextContent('$ 192.000,00')
    expect(region).toHaveTextContent('82 % móvil')

    fireEvent.click(screen.getByRole('link', { name: /Proyectar con movilidad/ }))
    expect(JSON.parse(screen.getByTestId('destino').textContent!)).toEqual({
      haber: '1312000.00', periodo_base: '2026-11', origen: 'haber del retiro',
      versionDatos: retiroDocenteResultado.value.version_datos,
      regimen_especial: { regimen: 'docente', haber_general_inicial: '1120000.00', haber_regimen_inicial: '', sin_deduccion: false },
    })
  })

  it('con los cargos de un magistrado pide hasta cuándo cobró y manda la solicitud del ejemplo', async () => {
    respond(retiroMagistradoResultado.value)
    renderPage('retiro', {
      ...retiroFields(retiroMagistrado.value), 'retiro.paso': 1,
      'retiro.regimen': { ...drafts.retiroMagistrado, cargos: cargos(retiroMagistrado.value.regimen_especial.cargos), fecha_cese: '' },
    })
    expect(screen.getByText(/Se promedian los últimos 120 meses con cargo o, si son menos, los que haya/)).toBeInTheDocument()
    press('Calcular retiro')
    expect(screen.getByText('El cargo no puede terminar después de la invalidez.')).toBeInTheDocument()
    fireEvent.change(document.getElementById('fecha_cese')!, { target: { value: '2026-10-31' } })
    fireEvent.blur(document.getElementById('fecha_cese')!)
    expect(screen.queryByText('El cargo no puede terminar después de la invalidez.')).not.toBeInTheDocument()
    press('Calcular retiro')

    const region = await screen.findByRole('region', { name: 'Régimen especial · Magistratura y Ministerio Público' })
    expect(vi.mocked(apiClient.POST).mock.calls[0][1]).toMatchObject({ body: retiroMagistrado.value })
    expect(kpi(region, 'Promedio de las remuneraciones (hasta 120)')).toHaveTextContent('$ 5.623.076,92')
    expect(within(region).queryByText(/^Deducción/)).not.toBeInTheDocument()
  })

  it('fuera de funciones avisa que el cálculo es el general y no pide la base', async () => {
    respond({ ...retiroDocenteResultado.value, regimen_especial: undefined })
    renderPage('retiro', { ...retiroFields(retiroDocente.value), 'retiro.paso': 1, 'retiro.regimen': drafts.retiroDocente })
    fill(/^¿Se incapacitó en funciones/, 'no')
    expect(screen.getByText(/el cálculo va a ser el general/)).toBeInTheDocument()
    expect(screen.queryByLabelText(/^Remuneración del cargo al cese/)).not.toBeInTheDocument()
    expect(screen.queryByLabelText(/título de ejecución/)).not.toBeInTheDocument()
    press('Calcular retiro')
    await waitFor(() => expect(vi.mocked(apiClient.POST).mock.calls[0]?.[1]).toEqual({
      body: { ...retiroDocente.value, regimen_especial: { en_funciones: false } },
    }))
    await screen.findByRole('region', { name: 'Haber del retiro por invalidez' })
    expect(screen.queryByRole('region', { name: /^Régimen especial/ })).not.toBeInTheDocument()
  })

  it('un caso guardado antes de T-138 se calcula como hasta ahora', async () => {
    respond(retiroDocenteResultado.value)
    renderPage('retiro', { ...retiroFields(retiroDocente.value), 'retiro.paso': 1 })
    press('Calcular retiro')
    await waitFor(() => expect(apiClient.POST).toHaveBeenCalled())
    const general = Object.fromEntries(Object.entries(retiroDocente.value).filter(([key]) => !key.startsWith('regimen')))
    expect(vi.mocked(apiClient.POST).mock.calls[0][1]).toEqual({ body: general })
  })

  it('con una sentencia informa el alcance, y sin suplemento dice que el general ya alcanza', () => {
    const value = retiroDocenteResultado.value as Retiro
    render(
      <MemoryRouter>
        <RetiroResult focusResult={false} result={{
          ...value, regimen_especial: { ...value.regimen_especial!, suplemento: '0.00', titulo_ejecucion: ['sin_deduccion'] },
        }} />
      </MemoryRouter>,
    )
    const region = screen.getByRole('region', { name: 'Régimen especial · Docente' })
    expect(region).toHaveTextContent('Título de ejecución: sin la deducción del art. 9 ap. 2 de la Ley 24.463.')
    expect(region).toHaveTextContent('El haber general ya alcanza el importe del régimen especial.')
  })
})

const person = (fields: object, id: number) => ({ ...emptyBeneficiary, ...fields, id })

describe('T-138 · pensión por fallecimiento', () => {
  it('con un docente en actividad manda la solicitud del ejemplo y muestra la pensión del grupo', async () => {
    const { causante, beneficiarios, periodo_alta, fecha_fallecimiento } = pensionDocente.value
    respond(pensionDocenteResultado.value)
    renderPage('pension', {
      'pension.fechas': { periodo_alta, fecha_fallecimiento }, 'pension.situacion': 'en_actividad',
      'pension.ingreso': { ...emptyIncomeBase, mode: 'simulacion', condicion_aportante: causante.condicion_aportante, ingreso_base: causante.ingreso_base },
      'pension.beneficiarios': beneficiarios.map(person), 'pension.regimen': { ...drafts.pensionDocente, en_funciones: '' },
    })
    press('Calcular pensión')
    expect(screen.getByText('Indicá si estaba en funciones.')).toBeInTheDocument()
    fill(/^¿Falleció en funciones/, 'si')
    expect(screen.queryByLabelText(/^Último día en que cobró/)).not.toBeInTheDocument()
    press('Calcular pensión')

    const region = await screen.findByRole('region', { name: 'Régimen especial · Docente' })
    expect(apiClient.POST).toHaveBeenCalledWith('/v1/pension', {
      body: pensionDocente.value, headers: { Prefer: 'example=regimen_docente' },
    })
    expect(kpi(region, 'Haber del régimen del causante')).toHaveTextContent('$ 3.690.000,00')
    expect(kpi(region, 'Porcentaje del grupo')).toHaveTextContent('90 %')
    expect(kpi(region, 'Pensión general del grupo')).toHaveTextContent('$ 2.457.000,00')
    expect(kpi(region, 'Deducción del art. 9 ap. 2 (Ley 24.463)')).toHaveTextContent('$ 49.835,13')
    // La API no mueve una parte del cargo: no se ofrece proyectarla.
    expect(screen.queryByRole('link', { name: /Proyectar con movilidad/ })).not.toBeInTheDocument()
    expect(screen.getByText(/todavía no proyecta la movilidad de una pensión de un régimen especial/)).toBeInTheDocument()
  })

  it('con una jueza jubilada alcanza con el haber, y la sentencia no tiene qué excluir', async () => {
    const { causante, beneficiarios, periodo_alta, fecha_fallecimiento } = pensionMagistrado.value
    respond(pensionMagistradoResultado.value)
    renderPage('pension', {
      'pension.fechas': { periodo_alta, fecha_fallecimiento }, 'pension.haber': causante.haber, 'pension.sin_moratoria': true,
      'pension.beneficiarios': beneficiarios.map(person),
    })
    fill(/^Régimen del causante/, 'magistrado')
    expect(screen.getByLabelText(/^Suplemento del régimen \(opcional\)/)).toHaveAccessibleDescription(/el haber ya trae todo junto/)
    expect(screen.queryByLabelText(/título de ejecución/)).not.toBeInTheDocument()
    expect(screen.queryByLabelText(/en funciones/)).not.toBeInTheDocument()
    press('Calcular pensión')

    const region = await screen.findByRole('region', { name: 'Régimen especial · Magistratura y Ministerio Público' })
    expect(vi.mocked(apiClient.POST).mock.calls[0][1]).toEqual({
      body: pensionMagistrado.value, headers: { Prefer: 'example=regimen_magistrado' },
    })
    expect(region).toHaveTextContent('Sobre el haber que cobraba')
    expect(kpi(region, 'Haber del causante')).toHaveTextContent('$ 6.000.000,00')
    expect(kpi(region, 'Pensión del régimen especial')).toHaveTextContent('$ 4.200.000,00')
  })

  it('con un docente jubilado exige el suplemento y ofrece excluir solo la deducción', () => {
    renderPage('pension', { 'pension.haber': '1120000', 'pension.regimen': draft({ regimen: 'docente' }) })
    expect(screen.getByLabelText(/^Haber al fallecimiento/)).toHaveAccessibleDescription(/Sin el suplemento del régimen/)
    press('Calcular pensión')
    expect(screen.getByLabelText(/^Suplemento del régimen/)).toHaveAttribute('aria-invalid', 'true')
    fireEvent.click(screen.getByLabelText(/título de ejecución/))
    const scope = screen.getByLabelText(/^Alcance de la sentencia/)
    expect(within(scope).getAllByRole('option').map((option) => option.textContent))
      .toEqual(['Elegí qué excluye', 'Excluye la deducción del art. 9 ap. 2'])
    expect(scope).toHaveAccessibleDescription(/no lleva haber máximo/)
    expect(apiClient.POST).not.toHaveBeenCalled()
  })

  it('sin régimen especial sigue ofreciendo la movilidad', () => {
    renderPage('pension', { 'pension.resultado': pensionGeneralResultado.value })
    expect(screen.getByRole('link', { name: /Proyectar con movilidad/ })).toBeInTheDocument()
    expect(screen.queryByText(/todavía no proyecta/)).not.toBeInTheDocument()
  })

  it('con el suplemento del jubilado separa las dos partes de la pensión', () => {
    const value = pensionMagistradoResultado.value as Pension
    render(
      <MemoryRouter>
        <PensionResult focusResult={false} result={{
          ...value, regimen_especial: { ...value.regimen_especial!, pension_general: '3500000.00', suplemento: '700000.00' },
        }} />
      </MemoryRouter>,
    )
    const region = screen.getByRole('region', { name: /^Régimen especial/ })
    expect(kpi(region, 'Haber del causante, con el suplemento')).toHaveTextContent('$ 6.000.000,00')
    expect(kpi(region, 'Parte del haber sin el suplemento')).toHaveTextContent('$ 3.500.000,00')
    expect(kpi(region, 'Suplemento del régimen especial')).toHaveTextContent('$ 700.000,00')
  })
})
