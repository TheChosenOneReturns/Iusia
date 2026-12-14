import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import dorado from '../../../contracts/ejemplos/haber-inicial.resultado.json'
import solicitudDorada from '../../../contracts/ejemplos/haber-inicial.solicitud.json'
import type { components } from '../../src/api/schema'
import { Filete } from '../../src/components/ui/Filete'
import { CasoPage } from '../../src/features/caso/CasoPage'
import { CaseSummary } from '../../src/features/haber-inicial/CaseSummary'
import { aniosCumplidos, detallePromedio } from '../../src/features/haber-inicial/caseSummaryData'
import { CaseStore, CaseStoreContext } from '../../src/lib/caso/caseStore'

vi.mock('../../src/api/client', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../src/api/client')>(),
  apiEnv: { mode: 'mock' },
  apiClient: { GET: vi.fn(async () => ({ data: undefined })), POST: vi.fn() },
}))

type Result = components['schemas']['HaberInicialResultado']
type Request = components['schemas']['HaberInicialSolicitud']
const resultado = dorado.value as Result
const solicitud = solicitudDorada.value as Request

describe('Ficha del caso en el resultado', () => {
  it('muestra quién es, el promedio, los servicios y el cese en la primera lectura', () => {
    render(<CaseSummary result={resultado} request={solicitud} nombre="Persona Ficticia" />)

    const ficha = screen.getByRole('region', { name: 'Ficha del caso' })
    expect(ficha).toHaveTextContent('CasoPersona FicticiaVarón · 65 años al cese')
    expect(ficha).toHaveTextContent('Promedio actualizado$ 2.000.000,00Informado para la simulación')
    expect(ficha).toHaveTextContent('Servicios con aportes35 añosCumple: se exigen 30')
    expect(ficha).toHaveTextContent('Cese31/10/2026Alta en 11/2026')
  })

  it('sin nombre del caso, la persona es el dato principal', () => {
    render(<CaseSummary result={resultado} request={solicitud} />)

    const ficha = within(screen.getByRole('region', { name: 'Ficha del caso' }))
    expect(ficha.getByText('Afiliado')).toBeInTheDocument()
    expect(ficha.getByText('Varón · 65 años al cese')).toBeInTheDocument()
  })

  it('dice cuántas remuneraciones promedió la API y de qué meses', () => {
    const conRemuneraciones: Result = {
      ...resultado,
      trazabilidad: resultado.trazabilidad.map((paso) => paso.paso === 'Promedio de remuneraciones actualizado'
        ? { ...paso, formula: 'Promedio de 120 remuneraciones de 2016-11 a 2026-10, con tope mensual (0 meses topeados por la base imponible máxima) y actualizadas al cese' }
        : paso),
    }
    expect(detallePromedio(conRemuneraciones)).toBe('120 remuneraciones de 11/2016 a 10/2026, actualizadas al cese')
  })

  it('cuenta los años cumplidos a la fecha', () => {
    expect(aniosCumplidos('1961-05-20', '2026-05-19')).toBe(64)
    expect(aniosCumplidos('1961-05-20', '2026-05-20')).toBe(65)
    expect(aniosCumplidos('1960-12-31', '2026-10-31')).toBe(65)
  })
})

describe('Ficha en carga', () => {
  function renderCaso(campos: Record<string, unknown>) {
    const store = new CaseStore()
    store.load(campos)
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <CaseStoreContext value={store}>
          <MemoryRouter><CasoPage onCalculated={vi.fn()} /></MemoryRouter>
        </CaseStoreContext>
      </QueryClientProvider>,
    )
    return within(screen.getByRole('region', { name: 'Ficha en carga' }))
  }
  const datos = {
    periodo_alta: '2026-11', fecha_cese: '2026-10-31', prestacion: 'jubilacion_ordinaria', criterio_actualizacion: 'oficial',
    afiliado: { sexo: 'mujer', fecha_nacimiento: '1966-03-10' },
  }

  it('muestra el nombre, la persona, el cese y el promedio del cálculo de esta misma solicitud', () => {
    const ficha = renderCaso({
      'carga.datos': datos, 'carga.nombre': 'Persona Ficticia', 'carga.solicitud': solicitud,
      'haber.calculo': { result: resultado, request: structuredClone(solicitud) },
    })

    expect(ficha.getByText('Persona Ficticia')).toBeInTheDocument()
    expect(ficha.getByText('Mujer · 60 años al cese')).toBeInTheDocument()
    expect(ficha.getByText('31/10/2026')).toBeInTheDocument()
    expect(ficha.getByText('$ 2.000.000,00')).toBeInTheDocument()
  })

  it('sin un cálculo de la carga actual, el promedio queda para cuando se calcule', () => {
    const ficha = renderCaso({
      'carga.datos': datos, 'carga.solicitud': { ...solicitud, fecha_cese: '2026-09-30' },
      'haber.calculo': { result: resultado, request: solicitud },
    })

    expect(ficha.getByText('Al calcular el haber')).toBeInTheDocument()
    expect(ficha.queryByText('$ 2.000.000,00')).not.toBeInTheDocument()
  })
})

describe('Filete', () => {
  it('es un solo grabado decorativo, con sus dos trazos enteros: se abre con un recorte, no trazo por trazo', () => {
    const { container } = render(<Filete />)
    const svg = container.querySelector('svg.filete')!
    const trazos = [...svg.querySelectorAll('path')]

    expect(svg).toHaveAttribute('aria-hidden', 'true')
    // Las líneas finas y las gruesas, cada una con todos sus tramos: una animación para todo el filete (DESIGN.md §15.5).
    expect(trazos).toHaveLength(2)
    expect(trazos.every((trazo) => (trazo.getAttribute('d')?.match(/M/g) ?? []).length > 10)).toBe(true)
    expect(trazos.some((trazo) => trazo.hasAttribute('pathLength') || trazo.style.getPropertyValue('--retraso'))).toBe(false)
  })
})
