import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import pensionResultado from '../../../contracts/ejemplos/pension-simultaneos.resultado.json'
import pensionSolicitud from '../../../contracts/ejemplos/pension-simultaneos.solicitud.json'
import enActividad from '../../../contracts/ejemplos/pension-en-actividad.solicitud.json'
import jubilado from '../../../contracts/ejemplos/pension.resultado.json'
import retiroResultado from '../../../contracts/ejemplos/retiro-invalidez.resultado.json'
import type { components } from '../../src/api/schema'
import { PensionResult } from '../../src/features/prestaciones/PensionResult'
import { pensionExample } from '../../src/features/prestaciones/pensionDraft'
import { RetiroResult } from '../../src/features/prestaciones/RetiroPage'

// T-162: los reclamos posibles en el retiro y en la pensión, con los ejemplos del contrato.

type Pension = components['schemas']['PensionResultado']
type Retiro = components['schemas']['RetiroInvalidezResultado']
const pension = pensionResultado.value as unknown as Pension
const retiro = retiroResultado.value as unknown as Retiro

describe('Reclamos posibles en la pensión', () => {
  it('muestra «Lohle» sobre la pensión del grupo, con su ancla', () => {
    render(<MemoryRouter><PensionResult result={pension} focusResult={false} /></MemoryRouter>)
    const seccion = screen.getByRole('region', { name: 'Reclamos posibles' })
    expect(seccion).toHaveAttribute('id', 'pension-reclamos-section')
    expect(seccion).toHaveTextContent('Topes que se aplicaron a esta pensión')
    const lohle = within(seccion).getByRole('article', { name: 'Sin el tope a la suma de trabajos simultáneos' })
    expect(within(lohle).getByText('Pensión del grupo sin el tope')).toBeVisible()
    expect(within(lohle).getByText('$ 2.964.499,90')).toBeVisible()
    expect(within(lohle).getByText('Quita sobre la pensión')).toBeVisible()
    expect(within(lohle).getByText(/«Lohle, María Teresa Inés/)).toBeVisible()
    expect(screen.getByRole('button', { name: /^Reclamos/ }).closest('[data-ficha]')).toHaveAttribute('data-ficha', 'pension-reclamos-section')
  })

  it('sin ningún tope que cuestionar, no hay sección ni ancla', () => {
    render(<MemoryRouter><PensionResult result={jubilado.value as unknown as Pension} focusResult={false} /></MemoryRouter>)
    expect(screen.queryByRole('region', { name: 'Reclamos posibles' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Reclamos/ })).not.toBeInTheDocument()
  })

  it('la demostración muestra el ejemplo cuando el causante tenía más de un trabajo a la vez', () => {
    expect(pensionExample(pensionSolicitud.value as never)).toBe('dos_trabajos_simultaneos')
    expect(pensionExample(enActividad.value as never)).toBeUndefined()
  })
})

describe('Reclamos posibles en el retiro', () => {
  it('muestra el tope a la remuneración actualizada sobre el haber', () => {
    render(<MemoryRouter><RetiroResult result={retiro} focusResult={false} /></MemoryRouter>)
    const tarjeta = screen.getByRole('article', { name: 'Sin el tope a la remuneración actualizada' })
    expect(within(tarjeta).getByText('$ 1.598.774,02')).toBeVisible()
    expect(within(tarjeta).getByText('Quita sobre el haber')).toBeVisible()
    expect(within(tarjeta).getByText(/máxima de la invalidez/)).toBeVisible()
  })

  it('en el expediente, los identificadores de cada resultado no se repiten', () => {
    const { container } = render(
      <MemoryRouter>
        <RetiroResult result={retiro} focusResult={false} />
        <PensionResult result={pension} focusResult={false} />
      </MemoryRouter>,
    )
    const ids = [...container.querySelectorAll('[id*="reclamos"]')].map(({ id }) => id)
    expect(ids.length).toBeGreaterThan(4)
    expect(new Set(ids).size).toBe(ids.length)
  })
})
