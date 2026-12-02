import { describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import badaroRequest from '../../../contracts/ejemplos/movilidad-badaro.solicitud.json'
import badaroResult from '../../../contracts/ejemplos/movilidad-badaro.resultado.json'
import { courtIntervalSchema } from '../../src/lib/courtIntervals'
import { CourtIntervals } from '../../src/features/movilidad/CourtIntervals'
import { MobilityResults } from '../../src/features/movilidad/MobilityResults'
import type { MovementResult } from '../../src/features/movilidad/movementDraft'

describe('F12 · fórmulas de movilidad anteriores a 2009', () => {
  it('el tramo del ejemplo dorado de Badaro es válido tal como lo manda el contrato', () => {
    const [tramo] = badaroRequest.value.tramos_sentencia
    expect(courtIntervalSchema.safeParse(tramo).success).toBe(true)
    expect(courtIntervalSchema.safeParse({ desde: '1995-04', hasta: '2008-12', formula: 'ley_24463' }).success).toBe(true)
  })

  it('un tramo Badaro fuera de 01/2002 a 12/2006 se marca antes de llamar a la API', () => {
    const parsed = courtIntervalSchema.safeParse({ desde: '2001-06', hasta: '2007-03', formula: 'badaro' })
    expect(parsed.success).toBe(false)
    const issues = parsed.error!.issues.map(({ path, message }) => [path.join('.'), message])
    expect(issues).toEqual([
      ['desde', 'Badaro rige solo entre 01/2002 y 12/2006.'],
      ['hasta', 'Badaro rige solo entre 01/2002 y 12/2006.'],
    ])
  })

  it('las dos fórmulas se eligen en el tramo y explican su vigencia', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    const intervals = [{ id: 0, desde: '2002-01', hasta: '2006-12', formula: 'badaro' }]
    render(<CourtIntervals intervals={intervals} errors={{}} disabled={false} description="Tramos" onChange={onChange} />)

    const select = screen.getByRole('combobox', { name: /Fórmula indicada/ })
    const options = within(select).getAllByRole('option').map(({ textContent }) => textContent)
    expect(options.slice(1, 3)).toEqual(['Ley 24.463', 'Badaro'])
    expect(select).toHaveAccessibleDescription(/solo entre 01\/2002 y 12\/2006/)

    await user.selectOptions(select, 'ley_24463')
    expect(onChange).toHaveBeenCalledWith([{ ...intervals[0], formula: 'ley_24463' }])
  })

  it('la evolución mensual nombra Badaro y Ley 24.463 en cada mes', () => {
    render(<MobilityResults legal={badaroResult.value as MovementResult} focusResult={false} />)
    const table = screen.getByRole('table', { name: 'Importes y fuentes por mes' })
    expect(within(table).getAllByText('Badaro').length).toBeGreaterThan(0)
    expect(within(table).getByRole('row', { name: /01\/2007/ })).toHaveTextContent('Ley 24.463')
    expect(within(table).getByRole('row', { name: /01\/2007/ })).toHaveTextContent('$ 2.423,45')
  })
})
