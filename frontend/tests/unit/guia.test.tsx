import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import publishedAmounts from '../../../contracts/ejemplos/montos-2026-11.json'
import { AppRoutes } from '../../src/App'
import { allNavItems } from '../../src/components/layout/navigation'
import { porPantalla, PRIMER_CASO, recorridoDe } from '../../src/features/guia/recorridos'
import { preguntas } from '../../src/features/inicio/preguntas'
import { createMockRepositorio, MOCK_CUENTA } from '../../src/lib/casos/mock'
import type { Repositorio } from '../../src/lib/casos/types'
import { cerrarGuia, marcarVisto } from '../../src/lib/guia'
import { preloadAllRoutes, preloadRoute } from '../../src/routes'

/** T-247: la guía viva, la guía de herramientas y el Inicio de quien todavía no tiene casos (DESIGN.md §11.2 y §11.20). */

vi.mock('../../src/api/client', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../src/api/client')>()
  return {
    ...original,
    getLatestPublishedAmounts: vi.fn(async () => publishedAmounts.value),
    apiClient: { ...original.apiClient, GET: vi.fn(async () => ({ data: { version_datos: '2026-12' } })) },
  }
})

async function conSesion(preparar?: (repo: Repositorio) => void) {
  const repo = createMockRepositorio({ latencia: [0, 0] })
  await repo.sesion.ingresar(MOCK_CUENTA.correo, MOCK_CUENTA.contrasena)
  preparar?.(repo)
  return repo
}

async function abrir(ruta: string, repo?: Repositorio) {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[ruta]}><AppRoutes repositorio={repo ?? await conSesion()} /></MemoryRouter>
    </QueryClientProvider>,
  )
  await screen.findByRole('navigation', { name: 'Principal' })
  return userEvent.setup()
}

const tarjeta = () => screen.findByRole('dialog')

beforeAll(async () => {
  preloadAllRoutes()
  await Promise.all(['/inicio', '/guia', '/caso', '/calculadoras', '/comparativo', '/movilidad'].map(preloadRoute))
  await Promise.all([import('../../src/features/guia/GuiaViva'), import('../../src/features/guia/AyudaMenu')])
})
afterEach(() => act(() => cerrarGuia()))

describe('Los recorridos', () => {
  it('cada herramienta del menú tiene su pregunta y su recorrido', () => {
    const conPregunta = preguntas.flatMap(({ items }) => items.map(({ to }) => to))
    // Inicio, los casos, las personas, la agenda y la carga no son una pregunta: son donde se trabaja.
    const deTrabajo = ['/inicio', '/casos', '/clientes', '/agenda', '/caso']
    expect([...conPregunta, ...deTrabajo].sort()).toEqual(allNavItems.map(({ to }) => to).sort())
    for (const { to } of allNavItems) expect(porPantalla[to]?.pasos.length, to).toBeGreaterThan(0)
  })

  it('cada paso dice una sola cosa: título corto y dos oraciones como mucho', () => {
    for (const clave of [PRIMER_CASO, ...Object.keys(porPantalla)]) {
      for (const { titulo, texto } of recorridoDe(clave)!.pasos) {
        expect(titulo.length, titulo).toBeLessThanOrEqual(45)
        expect(texto.length, titulo).toBeLessThanOrEqual(190)
      }
    }
  })
})

describe('La guía sobre la pantalla', () => {
  it('se abre desde «Guía», avanza, vuelve y al terminar devuelve el foco', async () => {
    const user = await abrir('/calculadoras')
    const boton = screen.getByRole('button', { name: 'Guía' })
    await user.click(boton)
    await user.click(await screen.findByRole('button', { name: /Cómo se usa esta pantalla/ }))

    const dialogo = within(await tarjeta())
    await waitFor(() => expect(dialogo.getByRole('heading', { name: 'Cuatro herramientas sueltas' })).toHaveFocus())
    expect(dialogo.getByText('1 de 2')).toBeInTheDocument()
    await user.click(dialogo.getByRole('button', { name: 'Siguiente' }))
    expect(await dialogo.findByRole('heading', { name: 'No necesitan un caso' })).toBeInTheDocument()
    await user.click(dialogo.getByRole('button', { name: 'Atrás' }))
    expect(await dialogo.findByRole('heading', { name: 'Cuatro herramientas sueltas' })).toBeInTheDocument()

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    // El menú que la abrió ya no está: el foco no se pierde en la página.
    await waitFor(() => expect(document.activeElement).not.toBe(document.body))
  })

  it('saltea lo que no está en la pantalla y sigue con lo que sí', async () => {
    const user = await abrir('/haber-inicial')
    await user.click(screen.getByRole('button', { name: 'Guía' }))
    await user.click(await screen.findByRole('button', { name: /Cómo se usa esta pantalla/ }))
    // Sin un cálculo no hay conclusión, fundamento ni «cómo sigue»: queda el paso que explica por qué está vacía.
    const dialogo = within(await tarjeta())
    expect(await dialogo.findByRole('heading', { name: 'Todavía no hay un cálculo' }, { timeout: 6000 })).toBeInTheDocument()
    expect(dialogo.getByRole('button', { name: 'Entendido' })).toBeInTheDocument()
  }, 12_000)

  it('una herramienta que parte de un caso ofrece el de ejemplo, que no se guarda', async () => {
    const repo = await conSesion()
    const crear = vi.spyOn(repo.casos, 'crear')
    const user = await abrir('/comparativo', repo)
    await user.click(screen.getByRole('button', { name: 'Guía' }))
    await user.click(await screen.findByRole('button', { name: /Cómo se usa esta pantalla/ }))
    const dialogo = within(await tarjeta())
    expect(dialogo.getByRole('heading', { name: 'Primero hace falta un caso' })).toBeInTheDocument()
    await user.click(dialogo.getByRole('button', { name: 'Usar el caso de ejemplo' }))

    expect(await dialogo.findByRole('heading', { name: 'El mismo caso, con cada criterio' })).toBeInTheDocument()
    expect(screen.getByText('Caso de ejemplo: no se guarda')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Guardar caso/ })).not.toBeInTheDocument()
    expect(crear).not.toHaveBeenCalled()
  })
})

describe('La guía de herramientas', () => {
  it('filtra por lo que se tiene a mano', async () => {
    const user = await abrir('/guia')
    await screen.findByRole('heading', { level: 1, name: 'Guía de herramientas' })
    const nombres = () => screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)
    expect(nombres()).toHaveLength(12)
    await user.click(screen.getByRole('button', { name: 'Lo que otorgó ANSES' }))
    expect(nombres()).toEqual(['¿ANSES lo calculó bien?', '¿Cuánto tendría que cobrar hoy?', '¿Conviene reclamar?'])
    await user.click(screen.getByRole('button', { name: 'Ver todas' }))
    expect(nombres()).toHaveLength(12)
  })

  it('marca las herramientas que la persona ya vio', async () => {
    marcarVisto('/movilidad')
    await abrir('/guia')
    const ficha = (await screen.findByRole('heading', { level: 3, name: '¿Cuánto tendría que cobrar hoy?' })).closest('article')!
    expect(within(ficha).getByText('Vista')).toBeInTheDocument()
    expect(screen.getAllByText('Vista')).toHaveLength(1)
    localStorage.clear()
  })

  it('el buscador encuentra una pantalla por la pregunta', async () => {
    const user = await abrir('/inicio')
    await user.keyboard('{Control>}k{/Control}')
    await user.type(await screen.findByRole('combobox'), 'cuanto le deben')
    const opciones = screen.getAllByRole('option')
    expect(opciones[0]).toHaveTextContent('Liquidación de sentencias')
  })
})

describe('Quien todavía no tiene casos', () => {
  it('ve cómo se hace el primero y puede practicar', async () => {
    const user = await abrir('/inicio', await conSesion((repo) => { vi.spyOn(repo.casos, 'listar').mockResolvedValue([]) }))
    const region = within(await screen.findByRole('region', { name: 'Tu primer caso' }))
    expect(region.getAllByRole('listitem')).toHaveLength(4)
    await user.click(region.getByRole('button', { name: 'Practicar con un ejemplo' }))
    expect(within(await tarjeta()).getByRole('heading', { name: 'Se empieza por la Historia Laboral' })).toBeInTheDocument()
  })

  it('un trabajo cargado a mano empieza con aportes, y si se destilda dice qué pasa', async () => {
    const user = await abrir('/caso')
    await user.type(await screen.findByLabelText(/^Fecha de nacimiento/), '1961-05-20')
    await user.selectOptions(screen.getByLabelText(/^Sexo a efectos del régimen/), 'varon')
    await user.type(screen.getByLabelText(/^Fecha de cese/), '2026-10-31')
    await user.type(screen.getByLabelText(/^Período de alta/), '2026-11')
    await user.click(screen.getByRole('button', { name: /^Continuar/ }))
    await user.click((await screen.findAllByRole('button', { name: /Agregar servicio/ }))[0])
    const aportes = await screen.findByRole('checkbox', { name: 'Con aportes' })
    expect(aportes).toBeChecked()
    expect(aportes).not.toHaveAccessibleDescription()
    await user.click(aportes)
    expect(aportes).toHaveAccessibleDescription('Sin aportes, no suma años.')
  })

  it('Movilidad vacía no pide revisar datos que todavía no hay', async () => {
    await abrir('/movilidad')
    await screen.findByLabelText(/^Haber de partida/)
    expect(screen.queryByText('Datos del cálculo')).not.toBeInTheDocument()
    expect(screen.queryByText('Por revisar')).not.toBeInTheDocument()
  })
})
