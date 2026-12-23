import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import conciliacion from '../../../contracts/ejemplos/conciliacion.resultado.json'
import solicitud from '../../../contracts/ejemplos/haber-inicial-monedas.solicitud.json'
import resultado from '../../../contracts/ejemplos/haber-inicial-monedas.resultado.json'
import type { components } from '../../src/api/schema'
import { CaseWizard } from '../../src/features/caso/CaseWizard'
import { payDetailsSchema, paySchema, type CaseRequest, type PayInput } from '../../src/features/caso/caseDraft'
import { importPayRows } from '../../src/features/caso/historyCsv'
import { conciliacionReport } from '../../src/features/conciliacion/conciliacionWorkbook'
import { ConciliacionResults } from '../../src/features/conciliacion/ConciliacionResults'
import { RemuneracionesDelPromedio } from '../../src/features/exportacion/ParametrosDelCalculo'
import { hojaCalendarioRemuneraciones, hojaRemuneraciones } from '../../src/features/exportacion/remuneracionesWorkbook'
import { HaberInicialPage } from '../../src/features/haber-inicial/HaberInicialPage'
import { initialExample } from '../../src/features/haber-inicial/initialCalculation'
import { loadIntoWizard } from '../../src/features/inicio/quickCase'
import { emptyIncomeBase, incomeBaseSchema, type IncomeBaseDraft } from '../../src/features/prestaciones/incomeBase'
import { IncomeBaseFields } from '../../src/features/prestaciones/IncomeBaseFields'
import { CaseStore, CaseStoreContext } from '../../src/lib/caso/caseStore'
import { conSuMoneda, enLaMonedaDeSuMes, formatEnMoneda, monedasDelMes, problemaDeMoneda } from '../../src/lib/monedas'

/** T-239: cada remuneración en la moneda de su época, contra el ejemplo dorado de T-237. Datos ficticios. */

type Result = components['schemas']['HaberInicialResultado']
type Detalle = NonNullable<Result['detalle_promedio']>
type Conciliacion = components['schemas']['ConciliacionResultado']

const RESULTADO = resultado.value as Result & { detalle_promedio: Detalle }
const PEDIDO = solicitud.value as CaseRequest

vi.mock('../../src/api/client', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../src/api/client')>()
  return { ...original, apiEnv: { mode: 'backend' }, apiClient: { ...original.apiClient, GET: async () => ({ data: { version_datos: '2026-12' } }) } }
})

function conCaso(pantalla: React.ReactNode, store = new CaseStore()) {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <CaseStoreContext value={store}><MemoryRouter>{pantalla}</MemoryRouter></CaseStoreContext>
    </QueryClientProvider>,
  )
  return userEvent.setup()
}

const paga = (periodo: string, cambios: Partial<PayInput> = {}): PayInput => ({ periodo, monto: '1000.00', tipo: 'dependencia', ...cambios })

describe('La moneda de cada mes', () => {
  it.each([
    ['1969-12', ['pesos_moneda_nacional']], ['1970-01', ['pesos_ley']], ['1983-05', ['pesos_ley']], ['1983-06', ['pesos_argentinos']],
    ['1985-05', ['pesos_argentinos']], ['1985-06', ['pesos_argentinos', 'australes']], ['1985-07', ['australes']],
    ['1991-12', ['australes']], ['1992-01', ['pesos']],
  ])('en %s, %j', (periodo, monedas) => {
    expect(monedasDelMes(periodo)).toEqual(monedas)
  })

  it('una fila nueva toma la de su mes, y en junio 1985 queda por elegir', () => {
    expect(conSuMoneda(paga(''), { periodo: '1988-05' })).toEqual({ periodo: '1988-05', moneda: 'australes' })
    expect(conSuMoneda(paga(''), { periodo: '1985-06' })).toEqual({ periodo: '1985-06', moneda: '' })
    expect(conSuMoneda(paga('1985-06', { moneda: '' }), { periodo: '1984-06' })).toEqual({ periodo: '1984-06', moneda: 'pesos_argentinos' })
  })

  it('al cambiar de mes conserva la que todavía vale y cambia la que no', () => {
    expect(conSuMoneda(paga('1988-05', { moneda: 'australes' }), { periodo: '1985-06' })).toEqual({ periodo: '1985-06' })
    expect(conSuMoneda(paga('1988-05', { moneda: 'australes' }), { periodo: '1984-05' })).toEqual({ periodo: '1984-05', moneda: 'pesos_argentinos' })
    expect(conSuMoneda(paga('1988-05', { moneda: 'pesos' }), { periodo: '1984-05' })).toEqual({ periodo: '1984-05' })
  })

  it('la que ya estaba en pesos sigue en pesos: su importe se cargó así', () => {
    expect(conSuMoneda(paga('1988-05'), { periodo: '1988-06' })).toEqual({ periodo: '1988-06' })
    expect(conSuMoneda(paga('1988-05'), { monto: '3500' })).toEqual({ monto: '3500' })
  })

  it('desde 1992 y como autónomo no va', () => {
    expect(conSuMoneda(paga('1991-12', { moneda: 'australes' }), { periodo: '1992-01' })).toEqual({ periodo: '1992-01', moneda: undefined })
    expect(conSuMoneda(paga('1991-12', { moneda: 'australes' }), { tipo: 'autonomo' })).toEqual({ tipo: 'autonomo', moneda: undefined })
    expect(conSuMoneda(paga('2005-03'), { periodo: '2005-04' })).toEqual({ periodo: '2005-04' })
  })

  it('el botón solo toca las que no dicen su moneda', () => {
    const filas = [paga('1988-05'), paga('1985-06'), paga('1990-01', { moneda: 'pesos' }), paga('1990-01', { tipo: 'autonomo' }), paga('2005-01'), paga('')]
    expect(enLaMonedaDeSuMes(filas).map(({ moneda }) => moneda)).toEqual(['australes', '', 'pesos', undefined, undefined, undefined])
  })

  it('dice qué está mal', () => {
    expect(problemaDeMoneda({ periodo: '1994-03', moneda: 'australes' })).toBe('En 03/1994 no regían los australes.')
    expect(problemaDeMoneda({ periodo: '1985-06', moneda: '' })).toBe('Elegí la moneda: en junio de 1985 cambió el día 15.')
    expect(problemaDeMoneda({ periodo: '1990-01', moneda: 'australes', tipo: 'autonomo' })).toMatch(/va en pesos/)
    expect(problemaDeMoneda({ periodo: '1990-01', moneda: 'pesos' })).toBeUndefined()
  })

  it('el importe lleva el signo de su moneda', () => {
    expect([formatEnMoneda('3500.00', 'australes'), formatEnMoneda('27000.00', 'pesos_argentinos'), formatEnMoneda('80.00', 'pesos_ley'),
      formatEnMoneda('80.00', 'pesos_moneda_nacional'), formatEnMoneda('900.00')])
      .toEqual(['A 3.500,00', '$a 27.000,00', '$ ley 80,00', 'm$n 80,00', '$ 900,00'])
  })
})

describe('La solicitud', () => {
  it('manda la moneda de cada una y no la agrega si no está', () => {
    const filas = PEDIDO.remuneraciones!
    const parsed = payDetailsSchema.parse({ modo: 'mensual', remuneraciones: filas.map((fila) => ({ tipo: 'dependencia', ...fila })) })
    expect(parsed.modo === 'mensual' && parsed.remuneraciones).toEqual(filas.map((fila) => ({ tipo: 'dependencia', ...fila })))
    expect('moneda' in paySchema.parse(paga('1991-12'))).toBe(false)
  })

  it.each([
    [paga('1985-06', { moneda: '' }), 'Elegí la moneda: en junio de 1985 cambió el día 15.'],
    [paga('1994-03', { moneda: 'australes' }), 'En 03/1994 no regían los australes.'],
  ])('no la manda si la moneda no vale (%#)', (fila, problema) => {
    const parsed = paySchema.safeParse(fila)
    expect(parsed.error?.issues.map(({ path, message }) => [path.join('.'), message])).toEqual([['moneda', problema]])
  })

  it('una planilla puede traer la moneda, con su nombre o con su signo', () => {
    expect(importPayRows('periodo;monto;moneda\n05/1988;3.500,00;Australes\n06/1984;27000;$a\n03/1992;900;')).toEqual([
      paga('1988-05', { monto: '3500.00', moneda: 'australes' }), paga('1984-06', { monto: '27000', moneda: 'pesos_argentinos' }), paga('1992-03', { monto: '900' }),
    ].map((fila) => expect.objectContaining({ periodo: fila.periodo, ...(fila.moneda ? { moneda: fila.moneda } : {}) })))
    expect(importPayRows('05/1988\t3500\tdependencia\tA')[0].moneda).toBe('australes')
    expect(() => importPayRows('periodo;monto;moneda\n05/1994;3500;australes')).toThrow('Fila de remuneraciones 1: En 05/1994 no regían los australes.')
    expect(() => importPayRows('periodo;monto;moneda\n05/1988;3500;reales')).toThrow('No reconocemos la moneda «reales»')
  })

  it('la demostración muestra el ejemplo de las monedas', () => {
    expect(initialExample(PEDIDO)).toBe('monedas_anteriores')
    expect(initialExample({ ...PEDIDO, remuneraciones: [{ periodo: '1991-12', monto: '500.00', moneda: 'pesos' }] })).not.toBe('monedas_anteriores')
  })
})

describe('La carga del caso', () => {
  function enLasRemuneraciones(...filas: PayInput[]) {
    const store = new CaseStore()
    loadIntoWizard(store, { ...PEDIDO, promedio_actualizado: undefined })
    store.load({ ...store.snapshot(), 'carga.paso': 2, 'carga.modo': 'mensual', 'carga.remuneraciones': filas.map((fila, id) => ({ ...fila, id })) })
    const user = conCaso(<CaseWizard onCalculated={vi.fn()} />, store)
    return { user, monedas: () => store.get<PayInput[]>('carga.remuneraciones')!.map(({ moneda }) => moneda) }
  }

  it('pregunta por las que no dicen su moneda y les pone la de su mes', async () => {
    const { user, monedas } = enLasRemuneraciones(paga('1988-05'), paga('1984-06'), paga('1992-03'))
    expect(screen.getByText('Hay 2 remuneraciones anteriores a 1992 y van en pesos.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Usar la moneda de cada mes' }))
    expect(monedas()).toEqual(['australes', 'pesos_argentinos', undefined])
    expect(screen.queryByRole('button', { name: 'Usar la moneda de cada mes' })).not.toBeInTheDocument()
    expect(screen.getByLabelText('Moneda de la remuneración 1')).toHaveValue('australes')
    expect(screen.queryByLabelText('Moneda de la remuneración 3')).not.toBeInTheDocument()
  })

  it('si ya están en pesos, lo deja dicho y no pregunta más', async () => {
    const { user, monedas } = enLasRemuneraciones(paga('1988-05'))
    await user.click(screen.getByRole('button', { name: 'No, ya está en pesos' }))
    expect(monedas()).toEqual(['pesos'])
    expect(screen.queryByText(/va en pesos\./)).not.toBeInTheDocument()
  })

  it.each([[paga('1992-01')], [paga('1991-12', { tipo: 'autonomo' })], [paga('1991-12', { moneda: 'australes' })], [paga('')]])('no pregunta con %j', (fila) => {
    enLasRemuneraciones(fila)
    expect(screen.queryByRole('button', { name: 'Usar la moneda de cada mes' })).not.toBeInTheDocument()
  })

  it('ofrece solo las monedas del mes', () => {
    enLasRemuneraciones(paga('1985-06', { moneda: '' }), paga('1988-05', { moneda: 'australes' }))
    const opciones = (n: number) => within(screen.getByLabelText(`Moneda de la remuneración ${n}`)).getAllByRole('option').map(({ textContent }) => textContent)
    expect(opciones(1)).toEqual(['Elegí la moneda', 'Pesos argentinos', 'Australes', 'Pesos: ya está convertida'])
    expect(opciones(2)).toEqual(['Australes', 'Pesos: ya está convertida'])
  })
})

describe('El retiro y la pensión', () => {
  function Ingreso({ alCambiar }: { alCambiar: (valor: IncomeBaseDraft) => void }) {
    const [value, setValue] = useState<IncomeBaseDraft>({ ...emptyIncomeBase, condicion_aportante: 'regular' })
    return <IncomeBaseFields value={value} errors={{}} onBusy={vi.fn()} onChange={(patch) => { const nuevo = { ...value, ...patch }; setValue(nuevo); alCambiar(nuevo) }} />
  }

  it('traen la moneda de la carga y la mandan', async () => {
    const store = new CaseStore()
    store.load({ 'carga.remuneraciones': [{ id: 0, ...paga('1991-06', { moneda: 'australes' }) }] })
    let valor = emptyIncomeBase
    const user = conCaso(<Ingreso alCambiar={(nuevo) => { valor = nuevo }} />, store)
    await user.click(screen.getByRole('button', { name: 'Usar las de la carga' }))
    expect(screen.getByLabelText('Moneda de la remuneración 1')).toHaveValue('australes')
    expect(incomeBaseSchema.parse(valor)).toMatchObject({ remuneraciones: [{ periodo: '1991-06', moneda: 'australes' }] })
    // Otra vez en pesos no es la misma fila.
    await user.selectOptions(screen.getByLabelText('Moneda de la remuneración 1'), 'pesos')
    expect(screen.getByRole('button', { name: 'Usar las de la carga' })).toBeInTheDocument()
  })
})

describe('El aviso del resultado', () => {
  const aviso = 'Una remuneración anterior a 1992 parece estar en la moneda de su época: $ 8.070.000,00 en 12/1991.'
  const calculation = {
    result: { ...RESULTADO, advertencias: [aviso] },
    request: { ...PEDIDO, remuneraciones: [paga('2005-01'), paga('1988-05', { moneda: 'australes' }), paga('1991-12')] } as CaseRequest,
  }

  it('lleva a la fila que hay que corregir', () => {
    const store = new CaseStore()
    store.load({ 'carga.remuneraciones': calculation.request.remuneraciones!.map((fila, id) => ({ ...fila, id })) })
    conCaso(<HaberInicialPage calculation={calculation} />, store)
    expect(screen.getByRole('link', { name: 'Elegir la moneda en la carga' })).toHaveAttribute('href', '/caso')
    expect(screen.queryByRole('link', { name: 'Abrir el conversor de monedas' })).not.toBeInTheDocument()
  })

  it('sin la fila en la carga, ofrece el conversor', () => {
    conCaso(<HaberInicialPage calculation={calculation} />)
    expect(screen.getByRole('link', { name: 'Abrir el conversor de monedas' })).toBeInTheDocument()
  })
})

describe('Lo que se entrega', () => {
  it('el expediente muestra lo cargado y lo que se toma, sin redondear', () => {
    conCaso(<RemuneracionesDelPromedio detalle={RESULTADO.detalle_promedio} solicitud={PEDIDO} />)
    const celdas = (mes: string) => within(screen.getByRole('row', { name: new RegExp(`^${mes}`) })).getAllByRole('cell').map(({ textContent }) => textContent)
    expect(celdas('06/1984').slice(0, 2)).toEqual(['$a 27.000,00', '$ 0,0027'])
    expect(celdas('12/1982')[4]).toBe('sin el SAC ($ ley 7.600.000,00)')
    expect(celdas('03/1992').slice(0, 2)).toEqual(['$ 900,00', '$ 900,00'])
    expect(screen.getByText(/se pasó a pesos con la paridad de cada cambio, sin redondear/)).toBeInTheDocument()
  })

  it.each([['efectivas', hojaRemuneraciones], ['calendario', hojaCalendarioRemuneraciones]])('la planilla (%s) también', (_nombre, hoja) => {
    const filas = hoja({ result: RESULTADO, request: PEDIDO }).data as ({ value?: unknown; format?: string } | null)[][]
    const de = (mes: string) => filas.find(([celda]) => celda?.value === mes)!
    expect(de('06/1984').slice(1, 4).map((celda) => celda?.value)).toEqual(['$a 27.000,00', '', 0.0027])
    expect(de('06/1984')[6]).toMatchObject({ value: 0.0027, format: '"$" #,##0.00##########' })
    expect(de('12/1982').slice(1, 3).map((celda) => celda?.value)).toEqual(['$ ley 22.800.000,00', '$ ley 7.600.000,00'])
    expect(de('03/1992')[1]).toMatchObject({ value: 900, format: '"$" #,##0.00' })
    expect(filas.some(([celda]) => String(celda?.value).startsWith('En 6 meses, lo declarado está en la moneda de su época.'))).toBe(true)
  })

  it('la comparación con ANSES muestra las dos', () => {
    const base = conciliacion.value as Conciliacion
    const [primero, ...otros] = base.meses!
    const resultadoConMoneda: Conciliacion = {
      ...base,
      meses: [{
        ...primero, periodo: '1984-06', estado: 'difiere', causa: 'remuneracion', detalle: 'La remuneración difiere.',
        calculado: { ...primero.calculado!, tomada: '0.00', tomada_exacta: '0.0027', originales: [{ moneda: 'pesos_argentinos', remuneracion: '27000.00', unidades_por_peso: '10000000' }] },
      }, ...otros],
    }
    conCaso(<ConciliacionResults resultado={resultadoConMoneda} vigente />)
    expect(screen.getByText('$a 27.000,00').closest('td')).toHaveTextContent('$ 0,0027$a 27.000,00')
    const meses = conciliacionReport(resultadoConMoneda, false).sheets.find(({ name }) => name === 'Meses')!
    expect(meses.rows[0].slice(5, 8)).toEqual(['$a 27.000,00', expect.anything(), '$ 0,0027'])
  })
})
