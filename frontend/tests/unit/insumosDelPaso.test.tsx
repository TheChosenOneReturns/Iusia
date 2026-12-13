import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import haberFixture from '../../../contracts/ejemplos/haber-inicial.resultado.json'
import interesesFixture from '../../../contracts/ejemplos/intereses.resultado.json'
import type { components } from '../../src/api/schema'
import { StepTraceList } from '../../src/components/ui/TraceabilityPrimitives'
import { interestReport } from '../../src/features/exportacion/reportData'

type Paso = components['schemas']['Paso']
type InterestResult = components['schemas']['InteresesResultado']

describe('Valores de tabla de cada paso (T-117)', () => {
  it('dentro del paso, cada valor de tabla con su fila, su columna y su norma', async () => {
    const user = userEvent.setup()
    render(<StepTraceList steps={haberFixture.value.trazabilidad as Paso[]} />)

    const pasos = screen.getByRole('list', { name: 'Pasos del cálculo' })
    const titulo = within(pasos).getByText('Prestación Básica Universal (PBU)')
    await user.click(titulo)

    const paso = titulo.closest('details') as HTMLElement
    const [fila] = within(paso).getAllByRole('listitem')
    expect(within(fila).getByText('PBU')).toBeVisible()
    expect(within(fila).getByText('$ 203.182,22')).toBeVisible()
    expect(fila).toHaveTextContent('montos_mensuales.csv, fila 2026-11, columna pbu')
    expect(within(fila).getByRole('link', { name: 'Res. ANSES 304/2026' })).toHaveAttribute(
      'href', 'https://www.argentina.gob.ar/normativa/nacional/norma-431696/texto',
    )
    expect(fila).toHaveTextContent('Boletín Oficial del 28/10/2026')
  })

  it('un paso sin tablas no muestra la lista', async () => {
    const user = userEvent.setup()
    const { container } = render(<StepTraceList steps={haberFixture.value.trazabilidad as Paso[]} />)

    await user.click(screen.getByText('Promedio de remuneraciones actualizado'))
    const paso = screen.getByText('Promedio de remuneraciones actualizado').closest('details') as HTMLElement
    expect(paso.querySelector('.paso-insumos')).toBeNull()
    expect(container.querySelectorAll('.paso-insumos')).toHaveLength(2) // la PBU y los topes
  })

  it('la planilla suma la columna «Valores de tabla»', () => {
    const traza = interestReport(interesesFixture.value as InterestResult, false).sheets.find((s) => s.name === 'Trazabilidad')

    expect(traza?.headers.at(-1)).toBe('Valores de tabla')
    expect(traza?.rows[0].at(-1)).toMatch(/^Tasa pasiva acumulada a la liquidación: [\d.]+ \(tasa_pasiva_bcra\.csv, fila 2026-11-30, columna valor\)$/)
  })
})
