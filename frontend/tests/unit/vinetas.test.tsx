import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import { Clock } from 'lucide-react'
import { AppRoutes } from '../../src/App'
import { apiClient, idDeSolicitudEnErrores } from '../../src/api/client'
import { idDeSolicitud } from '../../src/lib/apiErrors'
import { CodigoSolicitud } from '../../src/components/ui/CodigoSolicitud'
import { PageHeader } from '../../src/components/ui/PageHeader'
import type { GrabadoVineta } from '../../src/components/brand/Vineta'
import { preloadRoute } from '../../src/routes'

// Vitest corre desde frontend/.
const raiz = resolve('src') + '/'

describe('Viñetas grabadas de las pantallas (DESIGN.md §3.3.2)', () => {
  it('PageHeader dibuja la viñeta detrás, como decoración', () => {
    const { container } = render(<PageHeader icon={Clock} title="Movilidad" vineta="reloj">Proyectá un haber.</PageHeader>)
    const vineta = container.querySelector('.vineta')
    expect(vineta).toHaveAttribute('data-grabado', 'reloj')
    expect(vineta).toHaveAttribute('aria-hidden', 'true')
    expect(vineta).toHaveClass('no-print')
    expect(container.querySelector('header')).toHaveClass('con-vineta')
    expect(screen.getByRole('heading', { level: 1, name: 'Movilidad' })).toBeInTheDocument()
  })

  it('cada viñeta tiene su grabado y su regla de máscara', () => {
    const css = readFileSync(`${raiz}styles/marca.css`, 'utf8')
    const nombres: GrabadoVineta[] = ['abaco', 'arbol', 'balanza', 'faro', 'legajos', 'monedas', 'pluma', 'reloj', 'reloj-arena', 'sello']
    for (const nombre of nombres) {
      expect(existsSync(`${raiz}assets/grabados/${nombre}.svg`), nombre).toBe(true)
      expect(css, nombre).toContain(`.vineta[data-grabado="${nombre}"]::before`)
    }
  })
})

describe('Código de la consulta (X-Request-ID)', () => {
  const responder = (response: Response) => idDeSolicitudEnErrores.onResponse?.({ response } as never)

  it('copia el identificador al cuerpo de un error del contrato', async () => {
    const respuesta = await responder(new Response(JSON.stringify({ codigo: 'SIN_DATOS', mensaje: 'Faltan datos.' }), {
      status: 404,
      headers: { 'Content-Type': 'application/json', 'X-Request-ID': 'abc123' },
    }))
    expect(respuesta).toBeInstanceOf(Response)
    expect((respuesta as Response).status).toBe(404)
    expect(await (respuesta as Response).json()).toEqual({ codigo: 'SIN_DATOS', mensaje: 'Faltan datos.', id_solicitud: 'abc123' })
  })

  it('no toca las respuestas correctas ni las que no traen identificador', async () => {
    const json = { 'Content-Type': 'application/json' }
    expect(await responder(new Response('{}', { status: 200, headers: { ...json, 'X-Request-ID': 'x' } }))).toBeUndefined()
    expect(await responder(new Response('{}', { status: 422, headers: json }))).toBeUndefined()
    expect(await responder(new Response('caído', { status: 502, headers: { 'X-Request-ID': 'x' } }))).toBeUndefined()
  })

  it('lo muestra debajo del error para citarlo en un reclamo', () => {
    render(<CodigoSolicitud error={{ codigo: 'ERROR', mensaje: 'Algo falló.', id_solicitud: 'abc123' }} />)
    expect(screen.getByText('abc123')).toBeInTheDocument()
    expect(idDeSolicitud(undefined, { mensaje: 'sin código' })).toBeUndefined()
  })
})

describe('Datos vencidos (/v1/salud «degradado»)', () => {
  beforeAll(async () => { await preloadRoute('/movilidad') })
  afterEach(() => { vi.restoreAllMocks() })

  it('avisa arriba del contenido que los cálculos usan los últimos datos publicados', async () => {
    const original = apiClient.GET
    vi.spyOn(apiClient, 'GET').mockImplementation(((path: string, ...resto: unknown[]) => (path === '/v1/salud'
      ? Promise.resolve({ data: { estado: 'degradado', version_api: '1.0.0', version_datos: '2026-12' }, response: new Response() })
      : (original as (...args: unknown[]) => unknown)(path, ...resto))) as never)
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/movilidad']}>
          <AppRoutes />
        </MemoryRouter>
      </QueryClientProvider>,
    )
    const aviso = await screen.findByText(/Algunos datos oficiales no están al día/)
    expect(aviso).toHaveTextContent('12/2026')
    expect(aviso.closest('[role="status"]')).toHaveClass('aviso-datos-vencidos')
  })
})
