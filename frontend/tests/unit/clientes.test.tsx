import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import publishedAmounts from '../../../contracts/ejemplos/montos-2026-11.json'
import { AppRoutes } from '../../src/App'
import { buscarClientes, formatCuil, homonimos, problemaDelCuil } from '../../src/features/clientes/cuil'
import { reiniciarAutoguardado, versionVigente } from '../../src/lib/casos/autoguardado'
import { cambiarFicha } from '../../src/lib/casos/ficha'
import { createMockRepositorio, MOCK_CUENTA } from '../../src/lib/casos/mock'
import { nombreCompleto, type CasoAbierto } from '../../src/lib/casos/session'
import type { ClienteResumen, Repositorio } from '../../src/lib/casos/types'
import { preloadRoute } from '../../src/routes'

vi.mock('../../src/api/client', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../src/api/client')>()
  return {
    ...original,
    getLatestPublishedAmounts: vi.fn(async () => publishedAmounts.value),
    apiClient: { ...original.apiClient, GET: vi.fn(async () => ({ data: { version_datos: '2026-12' } })) },
  }
})

const crear = () => createMockRepositorio({ latencia: [0, 0] })

async function conSesion() {
  const repo = crear()
  await repo.sesion.ingresar(MOCK_CUENTA.correo, MOCK_CUENTA.contrasena)
  return repo
}

function abrir(path: string, repositorio: Repositorio = crear()) {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[path]}><AppRoutes repositorio={repositorio} /></MemoryRouter>
    </QueryClientProvider>,
  )
  return repositorio
}

const resumen = (id: string, nombre: string, cuil?: string): ClienteResumen => ({
  id, nombre, cuil, casos: 0, version: 1, creado: '2026-12-01T09:00:00-03:00', modificado: '2026-12-01T09:00:00-03:00',
})

beforeAll(async () => { await Promise.all(['/clientes', '/casos', '/cuenta'].map(preloadRoute)) })
beforeEach(() => {
  reiniciarAutoguardado()
  window.localStorage.clear()
})

describe('CUIL y búsqueda', () => {
  it('controla el último número y acepta guiones, puntos y espacios', () => {
    expect(problemaDelCuil('20-00000000-1')).toBeUndefined()
    expect(problemaDelCuil('27 00000000 6')).toBeUndefined()
    expect(problemaDelCuil('20.00000000.2')).toMatch(/no es válido/)
    expect(problemaDelCuil('2000000000')).toMatch(/11 números/)
    expect(problemaDelCuil('20-0000000A-1')).toMatch(/11 números/)
    expect(formatCuil('20000000001')).toBe('20-00000000-1')
  })

  it('busca sin acentos en el nombre y por parte del CUIL, y reconoce homónimos', () => {
    const clientes = [resumen('a', 'Pérez Ficticio, Juan', '20000000001'), resumen('b', 'perez  ficticio, juan'), resumen('c', 'López Ficticia, Carmen', '27000000006')]
    expect(buscarClientes(clientes, 'PEREZ').map(({ id }) => id)).toEqual(['a', 'b'])
    expect(buscarClientes(clientes, '27-0000').map(({ id }) => id)).toEqual(['c'])
    expect(buscarClientes(clientes, '').length).toBe(3)
    expect(homonimos(clientes, 'Perez Ficticio, Juan', 'a').map(({ id }) => id)).toEqual(['b'])
    expect(homonimos(clientes, '  ')).toEqual([])
  })

  it('al imprimir nombra al cliente y al caso, sin repetir', () => {
    const caso: CasoAbierto = { id: 'x', nombre: 'Reajuste', version: 1, cliente: { id: 'a', nombre: 'Pérez Ficticio, Juan' } }
    expect(nombreCompleto(caso)).toBe('Pérez Ficticio, Juan · Reajuste')
    expect(nombreCompleto({ ...caso, nombre: 'Pérez Ficticio, Juan' })).toBe('Pérez Ficticio, Juan')
    expect(nombreCompleto({ ...caso, cliente: null })).toBe('Reajuste')
    expect(nombreCompleto(null)).toBeUndefined()
  })
})

describe('Cambiar el cliente de un caso', () => {
  it('no toca lo cargado ni los resultados, tampoco al borrar el cliente', async () => {
    const repo = await conSesion()
    const antes = await repo.casos.obtener('caso-calculado')
    const vinculado = await repo.casos.modificarFicha('caso-calculado', { cliente_id: 'cliente-01', version: antes.version })
    expect(vinculado.cliente?.nombre).toBe('López Ficticia, Carmen')
    expect(vinculado.snapshot).toEqual(antes.snapshot)
    expect((await repo.clientes.obtener('cliente-01')).casos).toBe(1)
    await repo.clientes.borrar('cliente-01')
    const despues = await repo.casos.obtener('caso-calculado')
    expect(despues.cliente).toBeNull()
    expect(despues.snapshot).toEqual(antes.snapshot)
  })

  it('con el caso abierto, anota su versión: el próximo guardado no choca con uno mismo', async () => {
    const repo = await conSesion()
    const caso = await repo.casos.obtener('caso-calculado')
    const setCasoAbierto = vi.fn()
    const session = { conSesion: (accion: (r: Repositorio) => Promise<unknown>) => accion(repo), casoAbierto: { id: caso.id, nombre: caso.nombre, version: caso.version }, setCasoAbierto }
    await cambiarFicha(session as never, caso, { cliente_id: 'cliente-01' })
    expect(setCasoAbierto).toHaveBeenCalledWith(expect.objectContaining({ id: caso.id, cliente: { id: 'cliente-01', nombre: 'López Ficticia, Carmen' } }))
    await expect(repo.casos.guardar(caso.id, { snapshot: caso.snapshot, version: versionVigente(caso.id, caso.version) })).resolves.toMatchObject({ cliente: { id: 'cliente-01' } })
  })

  it('si otra sesión cambió el caso, vincula igual pero el próximo guardado encuentra el conflicto', async () => {
    const repo = await conSesion()
    const caso = await repo.casos.obtener('caso-borrador')
    await repo.casos.guardar(caso.id, { snapshot: { fields: { 'carga.nombre': 'Otra' }, stages: {} }, version: caso.version })
    const session = { conSesion: (accion: (r: Repositorio) => Promise<unknown>) => accion(repo), casoAbierto: { id: caso.id, nombre: caso.nombre, version: caso.version }, setCasoAbierto: vi.fn() }
    await cambiarFicha(session as never, caso, { cliente_id: 'cliente-01' })
    expect((await repo.casos.obtener(caso.id)).cliente?.id).toBe('cliente-01')
    expect(versionVigente(caso.id, caso.version)).toBe(caso.version)
    await expect(repo.casos.guardar(caso.id, { snapshot: caso.snapshot, version: versionVigente(caso.id, caso.version) })).rejects.toMatchObject({ codigo: 'CONFLICTO' })
  })
})

describe('Pantallas de clientes', () => {
  it('avisa si el nombre ya existe sin impedirlo, y rechaza un CUIL repetido', async () => {
    const user = userEvent.setup()
    const repo = abrir('/clientes')
    await user.click(await screen.findByRole('button', { name: 'Nuevo cliente' }))
    const dialogo = screen.getByRole('dialog', { name: 'Nuevo cliente' })
    await user.click(within(dialogo).getByRole('button', { name: 'Crear cliente' }))
    expect(within(dialogo).getByLabelText('Nombre')).toHaveAccessibleDescription('Escribí el nombre del cliente.')
    await user.type(within(dialogo).getByLabelText('Nombre'), 'lopez ficticia, carmen')
    expect(within(dialogo).getByRole('status')).toHaveTextContent('Ya hay un cliente con este nombre (CUIL 27-00000000-6)')
    await user.type(within(dialogo).getByLabelText(/^CUIL/), '27-00000000-6')
    await user.click(within(dialogo).getByRole('button', { name: 'Crear cliente' }))
    expect(within(dialogo).getByLabelText(/^CUIL/)).toHaveAccessibleDescription('Ese CUIL ya es de López Ficticia, Carmen.')
    await user.clear(within(dialogo).getByLabelText(/^CUIL/))
    await user.click(within(dialogo).getByRole('button', { name: 'Crear cliente' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'lopez ficticia, carmen' })).toBeInTheDocument()
    expect(await repo.clientes.listar()).toHaveLength(2)
    expect(JSON.stringify(window.localStorage)).not.toContain('ficticia')
  })

  it('edita solo lo que cambió y vacía lo que se borró', async () => {
    const user = userEvent.setup()
    const repo = crear()
    const modificar = vi.spyOn(repo.clientes, 'modificar')
    abrir('/clientes/cliente-01', repo)
    await user.click(await screen.findByRole('button', { name: 'Editar' }))
    const dialogo = screen.getByRole('dialog', { name: 'Editar cliente' })
    await user.clear(within(dialogo).getByLabelText(/^Teléfono/))
    await user.type(within(dialogo).getByLabelText(/^Nota/), 'Prefiere que la llamen de tarde.')
    await user.click(within(dialogo).getByRole('button', { name: 'Guardar cambios' }))
    expect(await screen.findByText('Prefiere que la llamen de tarde.')).toBeInTheDocument()
    expect(modificar).toHaveBeenCalledWith('cliente-01', { cambios: { telefono: null, nota: 'Prefiere que la llamen de tarde.' }, version: 1 })
  })

  it('un caso sin cliente propone crear uno con su nombre, y la lista lo filtra', async () => {
    const user = userEvent.setup()
    abrir('/casos')
    const lista = await screen.findByRole('table', { name: 'Casos del estudio' })
    await user.click(within(lista).getByRole('button', { name: 'Más acciones de Gómez Ficticia, Ana' }))
    await user.click(within(lista).getByRole('button', { name: 'Cliente y responsable' }))
    const dialogo = screen.getByRole('dialog', { name: 'Cliente y responsable' })
    await user.click(await within(dialogo).findByRole('radio', { name: 'Crear cliente: Gómez Ficticia, Ana' }))
    await user.selectOptions(within(dialogo).getByLabelText('Responsable'), 'usr-02')
    await user.click(within(dialogo).getByRole('button', { name: 'Guardar' }))
    await waitFor(() => expect(within(lista).getAllByRole('link', { name: 'Gómez Ficticia, Ana' })).toHaveLength(2))
    await user.selectOptions(await screen.findByLabelText('Responsable'), 'usr-02')
    await waitFor(() => expect(within(lista).getAllByRole('row')).toHaveLength(2))
    await user.selectOptions(screen.getByLabelText('Responsable'), 'todos')
    await user.selectOptions(screen.getByLabelText('Cliente'), 'sin-cliente')
    await waitFor(() => expect(within(lista).getAllByRole('row')).toHaveLength(3))
  })

  it('borrar un cliente avisa qué pasa con sus casos y los deja en la lista', async () => {
    const user = userEvent.setup()
    const repo = await conSesion()
    await repo.casos.modificarFicha('caso-calculado', { cliente_id: 'cliente-01', version: 1 })
    abrir('/clientes/cliente-01', repo)
    await user.click(await screen.findByRole('button', { name: 'Más acciones del cliente' }))
    await user.click(screen.getByRole('button', { name: 'Borrar cliente' }))
    const dialogo = screen.getByRole('dialog', { name: '¿Borrar a López Ficticia, Carmen?' })
    expect(dialogo).toHaveTextContent('Su caso queda guardado, sin cliente.')
    await user.click(within(dialogo).getByRole('button', { name: 'Borrar cliente' }))
    expect(await screen.findByText('Todavía no cargaste clientes')).toBeInTheDocument()
    expect((await repo.casos.obtener('caso-calculado')).cliente).toBeNull()
  })

  it('el modo privado desenfoca el nombre y el CUIL', async () => {
    const user = userEvent.setup()
    abrir('/cuenta')
    await user.click(await screen.findByRole('tab', { name: 'Preferencias' }))
    await user.click(await screen.findByRole('switch', { name: /Modo privado/ }))
    await user.click(screen.getAllByRole('link', { name: /Clientes/ })[0])
    expect(await screen.findByRole('link', { name: 'López Ficticia, Carmen' })).toHaveClass('is-private')
    expect(screen.getByText('27-00000000-6').closest('td')).toHaveClass('is-private')
  })
})
