import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import haberDorado from '../../../contracts/ejemplos/haber-inicial.resultado.json'
import liquidacionDorada from '../../../contracts/ejemplos/liquidacion-badaro.resultado.json'
import constanciaDorada from '../../../contracts/ejemplos/constancia.json'
import { AppRoutes } from '../../src/App'
import { apiClient } from '../../src/api/client'
import { formatPesos } from '../../src/lib/format'
import { createMockRepositorio } from '../../src/lib/casos/mock'
import { preloadRoute } from '../../src/routes'

vi.mock('../../src/api/client', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../src/api/client')>()
  return {
    ...original,
    apiClient: {
      ...original.apiClient,
      GET: vi.fn(async () => ({ data: { estado: 'ok', version_datos: '2026-12', version_motor: '1.1.0', huella_datos: 'sha256:2e78c9ca0000000000000000000000000000000000000000000000000749c30' } })),
    },
  }
})

const TITULO = 'Cálculo previsional que se defiende número por número'

function renderLanding() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/']}>
        <AppRoutes repositorio={createMockRepositorio({ latencia: [0, 0] })} />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

/** Un `matchMedia` de prueba: jsdom no lo trae. `reducido` dice si la persona pidió menos movimiento. */
function conPreferencia(reducido: boolean) {
  vi.stubGlobal('matchMedia', (consulta: string) => ({
    matches: consulta.includes('prefers-reduced-motion') ? reducido : false,
    media: consulta,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  }))
}

/** Un IntersectionObserver que nunca ve nada: lo que espera la vista se queda esperando. */
class SinVista {
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords() { return [] }
}

beforeAll(async () => {
  await preloadRoute('/')
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('Landing pública', () => {
  it('sin sesión ofrece crear la cuenta e ingresar, y los billetes llevan al acceso', async () => {
    window.sessionStorage.clear()
    renderLanding()

    expect(await screen.findByRole('heading', { level: 1, name: TITULO })).toBeInTheDocument()
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    const encabezado = screen.getByRole('banner')
    expect(await within(encabezado).findByRole('link', { name: 'Crear cuenta' })).toHaveAttribute('href', '/crear-cuenta')
    expect(within(encabezado).getByRole('link', { name: 'Ingresar' })).toHaveAttribute('href', '/ingresar')
    expect(screen.queryByRole('link', { name: /Abrir Iusia/ })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Haber inicial/ })).toHaveAttribute('href', '/ingresar?volver=%2Fhaber-inicial')
    expect(screen.getByText('Al crear la cuenta se abre tu estudio, con 30 días de prueba.')).toBeInTheDocument()
  })

  it('con sesión ofrece un solo botón, «Abrir Iusia», y los billetes van directo al módulo', async () => {
    renderLanding()

    expect(await screen.findByRole('heading', { level: 1, name: TITULO })).toBeInTheDocument()
    const encabezado = screen.getByRole('banner')
    expect(await within(encabezado).findByRole('link', { name: 'Abrir Iusia' })).toHaveAttribute('href', '/inicio')
    expect(screen.queryByRole('link', { name: 'Ingresar' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Crear cuenta/ })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Haber inicial/ })).toHaveAttribute('href', '/haber-inicial')
    expect(screen.queryByText(/30 días de prueba/)).not.toBeInTheDocument()
  })

  it('muestra el haber, sus pasos, la liquidación y la constancia tal como vienen en los ejemplos dorados', async () => {
    renderLanding()
    await screen.findByRole('heading', { level: 1, name: TITULO })

    const haber = haberDorado.value
    expect(screen.getAllByText(formatPesos(haber.haber_inicial)).length).toBeGreaterThan(0)
    for (const paso of haber.trazabilidad) {
      expect(screen.getByRole('heading', { level: 3, name: paso.paso })).toBeInTheDocument()
    }
    expect(screen.getByText(formatPesos(liquidacionDorada.value.totales.total))).toBeInTheDocument()
    expect(screen.getByText(constanciaDorada.value.codigo_verificacion)).toBeInTheDocument()
    expect(await screen.findByRole('img', { name: /Código QR para verificar la constancia/ })).toBeInTheDocument()
    // La versión de los datos sale de /v1/salud.
    expect(await screen.findByText('12/2026', { selector: 'strong' })).toBeInTheDocument()
  })

  it('sin respuesta de /v1/salud, la franja de los datos no aparece', async () => {
    vi.mocked(apiClient.GET).mockResolvedValueOnce({ data: undefined } as never)
    renderLanding()
    await screen.findByRole('heading', { level: 1, name: TITULO })
    expect(screen.queryByRole('heading', { name: /Datos oficiales/ })).not.toBeInTheDocument()
  })

  it('con movimiento permitido, la cifra espera tapada al golpe del mazo', async () => {
    conPreferencia(false)
    vi.stubGlobal('IntersectionObserver', SinVista)
    const { container } = renderLanding()
    await screen.findByRole('heading', { level: 1, name: TITULO })

    expect(container.querySelector('.landing-veredicto .verdict-amount')).toHaveAttribute('data-espera')
    // El valor ya está en el documento: solo se revela.
    expect(within(container.querySelector('.landing-veredicto') as HTMLElement).getByText(formatPesos(haberDorado.value.haber_inicial))).toBeInTheDocument()
  })

  it('con movimiento reducido, cada momento queda en su cuadro final: nada espera', async () => {
    conPreferencia(true)
    vi.stubGlobal('IntersectionObserver', SinVista)
    const { container } = renderLanding()
    await screen.findByRole('heading', { level: 1, name: TITULO })

    expect(container.querySelector('.landing')).not.toHaveAttribute('data-emision')
    expect(container.querySelector('.landing-veredicto .verdict-amount')).not.toHaveAttribute('data-espera')
  })
})
