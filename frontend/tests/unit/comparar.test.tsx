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
const request: components['schemas']['HaberInicialSolicitud'] = {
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

  it('muestra la comparativa modular Oficial vs Judicial ISBIC, explica por qué coinciden en el mínimo y alterna pestañas', async () => {
    const user = userEvent.setup()
    const oficialMin: components['schemas']['HaberInicialResultado'] = {
      ...result,
      haber_inicial: '453796.70',
      promedio_actualizado: '70721.15',
      haber_minimo: '453796.70',
      haber_sin_topes: '215016.99',
      tope_aplicado: 'minimo',
    }
    const judicialMin: components['schemas']['HaberInicialResultado'] = {
      ...result,
      haber_inicial: '453796.70',
      promedio_actualizado: '91890.17',
      haber_minimo: '453796.70',
      haber_sin_topes: '217239.73',
      tope_aplicado: 'minimo',
    }
    render(
      <MemoryRouter>
        <HaberInicialPage
          calculation={{
            result: oficialMin,
            criterion: 'oficial',
            comparison: { criterion: 'judicial_isbic', result: judicialMin },
            request,
          }}
        />
      </MemoryRouter>,
    )

    expect(screen.getByText(/Mismo haber inicial por aplicación del haber mínimo/)).toBeInTheDocument()
    expect(screen.getByText(/eleva el promedio actualizado de \$ 70\.721,15 a \$ 91\.890,17/)).toBeInTheDocument()

    await user.click(screen.getByRole('tab', { name: 'Importes' }))
    expect(screen.getByRole('table', { name: 'Importes para la misma historia laboral' })).toBeInTheDocument()

    await user.click(screen.getByRole('tab', { name: 'Paso a paso' }))
    expect(screen.getByRole('table', { name: 'Trazabilidad de los dos criterios, paso por paso' })).toBeInTheDocument()

    await user.click(screen.getByRole('tab', { name: 'Trazabilidad ISBIC' }))
    expect(screen.getByRole('list', { name: 'Trazabilidad · Criterio judicial ISBIC' })).toBeInTheDocument()
  })
})
