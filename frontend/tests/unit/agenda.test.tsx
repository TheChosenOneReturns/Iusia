import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import tareasEjemplo from '../../../contracts/ejemplos/tareas.json'
import tareaEjemplo from '../../../contracts/ejemplos/tarea.json'
import casoTareas from '../../../contracts/ejemplos/caso-tareas.json'
import publishedAmounts from '../../../contracts/ejemplos/montos-2026-11.json'
import { AppRoutes } from '../../src/App'
import { cuandoVence, fechaConDia } from '../../src/features/agenda/textos'
import { createApiRepositorio } from '../../src/lib/casos/api'
import { createMockRepositorio, MOCK_CUENTA } from '../../src/lib/casos/mock'
import type { Repositorio } from '../../src/lib/casos/types'
import { preloadAllRoutes, preloadRoute } from '../../src/routes'

/** E4-04: qué se hace, para cuándo y quién. Las reglas de la fecha y los permisos se prueban en el servidor. */

vi.mock('../../src/api/client', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../src/api/client')>()
  return {
    ...original,
    getLatestPublishedAmounts: vi.fn(async () => publishedAmounts.value),
    apiClient: { ...original.apiClient, GET: vi.fn(async () => ({ data: { version_datos: '2026-12' } })) },
  }
})

const TOMAS = 'usr-02'
const LAURA = 'usr-01'
const dia = (dias: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' }).format(Date.now() + dias * 86_400_000)

/** El repositorio de demostración con la sesión de quien se pida. */
async function como(correo = MOCK_CUENTA.correo, preparar?: (repo: Repositorio) => Promise<unknown>) {
  const repo = createMockRepositorio({ latencia: [0, 0] })
  await repo.sesion.ingresar(MOCK_CUENTA.correo, MOCK_CUENTA.contrasena)
  await preparar?.(repo)
  await repo.sesion.salir()
  await repo.sesion.ingresar(correo, correo === MOCK_CUENTA.correo ? MOCK_CUENTA.contrasena : 'x')
  return repo
}
const TOMAS_CORREO = 'tomas@ejemplo.test'

function abrir(repo: Repositorio, ruta: string) {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[ruta]}><AppRoutes repositorio={repo} /></MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeAll(async () => {
  preloadAllRoutes()
  await Promise.all(['/agenda', '/casos', '/inicio'].map(preloadRoute))
})

describe('Las fechas', () => {
  it('dice cuándo vence con el día de la semana, sin correrse por el huso', () => {
    expect(cuandoVence('2026-12-21', '2026-12-22')).toBe('Venció ayer')
    expect(cuandoVence('2026-12-22', '2026-12-22')).toBe('Vence hoy')
    expect(cuandoVence('2027-01-01', '2026-12-31')).toBe('Vence mañana')
    expect(cuandoVence('2026-12-30', '2026-12-22')).toMatch(/^Vence (en|dentro de) 8 días$/)
    expect(fechaConDia('2026-12-26')).toMatch(/^sáb.* 26 dic\.? 2026$/)
  })
})

describe('El adaptador de la API', () => {
  it('recorre las páginas de lo pendiente y habla con cada operación', async () => {
    const pedidos: string[] = []
    const paginas = [{ ...tareasEjemplo.value, siguiente: 'abc' }, { ...tareasEjemplo.value, siguiente: null }]
    const repo = createApiRepositorio('http://api.test', (async (url: RequestInfo | URL, init: RequestInit = {}) => {
      const ruta = String(url).replace('http://api.test', '')
      const version = (init.headers as Record<string, string>)['If-Match']
      pedidos.push([init.method, ruta, version, init.body].filter(Boolean).join(' '))
      if (init.method === 'DELETE' && !ruta.endsWith('/completada')) return new Response(null, { status: 204 })
      const cuerpo = ruta.startsWith('/v1/tareas?limite') ? paginas.shift() : ruta.startsWith('/v1/tareas?') ? tareasEjemplo.value : ruta.endsWith('/tareas') && init.method === 'GET' ? casoTareas.value : tareaEjemplo.value
      return new Response(JSON.stringify(cuerpo), { status: 200 })
    }) as typeof fetch)
    const { hoy, tareas } = await repo.tareas.pendientes()
    expect(hoy).toBe(tareasEjemplo.value.hoy)
    expect(tareas).toHaveLength(tareasEjemplo.value.tareas.length * 2)
    await repo.tareas.hechas({ sinResponsable: true, cursor: 'x' })
    await repo.tareas.hechas({ responsable: 'usr_2' })
    expect(await repo.tareas.delCaso('caso_1')).toEqual(casoTareas.value)
    await repo.tareas.crear('caso_1', { titulo: 'Apelar' })
    await repo.tareas.modificar('tar_1', { cambios: { responsable_id: null }, version: 4 })
    await repo.tareas.completar('tar_1', true)
    await repo.tareas.completar('tar_1', false)
    await repo.tareas.borrar('tar_1')
    expect(pedidos).toEqual([
      'GET /v1/tareas?limite=100', 'GET /v1/tareas?limite=100&cursor=abc',
      'GET /v1/tareas?estado=hecha&sin_responsable=true&cursor=x', 'GET /v1/tareas?estado=hecha&responsable=usr_2',
      'GET /v1/casos/caso_1/tareas', 'POST /v1/casos/caso_1/tareas {"titulo":"Apelar"}', 'PATCH /v1/tareas/tar_1 "4" {"responsable_id":null}',
      'POST /v1/tareas/tar_1/completada', 'DELETE /v1/tareas/tar_1/completada', 'DELETE /v1/tareas/tar_1',
    ])
  })
})

const grupo = (nombre: RegExp) => screen.getByRole('region', { name: nombre })

describe('La agenda', () => {
  it('distingue lo vencido, lo que viene y lo que no tiene responsable, con el autor y el origen de cada fecha', async () => {
    const user = userEvent.setup()
    abrir(await como(), '/agenda')
    const vencidas = await screen.findByRole('region', { name: /^Vencidas/ })
    expect(within(vencidas).getByText('Venció ayer')).toBeVisible()
    expect(within(vencidas).getByText('Tomás Ficticio')).toBeVisible()
    expect(within(vencidas).getByText(/Fecha puesta por Laura Ficticia .*Origen: la eligió el estudio/)).toBeVisible()
    expect(within(grupo(/^En los próximos 7 días/)).getByText('Llevar la documentación a la UDAI')).toBeVisible()
    expect(within(grupo(/^Sin fecha/)).getByText('Sin responsable')).toBeVisible()
    expect(screen.getByText('1 vencida, 1 en los próximos 7 días')).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Ver 1 tarea sin responsable' }))
    expect(screen.getAllByRole('checkbox')).toHaveLength(1)
    expect(screen.getByText('Volver a calcular con los datos vigentes')).toBeVisible()
    await user.selectOptions(screen.getByLabelText('Responsable'), 'Tomás Ficticio')
    expect(screen.getAllByRole('checkbox', { name: /certificación/ })).toHaveLength(1)
    expect(screen.queryByText('Volver a calcular con los datos vigentes')).toBeNull()
  })

  it('completar deja la tarea en su lugar, se puede deshacer y pasa a las hechas', async () => {
    const user = userEvent.setup()
    const repo = await como()
    abrir(repo, '/agenda')
    const casilla = await screen.findByRole('checkbox', { name: /certificación/ })
    await user.click(casilla)
    await waitFor(() => expect(screen.getByText('1 en los próximos 7 días')).toBeVisible())
    expect(within(grupo(/^Vencidas/)).getByRole('checkbox')).toBeChecked()
    expect(within(grupo(/^Vencidas/)).getByText(/La hizo Laura Ficticia/)).toBeVisible()
    await user.click(screen.getByRole('checkbox', { name: /certificación/ }))
    await waitFor(() => expect(screen.getByText('1 vencida, 1 en los próximos 7 días')).toBeVisible())
    await user.click(screen.getByRole('checkbox', { name: /certificación/ }))
    await waitFor(() => expect(screen.getByRole('checkbox', { name: /certificación/ })).toBeChecked())
    await user.click(screen.getByRole('button', { name: 'Hechas' }))
    expect(await screen.findByText('Pedir la certificación de servicios')).toBeVisible()
    expect(screen.getAllByRole('checkbox')).toHaveLength(1)
    expect((await repo.tareas.pendientes()).tareas).toHaveLength(2)
  })

  it('al volver a la pestaña se pone al día', async () => {
    const repo = await como()
    abrir(repo, '/agenda')
    await screen.findByRole('checkbox', { name: /certificación/ })
    await repo.tareas.crear('caso-calculado', { titulo: 'Apelar la resolución', vencimiento: { fecha: dia(0), origen: 'notificacion' } })
    act(() => { document.dispatchEvent(new Event('visibilitychange')) })
    expect(within(await screen.findByRole('region', { name: /^Para hoy/ })).getByText('Vence hoy')).toBeVisible()
  })

  it('una tarea nueva elige el caso, y una fecha no se guarda sin decir de dónde sale', async () => {
    const user = userEvent.setup()
    const repo = await como()
    const crear = vi.spyOn(repo.tareas, 'crear')
    abrir(repo, '/agenda')
    await screen.findByRole('checkbox', { name: /certificación/ })
    await user.click(screen.getByRole('button', { name: 'Nueva tarea' }))
    const dialogo = screen.getByRole('dialog', { name: 'Nueva tarea' })
    expect(within(dialogo).getByText(/Iusia no calcula plazos/)).toBeVisible()
    await user.click(within(dialogo).getByRole('button', { name: 'Crear tarea' }))
    expect(within(dialogo).getByText('Elegí el caso.')).toBeVisible()
    expect(within(dialogo).getByText('Escribí qué hay que hacer.')).toBeVisible()

    await user.selectOptions(within(dialogo).getByLabelText('Caso'), await within(dialogo).findByRole('option', { name: 'Pérez Ficticio, Juan' }))
    await user.type(within(dialogo).getByLabelText('Qué hay que hacer'), 'Contestar la vista')
    await waitFor(() => expect(within(dialogo).getByLabelText('Responsable')).toHaveValue(LAURA))
    await user.type(within(dialogo).getByLabelText(/^Vence el/), dia(-2))
    expect(within(dialogo).getByText(/Esa fecha ya pasó/)).toBeVisible()
    await user.click(within(dialogo).getByRole('button', { name: 'Crear tarea' }))
    expect(within(dialogo).getByText('Elegí de dónde sale la fecha.')).toBeVisible()
    expect(within(dialogo).getByLabelText('De dónde sale la fecha')).toHaveFocus()
    expect(crear).not.toHaveBeenCalled()

    await user.selectOptions(within(dialogo).getByLabelText('De dónde sale la fecha'), 'Una notificación o cédula')
    await user.selectOptions(within(dialogo).getByLabelText('Responsable'), 'Sin responsable')
    await user.click(within(dialogo).getByRole('button', { name: 'Crear tarea' }))
    expect(await within(grupo(/^Vencidas/)).findByText('Contestar la vista')).toBeVisible()
    expect(crear).toHaveBeenCalledWith('caso-calculado', { titulo: 'Contestar la vista', vencimiento: { fecha: dia(-2), origen: 'notificacion' } })
  })

  it('reasignar manda solo lo que cambia, y borrar pide confirmación', async () => {
    const user = userEvent.setup()
    const repo = await como()
    const modificar = vi.spyOn(repo.tareas, 'modificar')
    abrir(repo, '/agenda')
    await user.click(await screen.findByRole('button', { name: /Más acciones de Volver a calcular/ }))
    await user.click(screen.getByRole('button', { name: 'Editar o reasignar' }))
    const dialogo = screen.getByRole('dialog', { name: 'Editar tarea' })
    await waitFor(() => expect(within(dialogo).getByLabelText('Responsable')).toBeEnabled())
    expect(within(dialogo).getByLabelText('Responsable')).toHaveValue('')
    await user.selectOptions(within(dialogo).getByLabelText('Responsable'), 'Tomás Ficticio')
    await user.click(within(dialogo).getByRole('button', { name: 'Guardar cambios' }))
    await waitFor(() => expect(within(grupo(/^Sin fecha/)).getByText('Tomás Ficticio')).toBeVisible())
    expect(modificar).toHaveBeenCalledWith('tarea-03', { cambios: { responsable_id: TOMAS }, version: 1 })

    await user.click(screen.getByRole('button', { name: /Más acciones de Volver a calcular/ }))
    await user.click(screen.getByRole('button', { name: 'Borrar' }))
    expect(screen.getByRole('dialog', { name: '¿Borrar esta tarea?' })).toHaveTextContent('no se puede recuperar')
    await user.click(screen.getByRole('button', { name: 'Borrar tarea' }))
    await waitFor(() => expect(screen.queryByRole('region', { name: /^Sin fecha/ })).toBeNull())
    expect((await repo.tareas.pendientes()).tareas).toHaveLength(2)
  })

  it('si otra persona la cambió mientras se editaba, no pisa nada y lo dice', async () => {
    const user = userEvent.setup()
    const repo = await como()
    abrir(repo, '/agenda')
    await user.click(await screen.findByRole('button', { name: /Más acciones de Pedir/ }))
    await user.click(screen.getByRole('button', { name: 'Editar o reasignar' }))
    const dialogo = screen.getByRole('dialog', { name: 'Editar tarea' })
    await waitFor(() => expect(within(dialogo).getByLabelText('Responsable')).toBeEnabled())
    await repo.tareas.modificar('tarea-01', { cambios: { titulo: 'Pedir las dos certificaciones' }, version: 1 })
    await user.type(within(dialogo).getByLabelText('Qué hay que hacer'), ' a ANSES')
    await user.click(within(dialogo).getByRole('button', { name: 'Guardar cambios' }))
    expect(await within(dialogo).findByRole('alert')).toHaveTextContent('Otra persona cambió esta tarea mientras la editabas. No se guardó nada')
    expect(within(dialogo).getByLabelText('Qué hay que hacer')).toHaveValue('Pedir la certificación de servicios a ANSES')
    expect(await screen.findByText('Pedir las dos certificaciones')).toBeInTheDocument()
  })
})

describe('Quién puede', () => {
  it('quien solo lee el caso completa la suya, y no toca las demás', async () => {
    const user = userEvent.setup()
    const repo = await como(TOMAS_CORREO)
    abrir(repo, '/agenda')
    expect(await screen.findByRole('checkbox', { name: /certificación/ })).toBeEnabled()
    expect(screen.getByRole('checkbox', { name: /UDAI/ })).toBeDisabled()
    expect(screen.queryByRole('button', { name: /Más acciones/ })).toBeNull()
    await user.click(screen.getByRole('checkbox', { name: /certificación/ }))
    expect(await screen.findByText(/La hizo Tomás Ficticio/)).toBeVisible()
  })

  it('en un caso reservado solo se ofrece a quienes lo ven, y al quitar el acceso la tarea queda suelta', async () => {
    const user = userEvent.setup()
    const repo = await como(undefined, async (r) => {
      await r.casos.reservar('caso-calculado', true)
      await r.casos.darAcceso('caso-calculado', TOMAS, 'lectura')
      await r.tareas.modificar('tarea-02', { cambios: { responsable_id: TOMAS }, version: 1 })
    })
    abrir(repo, '/casos/caso-calculado')
    const tareas = await screen.findByRole('region', { name: 'Tareas y vencimientos' })
    expect(await within(tareas).findByText('Tomás Ficticio')).toBeVisible()
    await user.selectOptions(await screen.findByRole('combobox', { name: 'Acceso de Tomás Ficticio' }), 'No lo ve')
    expect(await within(tareas).findByText('Sin responsable')).toBeVisible()

    await user.click(within(tareas).getByRole('button', { name: 'Nueva tarea' }))
    const dialogo = screen.getByRole('dialog', { name: 'Nueva tarea' })
    await user.type(within(dialogo).getByLabelText('Qué hay que hacer'), 'Pedir el expediente')
    // Queda una sola persona que lo ve: no hay a quién elegir y la tarea es suya.
    await waitFor(() => expect(within(dialogo).queryByLabelText('Responsable')).toBeNull())
    await user.click(within(dialogo).getByRole('button', { name: 'Crear tarea' }))
    expect(await within(tareas).findByText('Pedir el expediente')).toBeVisible()
    expect((await repo.tareas.delCaso('caso-calculado')).tareas.map(({ titulo, responsable }) => [titulo, responsable?.id])).toEqual([
      ['Llevar la documentación a la UDAI', undefined], ['Pedir el expediente', LAURA],
    ])
  })
})

describe('La portada y el Inicio', () => {
  it('lo hecho queda en el caso, con quién y cuándo', async () => {
    const user = userEvent.setup()
    const repo = await como(undefined, (r) => r.tareas.completar('tarea-02', true))
    abrir(repo, '/casos/caso-calculado')
    const tareas = await screen.findByRole('region', { name: 'Tareas y vencimientos' })
    expect(await within(tareas).findByText(/No queda nada pendiente/)).toBeVisible()
    await user.click(within(tareas).getByText('Hechas (1)'))
    expect(within(tareas).getByText(/La hizo Laura Ficticia/)).toBeVisible()
  })

  it('Inicio avisa lo vencido que le toca a la persona o que no tiene responsable', async () => {
    abrir(await como(TOMAS_CORREO), '/inicio')
    expect(await screen.findByRole('link', { name: '1 tarea vencida' })).toHaveAttribute('href', '/agenda')
  })

  it('Inicio no muestra a una persona lo de otra', async () => {
    const repo = await como()
    const pendientes = vi.spyOn(repo.tareas, 'pendientes')
    abrir(repo, '/inicio')
    await waitFor(() => expect(pendientes).toHaveBeenCalled())
    await screen.findByRole('heading', { name: 'Casos recientes' })
    expect(screen.queryByRole('link', { name: /tarea/ })).toBeNull()
  })
})
