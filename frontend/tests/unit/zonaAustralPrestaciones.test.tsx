import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import retiroRequest from '../../../contracts/ejemplos/retiro-invalidez-zona-austral.solicitud.json'
import retiroResult from '../../../contracts/ejemplos/retiro-invalidez-zona-austral.resultado.json'
import pensionRequest from '../../../contracts/ejemplos/pension-zona-austral.solicitud.json'
import pensionResult from '../../../contracts/ejemplos/pension-zona-austral.resultado.json'
import liquidacionRequest from '../../../contracts/ejemplos/liquidacion-zona-austral.solicitud.json'
import liquidacionResult from '../../../contracts/ejemplos/liquidacion-zona-austral.resultado.json'
import pensionSinZona from '../../../contracts/ejemplos/pension.resultado.json'
import type { components } from '../../src/api/schema'
import { liquidationReport } from '../../src/features/exportacion/reportData'
import { LiquidationResults } from '../../src/features/liquidacion/LiquidationResults'
import {
  liquidationExample, parseLiquidation, type LiquidationDraft, type LiquidationRequest, type LiquidationResult,
} from '../../src/features/liquidacion/liquidationDraft'
import { emptyIncomeBase } from '../../src/features/prestaciones/incomeBase'
import { emptyBeneficiary, pensionDraftSchema, pensionExample } from '../../src/features/prestaciones/pensionDraft'
import { PensionResult } from '../../src/features/prestaciones/PensionResult'
import { RetiroResult } from '../../src/features/prestaciones/RetiroPage'
import { retiroDraftSchema, retiroExample } from '../../src/features/prestaciones/retiroDraft'

// T-78: la zona austral en el retiro, la pensión y la liquidación, contra los ejemplos dorados de T-76.

type Retiro = components['schemas']['RetiroInvalidezResultado']
type Pension = components['schemas']['PensionResultado']

describe('T-78 · solicitudes', () => {
  it('el retiro manda la zona solo si se eligió y pide a Prism su ejemplo', () => {
    const details: Partial<typeof retiroRequest.value> = { ...retiroRequest.value }
    delete details.remuneraciones
    const income = { ...emptyIncomeBase, condicion_aportante: 'regular', ingreso_base: '2283962.89', mode: 'simulacion' }
    const parsed = retiroDraftSchema.safeParse({ details, income })
    expect(parsed.success && parsed.data.zona_austral).toBe('santa_cruz')
    const sinZona = retiroDraftSchema.safeParse({ details: { ...details, zona_austral: '' }, income })
    expect(sinZona.success && sinZona.data).not.toHaveProperty('zona_austral')
    expect(retiroExample({ zona_austral: 'santa_cruz' })).toBe('zona_austral')
    expect(retiroExample({ otras_prestaciones: '1000.00' })).toBe('con_otra_prestacion')
    expect(retiroExample({})).toBeUndefined()
  })

  it('la pensión manda la zona de cada beneficiario', () => {
    const value = pensionRequest.value
    const draft = {
      ...value,
      beneficiarios: value.beneficiarios.map((person) => ({ ...emptyBeneficiary, ...person, etiqueta: person.etiqueta })),
    }
    const parsed = JSON.parse(JSON.stringify(pensionDraftSchema.parse(draft)))
    expect(parsed.beneficiarios.map((person: { zona_austral?: string }) => person.zona_austral ?? null))
      .toEqual(['neuquen', 'neuquen', null, null, 'neuquen'])
    expect(pensionExample(parsed)).toBe('zona_austral')
    expect(pensionExample({ causante: { accedio_sin_moratoria: true }, beneficiarios: [{}] })).toBe('con_bono')
  })

  it('la liquidación manda la zona y elige su ejemplo', () => {
    const request = liquidacionRequest.value as LiquidationRequest
    const draft: LiquidationDraft = {
      periodo_alta: request.periodo_alta,
      fecha_reclamo: request.fecha_reclamo,
      fecha_liquidacion: request.fecha_liquidacion,
      haber_inicial_judicial: request.haber_inicial_judicial,
      incluir_aguinaldo: true,
      tope_declarado_inconstitucional: false,
      cobrado: request.cobrado.map((payment, id) => ({ ...payment, id })),
      tramos_sentencia: [],
      zona_austral: 'chubut',
    }
    const parsed = parseLiquidation(draft)
    expect(parsed.success && parsed.data.zona_austral).toBe('chubut')
    expect(parsed.success && liquidationExample(parsed.data)).toBe('zona_austral')
    const sinZona = parseLiquidation({ ...draft, zona_austral: '' })
    expect(sinZona.success && sinZona.data).not.toHaveProperty('zona_austral')
  })
})

describe('T-78 · resultados', () => {
  it('el retiro muestra la bonificación en el cobro del mes', () => {
    render(<MemoryRouter><RetiroResult result={retiroResult.value as Retiro} focusResult={false} /></MemoryRouter>)
    const cobro = screen.getByRole('table', { name: /bonificación por zona austral/ })
    expect(within(cobro).getByRole('row', { name: /Bonificación por zona austral/ })).toHaveTextContent('$ 639.509,61')
    expect(within(cobro).getByRole('row', { name: /Total del mes/ })).toHaveTextContent('$ 2.238.283,63')
    expect(screen.getByText('Cobro del mes de alta, con suplemento, bono y zona austral')).toBeInTheDocument()
  })

  it('la pensión muestra la bonificación de cada beneficiario y la del grupo', () => {
    render(<MemoryRouter><PensionResult result={pensionResult.value as Pension} focusResult={false} /></MemoryRouter>)
    const tabla = screen.getByRole('table', { name: 'Importe y derecho por beneficiario' })
    expect(within(tabla).getByRole('columnheader', { name: 'Zona austral' })).toBeInTheDocument()
    expect(within(tabla).getByRole('row', { name: /Cónyuge/ })).toHaveTextContent('$ 272.727,27Neuquén')
    expect(within(tabla).getByRole('row', { name: /Hijo 2/ })).toHaveTextContent('—')
    const cobro = screen.getByRole('table', { name: /Pensión del grupo/ })
    expect(within(cobro).getByRole('row', { name: /Bonificación por zona austral/ })).toHaveTextContent('$ 381.818,18')
    expect(within(cobro).getByRole('row', { name: /Total del mes/ })).toHaveTextContent('$ 1.881.818,18')
  })

  it('sin zona, la pensión no suma la columna', () => {
    render(<MemoryRouter><PensionResult result={pensionSinZona.value as Pension} focusResult={false} /></MemoryRouter>)
    const tabla = screen.getByRole('table', { name: 'Importe y derecho por beneficiario' })
    expect(within(tabla).queryByRole('columnheader', { name: 'Zona austral' })).toBeNull()
  })

  it('la liquidación informa la bonificación por mes y en el capital', () => {
    render(<LiquidationResults result={liquidacionResult.value as LiquidationResult} focusResult={false} />)
    const mensual = screen.getByRole('table', { name: 'Importes de la liquidación por mes' })
    expect(within(mensual).getByRole('columnheader', { name: 'Zona austral' })).toBeInTheDocument()
    expect(within(mensual).getByRole('row', { name: /Totales informados/ })).toHaveTextContent('$ 567.493,37')
    expect(screen.getByText(/de bonificación por zona austral\./)).toHaveTextContent('Incluye $ 567.493,37')
  })

  it('el Excel de la liquidación suma la columna y el total', () => {
    const report = liquidationReport(liquidacionResult.value as LiquidationResult, false)
    expect(report.sheets[0].rows.map(([label]) => label)).toContain('Bonificación por zona austral (dentro del capital)')
    expect(report.sheets[1].headers).toContain('Bonificación por zona austral')
  })
})
