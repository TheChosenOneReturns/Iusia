import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import haberDorado from '../../../contracts/ejemplos/haber-inicial.resultado.json'
import liquidacionDorada from '../../../contracts/ejemplos/liquidacion-badaro.resultado.json'
import constanciaDorada from '../../../contracts/ejemplos/constancia.json'
import comparativoDorado from '../../../contracts/ejemplos/comparativo.resultado.json'
import verificacionDorada from '../../../contracts/ejemplos/verificacion.json'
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
  it('incluye los seis grabados calcográficos propios de la landing', () => {
    const dir = resolve(process.cwd(), 'src/assets/grabados/landing')
    for (const archivo of [
      'balanza-pliego.svg',
      'compas-escalas.svg',
      'escudo-cifrado.svg',
      'banda-emision.svg',
      'pluma-expediente.svg',
      'roseta-emision.svg',
    ]) {
      expect(existsSync(resolve(dir, archivo))).toBe(true)
    }
  })

  it('sin sesión ofrece crear la cuenta e ingresar, y los billetes llevan al acceso', async () => {
    window.sessionStorage.clear()
    renderLanding()

    expect(await screen.findByRole('heading', { level: 1, name: TITULO })).toBeInTheDocument()
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    const encabezado = screen.getByRole('banner')
    expect(await within(encabezado).findByRole('link', { name: 'Crear cuenta' })).toHaveAttribute('href', '/crear-cuenta')
    expect(within(encabezado).getByRole('link', { name: 'Ingresar' })).toHaveAttribute('href', '/ingresar')
    expect(screen.queryByRole('link', { name: /Abrir Iusia/ })).not.toBeInTheDocument()
    const anclas = within(within(encabezado).getByRole('navigation', { name: 'Secciones de la página' }))
      .getAllByRole('link')
      .map((link) => link.textContent)
    expect(anclas).toEqual(['Trazabilidad', 'Oficial y judicial', 'Qué calcula', 'Constancias'])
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

  it('sincroniza la barra PBU·PC·PAP con el pliego de trazabilidad y muestra los datos dorados', async () => {
    const { container } = renderLanding()
    await screen.findByRole('heading', { level: 1, name: TITULO })

    const haber = haberDorado.value
    expect(screen.getAllByText(formatPesos(haber.haber_inicial)).length).toBeGreaterThan(0)
    expect(screen.getByText(formatPesos(haber.neto_estimado.neto))).toBeInTheDocument()
    expect(screen.getByText(new RegExp(formatPesos(haber.neto_estimado.aporte_inssjp).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))).toBeInTheDocument()

    // El índice compacto lista los 7 pasos y el folio arranca en el paso 07 (Haber inicial).
    const indice = screen.getByRole('list', { name: 'Pasos del cálculo' })
    expect(within(indice).getAllByRole('button')).toHaveLength(haber.trazabilidad.length)
    const getFolio = () => container.querySelector('.landing-lamina-folio') as HTMLElement
    expect(within(getFolio()).getByRole('heading', { level: 4, name: 'Haber inicial' })).toBeInTheDocument()
    expect(within(getFolio()).getByText(haber.trazabilidad[6].formula)).toBeInTheDocument()

    // Al pulsar PBU en la barra de composición, el folio y el índice se sincronizan al paso 03.
    const btnPbu = screen.getByRole('button', { name: /Prestación Básica Universal \(PBU\): \$ 203\.182,22/ })
    fireEvent.click(btnPbu)
    expect(btnPbu).toHaveAttribute('aria-pressed', 'true')
    await waitFor(() => {
      expect(within(getFolio()).getByRole('heading', { level: 4, name: 'Prestación Básica Universal (PBU)' })).toBeInTheDocument()
    })
    expect(within(getFolio()).getByText(formatPesos(haber.componentes.pbu))).toBeInTheDocument()

    // Al pulsar PAP, sincroniza al paso 05.
    const btnPap = screen.getByRole('button', { name: /Prestación Adicional por Permanencia \(PAP\): \$ 750\.000,00/ })
    fireEvent.click(btnPap)
    expect(btnPap).toHaveAttribute('aria-pressed', 'true')
    await waitFor(() => {
      expect(within(getFolio()).getByRole('heading', { level: 4, name: 'Prestación Adicional por Permanencia (PAP)' })).toBeInTheDocument()
    })

    // También existe el desplegable completo para lectura continua o A4.
    expect(screen.getByText(`Ver los ${haber.trazabilidad.length} pasos desplegados`)).toBeInTheDocument()

    expect(screen.getByText(formatPesos(liquidacionDorada.value.totales.total))).toBeInTheDocument()
    expect(screen.getByText(constanciaDorada.value.codigo_verificacion)).toBeInTheDocument()
    expect(await screen.findByRole('img', { name: /Código QR para verificar la constancia/ })).toBeInTheDocument()
    // La versión de los datos sale de /v1/salud.
    expect(await screen.findByText('12/2026', { selector: 'strong' })).toBeInTheDocument()
  })

  it('alterna al comparador de 4 escenarios, simula comprobación y refleja estado degradado', async () => {
    conPreferencia(true)
    const writeText = vi.fn(async () => {})
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    })
    vi.mocked(apiClient.GET).mockResolvedValueOnce({
      data: { estado: 'degradado', version_datos: '2026-12', version_motor: '1.1.0', huella_datos: 'sha256:2e78c9ca0000000000000000000000000000000000000000000000000749c30' },
    } as never)

    const { container } = renderLanding()
    await screen.findByRole('heading', { level: 1, name: TITULO })

    // El gráfico responde a flechas y la tabla incluye el total de capital en tfoot.
    const lienzo = screen.getByRole('group', { name: /Evolución mensual/ })
    const lectura = container.querySelector('.landing-grafico-lectura') as HTMLElement
    const meses = liquidacionDorada.value.meses
    fireEvent.keyDown(lienzo, { key: 'ArrowLeft' })
    expect(within(lectura).getByText('02/2007')).toBeInTheDocument()
    expect(within(lectura).getByText(formatPesos(meses[meses.length - 2].interes))).toBeInTheDocument()
    fireEvent.keyDown(lienzo, { key: 'ArrowRight' })
    expect(within(lectura).getByText('03/2007')).toBeInTheDocument()
    expect(within(lectura).getByText(formatPesos(meses[meses.length - 1].interes))).toBeInTheDocument()
    const tfoot = container.querySelector('.landing-meses tfoot') as HTMLElement
    expect(within(tfoot).getByText(formatPesos(liquidacionDorada.value.totales.capital))).toBeInTheDocument()

    // Pestaña «Comparar 4 escenarios» con datos literales de comparativo.resultado.json.
    fireEvent.click(screen.getByRole('tab', { name: 'Comparar 4 escenarios' }))
    await waitFor(() => {
      expect(container.querySelector('.landing-comparativo')).toBeInTheDocument()
    })
    const comparativo = container.querySelector('.landing-comparativo') as HTMLElement
    for (const escenario of comparativoDorado.value.escenarios) {
      expect(within(comparativo).getByText(formatPesos(escenario.totales.total))).toBeInTheDocument()
    }
    expect(within(comparativo).getByText(comparativoDorado.value.escenarios[2].descripcion)).toBeInTheDocument()
    // Al seleccionar otro escenario («ISBIC hasta 02/2009»), el desglose cambia a su descripción.
    fireEvent.click(within(comparativo).getByRole('button', { name: /ISBIC hasta 02\/2009/ }))
    await waitFor(() => {
      expect(within(comparativo).getByText(comparativoDorado.value.escenarios[1].descripcion)).toBeInTheDocument()
    })
    expect(within(comparativo).getByText(/Badaro:/)).toBeInTheDocument()
    expect(within(comparativo).getByText(/Sin tope del haber máximo:/)).toBeInTheDocument()

    // Copiar código y simular comprobación en la constancia de ejemplo.
    const btnCopiar = screen.getByRole('button', { name: 'Copiar código' })
    fireEvent.click(btnCopiar)
    expect(writeText).toHaveBeenCalledWith(constanciaDorada.value.codigo_verificacion)
    expect(await screen.findByRole('button', { name: 'Copiado' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Simular comprobación' }))
    const resultado = container.querySelector('.landing-verificacion-resultado') as HTMLElement
    expect(resultado).toHaveAttribute('role', 'status')
    expect(within(resultado).getByText('Registro íntegro · Firma Ed25519 válida')).toBeInTheDocument()
    expect(within(resultado).getByText(verificacionDorada.value.codigo_verificacion)).toBeInTheDocument()
    expect(within(resultado).getByText(/v1\.1\.0/)).toBeInTheDocument()
    expect(within(resultado).getByText(/Simulación local sobre el ejemplo ficticio/)).toBeInTheDocument()

    // Con estado degradado, la franja marca el ícono con data-vencidos.
    await screen.findByRole('heading', { name: /hay una tabla por actualizar/ })
    expect(container.querySelector('.landing-datos-icono')).toHaveAttribute('data-vencidos')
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
