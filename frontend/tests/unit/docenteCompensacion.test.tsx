import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import compensationRequest from '../../../contracts/ejemplos/haber-inicial-docente-compensacion.solicitud.json'
import compensationResult from '../../../contracts/ejemplos/haber-inicial-docente-compensacion.resultado.json'
import deductionRequest from '../../../contracts/ejemplos/haber-inicial-docente-deduccion.solicitud.json'
import prorationRequest from '../../../contracts/ejemplos/haber-inicial-docente-prorrateo.solicitud.json'
import type { components } from '../../src/api/schema'
import type { CaseRequest } from '../../src/features/caso/caseDraft'
import { cargoRules } from '../../src/features/caso/specialRegime'
import { HaberInicialPage } from '../../src/features/haber-inicial/HaberInicialPage'
import { initialExample } from '../../src/features/haber-inicial/initialCalculation'

const request = compensationRequest.value as CaseRequest

describe('T-186 · docente que compensa con la edad', () => {
  it('la demostración distingue la compensación, el prorrateo y los cargos con deducción', () => {
    expect(initialExample(request)).toBe('docente_con_compensacion')
    expect(initialExample(prorationRequest.value as CaseRequest)).toBe('docente_con_prorrateo')
    expect(initialExample(deductionRequest.value as CaseRequest)).toBe('docente_con_deduccion')
  })

  it('muestra el año que compensa la edad y el aviso con la base de la circular', () => {
    render(<MemoryRouter><HaberInicialPage calculation={{ result: compensationResult.value as components['schemas']['HaberInicialResultado'], request }} /></MemoryRouter>)
    const requirements = screen.getByRole('region', { name: 'Requisitos' })
    expect(requirements).toHaveTextContent('24 años, 20 frente a alumnos, más 1 por exceso de edad')
    expect(requirements).not.toHaveTextContent('No cumple')
    expect(screen.getByText(/Vicedirector \(8 meses\).*la base sería \$ 1\.500\.000,00/)).toBeInTheDocument()
    expect(screen.getAllByText('La edad compensa años docentes').length).toBeGreaterThan(0)
  })

  it('la carga por cargos pide el anterior si el del cese tiene menos de 12 meses', () => {
    expect(cargoRules.docente).toContain('menos de 12 meses')
  })
})
