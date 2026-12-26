import { describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import pagosRequest from '../../../contracts/ejemplos/liquidacion-pagos.solicitud.json'
import pagosResult from '../../../contracts/ejemplos/liquidacion-pagos.resultado.json'
import galletaResult from '../../../contracts/ejemplos/liquidacion-galleta.resultado.json'
import { LiquidationResults } from '../../src/features/liquidacion/LiquidationResults'
import { AporteInssjpSelector, PagosACuenta } from '../../src/features/liquidacion/PagosYAporte'
import {
  liquidationExample, parseLiquidation, MAX_PAGOS_A_CUENTA,
  type LiquidationDraft, type LiquidationRequest, type LiquidationResult,
} from '../../src/features/liquidacion/liquidationDraft'
import { liquidationReport } from '../../src/features/exportacion/reportData'

// T-75: pagos a cuenta y aporte al INSSJP en Liquidación, contra el ejemplo dorado de T-73.

const request = pagosRequest.value as LiquidationRequest
const result = pagosResult.value as LiquidationResult

function draftOf(body: LiquidationRequest): LiquidationDraft {
  return {
    ...body,
    incluir_aguinaldo: body.incluir_aguinaldo ?? true,
    tope_declarado_inconstitucional: body.tope_declarado_inconstitucional ?? false,
    cobrado: body.cobrado.map((payment, id) => ({ ...payment, id })),
    tramos_sentencia: [],
    pagos_reconocidos: [],
    pagos_a_cuenta: (body.pagos_a_cuenta ?? []).map((payment, id) => ({ ...payment, id })),
    aporte_inssjp: body.aporte_inssjp ?? '',
    registrar: {},
    fallo_abarca_subsidios: false,
  }
}

const issuesOf = (parsed: ReturnType<typeof parseLiquidation>) =>
  parsed.success ? [] : parsed.error.issues.map(({ path, message }) => [path.join('.'), message])

describe('T-75 · solicitud con pagos a cuenta y aporte al INSSJP', () => {
  it('manda los pagos y el aporte tal como el ejemplo del contrato', () => {
    const parsed = parseLiquidation(draftOf(request))
    expect(parsed.success && parsed.data).toEqual({ incluir_aguinaldo: true, tope_declarado_inconstitucional: false, ...request })
    expect(liquidationExample(request)).toBe('pagos_y_aporte_inssjp')
  })

  it('sin pagos ni aporte no los manda', () => {
    const base: LiquidationRequest = { ...request }
    delete base.pagos_a_cuenta
    delete base.aporte_inssjp
    const parsed = parseLiquidation(draftOf(base))
    expect(parsed.success && parsed.data).not.toHaveProperty('pagos_a_cuenta')
    expect(parsed.success && parsed.data).not.toHaveProperty('aporte_inssjp')
  })

  it('un concepto vacío no viaja', () => {
    const draft = draftOf(request)
    draft.pagos_a_cuenta = [{ id: 0, fecha: '2026-07-15', monto: '400000.00', concepto: '  ' }]
    const parsed = parseLiquidation(draft)
    expect(parsed.success && parsed.data.pagos_a_cuenta).toEqual([{ fecha: '2026-07-15', monto: '400000.00' }])
  })

  it('valida las fechas y la cantidad como la API', () => {
    const draft = draftOf(request)
    draft.pagos_a_cuenta = [
      { id: 0, fecha: '2026-12-01', monto: '1.00' },
      { id: 1, fecha: '2025-12-31', monto: '1.00' },
      { id: 2, fecha: '2026-08-01', monto: '0.00' },
    ]
    expect(issuesOf(parseLiquidation(draft))).toEqual(expect.arrayContaining([
      ['pagos_a_cuenta.0.fecha', 'El pago no puede ser posterior a la fecha de liquidación.'],
      ['pagos_a_cuenta.1.fecha', 'El pago no puede ser anterior al mes del alta.'],
      ['pagos_a_cuenta.2.monto', 'El pago a cuenta debe ser mayor a cero.'],
    ]))
    draft.pagos_a_cuenta = Array.from({ length: MAX_PAGOS_A_CUENTA + 1 }, (_, id) => ({ id, fecha: '2026-08-01', monto: '1.00' }))
    expect(issuesOf(parseLiquidation(draft))).toContainEqual(['pagos_a_cuenta', `Hasta ${MAX_PAGOS_A_CUENTA} pagos a cuenta.`])
  })
})

describe('T-75 · campos de la pantalla', () => {
  it('agrega pagos hasta el máximo que acepta la API', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    const rows = Array.from({ length: MAX_PAGOS_A_CUENTA }, (_, id) => ({ id, fecha: '', monto: '' }))
    const { rerender } = render(<PagosACuenta rows={[]} errors={{}} disabled={false} onChange={onChange} />)
    await user.click(screen.getByRole('button', { name: 'Agregar pago a cuenta' }))
    expect(onChange).toHaveBeenCalledWith([{ id: 0, fecha: '', monto: '', concepto: '' }])

    onChange.mockClear()
    rerender(<PagosACuenta rows={rows} errors={{}} disabled={false} onChange={onChange} />)
    await user.click(screen.getByRole('button', { name: 'Agregar pago a cuenta' }))
    expect(onChange).not.toHaveBeenCalled()
    expect(screen.getByText(`La API acepta hasta ${MAX_PAGOS_A_CUENTA} pagos.`)).toBeInTheDocument()
  })

  it('elige el aporte al INSSJP', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<AporteInssjpSelector value="" disabled={false} onChange={onChange} />)
    expect(screen.getByRole('radio', { name: /No descontar/ })).toBeChecked()
    await user.click(screen.getByRole('radio', { name: /^General: 3 %/ }))
    expect(onChange).toHaveBeenCalledWith('general')
  })
})

describe('T-75 · resultado', () => {
  it('el veredicto es el neto y la cadena muestra los importes de la API', () => {
    render(<LiquidationResults result={result} focusResult={false} />)
    const veredicto = screen.getByRole('heading', { name: 'Neto a cobrar' }).closest('.result-primary') as HTMLElement
    const cadena = within(veredicto).getByLabelText('Del total a lo que se cobra')
    expect(cadena).toHaveTextContent('Total de la liquidación$ 1.559.497,36')
    expect(cadena).toHaveTextContent('Pagos a cuenta− $ 650.000,00')
    expect(cadena).toHaveTextContent('Saldo$ 873.858,46')
    expect(cadena).toHaveTextContent('Aporte al INSSJP− $ 85.124,00')
  })

  it('muestra la imputación de cada pago y el aporte por mes', () => {
    render(<LiquidationResults result={result} focusResult={false} />)
    const pagos = screen.getByRole('table', { name: 'Imputación de cada pago a cuenta' })
    const filas = within(pagos).getAllByRole('row')
    expect(filas).toHaveLength(1 + 2 + 1)
    expect(filas[1]).toHaveTextContent('15/07/2026')
    expect(filas[1]).toHaveTextContent('Pago parcial de la sentencia')
    expect(filas[1]).toHaveTextContent('$ 44.091,70')
    expect(filas[1]).toHaveTextContent('$ 355.908,30')
    expect(screen.getAllByRole('button', { name: /^Pagos a cuenta/ })[0].closest('[data-ficha]')).toHaveAttribute('data-ficha', 'liquidacion-pagos-sec')

    const mensual = screen.getByRole('table', { name: 'Importes de la liquidación por mes' })
    expect(within(mensual).getByRole('columnheader', { name: 'Aporte INSSJP' })).toBeInTheDocument()
    expect(within(mensual).getByRole('row', { name: /Totales informados/ })).toHaveTextContent('$ 85.124,00')
  })

  it('sin pagos ni aporte, el veredicto sigue siendo el total', () => {
    render(<LiquidationResults result={galletaResult.value as LiquidationResult} focusResult={false} />)
    expect(screen.getByRole('heading', { name: 'Total de liquidación' })).toBeInTheDocument()
    expect(screen.queryByRole('table', { name: 'Imputación de cada pago a cuenta' })).toBeNull()
    expect(screen.queryByLabelText('Del total a lo que se cobra')).toBeNull()
  })

  it('el Excel suma los pagos, el saldo, el aporte y el neto', () => {
    const report = liquidationReport(result, false)
    const resumen = report.sheets[0].rows.map(([label]) => label)
    expect(resumen).toEqual(expect.arrayContaining(['Pagos a cuenta', 'Saldo a cobrar', 'Aporte al INSSJP', 'Neto a cobrar']))
    expect(report.sheets.map(({ name }) => name)).toContain('Pagos a cuenta')
    expect(report.sheets[1].headers).toContain('Aporte al INSSJP')
  })
})
