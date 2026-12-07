import { describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import titleRequest from '../../../contracts/ejemplos/movilidad-titulo.solicitud.json'
import titleResult from '../../../contracts/ejemplos/movilidad-titulo.resultado.json'
import badaroRequest from '../../../contracts/ejemplos/liquidacion-badaro.solicitud.json'
import badaroResult from '../../../contracts/ejemplos/liquidacion-badaro.resultado.json'
import galletaRequest from '../../../contracts/ejemplos/liquidacion-galleta.solicitud.json'
import galletaResult from '../../../contracts/ejemplos/liquidacion-galleta.resultado.json'
import curveRequest from '../../../contracts/ejemplos/liquidacion-ley-27426.solicitud.json'
import curveResult from '../../../contracts/ejemplos/liquidacion-ley-27426.resultado.json'
import baseResult from '../../../contracts/ejemplos/liquidacion.resultado.json'
import { courtIntervalSchema, type CourtIntervalRow } from '../../src/lib/courtIntervals'
import { CourtIntervals } from '../../src/features/movilidad/CourtIntervals'
import { MobilityResults } from '../../src/features/movilidad/MobilityResults'
import { movementExample, type MovementResult } from '../../src/features/movilidad/movementDraft'
import { LiquidationResults } from '../../src/features/liquidacion/LiquidationResults'
import {
  importPayments, liquidationExample, parseLiquidation,
  type LiquidationDraft, type LiquidationRequest, type LiquidationResult,
} from '../../src/features/liquidacion/liquidationDraft'
import { liquidationReport, movementReport } from '../../src/features/exportacion/reportData'

// T-54 (#174): movilidad y liquidación judicial avanzadas contra los ejemplos dorados de T-46.

const issuesOf = (result: { success: boolean; error?: { issues: { path: (string | number)[]; message: string }[] } }) =>
  result.error?.issues.map(({ path, message }) => [path.join('.'), message]) ?? []

/** El borrador de la pantalla con lo que manda un ejemplo; `registrar` abre las columnas aparte del haber. */
function draftOf(request: LiquidationRequest, registrar: LiquidationDraft['registrar'] = {}): LiquidationDraft {
  return {
    ...request,
    incluir_aguinaldo: request.incluir_aguinaldo ?? true,
    tope_declarado_inconstitucional: request.tope_declarado_inconstitucional ?? false,
    cobrado: request.cobrado.map((payment, id) => ({ ...payment, id })),
    tramos_sentencia: (request.tramos_sentencia ?? []).map((interval, id) => ({ ...interval, id })),
    pagos_reconocidos: (request.pagos_reconocidos ?? []).map((payment, id) => ({ ...payment, id })),
    pagos_a_cuenta: (request.pagos_a_cuenta ?? []).map((payment, id) => ({ ...payment, id })),
    aporte_inssjp: request.aporte_inssjp ?? '',
    registrar,
  }
}

/** Lo que la pantalla agrega siempre: los dos interruptores con su valor por defecto. */
const withDefaults = (request: LiquidationRequest) => ({ incluir_aguinaldo: true, tope_declarado_inconstitucional: false, ...request })

describe('T-54 · tramos de sentencia: índice de Badaro y regla del título', () => {
  it('el tramo de la regla del título del ejemplo dorado sale tal como lo pide el contrato', () => {
    const [tramo] = titleRequest.value.tramos_sentencia
    const parsed = courtIntervalSchema.safeParse({ ...tramo, ajustes: [{ periodo: '1994-04', porcentaje: '3,28' }] })
    expect(parsed.success && parsed.data).toEqual(tramo)
  })

  it('Badaro con el índice del INDEC viaja; con la pauta de ANSES, que es la de la API, no', () => {
    const [tramo] = badaroRequest.value.tramos_sentencia
    expect(courtIntervalSchema.parse(tramo)).toEqual(tramo)
    expect(courtIntervalSchema.parse({ ...tramo, indice_badaro: 'pauta_anses' })).toEqual({ desde: '2002-01', hasta: '2006-12', formula: 'badaro' })
  })

  it('una fórmula no manda los campos de otra aunque queden guardados en la fila', () => {
    const leftovers = { indice_badaro: 'indec', norma: 'Regla', fuente: 'Fallo', ajustes: [{ periodo: '2021-03', porcentaje: '1' }] } as const
    expect(courtIntervalSchema.parse({ desde: '2021-01', hasta: '2024-06', formula: 'ley_27426', ...leftovers }))
      .toEqual({ desde: '2021-01', hasta: '2024-06', formula: 'ley_27426' })
    expect(courtIntervalSchema.parse({ desde: '2002-01', hasta: '2006-12', formula: 'badaro', ...leftovers }))
      .toEqual({ desde: '2002-01', hasta: '2006-12', formula: 'badaro', indice_badaro: 'indec' })
  })

  it('la regla del título pide norma y fuente, y ajustes dentro del tramo, sin repetir y no negativos', () => {
    const parsed = courtIntervalSchema.safeParse({
      desde: '1994-01', hasta: '1995-03', formula: 'titulo', norma: ' ', fuente: '',
      ajustes: [
        { periodo: '1994-04', porcentaje: '3,28' },
        { periodo: '1994-04', porcentaje: '1' },
        { periodo: '1995-04', porcentaje: '2' },
        { periodo: '1994-09', porcentaje: '-1' },
      ],
    })
    expect(issuesOf(parsed)).toEqual([
      ['norma', 'Copiá la regla que fija la sentencia, como querés verla en cada mes.'],
      ['fuente', 'Indicá de dónde sale la regla: sentencia, fecha y considerando.'],
      ['ajustes.3.porcentaje', 'Ingresá un porcentaje de cero o más, sin el signo %, por ejemplo 3,28.'],
      ['ajustes.1.periodo', 'Ya hay un ajuste en ese mes del tramo.'],
      ['ajustes.2.periodo', 'El ajuste debe caer dentro del tramo.'],
    ])
  })

  it('una regla sin ajustes en el tramo no manda la lista vacía', () => {
    expect(courtIntervalSchema.parse({ desde: '1994-01', hasta: '1994-03', formula: 'titulo', norma: 'Sin ajustes', fuente: 'Fallo', ajustes: [] }))
      .toEqual({ desde: '1994-01', hasta: '1994-03', formula: 'titulo', norma: 'Sin ajustes', fuente: 'Fallo' })
  })

  it('con Badaro se elige el índice: la pauta de ANSES viene elegida', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    const intervals: CourtIntervalRow[] = [{ id: 0, desde: '2002-01', hasta: '2006-12', formula: 'badaro' }]
    render(<CourtIntervals intervals={intervals} errors={{}} disabled={false} description="Tramos" onChange={onChange} />)

    const index = screen.getByRole('combobox', { name: 'Índice de salarios' })
    expect(index).toHaveValue('pauta_anses')
    expect(index).toHaveAccessibleDescription(/enero del año siguiente/)
    await user.selectOptions(index, 'indec')
    expect(onChange).toHaveBeenCalledWith([{ ...intervals[0], indice_badaro: 'indec' }])
    expect(screen.queryByRole('textbox', { name: /Regla del título/ })).not.toBeInTheDocument()
  })

  it('con la regla del título se cargan la regla, la fuente y los ajustes, con el error en cada campo', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    const intervals: CourtIntervalRow[] = [{
      id: 0, desde: '1994-01', hasta: '1995-03', formula: 'titulo', norma: '', fuente: '',
      ajustes: [{ id: 0, periodo: '1995-04', porcentaje: '3,28' }],
    }]
    render(<CourtIntervals intervals={intervals} errors={{ 'tramos_sentencia.0.ajustes.0.periodo': 'El ajuste debe caer dentro del tramo.' }}
      disabled={false} description="Tramos" onChange={onChange} />)

    expect(screen.getByRole('combobox', { name: /Fórmula indicada/ })).toHaveValue('titulo')
    expect(screen.getByRole('textbox', { name: /Regla del título/ })).toBeRequired()
    expect(screen.getByRole('textbox', { name: /Fuente de la regla/ })).toBeRequired()
    const month = screen.getByLabelText(/^Mes del ajuste 1/)
    expect(month).toHaveAttribute('aria-invalid', 'true')
    expect(month).toHaveAccessibleDescription('El ajuste debe caer dentro del tramo.')

    await user.click(screen.getByRole('button', { name: 'Agregar ajuste' }))
    expect(onChange).toHaveBeenLastCalledWith([{ ...intervals[0], ajustes: [...intervals[0].ajustes!, { id: 1, periodo: '', porcentaje: '' }] }])
    await user.click(screen.getByRole('button', { name: 'Quitar ajuste 1' }))
    expect(onChange).toHaveBeenLastCalledWith([{ ...intervals[0], ajustes: [] }])
  })

  it('en la demostración, la sentencia pide el ejemplo de Prism de su fórmula', () => {
    expect(movementExample(titleRequest.value.tramos_sentencia as Parameters<typeof movementExample>[0])).toBe('regla_del_titulo')
    expect(movementExample([{ desde: '2002-01', hasta: '2006-12', formula: 'badaro' }])).toBe('badaro')
    expect(movementExample([{ desde: '2021-01', hasta: '2024-06', formula: 'ley_27426' }])).toBeUndefined()
    expect(movementExample()).toBeUndefined()
  })

  it('antes de abril 1995 muestra solo el escenario de la sentencia, sin gráfico y con la regla en cada mes', () => {
    render(<MobilityResults judicial={titleResult.value as MovementResult} focusResult={false} />)
    expect(screen.getByRole('heading', { name: 'Con tramos de sentencia' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Criterio legal' })).not.toBeInTheDocument()
    expect(screen.queryByText('Evolución mensual del haber')).not.toBeInTheDocument()
    const april = within(screen.getByRole('table', { name: 'Importes y fuentes por mes' })).getByRole('row', { name: /04\/1994/ })
    expect(april).toHaveTextContent('Regla del título')
    expect(april).toHaveTextContent('3,28 % en abril de cada año (criterio Chocobar)')
    expect(april).toHaveTextContent('$ 464,76')

    const report = movementReport(undefined, titleResult.value as MovementResult, false)
    expect(report.filename).toBe('iusia-movilidad-1995-06.xlsx')
    expect(report.sheets[1].rows.every(([scenario]) => scenario === 'Con tramos de sentencia')).toBe(true)
  })
})

describe('T-54 · liquidación: subsidios, suplemento y pagos reconocidos', () => {
  it('Galleta: el suplemento, los subsidios y el fallo que los abarca viajan como en el ejemplo dorado', () => {
    const parsed = parseLiquidation(draftOf(galletaRequest.value as LiquidationRequest, { suplemento: true, subsidios: true }))
    expect(parsed.success && parsed.data).toEqual(withDefaults(galletaRequest.value as LiquidationRequest))
    expect(liquidationExample(parsed.data!)).toBe('galleta')
  })

  it('la curva de la sentencia: subsidios sin suplemento piden su ejemplo de Prism', () => {
    const parsed = parseLiquidation(draftOf(curveRequest.value as LiquidationRequest, { subsidios: true }))
    expect(parsed.success && parsed.data).toEqual(withDefaults(curveRequest.value as LiquidationRequest))
    expect(liquidationExample(parsed.data!)).toBe('ley_27426_curva_judicial')
  })

  it('Badaro con el INDEC y un pago reconocido viajan como en el ejemplo dorado', () => {
    const parsed = parseLiquidation(draftOf(badaroRequest.value as LiquidationRequest))
    expect(parsed.success && parsed.data).toEqual(withDefaults(badaroRequest.value as LiquidationRequest))
    expect(liquidationExample(parsed.data!)).toBe('badaro_indec')
  })

  it('una columna apagada no valida ni viaja, y sin subsidios no viaja que el fallo los abarca', () => {
    const draft = draftOf(galletaRequest.value as LiquidationRequest, { suplemento: false, subsidios: false })
    draft.cobrado[0] = { ...draft.cobrado[0], suplemento: '-1' }
    const parsed = parseLiquidation(draft)
    expect(parsed.success).toBe(true)
    expect(parsed.data).not.toHaveProperty('fallo_abarca_subsidios')
    expect(parsed.data!.cobrado.every((payment) => !('suplemento' in payment) && !('subsidios' in payment))).toBe(true)
    expect(liquidationExample(parsed.data!)).toBeUndefined()
  })

  it('un importe aparte vacío no viaja, el cero sí, y uno negativo se marca en su fila', () => {
    const draft = draftOf(galletaRequest.value as LiquidationRequest, { suplemento: true, subsidios: true })
    draft.cobrado[1] = { ...draft.cobrado[1], suplemento: '0', subsidios: '' }
    draft.cobrado[2] = { ...draft.cobrado[2], subsidios: '-5' }
    const invalid = parseLiquidation(draft)
    expect(issuesOf(invalid)).toEqual([['cobrado.2.subsidios', 'Ingresá un importe de cero o más, sin separador de miles y con hasta dos decimales.']])

    draft.cobrado[2] = { ...draft.cobrado[2], subsidios: '26644,15' }
    const parsed = parseLiquidation(draft)
    expect(parsed.data!.cobrado[1]).toEqual({ periodo: '2024-03', monto: '168476.58', suplemento: '0.00' })
    expect(parsed.data!.cobrado[2]).toEqual({ periodo: '2024-04', monto: '214639.16', subsidios: '26644.15' })
  })

  it('cada pago reconocido va en un mes percibido, uno por mes, mayor a cero y con su concepto', () => {
    const draft = draftOf(badaroRequest.value as LiquidationRequest)
    draft.pagos_reconocidos = [
      { id: 0, periodo: '2006-12', monto: '150', concepto: 'Acuerdo' },
      { id: 1, periodo: '2006-12', monto: '10', concepto: 'Otro' },
      { id: 2, periodo: '2008-01', monto: '0', concepto: ' ' },
    ]
    expect(issuesOf(parseLiquidation(draft))).toEqual([
      ['pagos_reconocidos.2.monto', 'El pago reconocido debe ser mayor a cero.'],
      ['pagos_reconocidos.2.concepto', 'Indicá qué se pagó: reajuste administrativo, pago parcial o acuerdo.'],
      ['pagos_reconocidos.1.periodo', 'Ya hay un pago reconocido en ese mes.'],
      ['pagos_reconocidos.2.periodo', 'Ese mes no está entre los haberes percibidos.'],
    ])
  })

  it('un borrador guardado antes de T-54 sigue mandando la solicitud de siempre', () => {
    const draft = draftOf(badaroRequest.value as LiquidationRequest)
    const old = Object.fromEntries(Object.entries(draft).filter(([key]) => key !== 'registrar' && key !== 'pagos_reconocidos')) as LiquidationDraft
    const parsed = parseLiquidation({ ...old, tramos_sentencia: [] })
    expect(parsed.success).toBe(true)
    expect(Object.keys(parsed.data!).sort()).toEqual([
      'cobrado', 'fecha_liquidacion', 'fecha_reclamo', 'haber_inicial_judicial', 'incluir_aguinaldo', 'periodo_alta', 'tope_declarado_inconstitucional',
    ])
  })

  it('el CSV de haberes lee suplemento y subsidios si vienen, y vacío es que no se cobró nada aparte', () => {
    expect(importPayments('periodo;monto;suplemento;subsidios\n2024-02;132470,97;15129,03;28241,64\n2024-03;168476.58;;35968.72')).toEqual([
      { periodo: '2024-02', monto: '132470.97', suplemento: '15129.03', subsidios: '28241.64' },
      { periodo: '2024-03', monto: '168476.58', subsidios: '35968.72' },
    ])
    expect(() => importPayments('periodo;monto;subsidios\n2024-02;100;-1')).toThrow('Fila de haberes 1: Ingresá un importe de cero o más')
  })
})

describe('T-54 · resultado de la liquidación judicial', () => {
  const headers = () => within(screen.getByRole('table', { name: 'Importes de la liquidación por mes' }))
    .getAllByRole('columnheader', { hidden: true }).map(({ textContent }) => textContent)
  const row = (period: RegExp) => within(screen.getByRole('table', { name: 'Importes de la liquidación por mes' })).getByRole('row', { name: period })

  it('Galleta: la curva, el piso legal que rige y los descuentos de suplemento y subsidios, mes a mes', () => {
    render(<LiquidationResults result={galletaResult.value as LiquidationResult} focusResult={false} />)
    expect(headers()).toEqual([
      'Período', 'Percibido', 'Curva de la sentencia', 'Piso legal', 'Reajustado', 'Suplemento descontado', 'Subsidios descontados',
      'Diferencia', 'Coeficiente de interés', 'Intereses', 'Total', 'Condición',
    ])
    expect(row(/03\/2024/)).toHaveTextContent(/\$ 216\.787,81.*\$ 220\.405,22.*\$ 220\.405,22\s*Rige el piso legal/)
    expect(row(/02\/2024/)).toHaveTextContent('$ 15.129,03')
    expect(row(/02\/2024/)).toHaveTextContent('$ 25.701,79de $ 28.241,64 cobrados')
    expect(row(/07\/2024/)).toHaveTextContent('$ 0,00de $ 15.431,40 cobrados')
    const totals = screen.getByRole('table', { name: 'Importes de la liquidación por mes' }).querySelector('tfoot tr')!
    expect([...totals.children].map(({ textContent }) => textContent)).toEqual([
      'Totales informados', '—', '—', '—', '—', '—', '—', '$ 292.577,81', '—', '$ 240.173,40', '$ 532.751,21', '',
    ])
  })

  it('la curva de la sentencia rige cuando supera al piso legal', () => {
    render(<LiquidationResults result={curveResult.value as LiquidationResult} focusResult={false} />)
    expect(row(/02\/2024/)).toHaveTextContent(/\$ 179\.904,12.*\$ 173\.301,79.*\$ 179\.904,12\s*Rige la sentencia/)
    expect(row(/04\/2024/)).toHaveTextContent('Rige el piso legal')
  })

  it('Badaro: el pago reconocido se ve en su mes y en el detalle, una sola vez', async () => {
    const user = userEvent.setup()
    render(<LiquidationResults result={badaroResult.value as LiquidationResult} focusResult={false} />)
    expect(headers()).toEqual([
      'Período', 'Percibido', 'Curva de la sentencia', 'Reajustado', 'Pago reconocido', 'Diferencia', 'Coeficiente de interés', 'Intereses', 'Total', 'Condición',
    ])
    expect(row(/12\/2006/)).toHaveTextContent(/\$ 150,00.*\$ 287,97/)
    expect(row(/11\/2006/)).toHaveTextContent('—')
    await user.click(screen.getByRole('button', { name: 'Ver detalle de 12/2006' }))
    const sheet = screen.getByRole('dialog', { name: '12/2006' })
    expect(within(sheet).getByText('Pago reconocido descontado').nextElementSibling).toHaveTextContent('$ 150,00')
    expect(within(sheet).getByText('Curva de la sentencia')).toBeInTheDocument()
  })

  it('sin datos de T-46 la tabla queda como antes', () => {
    render(<LiquidationResults result={baseResult.value as LiquidationResult} focusResult={false} />)
    expect(headers()).toEqual(['Período', 'Percibido', 'Reajustado', 'Diferencia', 'Coeficiente de interés', 'Intereses', 'Total', 'Condición'])
    expect(screen.queryByText(/^Rige /)).not.toBeInTheDocument()
  })

  it('el Excel suma las columnas que trae la API y nada más', () => {
    const galleta = liquidationReport(galletaResult.value as LiquidationResult, false).sheets[1]
    expect(galleta.headers).toEqual([
      'Período', 'Percibido', 'Curva de la sentencia', 'Piso legal', 'Suplemento cobrado', 'Suplemento descontado',
      'Subsidios y bonos cobrados', 'Subsidios descontados', 'Reajustado', 'Diferencia', 'Coeficiente de interés', 'Intereses', 'Total',
      'Prescripto', 'Tope aplicado',
    ])
    expect(galleta.rows[1].slice(4, 6)).toEqual(['', ''])
    expect(galleta.widths).toHaveLength(galleta.headers.length)
    expect(liquidationReport(baseResult.value as LiquidationResult, false).sheets[1].headers).toEqual([
      'Período', 'Percibido', 'Reajustado', 'Diferencia', 'Coeficiente de interés', 'Intereses', 'Total', 'Prescripto', 'Tope aplicado',
    ])
  })
})
