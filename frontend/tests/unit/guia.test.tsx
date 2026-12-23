import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import publishedAmounts from '../../../contracts/ejemplos/montos-2026-11.json'
import { AppRoutes } from '../../src/App'
import { allNavItems } from '../../src/components/layout/navigation'
import comparativo from '../../../contracts/ejemplos/comparativo.solicitud.json'
import { casoEntero, parteEntera } from '../../src/features/guia/demostracion'
import { enVivo, pantallaDe, porPantalla, PRIMER_CASO, recorridoDe } from '../../src/features/guia/recorridos'
import { preguntas } from '../../src/features/inicio/preguntas'
import { createMockRepositorio, MOCK_CUENTA } from '../../src/lib/casos/mock'
import type { Repositorio } from '../../src/lib/casos/types'
import { irAlPaso, marcarVisto, olvidarGuia, tomarLoApartado } from '../../src/lib/guia'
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

/** Con un dato propio, la guía no carga el ejemplo sola: señala lo que hay o lo ofrece. */
async function abrirConLoPropio(menu: string, repo?: Repositorio) {
  const user = await abrir('/calculadoras', repo)
  await user.type(await screen.findByLabelText(/^Importe 1/), '4567')
  await user.click(within(screen.getByRole('navigation', { name: 'Principal' })).getByRole('link', { name: menu }))
  await screen.findByRole('heading', { level: 1, name: menu })
  return user
}

beforeAll(async () => {
  preloadAllRoutes()
  await Promise.all(['/inicio', '/guia', '/caso', '/casos', '/cuenta', '/calculadoras', '/conciliacion', '/movilidad'].map(preloadRoute))
  await Promise.all([import('../../src/features/guia/GuiaViva'), import('../../src/features/guia/AyudaMenu')])
})
afterEach(() => {
  // Como al salir de la cuenta: lo que una prueba apartó no puede volver en la que sigue.
  act(() => olvidarGuia())
  localStorage.clear()
})

describe('Los recorridos', () => {
  it('cada herramienta del menú tiene su pregunta y su recorrido', () => {
    const conPregunta = preguntas.flatMap(({ items }) => items.map(({ to }) => to))
    // Inicio, los casos, las personas, la agenda y la carga no son una pregunta: son donde se trabaja.
    const deTrabajo = ['/inicio', '/casos', '/clientes', '/agenda', '/caso']
    expect([...conPregunta, ...deTrabajo].sort()).toEqual(allNavItems.map(({ to }) => to).sort())
    for (const { to } of allNavItems) expect(porPantalla[to]?.pasos.length, to).toBeGreaterThan(0)
  })

  it('cada paso dice una sola cosa: título corto y dos oraciones como mucho', () => {
    for (const { pasos } of [recorridoDe(PRIMER_CASO)!, ...Object.values(porPantalla), ...Object.values(enVivo)]) {
      for (const { titulo, texto } of pasos) {
        expect(titulo.length, titulo).toBeLessThanOrEqual(45)
        expect(texto.length, titulo).toBeLessThanOrEqual(190)
      }
    }
  })

  it('cada herramienta que se ve funcionando tiene sus datos de ejemplo y llega a un resultado', () => {
    // Las doce de la guía de herramientas. Los índices son públicos: se muestran como están.
    expect(Object.keys(enVivo).sort()).toEqual(preguntas.flatMap(({ items }) => items.map(({ to }) => to)).sort())
    for (const [ruta, { pasos, ejemplo }] of Object.entries(enVivo)) {
      if (ruta === '/indices') continue
      expect(ejemplo, ruta).toBe(true)
      expect(pasos.some(({ tocar }) => tocar) && pasos.some(({ espera }) => espera), ruta).toBe(true)
      for (const { escribe } of pasos) if (escribe) expect(Object.keys(parteEntera(ruta, escribe)), `${ruta} ${escribe}`).not.toHaveLength(0)
    }
    // El de comparar escenarios es el ejemplo del contrato: ahí se sabe que cada criterio paga distinto.
    const { criterio_actualizacion, ...solicitud } = casoEntero('/comparativo')['carga.solicitud'] as Record<string, unknown>
    expect(criterio_actualizacion).toBe('oficial')
    expect(solicitud).toEqual(comparativo.value.haber_inicial)
  })

  it('las pantallas de un caso, una entrega o un cliente tienen el suyo', () => {
    expect(['/casos', '/casos/abc', '/casos/abc/entregas/9', '/clientes/abc', '/cuenta'].map(pantallaDe))
      .toEqual(['/casos', '/casos/:id', '/casos/:id/entregas/:entrega', '/clientes/:id', '/cuenta'])
    for (const ruta of ['/casos/abc', '/casos/abc/entregas/9', '/clientes/abc', '/cuenta', '/entrega', '/guia']) {
      expect(recorridoDe(ruta)!.pasos.every((paso) => paso.ruta === ruta), ruta).toBe(true)
    }
    expect(recorridoDe('/verificacion')).toBeUndefined()
  })
})

describe('La guía de lo que se está mirando', () => {
  const guia = () => screen.getByRole('button', { name: 'Guía' })

  it('con la papelera abierta, empieza por ella; con un atajo la abre y después la deja como estaba', async () => {
    const user = await abrir('/casos')
    const [casos, papelera] = await Promise.all(['Casos', 'Papelera'].map((nombre) => screen.findByRole('tab', { name: new RegExp(`^${nombre}`) })))
    await user.click(guia())
    await user.click(await screen.findByRole('button', { name: 'La papelera' }))
    const dialogo = within(await tarjeta())
    expect(await dialogo.findByRole('heading', { name: 'La papelera guarda 10 días' })).toBeInTheDocument()
    await waitFor(() => expect(papelera).toHaveAttribute('aria-selected', 'true'))
    await user.click(dialogo.getByRole('button', { name: 'Terminar el recorrido' }))
    expect(casos).toHaveAttribute('aria-selected', 'true')

    await user.click(papelera)
    await user.click(guia())
    await user.click(await screen.findByRole('button', { name: /Cómo funciona la papelera/ }))
    await user.click(await within(await tarjeta()).findByRole('button', { name: 'Entendido' }))
    expect(papelera).toHaveAttribute('aria-selected', 'true')
  })

  it('el menú de la cuenta lleva a su guía', async () => {
    const user = await abrir('/inicio')
    await user.click(await screen.findByRole('button', { name: /Cuenta de Laura Ficticia/ }))
    await user.click(screen.getByRole('button', { name: 'Cómo funciona tu cuenta' }))
    expect(await within(await tarjeta()).findByRole('heading', { name: 'Tu cuenta, desde cualquier pantalla' })).toBeInTheDocument()
    expect(await screen.findByRole('tab', { name: /Preferencias/ })).toBeInTheDocument()
  })

  it('si lo que falta es opcional y no está, termina ahí', async () => {
    // Sin ningún resultado, la entrega tiene un solo paso que mostrar.
    const user = await abrir('/entrega')
    await user.click(guia())
    await user.click(await screen.findByRole('button', { name: /Cómo se usa esta pantalla/ }))
    const dialogo = within(await tarjeta())
    expect(await dialogo.findByRole('heading', { name: 'Primero hace falta un resultado' })).toBeInTheDocument()
    await user.click(dialogo.getByRole('button', { name: 'Siguiente' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument(), { timeout: 6000 })
    expect(screen.queryByText('Así funciona')).not.toBeInTheDocument()
  }, 12_000)

  it('al terminar la de un caso no queda anotado cuál era', async () => {
    const user = await abrir('/casos/caso-calculado')
    await screen.findByRole('heading', { level: 2, name: /Constancias de cálculo/ })
    await user.click(guia())
    await user.click(await screen.findByRole('button', { name: 'Constancias' }))
    await user.click(await within(await tarjeta()).findByRole('button', { name: 'Entendido' }))
    expect(JSON.stringify({ ...localStorage })).toContain('/casos/:id')
    expect(JSON.stringify({ ...localStorage })).not.toContain('caso-calculado')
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
    expect(dialogo.getByText('1 de 5')).toBeInTheDocument()
    await user.click(dialogo.getByRole('button', { name: 'Siguiente' }))
    expect(await dialogo.findByRole('heading', { name: 'Hasta qué día' })).toBeInTheDocument()
    await user.click(dialogo.getByRole('button', { name: 'Atrás' }))
    expect(await dialogo.findByRole('heading', { name: 'Cuatro herramientas sueltas' })).toBeInTheDocument()

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    // El menú que la abrió ya no está: el foco no se pierde en la página.
    await waitFor(() => expect(document.activeElement).not.toBe(document.body))
  })

  it('sin nada cargado, muestra la herramienta con datos de ejemplo y los saca al terminar', async () => {
    const user = await abrir('/calculadoras')
    await user.click(screen.getByRole('button', { name: 'Guía' }))
    await user.click(await screen.findByRole('button', { name: /Cómo se usa esta pantalla/ }))
    await tarjeta()
    expect(await screen.findByDisplayValue('Diferencia de marzo')).toBeInTheDocument()
    expect(screen.getByText('Caso de ejemplo')).toBeInTheDocument()
    act(() => irAlPaso(5))
    const dialogo = within(await tarjeta())
    expect(await dialogo.findByRole('heading', { name: 'Así funciona' })).toBeInTheDocument()
    await user.click(dialogo.getByRole('button', { name: 'Usarla con lo mío' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(screen.queryByDisplayValue('Diferencia de marzo')).not.toBeInTheDocument()
    expect(screen.queryByText('Caso de ejemplo')).not.toBeInTheDocument()
  })

  it('con algo propio cargado, señala las partes de la pantalla y no escribe nada', async () => {
    const user = await abrir('/calculadoras')
    await user.type(await screen.findByLabelText(/^Importe 1/), '4567')
    await user.click(screen.getByRole('button', { name: 'Guía' }))
    await user.click(await screen.findByRole('button', { name: /Cómo se usa esta pantalla/ }))
    const dialogo = within(await tarjeta())
    expect(dialogo.getByText('1 de 2')).toBeInTheDocument()
    await user.click(dialogo.getByRole('button', { name: 'Siguiente' }))
    await user.click(await dialogo.findByRole('button', { name: 'Entendido' }))
    expect(screen.getByLabelText(/^Importe 1/)).toHaveValue('4567')
    expect(screen.queryByText('Caso de ejemplo: no se guarda')).not.toBeInTheDocument()
  })

  it('lo que estaba a medio cargar en otra pantalla vuelve al cerrar el recorrido', async () => {
    const user = await abrir('/calculadoras')
    await user.type(await screen.findByLabelText(/^Importe 1/), '4567')
    await user.click(screen.getByRole('button', { name: 'Guía' }))
    await user.click(await screen.findByRole('button', { name: /Recorrer un caso completo/ }))
    const dialogo = within(await tarjeta())
    expect(await dialogo.findByRole('heading', { name: 'Se empieza por la Historia Laboral' })).toBeInTheDocument()
    await screen.findByRole('heading', { level: 1, name: 'Carga del caso' })
    await user.click(dialogo.getByRole('button', { name: 'Terminar el recorrido' }))
    await user.click(within(screen.getByRole('navigation', { name: 'Principal' })).getByRole('link', { name: 'Calculadoras' }))
    expect(await screen.findByLabelText(/^Importe 1/)).toHaveValue('4567')
    expect(screen.queryByText('Caso de ejemplo: no se guarda')).not.toBeInTheDocument()
  })

  it('al salir de la cuenta no queda nada: ni el recorrido ni lo que se había apartado', async () => {
    const user = await abrir('/calculadoras')
    await user.type(await screen.findByLabelText(/^Importe 1/), '4567')
    await user.click(screen.getByRole('button', { name: 'Guía' }))
    await user.click(await screen.findByRole('button', { name: /Recorrer un caso completo/ }))
    await screen.findByRole('heading', { level: 1, name: 'Carga del caso' })
    await user.click(screen.getByRole('button', { name: /^Cuenta de/ }))
    await user.click(await screen.findByRole('button', { name: 'Salir' }))
    await user.type(await screen.findByLabelText(/^Correo/), MOCK_CUENTA.correo)
    await user.type(screen.getByLabelText(/^Contraseña/), MOCK_CUENTA.contrasena)
    await user.click(screen.getByRole('button', { name: 'Ingresar' }))
    await screen.findByRole('navigation', { name: 'Principal' })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.queryByText('Recorrido en pausa')).not.toBeInTheDocument()
    expect(tomarLoApartado()).toBeUndefined()
  })

  it('saltea lo que no está en la pantalla y sigue con lo que sí', async () => {
    const user = await abrirConLoPropio('Haber inicial')
    await user.click(screen.getByRole('button', { name: 'Guía' }))
    await user.click(await screen.findByRole('button', { name: /Cómo se usa esta pantalla/ }))
    // Sin un cálculo no hay conclusión, fundamento ni «cómo sigue»: queda el paso que explica por qué está vacía.
    const dialogo = within(await tarjeta())
    expect(await dialogo.findByRole('heading', { name: 'Todavía no hay un cálculo' }, { timeout: 6000 })).toBeInTheDocument()
    expect(dialogo.getByRole('button', { name: 'Entendido' })).toBeInTheDocument()
  }, 12_000)

  it('si no llega el cálculo del ejemplo, lo dice y no deja nada a medio cargar', async () => {
    // Acá la API no responde a los cálculos.
    const user = await abrir('/haber-inicial')
    await user.click(screen.getByRole('button', { name: 'Guía' }))
    await user.click(await screen.findByRole('button', { name: /Cómo se usa esta pantalla/ }))
    expect(await screen.findByText(/No llegó el cálculo del ejemplo/)).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.queryByText('Caso de ejemplo')).not.toBeInTheDocument()
  })

  it('una herramienta que parte de un caso ofrece el de ejemplo, que no se guarda', async () => {
    const repo = await conSesion()
    const crear = vi.spyOn(repo.casos, 'crear')
    const user = await abrirConLoPropio('Comparar con ANSES', repo)
    await user.click(screen.getByRole('button', { name: 'Guía' }))
    await user.click(await screen.findByRole('button', { name: /Cómo se usa esta pantalla/ }))
    const dialogo = within(await tarjeta())
    expect(dialogo.getByRole('heading', { name: 'Primero hace falta un caso' })).toBeInTheDocument()
    await user.click(dialogo.getByRole('button', { name: 'Usar el caso de ejemplo' }))

    expect(await dialogo.findByRole('heading', { name: 'Los números de ANSES' })).toBeInTheDocument()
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
    expect(nombres()).toHaveLength(16)
    await user.click(screen.getByRole('button', { name: 'Lo que otorgó ANSES' }))
    expect(nombres()).toEqual(['¿ANSES lo calculó bien?', '¿Cuánto tendría que cobrar hoy?', '¿Conviene reclamar?'])
    await user.click(screen.getByRole('button', { name: 'Ver todas' }))
    expect(nombres()).toHaveLength(16)
  })

  it('un recorrido que se dejó a medias se puede seguir', async () => {
    const user = await abrir('/guia')
    await user.click(await screen.findByRole('button', { name: 'Empezar el recorrido' }))
    const dialogo = within(await tarjeta())
    await screen.findByRole('heading', { level: 1, name: 'Carga del caso' })
    await user.click(dialogo.getByRole('button', { name: 'Siguiente' }))
    await dialogo.findByRole('heading', { name: 'Quién es y cuándo dejó de trabajar' })
    await user.click(dialogo.getByRole('button', { name: 'Terminar el recorrido' }))
    await user.click(screen.getByRole('button', { name: 'Guía' }))
    await user.click(await screen.findByRole('link', { name: /Todas las herramientas/ }))
    expect(await screen.findByRole('button', { name: 'Empezar de nuevo' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Seguir desde «Quién es y cuándo dejó de trabajar»' }))
    expect(within(await tarjeta()).getByRole('heading', { name: 'Quién es y cuándo dejó de trabajar' })).toBeInTheDocument()
  })

  it('marca las herramientas que la persona ya vio', async () => {
    marcarVisto('/movilidad')
    await abrir('/guia')
    const ficha = (await screen.findByRole('heading', { level: 3, name: '¿Cuánto tendría que cobrar hoy?' })).closest('article')!
    expect(within(ficha).getByText('Vista')).toBeInTheDocument()
    expect(screen.getAllByText('Vista')).toHaveLength(1)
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
