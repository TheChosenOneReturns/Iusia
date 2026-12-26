import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import haberRequest from '../../../contracts/ejemplos/haber-inicial-otra-prestacion.solicitud.json'
import haberResult from '../../../contracts/ejemplos/haber-inicial-otra-prestacion.resultado.json'
import retiroRequest from '../../../contracts/ejemplos/retiro-invalidez-bono.solicitud.json'
import retiroResult from '../../../contracts/ejemplos/retiro-invalidez-bono.resultado.json'
import pensionRequest from '../../../contracts/ejemplos/pension-bono.solicitud.json'
import pensionResult from '../../../contracts/ejemplos/pension-bono.resultado.json'
import activity from '../../../contracts/ejemplos/pension-en-actividad.solicitud.json'
import { apiClient } from '../../src/api/client'
import type { components } from '../../src/api/schema'
import { detailsSchema, payDetailsSchema, prepareCase, servicesSchema } from '../../src/features/caso/caseDraft'
import { initialReport } from '../../src/features/exportacion/reportData'
import { HaberInicialPage } from '../../src/features/haber-inicial/HaberInicialPage'
import { emptyIncomeBase } from '../../src/features/prestaciones/incomeBase'
import { emptyBeneficiary, pensionDraftSchema } from '../../src/features/prestaciones/pensionDraft'
import { PensionPage } from '../../src/features/prestaciones/PensionPage'
import { PensionResult } from '../../src/features/prestaciones/PensionResult'
import { RetiroPage, RetiroResult } from '../../src/features/prestaciones/RetiroPage'
import { retiroDraftSchema } from '../../src/features/prestaciones/retiroDraft'

type Haber = components['schemas']['HaberInicialResultado']
type Retiro = components['schemas']['RetiroInvalidezResultado']
type Pension = components['schemas']['PensionResultado']

vi.mock('../../src/api/client', async (importOriginal) => {
  const retiro = await import('../../../contracts/ejemplos/retiro-invalidez-bono.resultado.json')
  const pension = await import('../../../contracts/ejemplos/pension-bono.resultado.json')
  return {
    ...await importOriginal<typeof import('../../src/api/client')>(),
    apiEnv: { mode: 'mock' },
    apiClient: {
      POST: vi.fn(async (path: string) => ({ data: path === '/v1/pension' ? pension.value : retiro.value })),
    },
  }
})

const haber = haberResult.value as Haber
const retiro = retiroResult.value as Retiro
const pension = pensionResult.value as Pension

function withProviders(ui: ReactNode) {
  return (
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>
  )
}

/** Copia sin las claves dadas: así se arma una respuesta a la que le faltan campos opcionales. */
function without<T extends object, K extends keyof T>(value: T, ...keys: K[]) {
  return Object.fromEntries(Object.entries(value).filter(([key]) => !keys.includes(key as K))) as Omit<T, K>
}

const fill = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })

describe('T-53 · concurrencia de haberes', () => {
  const details = {
    periodo_alta: '2026-11', fecha_cese: '2026-10-31', prestacion: 'jubilacion_ordinaria', criterio_actualizacion: 'oficial',
    afiliado: { sexo: 'mujer', fecha_nacimiento: '1966-06-15' },
  } as const
  const services = servicesSchema.parse({ servicios: [{ desde: '1996-03-01', hasta: '2026-10-31', tipo: 'dependencia', con_aportes: true }] })
  const pay = payDetailsSchema.parse({ modo: 'simulacion', promedio_actualizado: '300000' })

  it('el haber inicial manda otras_prestaciones en la raíz, solo si se completó', () => {
    const request = prepareCase(detailsSchema.parse({ ...details, otras_prestaciones: '30000' }), services, pay)
    expect(request.otras_prestaciones).toBe(haberRequest.value.otras_prestaciones)
    expect(request.afiliado).not.toHaveProperty('otras_prestaciones')
    for (const empty of ['', '  ', undefined]) {
      expect(prepareCase(detailsSchema.parse({ ...details, otras_prestaciones: empty }), services, pay)).not.toHaveProperty('otras_prestaciones')
    }
    // Cero es un dato: viaja.
    expect(prepareCase(detailsSchema.parse({ ...details, otras_prestaciones: '0' }), services, pay).otras_prestaciones).toBe('0.00')
  })

  it('un importe negativo no se envía, porque la API responde 422', () => {
    for (const schema of [detailsSchema, retiroDraftSchema]) {
      const draft = schema === detailsSchema
        ? { ...details, otras_prestaciones: '-1' }
        : { details: { ...retiroRequest.value, otras_prestaciones: '-1' }, income: { ...emptyIncomeBase, ...retiroRequest.value, mode: 'simulacion' } }
      const issue = schema.safeParse(draft).error?.issues.find(({ path }) => path.at(-1) === 'otras_prestaciones')
      expect(issue?.message).toMatch(/importe de cero o más/)
    }
  })

  it('el retiro arma la solicitud exacta del ejemplo con otra prestación', () => {
    const request = retiroRequest.value
    expect(retiroDraftSchema.parse({
      details: request, income: { ...emptyIncomeBase, ...request, mode: 'simulacion' },
    })).toEqual(request)
    expect(retiroDraftSchema.parse({
      details: { ...request, otras_prestaciones: '' }, income: { ...emptyIncomeBase, ...request, mode: 'simulacion' },
    })).toStrictEqual(without(request, 'otras_prestaciones'))
  })

  it('el retiro envía las otras prestaciones y pide a Prism el ejemplo que las trae', async () => {
    render(withProviders(<RetiroPage />))
    fill(/^Período de alta/, '2026-11')
    fill(/^Fecha de invalidez/, '2026-09-30')
    fill(/^Sexo a efectos/, 'mujer')
    fill(/^Fecha de nacimiento/, '1978-04-12')
    fill(/^Incapacidad dictaminada/, '70')
    // v5.2: el retiro va en dos pasos (afiliado e invalidez, e ingreso base).
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }))
    fill(/^Condición del aportante/, 'regular')
    fireEvent.click(screen.getByLabelText('Simular con ingreso base informado'))
    fill(/^Ingreso base informado/, '500000')
    fill(/^Otras prestaciones que cobra/, '317256,04')
    fireEvent.click(screen.getByRole('button', { name: 'Calcular retiro' }))

    await screen.findByRole('region', { name: 'Haber del retiro por invalidez' })
    expect(apiClient.POST).toHaveBeenLastCalledWith('/v1/retiro-invalidez', {
      body: retiroRequest.value, headers: { Prefer: 'example=con_otra_prestacion' },
    })
  })
})

describe('T-53 · garantías del haber inicial', () => {
  it('muestra la vía de acceso, el haber considerado y los importes en cero tal como llegan', () => {
    render(withProviders(<HaberInicialPage calculation={{ result: haber }} />))
    const section = screen.getByRole('region', { name: 'Cobro del mes de alta' })
    const supplement = within(section).getByRole('row', { name: /Suplemento del 82 % del SMVM/ })
    expect(supplement).toHaveTextContent('Vía de acceso: requisitos cumplidos con aportes')
    expect(supplement).toHaveTextContent('368 meses con aportes efectivos, sin moratoria (dato informativo)')
    expect(supplement).toHaveTextContent('$ 0,00')
    const bonus = within(section).getByRole('row', { name: /Bono previsional/ })
    expect(bonus).toHaveTextContent('Haber considerado para el bono: $ 474.158,46')
    expect(bonus).toHaveTextContent(haber.bono_previsional!.formula.replaceAll('$ ', '$ '))
    expect(bonus).toHaveTextContent('$ 40.000,00')
    expect(within(section).getByRole('row', { name: /Total del mes/ })).toHaveTextContent('$ 484.158,46')
  })

  it('omite la vía, los meses y el haber considerado si la API no los manda', () => {
    const supplement = without(haber.suplemento_smvm!, 'via_acceso', 'meses_aportes_efectivos')
    const bonus = without(haber.bono_previsional!, 'haber_considerado')
    render(withProviders(<HaberInicialPage calculation={{ result: { ...haber, suplemento_smvm: supplement, bono_previsional: bonus } }} />))
    const section = screen.getByRole('region', { name: 'Cobro del mes de alta' })
    expect(section).not.toHaveTextContent('Vía de acceso')
    expect(section).not.toHaveTextContent('meses con aportes efectivos')
    expect(section).not.toHaveTextContent('Haber considerado')
  })

  it('la planilla suma la vía de acceso y el haber considerado', () => {
    const sheet = initialReport({ result: haber }, false).sheets.find(({ name }) => name === 'Cobro del mes')
    expect(sheet?.rows.map(([label]) => label)).toEqual([
      'Haber inicial',
      'Suplemento del 82 % del SMVM (aplica; vía de acceso: requisitos cumplidos con aportes; 368 meses con aportes efectivos, informativo)',
      'Bono previsional',
      'Haber considerado para el bono',
      'Total del mes',
      'Aporte al INSSJP',
      'Neto estimado',
    ])
  })
})

describe('T-53 · garantías del retiro', () => {
  it('separa el haber, el suplemento, el bono en cero, el haber considerado y el total', () => {
    render(<MemoryRouter><RetiroResult result={retiro} focusResult={false} /></MemoryRouter>)
    const section = screen.getByRole('region', { name: 'Cobro del mes de alta' })
    expect(within(section).getByRole('row', { name: /Haber del retiro/ })).toHaveTextContent('$ 444.158,46')
    const supplement = within(section).getByRole('row', { name: /Suplemento del 82 % del SMVM/ })
    expect(supplement).toHaveTextContent('Aplica')
    expect(supplement).toHaveTextContent('$ 0,00')
    // Solo el haber inicial informa la vía de acceso y los meses.
    expect(supplement).not.toHaveTextContent('Vía de acceso')
    expect(supplement).not.toHaveTextContent('meses con aportes')
    const bonus = within(section).getByRole('row', { name: /Bono previsional/ })
    expect(bonus).toHaveTextContent('Haber considerado para el bono: $ 761.414,50')
    expect(bonus).toHaveTextContent('$ 0,00')
    expect(within(section).getByRole('row', { name: /Total del mes/ })).toHaveTextContent('$ 444.158,46')
    expect(screen.getByRole('link', { name: '$ 444.158,46' })).toHaveAttribute('href', '#retiro-cobro-section')
    expect(screen.getByRole('button', { name: /^Cobro/ }).closest('[data-ficha]')).toHaveAttribute('data-ficha', 'retiro-cobro-section')
  })

  it('sin garantías no hay sección, ni enlace, ni total', () => {
    const older = without(retiro, 'suplemento_smvm', 'bono_previsional', 'total_mensual')
    render(<MemoryRouter><RetiroResult result={older} focusResult={false} /></MemoryRouter>)
    expect(screen.queryByRole('region', { name: 'Cobro del mes de alta' })).not.toBeInTheDocument()
    expect(screen.queryByText(/Cobro del mes de alta, con suplemento y bono/)).not.toBeInTheDocument()
  })
})

describe('T-53 · garantías de la pensión', () => {
  it('accedio_sin_moratoria viaja solo con un causante jubilado y si está marcado', () => {
    const value = pensionRequest.value
    const draft = {
      ...value,
      causante: { ...value.causante, income: emptyIncomeBase },
      beneficiarios: value.beneficiarios.map((person) => ({ ...emptyBeneficiary, ...person })),
    }
    expect(JSON.parse(JSON.stringify(pensionDraftSchema.parse(draft)))).toEqual(value)
    expect(pensionDraftSchema.parse({ ...draft, causante: { ...draft.causante, accedio_sin_moratoria: false } }).causante)
      .not.toHaveProperty('accedio_sin_moratoria')
    const working = {
      ...activity.value,
      causante: { ...activity.value.causante, accedio_sin_moratoria: true, income: { ...emptyIncomeBase, ...activity.value.causante, mode: 'simulacion' } },
      beneficiarios: [{ ...emptyBeneficiary, tipo: 'conyuge' }],
    }
    expect(pensionDraftSchema.parse(working).causante).not.toHaveProperty('accedio_sin_moratoria')
  })

  it('las otras prestaciones van en la raíz de la pensión, solo si se completaron', () => {
    const value = pensionRequest.value
    const draft = {
      ...value,
      causante: { ...value.causante, income: emptyIncomeBase },
      beneficiarios: [{ ...emptyBeneficiary, tipo: 'conyuge' }],
    }
    expect(pensionDraftSchema.parse({ ...draft, otras_prestaciones: '250000' })).toHaveProperty('otras_prestaciones', '250000.00')
    expect(pensionDraftSchema.parse({ ...draft, otras_prestaciones: '' })).not.toHaveProperty('otras_prestaciones')
  })

  it('muestra las garantías del grupo y la parte de cada beneficiario', () => {
    render(<PensionResult result={pension} focusResult={false} />)
    const section = screen.getByRole('region', { name: 'Cobro del mes de alta' })
    expect(within(section).getByRole('row', { name: /Pensión del grupo/ })).toHaveTextContent('$ 490.000,00')
    const bonus = within(section).getByRole('row', { name: /Bono previsional/ })
    expect(bonus).toHaveTextContent('Haber considerado para el bono: $ 490.000,00')
    expect(bonus).toHaveTextContent('$ 24.158,46')
    expect(within(section).getByRole('row', { name: /Total del mes/ })).toHaveTextContent('$ 514.158,46')
    expect(section).toHaveTextContent('se reparten entre los beneficiarios')

    const table = screen.getByRole('table', { name: 'Importe y derecho por beneficiario' })
    expect(within(table).getByRole('columnheader', { name: 'Suplemento' })).toBeInTheDocument()
    expect(within(table).getByRole('columnheader', { name: 'Bono' })).toBeInTheDocument()
    const spouse = within(table).getByRole('row', { name: /^Cónyuge/ })
    expect(within(spouse).getAllByRole('cell').map((cell) => cell.textContent)).toEqual(expect.arrayContaining(['$ 350.000,00', '$ 0,00', '$ 17.256,04']))
    expect(within(table).getByRole('row', { name: /^Hijo/ })).toHaveTextContent('$ 6.902,42')
  })

  it('sin garantías no hay sección ni columnas de reparto', () => {
    const older = without(pension, 'suplemento_smvm', 'bono_previsional', 'total_mensual')
    const beneficiarios = older.beneficiarios.map((person) => without(person, 'suplemento_smvm', 'bono_previsional'))
    render(<PensionResult result={{ ...older, beneficiarios }} focusResult={false} />)
    expect(screen.queryByRole('region', { name: 'Cobro del mes de alta' })).not.toBeInTheDocument()
    expect(screen.queryByRole('columnheader', { name: 'Bono' })).not.toBeInTheDocument()
  })

  it('la pantalla pide accedio_sin_moratoria solo para un causante jubilado y lo envía', async () => {
    render(withProviders(<PensionPage />))
    const option = () => screen.queryByRole('checkbox', { name: 'Accedió a la jubilación sin moratoria' })
    fill(/^Situación del causante/, 'en_actividad')
    expect(option()).not.toBeInTheDocument()
    fill(/^Situación del causante/, 'jubilado')
    fireEvent.click(option()!)
    fill(/^Período de alta/, '2026-11')
    fill(/^Fecha de fallecimiento/, '2026-10-15')
    fill(/^Haber al fallecimiento/, '700000')
    fill(/^Vínculo/, 'conyuge')
    fill(/^Identificador/, 'Cónyuge')
    fireEvent.click(screen.getByRole('button', { name: 'Agregar beneficiario' }))
    const second = screen.getByRole('group', { name: 'Beneficiario 2' })
    fireEvent.change(within(second).getByLabelText(/^Identificador/), { target: { value: 'Hijo' } })
    fireEvent.change(within(second).getByLabelText(/^Fecha de nacimiento/), { target: { value: '2014-06-01' } })
    fireEvent.click(screen.getByRole('button', { name: 'Calcular pensión' }))

    await screen.findByRole('region', { name: 'Total de pensiones' })
    expect(apiClient.POST).toHaveBeenLastCalledWith('/v1/pension', {
      body: pensionRequest.value, headers: { Prefer: 'example=con_bono' },
    })
  })
})
