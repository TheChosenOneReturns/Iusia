import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import publishedAmounts from '../../../contracts/ejemplos/montos-2026-11.json'
import zonaRequest from '../../../contracts/ejemplos/haber-inicial-zona-austral.solicitud.json'
import zonaResult from '../../../contracts/ejemplos/haber-inicial-zona-austral.resultado.json'
import movementRequest from '../../../contracts/ejemplos/movilidad-zona-austral.solicitud.json'
import movementResult from '../../../contracts/ejemplos/movilidad-zona-austral.resultado.json'
import type { components } from '../../src/api/schema'
import { apiClient } from '../../src/api/client'
import { detailsSchema, payDetailsSchema, prepareCase, servicesSchema } from '../../src/features/caso/caseDraft'
import { initialReport } from '../../src/features/exportacion/reportData'
import { initialExample, type InitialCalculation } from '../../src/features/haber-inicial/initialCalculation'
import { HaberInicialPage } from '../../src/features/haber-inicial/HaberInicialPage'
import { MobilityResults } from '../../src/features/movilidad/MobilityResults'
import { compareMovement, movementExample, movementSchema, type MovementResult } from '../../src/features/movilidad/movementDraft'

vi.mock('../../src/api/client', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../src/api/client')>(),
  apiEnv: { mode: 'real' },
  getLatestPublishedAmounts: vi.fn(async () => publishedAmounts.value),
  apiClient: { GET: vi.fn(async () => ({ data: undefined })), POST: vi.fn() },
}))

type HaberInicialResultado = components['schemas']['HaberInicialResultado']
const result = zonaResult.value as HaberInicialResultado

function withProviders(ui: React.ReactNode) {
  return (
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>
  )
}

describe('Zona austral (T-67)', () => {
  const details = {
    periodo_alta: '2026-11', fecha_cese: '2026-10-31', prestacion: 'jubilacion_ordinaria', criterio_actualizacion: 'oficial',
    afiliado: { sexo: 'varon', fecha_nacimiento: '1961-05-20' },
  } as const
  const services = servicesSchema.parse({ servicios: [{ desde: '1984-07-15', hasta: '2026-10-31', tipo: 'dependencia', con_aportes: true }] })
  const pay = payDetailsSchema.parse({ modo: 'simulacion', promedio_actualizado: '2000000' })

  it('la carga manda la zona solo si se eligió, como en el ejemplo dorado', () => {
    const request = prepareCase(detailsSchema.parse({ ...details, zona_austral: 'chubut' }), services, pay)
    expect(request.zona_austral).toBe(zonaRequest.value.zona_austral)
    expect(prepareCase(detailsSchema.parse({ ...details, zona_austral: '' }), services, pay)).not.toHaveProperty('zona_austral')
    expect(detailsSchema.safeParse({ ...details, zona_austral: 'mendoza' }).success).toBe(false)
    expect(initialExample(request)).toBe('zona_austral')
  })

  it('el cobro del mes muestra la bonificación con su zona, su fórmula y su norma', () => {
    render(withProviders(<HaberInicialPage calculation={{ result }} />))
    const section = screen.getByRole('region', { name: 'Cobro del mes de alta' })
    const zone = within(section).getByRole('row', { name: /Bonificación por zona austral/ })
    expect(zone).toHaveTextContent('Chubut')
    expect(zone).toHaveTextContent('$ 501.272,89')
    expect(zone).toHaveTextContent(result.bonificacion_zona_austral!.formula)
    expect(zone).toHaveTextContent('Exige residir en la zona')
    expect(zone).toHaveTextContent('Ley 19.485 art. 1')
    expect(zone.querySelector(`a[href="${result.bonificacion_zona_austral!.fuente_url}"]`)).not.toBeNull()
    expect(within(section).getByRole('row', { name: /Total del mes/ })).toHaveTextContent('$ 1.754.455,11')
  })

  it('el Excel del haber lleva la bonificación en el cobro del mes', () => {
    const sheet = initialReport({ result } as InitialCalculation, false).sheets.find(({ name }) => name === 'Cobro del mes')!
    expect(sheet.rows).toContainEqual(expect.arrayContaining(['Bonificación por zona austral', result.bonificacion_zona_austral!.formula]))
  })

  it('la movilidad manda la zona y muestra la bonificación de cada mes', async () => {
    vi.mocked(apiClient.POST).mockResolvedValue({ data: movementResult.value, response: new Response() } as never)
    const parsed = movementSchema.parse({ ...movementRequest.value, tramos_sentencia: [], treinta_anios_efectivos: false })
    await compareMovement(parsed)
    expect(apiClient.POST).toHaveBeenCalledWith('/v1/movilidad', { body: movementRequest.value })
    expect(movementExample([], 'tierra_del_fuego')).toBe('zona_austral')

    render(<MobilityResults legal={movementResult.value as MovementResult} focusResult={false} />)
    const table = screen.getByRole('table', { name: 'Importes y fuentes por mes' })
    expect(within(table).getByRole('columnheader', { name: 'Zona austral' })).toBeInTheDocument()
    expect(within(table).getByRole('row', { name: /11\/2026/ })).toHaveTextContent('$ 407.720,00')
  })
})
