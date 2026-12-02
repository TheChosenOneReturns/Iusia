import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import haberResult from '../../../contracts/ejemplos/haber-inicial.resultado.json'
import type { components } from '../../src/api/schema'
import { CaseStore, CaseStoreContext } from '../../src/lib/caso/caseStore'
import { HaberInicialPage } from '../../src/features/haber-inicial/HaberInicialPage'

vi.mock('../../src/api/client', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../src/api/client')>(),
  apiEnv: { baseUrl: 'http://localhost:8000', mode: 'backend' },
}))

const calculateInitial = vi.fn()
vi.mock('../../src/features/haber-inicial/initialCalculation', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../src/features/haber-inicial/initialCalculation')>(),
  calculateInitial: (...args: unknown[]) => calculateInitial(...args),
}))

const result = haberResult.value as components['schemas']['HaberInicialResultado']
const request = {
  periodo_alta: '2026-11', fecha_cese: '2026-10-31', prestacion: 'jubilacion_ordinaria', criterio_actualizacion: 'oficial',
  afiliado: { sexo: 'varon', fecha_nacimiento: '1961-05-20' },
  servicios: [{ desde: '1990-01-01', hasta: '2026-10-31', tipo: 'dependencia', con_aportes: true }],
  remuneraciones: [{ periodo: '2026-10', monto: '2000.00', tipo: 'dependencia' }],
}

describe('Comparar criterios desde el resultado (DESIGN.md §3.6)', () => {
  it('pide los dos criterios con la misma solicitud y entrega el resultado al caso', async () => {
    const user = userEvent.setup()
    const store = new CaseStore()
    store.load({ 'carga.solicitud': request })
    const comparison = { result, criterion: 'oficial', comparison: { criterion: 'judicial_isbic', result } }
    calculateInitial.mockResolvedValue({ calculation: comparison })
    const onCalculated = vi.fn()
    render(
      <CaseStoreContext value={store}>
        <MemoryRouter><HaberInicialPage calculation={{ result, criterion: 'oficial' }} onCalculated={onCalculated} /></MemoryRouter>
      </CaseStoreContext>,
    )
    await user.click(screen.getByRole('button', { name: 'Comparar con Criterio judicial ISBIC' }))
    expect(calculateInitial).toHaveBeenCalledWith(request, true)
    expect(onCalculated).toHaveBeenCalledWith(comparison)
  })

  it('en modo simulación no ofrece comparar: el criterio no cambia nada', () => {
    const store = new CaseStore()
    store.load({ 'carga.solicitud': { ...request, remuneraciones: undefined, promedio_actualizado: '2000000.00' } })
    render(
      <CaseStoreContext value={store}>
        <MemoryRouter><HaberInicialPage calculation={{ result, criterion: 'oficial' }} onCalculated={vi.fn()} /></MemoryRouter>
      </CaseStoreContext>,
    )
    expect(screen.queryByRole('button', { name: /Comparar con/ })).not.toBeInTheDocument()
  })
})
