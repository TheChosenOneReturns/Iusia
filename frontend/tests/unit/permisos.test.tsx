import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useState } from 'react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import casosIntegrante from '../../../contracts/ejemplos/casos-integrante.json'
import accesosEjemplo from '../../../contracts/ejemplos/caso-accesos.json'
import publishedAmounts from '../../../contracts/ejemplos/montos-2026-11.json'
import { AppRoutes } from '../../src/App'
import { useOpenCase } from '../../src/features/casos/caseActions'
import { CaseStore, CaseStoreContext } from '../../src/lib/caso/caseStore'
import { createApiRepositorio } from '../../src/lib/casos/api'
import { ESPERA_AUTOGUARDADO, guardarCaso, loPendiente, reiniciarAutoguardado, useAutoguardado, useEstadoAutoguardado, useSoloEnCopia } from '../../src/lib/casos/autoguardado'
import { cambiarFicha } from '../../src/lib/casos/ficha'
import { createMockRepositorio, MOCK_CUENTA } from '../../src/lib/casos/mock'
import { SessionContext, soloLectura, type CasoAbierto, type SessionValue } from '../../src/lib/casos/session'
import type { Caso, CasoResumen, Repositorio, Sesion } from '../../src/lib/casos/types'
import { preloadAllRoutes, preloadRoute } from '../../src/routes'

/** E4-02: quién ve y quién cambia cada caso. La matriz se prueba en el servidor; acá, lo que muestra la pantalla. */

vi.mock('../../src/api/client', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../src/api/client')>()
  return {
    ...original,
    getLatestPublishedAmounts: vi.fn(async () => publishedAmounts.value),
    apiClient: { ...original.apiClient, GET: vi.fn(async () => ({ data: { version_datos: '2026-12' } })) },
  }
})

const TOMAS = 'usr-02'
const AJENO = 'caso-calculado'
const servicio = { id: 0, desde: '2000-01-01', hasta: '2010-12-31', tipo: 'dependencia', con_aportes: true }

/** Los casos de ejemplo los lleva Laura, la titular. Prepara lo que haga falta y deja la sesión de Tomás. */
async function comoTomas(preparar?: (repo: Repositorio) => Promise<unknown>) {
  const repo = createMockRepositorio({ latencia: [0, 0] })
  await repo.sesion.ingresar(MOCK_CUENTA.correo, MOCK_CUENTA.contrasena)
  await preparar?.(repo)
  await repo.sesion.salir()
  return { repo, sesion: await repo.sesion.ingresar('tomas@ejemplo.test', 'x') }
}
const comoLaura = async (repo: Repositorio) => {
  await repo.sesion.salir()
  return repo.sesion.ingresar(MOCK_CUENTA.correo, MOCK_CUENTA.contrasena)
}

describe('Adaptador de la API', () => {
  it('lee los permisos de la lista y habla con cada operación de accesos y reserva', async () => {
    const pedidos: string[] = []
    const repo = createApiRepositorio('http://api.test', (async (url: RequestInfo | URL, init: RequestInit = {}) => {
      pedidos.push(`${init.method ?? 'GET'} ${String(url).replace('http://api.test', '')}${init.body ? ` ${String(init.body)}` : ''}`)
      return new Response(JSON.stringify(String(url).includes('?') ? casosIntegrante.value : accesosEjemplo.value), { status: 200 })
    }) as typeof fetch)
    const casos = await repo.casos.listar()
    expect(casos.map(({ permisos, reservado }) => ({ permisos, reservado }))).toEqual(casosIntegrante.value.casos.map(({ permisos, reservado }) => ({ permisos, reservado })))
    expect(await repo.casos.accesos('caso_1')).toEqual(accesosEjemplo.value)
    await repo.casos.darAcceso('caso_1', 'usr_2', 'edicion')
    await repo.casos.darAcceso('caso_1', 'usr_2', null)
    await repo.casos.reservar('caso_1', true)
    await repo.casos.reservar('caso_1', false)
    expect(pedidos.slice(1)).toEqual([
      'GET /v1/casos/caso_1/accesos', 'PUT /v1/casos/caso_1/accesos/usr_2 {"nivel":"edicion"}', 'DELETE /v1/casos/caso_1/accesos/usr_2',
      'POST /v1/casos/caso_1/reserva', 'DELETE /v1/casos/caso_1/reserva',
    ])
  })
})

let actual: SessionValue
let abrirCaso: (caso: Caso) => Promise<void>

function Gancho() {
  useAutoguardado()
  abrirCaso = useOpenCase()
  const estado = useEstadoAutoguardado()
  const enCopia = useSoloEnCopia(actual.casoAbierto)
  return <p data-testid="estado">{estado.estado}{'causa' in estado ? `: ${estado.causa}` : ''}{enCopia ? ' · en copia' : ''}</p>
}

function Arnes({ repo, sesion, store }: { repo: Repositorio; sesion: Sesion; store: CaseStore }) {
  const [caso, setCaso] = useState<CasoAbierto | null>(null)
  actual = {
    estado: 'activa', sesion, salio: false, privado: false, casoAbierto: caso, setCasoAbierto: setCaso,
    conSesion: (accion: (r: Repositorio) => Promise<unknown>) => accion(repo),
  } as unknown as SessionValue
  return (
    <MemoryRouter initialEntries={['/caso']}>
      <CaseStoreContext value={store}><SessionContext value={actual}><Gancho /></SessionContext></CaseStoreContext>
    </MemoryRouter>
  )
}

describe('Guardar sin permiso para cambiar el caso', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    reiniciarAutoguardado()
  })
  afterEach(() => vi.useRealTimers())
  const esperar = () => act(() => vi.advanceTimersByTimeAsync(ESPERA_AUTOGUARDADO + 50))

  async function abierto(preparar?: (repo: Repositorio) => Promise<unknown>) {
    const { repo, sesion } = await comoTomas(preparar)
    const store = new CaseStore()
    render(<Arnes repo={repo} sesion={sesion} store={store} />)
    const caso = await repo.casos.obtener(AJENO)
    await act(() => abrirCaso(caso))
    return { repo, store, caso }
  }
  const cambiar = (store: CaseStore) => act(() => store.set('carga.servicios', [servicio]))
  const copiar = (store: CaseStore) => act(() => guardarCaso(actual, store, { nombre: 'Copia', tramite: 'pension', aparte: true })) as Promise<Caso>

  it('en solo lectura no intenta guardar, y la copia queda a nombre de quien la hace', async () => {
    const { repo, store, caso } = await abierto()
    expect(soloLectura(actual.casoAbierto)).toBe(true)
    const guardar = vi.spyOn(repo.casos, 'guardarBorrador')
    expect(loPendiente()).toEqual({ borrador: false, resultados: false })
    cambiar(store)
    await esperar()
    expect(guardar).not.toHaveBeenCalled()
    // Salir ahora perdería lo que cambió: se pregunta, como con cualquier cambio sin guardar.
    expect(loPendiente().borrador).toBe(true)

    const copia = await copiar(store)
    expect(copia).toMatchObject({ nombre: 'Copia', reservado: false, responsable: { nombre: 'Tomás Ficticio' } })
    expect(soloLectura(actual.casoAbierto)).toBe(false)
    expect(await repo.casos.obtener(AJENO)).toEqual(caso)
    expect(Object.keys(copia.snapshot.fields)).toContain('haber.calculo')
  })

  it('la copia de un caso reservado nace reservada', async () => {
    const { store } = await abierto(async (repo) => {
      await repo.casos.reservar(AJENO, true)
      await repo.casos.darAcceso(AJENO, TOMAS, 'lectura')
    })
    cambiar(store)
    expect((await copiar(store)).reservado).toBe(true)
  })

  it('si le quitan la edición con el caso abierto, avisa y no pierde nada; si se la devuelven, sigue', async () => {
    const { repo, store } = await abierto((r) => r.casos.darAcceso(AJENO, TOMAS, 'edicion'))
    await comoLaura(repo)
    await repo.casos.darAcceso(AJENO, TOMAS, null)
    await repo.sesion.ingresar('tomas@ejemplo.test', 'x')
    cambiar(store)
    await esperar()
    expect(screen.getByTestId('estado')).toHaveTextContent('pausado: permiso · en copia')
    expect(store.get('carga.servicios')).toEqual([servicio])

    await comoLaura(repo)
    await repo.casos.darAcceso(AJENO, TOMAS, 'edicion')
    await repo.sesion.ingresar('tomas@ejemplo.test', 'x')
    const otraVez = await repo.casos.obtener(AJENO)
    await act(() => abrirCaso(otraVez))
    await esperar()
    expect(screen.getByTestId('estado')).toHaveTextContent('guardado')
    expect((await repo.casos.obtener(AJENO)).snapshot.fields['carga.servicios']).toEqual([servicio])
  })

  it('si lo reservan y deja de verlo, la copia no queda a la vista de todo el estudio', async () => {
    const { repo, store } = await abierto((r) => r.casos.darAcceso(AJENO, TOMAS, 'edicion'))
    await comoLaura(repo)
    await repo.casos.darAcceso(AJENO, TOMAS, null)
    await repo.casos.reservar(AJENO, true)
    await repo.sesion.ingresar('tomas@ejemplo.test', 'x')
    cambiar(store)
    await esperar()
    expect(screen.getByTestId('estado')).toHaveTextContent('pausado: borrado · en copia')
    expect((await copiar(store)).reservado).toBe(true)
  })

  it('pasar el caso abierto a otra persona lo deja en solo lectura', async () => {
    const { repo } = await abierto((r) => r.casos.modificarFicha(AJENO, { responsable_id: TOMAS, version: 1 }))
    expect(actual.casoAbierto?.permisos?.gestionar).toBe(true)
    await act(() => cambiarFicha(actual, { id: AJENO, version: 2 }, { responsable_id: 'usr-01' }))
    expect(actual.casoAbierto).toMatchObject({ responsable: 'Laura Ficticia', permisos: { editar: false } })
    await expect(repo.casos.archivar(AJENO, true)).rejects.toThrow(/lo lleva Laura Ficticia/)
  })
})

describe('En la plataforma', () => {
  beforeAll(async () => {
    preloadAllRoutes()
    await Promise.all(['/caso', '/casos', '/haber-inicial', '/clientes'].map(preloadRoute))
  })
  beforeEach(() => {
    reiniciarAutoguardado()
    window.localStorage.clear()
  })

  function app(ruta: string, repo: Repositorio) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={client}><MemoryRouter initialEntries={[ruta]}><AppRoutes repositorio={repo} /></MemoryRouter></QueryClientProvider>)
    return userEvent.setup()
  }
  const panel = () => screen.findByRole('region', { name: 'Quién puede verlo y cambiarlo' })
  const fila = (region: HTMLElement, nombre: string) => within(region).getAllByRole('listitem').find((li) => li.textContent?.startsWith(nombre))!

  it('quien lee un caso ajeno no ve acciones que el servidor le negaría', async () => {
    const { repo } = await comoTomas()
    const user = app('/casos', repo)
    await screen.findByRole('button', { name: 'Abrir Pérez Ficticio, Juan' })
    expect(screen.queryByRole('button', { name: /Más acciones/ })).toBeNull()
    expect(screen.getByRole('button', { name: 'Abrir Gómez Ficticia, Ana' })).toHaveTextContent('Ver carga')

    await user.click(screen.getByRole('link', { name: 'Pérez Ficticio, Juan' }))
    expect(await screen.findByText(/Lo lleva Laura Ficticia\. Podés abrirlo/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^(Asignar cliente|Cambiar)$/ })).toBeNull()
    const region = await panel()
    await waitFor(() => expect(within(region).getAllByRole('listitem')).toHaveLength(2))
    expect(fila(region, 'Laura Ficticia')).toHaveTextContent('Lleva el casoLo ve y lo cambia')
    expect(fila(region, 'Tomás Ficticio (vos)')).toHaveTextContent('Lo ve')
    expect(within(region).queryByRole('combobox')).toBeNull()
    expect(within(region).queryByRole('button')).toBeNull()

    await user.click(screen.getByRole('button', { name: /Ver resultado/ }))
    expect((await screen.findAllByText(/^Solo lectura/)).length).toBeGreaterThan(0)
    // El resultado del haber es la pantalla más grande: con toda la suite a la vez tarda más de 3 s en buscar por rol.
    await user.click((await screen.findAllByRole('button', { name: 'Guardar una copia' }, { timeout: 12_000 }))[0])
    const dialogo = await screen.findByRole('dialog', { name: 'Guardar una copia' })
    expect(within(dialogo).getByLabelText('Nombre del caso')).toHaveValue('Pérez Ficticio, Juan (copia)')
    await user.click(within(dialogo).getByRole('button', { name: 'Guardar' }))
    await waitFor(async () => expect((await repo.casos.listar()).map(({ nombre }) => nombre)).toContain('Pérez Ficticio, Juan (copia)'))
    await waitFor(() => expect(screen.queryByText(/^Solo lectura$/)).toBeNull())
  }, 20000)

  it('la titular da permiso y reserva, y el diálogo dice con nombres quién lo va a ver', async () => {
    const repo = createMockRepositorio({ latencia: [0, 0] })
    const user = app(`/casos/${AJENO}`, repo)
    const region = await panel()
    const acceso = await within(region).findByRole('combobox', { name: 'Acceso de Tomás Ficticio' })
    expect(within(acceso).getAllByRole('option').map(({ textContent }) => textContent)).toEqual(['Lo ve', 'Lo ve y lo cambia'])

    await user.click(within(region).getByRole('button', { name: 'Reservar' }))
    const dialogo = await screen.findByRole('dialog', { name: '¿Reservar este caso?' })
    expect(dialogo).toHaveTextContent('Solo lo va a ver Laura Ficticia. Al resto')
    await user.click(within(dialogo).getByRole('button', { name: 'Reservar' }))
    expect(await within(region).findByText('Reservado')).toBeInTheDocument()
    expect(acceso).toHaveValue('ninguno')
    // Mientras se cierra, el diálogo no pasa a preguntar lo contrario.
    expect(screen.queryByRole('dialog', { name: '¿Abrirlo a todo el estudio?' })).toBeNull()
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

    await user.selectOptions(acceso, 'edicion')
    await waitFor(async () => expect((await repo.casos.accesos(AJENO)).accesos).toMatchObject([{ usuario: { id: TOMAS }, nivel: 'edicion' }]))
    expect(await screen.findByText('Tomás Ficticio: lo ve y lo cambia')).toBeInTheDocument()

    await user.click(within(region).getByRole('button', { name: 'Abrir al estudio' }))
    const abrir = await screen.findByRole('dialog', { name: '¿Abrirlo a todo el estudio?' })
    expect(abrir).toHaveTextContent('Lo van a ver las 2 personas del estudio')
    await user.click(within(abrir).getByRole('button', { name: 'Abrir al estudio' }))
    expect(await within(region).findByText('Abierto al estudio')).toBeInTheDocument()
    expect(acceso).toHaveValue('edicion')
  }, 20000)

  it('si un cambio de acceso falla, muestra lo que quedó y no lo que se pidió', async () => {
    const repo = createMockRepositorio({ latencia: [0, 0] })
    vi.spyOn(repo.casos, 'darAcceso').mockRejectedValueOnce(new Error('No pudimos conectar con el servidor.'))
    const user = app(`/casos/${AJENO}`, repo)
    const acceso = await within(await panel()).findByRole('combobox', { name: 'Acceso de Tomás Ficticio' })
    await user.selectOptions(acceso, 'edicion')
    expect(await screen.findByText('No pudimos conectar con el servidor.')).toBeInTheDocument()
    await waitFor(() => expect(acceso).toHaveValue('lectura'))
  }, 20000)

  it('quien pasa un caso reservado a otra persona vuelve a la lista, avisado antes', async () => {
    const { repo } = await comoTomas(async (r) => {
      await r.casos.reservar(AJENO, true)
      await r.casos.modificarFicha(AJENO, { responsable_id: TOMAS, version: 1 })
    })
    const user = app(`/casos/${AJENO}`, repo)
    await user.click(await screen.findByRole('button', { name: 'Asignar cliente' }))
    const dialogo = await screen.findByRole('dialog', { name: 'Cliente y responsable' })
    await user.selectOptions(await within(dialogo).findByLabelText('Responsable'), 'usr-01')
    expect(within(dialogo).getByRole('status')).toHaveTextContent('dejás de verlo')
    await user.click(within(dialogo).getByRole('button', { name: 'Guardar' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Casos' })).toBeInTheDocument()
    expect(await screen.findByText(/ahora lo lleva Laura Ficticia\. Es reservado/)).toBeInTheDocument()
    expect((await repo.casos.listar()).map(({ id }: CasoResumen) => id)).not.toContain(AJENO)
  }, 20000)

  it('en un estudio de una persona no aparece el panel', async () => {
    const repo = createMockRepositorio({ latencia: [0, 0] })
    await repo.sesion.ingresar(MOCK_CUENTA.correo, MOCK_CUENTA.contrasena)
    await repo.estudio.quitar(TOMAS)
    app(`/casos/${AJENO}`, repo)
    await screen.findByRole('heading', { name: 'Etapas del expediente' })
    expect(screen.queryByRole('region', { name: 'Quién puede verlo y cambiarlo' })).toBeNull()
  }, 20000)
})
