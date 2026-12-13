import { describe, expect, it } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import minimumRequest from '../../../contracts/ejemplos/movilidad-minimo-garantizado.solicitud.json'
import minimumResult from '../../../contracts/ejemplos/movilidad-minimo-garantizado.resultado.json'
import baseResult from '../../../contracts/ejemplos/liquidacion.resultado.json'
import baseRequest from '../../../contracts/ejemplos/liquidacion.solicitud.json'
import { MobilityResults } from '../../src/features/movilidad/MobilityResults'
import { movementSchema, type MovementResult } from '../../src/features/movilidad/movementDraft'
import { LiquidationResults } from '../../src/features/liquidacion/LiquidationResults'
import { liquidationSchema, type LiquidationResult } from '../../src/features/liquidacion/liquidationDraft'

describe('T-106 · haber mínimo garantizado (Ley 24.241 art. 125, criterio #105)', () => {
  it('la movilidad muestra el haber garantizado de los meses que quedan debajo del mínimo', () => {
    render(<MobilityResults legal={minimumResult.value as MovementResult} focusResult={false} />)

    const table = screen.getByRole('table')
    expect(within(table).getByRole('columnheader', { name: 'Haber garantizado', hidden: true })).toBeInTheDocument()
    // Julio 2005: la cadena da $ 330,00 y el mes paga el mínimo de $ 350,00.
    expect(within(table).getByRole('row', { name: /07\/2005/ })).toHaveTextContent(/\$ 330,00.*\$ 350,00\s*el mínimo/)
    // Antes, la cadena está sobre el mínimo y la columna no repite el haber.
    expect(within(table).getByRole('row', { name: /02\/2004/ })).toHaveTextContent('—')
    expect(screen.getByText('En 42 meses el haber quedó debajo del mínimo y se paga el mínimo.')).toBeInTheDocument()
  })

  it('sin el campo, la movilidad no suma la columna', () => {
    const result = minimumResult.value as MovementResult
    const plain: MovementResult = {
      ...result,
      meses_con_minimo: undefined,
      meses: result.meses.map((month) => ({ ...month, haber_minimo: undefined, haber_garantizado: undefined })),
    }
    render(<MobilityResults legal={plain} focusResult={false} />)

    expect(screen.queryByRole('columnheader', { name: 'Haber garantizado', hidden: true })).not.toBeInTheDocument()
    expect(screen.queryByText(/se paga el mínimo/)).not.toBeInTheDocument()
  })

  it('la solicitud lleva el campo solo si se marcó', () => {
    const base = { ...minimumRequest.value, tramos_sentencia: [], treinta_anios_efectivos: false }
    const con = movementSchema.parse({ ...base, minimo_garantizado: true })
    const sin = movementSchema.parse({ ...base, minimo_garantizado: false })
    expect(con.minimo_garantizado).toBe(true)
    expect(sin.minimo_garantizado).toBe(false)

    const liquidacion = { ...baseRequest.value, tramos_sentencia: [], fallo_abarca_subsidios: false, pagos_reconocidos: [], pagos_a_cuenta: [] }
    expect(liquidationSchema.parse({ ...liquidacion, minimo_garantizado: true })).toMatchObject({ minimo_garantizado: true })
    expect(liquidationSchema.parse({ ...liquidacion, minimo_garantizado: false })).not.toHaveProperty('minimo_garantizado')
    expect(liquidationSchema.parse(liquidacion)).not.toHaveProperty('minimo_garantizado')
  })

  it('la liquidación muestra el mínimo del mes y dice que rige cuando la API lleva el haber a él', () => {
    const result = baseResult.value as LiquidationResult
    const [month, ...rest] = result.meses
    const withMinimum = {
      ...result,
      meses: [{ ...month, haber_minimo: month.haber_reajustado }, ...rest.map((m) => ({ ...m, haber_minimo: '100.00' }))],
    }
    render(<LiquidationResults result={withMinimum} focusResult={false} />)

    const table = screen.getByRole('table', { name: 'Importes de la liquidación por mes' })
    expect(within(table).getByRole('columnheader', { name: 'Haber mínimo', hidden: true })).toBeInTheDocument()
    expect(within(table).getAllByRole('row')[1]).toHaveTextContent('Rige el haber mínimo')
  })
})
