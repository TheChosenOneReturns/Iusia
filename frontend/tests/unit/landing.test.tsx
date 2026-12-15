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

// La landing va en su chunk, que con la suite completa en paralelo puede tardar más que el límite de 10 s.
beforeAll(async () => {
  await preloadRoute('/')
}, 30_000)

afterEach(() => {
  vi.unstubAllGlobals()
  // El héroe marca la raíz para dibujar la obra una vez por sesión: cada prueba empieza sin la marca.
  delete document.documentElement.dataset.obraHeroe
})

describe('Landing pública', () => {
  it('incluye los grabados propios: los seis de la v4, la columna entre laureles y las cuatro láminas', () => {
    const dir = resolve(process.cwd(), 'src/assets/grabados/landing')
    for (const archivo of [
      'balanza-pliego.svg',
      'compas-escalas.svg',
      'escudo-cifrado.svg',
      'banda-emision.svg',
      'pluma-expediente.svg',
      'roseta-emision.svg',
      'columna-laurel.svg',
      'lamina-carga.svg',
      'lamina-calculo.svg',
      'lamina-sentencia.svg',
      'lamina-entrega.svg',
      'banda-normas.svg',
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
    expect(anclas).toEqual(['Funciones', 'Trazabilidad', 'Privacidad', 'Preguntas'])
    expect(screen.getByRole('link', { name: /Ver cómo funciona/ })).toHaveAttribute('href', '#como-funciona')
    expect(screen.getByRole('link', { name: /Haber inicial/ })).toHaveAttribute('href', '/ingresar?volver=%2Fhaber-inicial')
    expect(screen.queryByText('30 días de prueba')).not.toBeInTheDocument()
    expect(screen.queryByText('30 días de prueba. Al crear la cuenta se abre tu estudio.')).not.toBeInTheDocument()
  })

  it('con sesión ofrece un solo botón, «Abrir Iusia», y los billetes van directo al módulo', async () => {
    renderLanding()

    expect(await screen.findByRole('heading', { level: 1, name: TITULO })).toBeInTheDocument()
    const encabezado = screen.getByRole('banner')
    expect(await within(encabezado).findByRole('link', { name: 'Abrir Iusia' })).toHaveAttribute('href', '/inicio')
    expect(screen.queryByRole('link', { name: 'Ingresar' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Crear cuenta/ })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Haber inicial/ })).toHaveAttribute('href', '/haber-inicial')
    // La prueba se nombra en los llamados solo sin sesión (las preguntas frecuentes la siguen explicando).
    expect(screen.queryByText('30 días de prueba')).not.toBeInTheDocument()
    expect(screen.queryByText('30 días de prueba. Al crear la cuenta se abre tu estudio.')).not.toBeInTheDocument()
  })

  it('cuenta el recorrido en cuatro pasos y agrupa los nueve cálculos en tres familias', async () => {
    renderLanding()
    await screen.findByRole('heading', { level: 1, name: TITULO })

    const recorrido = screen.getByRole('region', { name: /Del legajo al juzgado/ })
    expect(within(recorrido).getAllByRole('heading', { level: 3 }).map((h) => h.textContent))
      .toEqual(['Cargás el caso', 'Iusia calcula', 'Comparás y liquidás', 'Entregás'])

    const calcula = screen.getByRole('region', { name: /Qué calcula/ })
    expect(within(calcula).getAllByRole('heading', { level: 3 }).map((h) => h.textContent))
      .toEqual(['El primer haber', 'Reajuste y cobro', 'Herramientas'])
    expect(within(calcula).getAllByRole('link')).toHaveLength(9)
  })

  it('la ecuación muestra los términos dorados y el elegido trae su fórmula y su norma', async () => {
    renderLanding()
    await screen.findByRole('heading', { level: 1, name: TITULO })

    const haber = haberDorado.value
    const ecuacion = screen.getByRole('group', { name: 'Composición del haber inicial' })
    expect(within(ecuacion).getByText(formatPesos(haber.haber_inicial))).toBeInTheDocument()
    expect(screen.getByText(formatPesos(haber.neto_estimado.neto))).toBeInTheDocument()

    const pbu = within(ecuacion).getByRole('button', { name: `Prestación Básica Universal (PBU): ${formatPesos(haber.componentes.pbu)}` })
    fireEvent.click(pbu)
    expect(pbu).toHaveAttribute('aria-pressed', 'true')
    const pasoPbu = haber.trazabilidad.find((paso) => paso.paso.includes('(PBU)'))!
    expect(await screen.findByText(pasoPbu.formula, { selector: '.s-ecuacion-detalle code' })).toBeInTheDocument()
    // Elegirlo otra vez lo suelta.
    fireEvent.click(pbu)
    expect(pbu).toHaveAttribute('aria-pressed', 'false')

    // El pliego lista los siete pasos; la foja arranca en el resultado.
    const indice = screen.getByRole('list', { name: 'Pasos del cálculo' })
    expect(within(indice).getAllByRole('button')).toHaveLength(haber.trazabilidad.length)
    expect(screen.getByText(`Ver los ${haber.trazabilidad.length} pasos`)).toBeInTheDocument()
    const ultimo = haber.trazabilidad[haber.trazabilidad.length - 1]
    expect(screen.getByRole('heading', { level: 4, name: ultimo.paso })).toBeInTheDocument()
    fireEvent.click(within(indice).getAllByRole('button')[0])
    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 4, name: haber.trazabilidad[0].paso })).toBeInTheDocument()
    })

    expect(screen.getByText(formatPesos(liquidacionDorada.value.totales.total))).toBeInTheDocument()
    expect(screen.getByText(constanciaDorada.value.codigo_verificacion)).toBeInTheDocument()
    expect(await screen.findByRole('img', { name: /Código QR para verificar la constancia/ })).toBeInTheDocument()
  })

  it('el comparador, copiar el código y comprobar la firma del ejemplo en el navegador', async () => {
    conPreferencia(true)
    const writeText = vi.fn(async () => {})
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    })

    const { container } = renderLanding()
    await screen.findByRole('heading', { level: 1, name: TITULO })

    // El gráfico responde a flechas y la tabla incluye el total de capital en tfoot.
    const lienzo = screen.getByRole('group', { name: /Evolución mensual/ })
    const lectura = container.querySelector('.landing-grafico-lectura') as HTMLElement
    const meses = liquidacionDorada.value.meses
    fireEvent.keyDown(lienzo, { key: 'ArrowLeft' })
    expect(within(lectura).getByText('02/2007')).toBeInTheDocument()
    expect(within(lectura).getByText(formatPesos(meses[meses.length - 2].interes))).toBeInTheDocument()
    const tfoot = container.querySelector('.landing-meses tfoot') as HTMLElement
    expect(within(tfoot).getByText(formatPesos(liquidacionDorada.value.totales.capital))).toBeInTheDocument()

    fireEvent.click(screen.getByRole('tab', { name: 'Comparar 4 escenarios' }))
    await waitFor(() => {
      expect(container.querySelector('.landing-comparativo')).toBeInTheDocument()
    })
    const comparativo = container.querySelector('.landing-comparativo') as HTMLElement
    for (const escenario of comparativoDorado.value.escenarios) {
      expect(within(comparativo).getByText(formatPesos(escenario.totales.total))).toBeInTheDocument()
    }

    fireEvent.click(screen.getByRole('button', { name: 'Copiar código' }))
    expect(writeText).toHaveBeenCalledWith(constanciaDorada.value.codigo_verificacion)
    expect(await screen.findByRole('button', { name: 'Copiado' })).toBeInTheDocument()

    // La firma se comprueba de verdad, con WebCrypto y la clave pública de ejemplo del contrato.
    fireEvent.click(screen.getByRole('button', { name: 'Comprobar la firma de este ejemplo' }))
    const resultado = await screen.findByText('La firma Ed25519 es válida')
    expect(resultado.closest('[role="status"]')).toBeInTheDocument()
    expect(container.querySelector('.landing-constancia-hoja')).toHaveAttribute('data-comprobacion', 'valida')
    expect(screen.getByRole('button', { name: 'Comprobar otra vez' })).toBeInTheDocument()
  })

  it('los datos: lo que informa el servidor y el aviso cuando alguna tabla venció', async () => {
    vi.mocked(apiClient.GET).mockResolvedValueOnce({
      data: { estado: 'degradado', version_datos: '2026-12', version_motor: '1.1.0', huella_datos: 'sha256:2e78c9ca0000000000000000000000000000000000000000000000000749c30' },
    } as never)
    const { container } = renderLanding()
    await screen.findByRole('heading', { level: 1, name: TITULO })

    expect(await screen.findByText(/Alguna tabla pasó su fecha de actualización/)).toBeInTheDocument()
    expect(container.querySelector('.landing-datos-sello')).toHaveAttribute('data-vencidos')
  })

  it('sin respuesta de /v1/salud, los datos muestran las versiones de los ejemplos', async () => {
    vi.mocked(apiClient.GET).mockResolvedValueOnce({ data: undefined } as never)
    renderLanding()
    await screen.findByRole('heading', { level: 1, name: TITULO })
    expect(screen.getByRole('heading', { name: /Con los datos oficiales/ })).toBeInTheDocument()
    expect(screen.getByText('Los datos con que se calcularon los ejemplos de esta página')).toBeInTheDocument()
    expect(screen.getByText(constanciaDorada.value.version_motor)).toBeInTheDocument()
  })

  it('las preguntas: cinco a la vista y el resto a un clic', async () => {
    const { container } = renderLanding()
    await screen.findByRole('heading', { level: 1, name: TITULO })
    const seccion = screen.getByRole('region', { name: /Lo que suelen preguntar/ })
    expect(container.querySelectorAll('#preguntas details.s-pregunta')).toHaveLength(9)
    expect(within(seccion).getByText('Ver todas las preguntas')).toBeInTheDocument()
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
    expect(document.documentElement).not.toHaveAttribute('data-obra-heroe')
  })
})
