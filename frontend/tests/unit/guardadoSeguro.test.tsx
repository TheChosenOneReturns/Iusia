import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useState } from 'react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import publishedAmounts from '../../../contracts/ejemplos/montos-2026-11.json'
import { AppRoutes } from '../../src/App'
import { compararCaso } from '../../src/features/casos/cambiosDelCaso'
import { useOpenCase } from '../../src/features/casos/caseActions'
import { CaseStore, CaseStoreContext } from '../../src/lib/caso/caseStore'
import {
  ESPERA_AUTOGUARDADO, guardarCaso, reiniciarAutoguardado, resolverConflicto, useAutoguardado, useEstadoAutoguardado, useResultadosSinGuardar,
} from '../../src/lib/casos/autoguardado'
import { contenidoDe, pisadas } from '../../src/lib/casos/contenido'
import { createMockRepositorio, MOCK_CUENTA } from '../../src/lib/casos/mock'
import { SessionContext, type CasoAbierto, type SessionValue } from '../../src/lib/casos/session'
import { CasosError, type Caso, type CaseSnapshot, type Repositorio, type Sesion } from '../../src/lib/casos/types'
import { preloadAllRoutes, preloadRoute } from '../../src/routes'

/**
 * E1-06: lo guardado sobrevive a recargar, cerrar, reabrir y a una sesión vencida, y dos sesiones no se pisan en
 * silencio. Cada prueba reproduce una falla que estaba en main.
 */

vi.mock('../../src/api/client', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../src/api/client')>()
  return {
    ...original,
    getLatestPublishedAmounts: vi.fn(async () => publishedAmounts.value),
    apiClient: { ...original.apiClient, GET: vi.fn(async () => ({ data: { version_datos: '2026-12' } })) },
  }
})

const servicio = { id: 0, desde: '2000-01-01', hasta: '2010-12-31', tipo: 'dependencia', con_aportes: true }
const otro = { id: 1, desde: '2011-01-01', hasta: '2015-12-31', tipo: 'dependencia', con_aportes: true }
const haber = (importe: string) => ({ result: { haber_inicial: importe, version_datos: '2026-12' }, request: { fecha_cese: '2015-12-31' } })
const snapshotDe = (fields: Record<string, unknown>): CaseSnapshot => ({ fields, stages: {} })

let sesionActual: SessionValue
let renovarSesion: () => void = () => undefined
let abrirCaso: (caso: Caso) => Promise<void> = async () => undefined
const abierto = () => sesionActual.casoAbierto!

function Gancho() {
  useAutoguardado()
  abrirCaso = useOpenCase()
  const estado = useEstadoAutoguardado()
  const sinGuardar = useResultadosSinGuardar(sesionActual.casoAbierto?.id)
  return (
    <>
      <p data-testid="estado">{estado.estado}{'causa' in estado ? `: ${estado.causa}` : ''}</p>
      <p data-testid="resultados">{sinGuardar ? 'sin guardar' : 'al día'}</p>
    </>
  )
}

function Arnes({ repo, inicial, store }: { repo: Repositorio; inicial: Sesion; store: CaseStore }) {
  const [caso, setCaso] = useState<CasoAbierto | null>(null)
  const [sesion, setSesion] = useState(inicial)
  renovarSesion = () => setSesion({ ...inicial })
  sesionActual = {
    estado: 'activa', sesion, salio: false, privado: false, casoAbierto: caso, setCasoAbierto: setCaso,
    conSesion: (accion: (r: Repositorio) => Promise<unknown>) => accion(repo),
  } as unknown as SessionValue
  return (
    <MemoryRouter initialEntries={['/caso']}>
      <CaseStoreContext value={store}><SessionContext value={sesionActual}><Gancho /></SessionContext></CaseStoreContext>
    </MemoryRouter>
  )
}

const esperar = (ms = ESPERA_AUTOGUARDADO + 50) => act(() => vi.advanceTimersByTimeAsync(ms))

/** Monta el autoguardado con un caso ya guardado y abierto. */
async function conCaso(fields: Record<string, unknown> = { 'carga.servicios': [servicio] }) {
  const repo = createMockRepositorio({ latencia: [0, 0] })
  const inicial = await repo.sesion.ingresar(MOCK_CUENTA.correo, MOCK_CUENTA.contrasena)
  const store = new CaseStore()
  render(<Arnes repo={repo} inicial={inicial} store={store} />)
  act(() => store.load(fields))
  await esperar()
  return { repo, store, id: abierto().id }
}

/** Lo que haría otra sesión con el mismo caso: lee la versión vigente y guarda su borrador encima. */
async function otraSesion(repo: Repositorio, id: string, fields: Record<string, unknown>, nombre?: string) {
  const caso = await repo.casos.obtener(id)
  return repo.casos.guardarBorrador(id, { snapshot: { ...caso.snapshot, fields: { ...caso.snapshot.fields, ...fields } }, version: caso.version, nombre })
}

const guardados = async (repo: Repositorio, id: string, campo = 'carga.servicios') => (await repo.casos.obtener(id)).snapshot.fields[campo]
const cerrarPestana = () => {
  const evento = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(evento)
  return evento.defaultPrevented
}

describe('Autoguardado sin pérdidas (E1-06)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    reiniciarAutoguardado()
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('después de reingresar guarda solo lo que quedó pendiente', async () => {
    const { repo, store, id } = await conCaso()
    vi.spyOn(repo.casos, 'guardarBorrador').mockRejectedValueOnce(new CasosError('SESION_VENCIDA', 'venció'))
    act(() => store.set('carga.servicios', [servicio, otro]))
    await esperar()
    expect(screen.getByTestId('estado')).toHaveTextContent('pausado: sesion')

    act(() => renovarSesion())
    await esperar(50)
    expect(await guardados(repo, id)).toHaveLength(2)
    expect(screen.getByTestId('estado')).toHaveTextContent('guardado')
  })

  it('abrir otro caso guarda antes lo que todavía no se había mandado', async () => {
    const { repo, store, id } = await conCaso()
    act(() => store.set('carga.servicios', [servicio, otro]))
    const siguiente = await repo.casos.obtener('caso-calculado')
    await act(() => abrirCaso(siguiente))
    expect(await guardados(repo, id)).toHaveLength(2)
    expect(abierto().id).toBe('caso-calculado')
  })

  it('volver a abrir el caso que está en pantalla no lo reemplaza por una copia vieja', async () => {
    const { repo, store, id } = await conCaso()
    const vieja = await repo.casos.obtener(id)
    act(() => store.set('carga.servicios', [servicio, otro]))
    await act(() => abrirCaso(vieja))
    expect(store.get('carga.servicios')).toHaveLength(2)
    expect(await guardados(repo, id)).toHaveLength(2)
  })

  it('cerrar la pestaña avisa solo si hay algo sin guardar, también un resultado', async () => {
    const { store } = await conCaso()
    expect(cerrarPestana()).toBe(false)
    act(() => store.set('carga.servicios', [servicio, otro]))
    expect(cerrarPestana()).toBe(true)
    await esperar()
    expect(cerrarPestana()).toBe(false)
    act(() => store.set('haber.calculo', haber('1000.00')))
    await esperar()
    expect(cerrarPestana()).toBe(true)
  })

  it('al ocultar la pestaña guarda sin esperar', async () => {
    const { repo, store, id } = await conCaso()
    act(() => store.set('carga.servicios', [servicio, otro]))
    const visibilidad = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
    document.dispatchEvent(new Event('visibilitychange'))
    visibilidad.mockRestore()
    await esperar(50)
    expect(await guardados(repo, id)).toHaveLength(2)
  })

  it('sin conexión vuelve a intentar solo, y enseguida cuando la conexión vuelve', async () => {
    const { repo, store, id } = await conCaso()
    const espia = vi.spyOn(repo.casos, 'guardarBorrador')
      .mockRejectedValueOnce(new CasosError('SIN_CONEXION', 'sin red'))
      .mockRejectedValueOnce(new CasosError('SIN_CONEXION', 'sin red'))
    act(() => store.set('carga.servicios', [servicio, otro]))
    await esperar()
    expect(screen.getByTestId('estado')).toHaveTextContent('error')
    await esperar(5_100)
    expect(espia).toHaveBeenCalledTimes(2)
    act(() => { window.dispatchEvent(new Event('online')) })
    await esperar(50)
    expect(await guardados(repo, id)).toHaveLength(2)
  })

  it('mirar un caso no crea versiones: ni los valores iniciales de otra pantalla ni el paso son cambios', async () => {
    const { repo, store, id } = await conCaso()
    const { version } = await repo.casos.obtener(id)
    act(() => {
      store.ensure('movilidad.borrador', { haber: '' })
      store.ensure('carga.modo', 'mensual')
      store.set('carga.paso', 2)
    })
    await esperar()
    expect((await repo.casos.obtener(id)).version).toBe(version)

    // Con un cambio de verdad, la pantalla que nadie tocó tampoco viaja.
    act(() => store.set('carga.servicios', [servicio, otro]))
    await esperar()
    const fields = (await repo.casos.obtener(id)).snapshot.fields
    expect(fields).not.toHaveProperty('movilidad.borrador')
    expect(fields).toMatchObject({ 'carga.modo': 'mensual', 'carga.paso': 2 })
  })

  it('un resultado calculado mientras se guardaba queda como «sin guardar»', async () => {
    const { repo, store } = await conCaso()
    act(() => store.set('haber.calculo', haber('1000.00')))
    const guardar = repo.casos.guardar.bind(repo.casos)
    vi.spyOn(repo.casos, 'guardar').mockImplementation(async (id, datos) => {
      const caso = await guardar(id, datos)
      store.set('haber.calculo', haber('2000.00'))
      return caso
    })
    await act(() => guardarCaso(sesionActual, store, { tramite: 'jubilacion_ordinaria' }))
    expect(screen.getByTestId('resultados')).toHaveTextContent('sin guardar')
  })

  it('el nombre elegido al importar no deshace un cambio de nombre posterior', async () => {
    const { repo, store, id } = await conCaso({ 'carga.nombre': 'Persona Ficticia', 'carga.servicios': [servicio] })
    await act(() => guardarCaso(sesionActual, store, { nombre: 'Expediente 12', tramite: 'jubilacion_ordinaria' }))
    act(() => store.set('carga.servicios', [servicio, otro]))
    await esperar()
    expect((await repo.casos.obtener(id)).nombre).toBe('Expediente 12')
  })
})

describe('Dos sesiones sobre el mismo caso (E1-06)', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    reiniciarAutoguardado()
  })
  afterEach(() => vi.useRealTimers())

  async function conConflicto() {
    const partida = await conCaso()
    await otraSesion(partida.repo, partida.id, { 'carga.promedio': '5000.00' })
    act(() => partida.store.set('carga.servicios', [servicio, otro]))
    await esperar()
    expect(screen.getByTestId('estado')).toHaveTextContent('pausado: conflicto')
    return partida
  }

  it('si se perdería lo de la otra sesión no escribe: ni el autoguardado ni «Guardar»', async () => {
    const { repo, store, id } = await conConflicto()
    expect(await guardados(repo, id)).toHaveLength(1)
    await act(async () => {
      await expect(guardarCaso(sesionActual, store, { tramite: 'jubilacion_ordinaria' })).rejects.toMatchObject({ codigo: 'CONFLICTO' })
    })
    expect(await guardados(repo, id, 'carga.promedio')).toBe('5000.00')
    expect(store.get('carga.servicios')).toHaveLength(2)
  })

  it('si la otra sesión solo cambió el nombre, o hizo lo mismo, sigue guardando sin preguntar', async () => {
    const { repo, store, id } = await conCaso()
    await otraSesion(repo, id, {}, 'Expediente 12')
    act(() => store.set('carga.servicios', [servicio, otro]))
    await esperar()
    expect(await guardados(repo, id)).toHaveLength(2)
    expect(abierto().nombre).toBe('Expediente 12')

    await otraSesion(repo, id, { 'carga.promedio': '5000.00' })
    act(() => store.set('carga.promedio', '5000.00'))
    await esperar()
    expect(screen.getByTestId('estado')).toHaveTextContent('guardado')
  })

  it('un envío propio que llegó sin respuesta no es un conflicto', async () => {
    const { repo, store, id } = await conCaso()
    const guardar = repo.casos.guardarBorrador.bind(repo.casos)
    vi.spyOn(repo.casos, 'guardarBorrador').mockImplementationOnce(async (...datos) => {
      await guardar(...datos)
      throw new CasosError('SIN_CONEXION', 'se cortó la respuesta')
    })
    act(() => store.set('carga.servicios', [servicio, otro]))
    await esperar()
    act(() => store.set('carga.promedio', '7000.00'))
    await esperar()
    expect(screen.getByTestId('estado')).toHaveTextContent('guardado')
    expect(await guardados(repo, id, 'carga.promedio')).toBe('7000.00')
  })

  it('«aparte» deja los dos casos y sigue en el nuevo', async () => {
    const { repo, store, id } = await conConflicto()
    await act(() => resolverConflicto(sesionActual, store, 'aparte', 'Mi versión'))
    expect(await guardados(repo, id)).toHaveLength(1)
    expect(abierto()).toMatchObject({ nombre: 'Mi versión' })
    expect(await guardados(repo, abierto().id)).toHaveLength(2)
  })

  it('«mío» reemplaza la versión revisada; si volvió a cambiar, no escribe', async () => {
    const { repo, store, id } = await conConflicto()
    await otraSesion(repo, id, { 'carga.promedio': '9000.00' })
    await act(async () => {
      await expect(resolverConflicto(sesionActual, store, 'mio')).rejects.toMatchObject({ codigo: 'CONFLICTO' })
    })
    expect(await guardados(repo, id, 'carga.promedio')).toBe('9000.00')

    await act(() => resolverConflicto(sesionActual, store, 'mio'))
    expect(await guardados(repo, id)).toHaveLength(2)
    expect(await guardados(repo, id, 'carga.promedio')).toBeUndefined()
  })

  it('«guardada» trae la del servidor y el autoguardado sigue desde ahí', async () => {
    const { repo, store, id } = await conConflicto()
    await act(() => resolverConflicto(sesionActual, store, 'guardado'))
    expect(store.get('carga.promedio')).toBe('5000.00')
    act(() => store.set('carga.servicios', [servicio, otro]))
    await esperar()
    expect(await repo.casos.obtener(id)).toMatchObject({ snapshot: { fields: { 'carga.promedio': '5000.00' } } })
    expect(await guardados(repo, id)).toHaveLength(2)
  })
})

describe('Qué cambió de cada lado (E1-06)', () => {
  const base = snapshotDe({ 'carga.servicios': [servicio], 'carga.datos': { fecha_cese: '2015-12-31' }, 'carga.paso': 1 })

  it('solo pisa lo que la otra sesión cambió y acá es distinto, sin importar el orden de las claves', () => {
    const vigente = snapshotDe({ ...base.fields, 'carga.paso': 3, 'carga.datos': { afiliado: { sexo: 'mujer' }, fecha_cese: '2015-12-31' } })
    const local = snapshotDe({ ...base.fields, 'carga.servicios': [servicio, otro] })
    const comparar = (propio: CaseSnapshot) => pisadas({ base: contenidoDe(base), vigente: contenidoDe(vigente), local: contenidoDe(propio) })
    expect(comparar(local)).toEqual(['carga.datos'])
    expect(comparar(snapshotDe({ ...base.fields, 'carga.datos': { fecha_cese: '2015-12-31', afiliado: { sexo: 'mujer' } } }))).toEqual([])
  })

  it('dice de qué lado cambió cada dato, con los nombres que usa la pantalla', () => {
    const datos = { prestacion: 'jubilacion_ordinaria', afiliado: { sexo: 'varon' } }
    const [secciones] = [compararCaso(
      contenidoDe(snapshotDe({ 'carga.datos': datos })),
      snapshotDe({ 'carga.datos': { ...datos, prestacion: 'edad_avanzada' } }),
      snapshotDe({ 'carga.datos': { ...datos, afiliado: { sexo: 'mujer' } } }),
    )]
    expect(secciones).toEqual([{
      titulo: 'Carga del caso', lado: 'ambas', mas: 0,
      filas: [
        { nombre: 'Prestación', aca: 'Prestación por edad avanzada', guardado: 'Jubilación ordinaria', lado: 'aca' },
        { nombre: 'Afiliado › Sexo', aca: 'Varón', guardado: 'Mujer', lado: 'alla' },
      ],
    }])
  })

  it('muestra cada sección con los dos valores y de quién es el cambio', () => {
    const vigente = snapshotDe({ ...base.fields, 'haber.calculo': haber('1300000.00') })
    const local = snapshotDe({ ...base.fields, 'carga.servicios': [servicio, otro], 'haber.calculo': haber('1253182.22') })
    const secciones = compararCaso(contenidoDe(base), local, vigente)
    expect(secciones.map(({ titulo, lado }) => [titulo, lado])).toEqual([['Servicios', 'aca'], ['Haber inicial', 'ambas']])
    expect(secciones[0].filas[0]).toEqual({ nombre: 'Filas cargadas', aca: '2', guardado: '1', lado: 'aca' })
    expect(secciones[1].filas).toEqual([{
      nombre: 'Resultado', aca: '$ 1.253.182,22 · datos de 12/2026', guardado: '$ 1.300.000,00 · datos de 12/2026', lado: 'ambas',
    }])
  })
})

describe('En la plataforma (E1-06)', () => {
  beforeAll(async () => {
    preloadAllRoutes()
    await Promise.all(['/caso', '/haber-inicial', '/ingresar', '/casos', '/cuenta'].map(preloadRoute))
  })
  beforeEach(() => {
    reiniciarAutoguardado()
    window.localStorage.clear()
  })

  function app(ruta: string, repo = createMockRepositorio({ latencia: [0, 0] })) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(<QueryClientProvider client={client}><MemoryRouter initialEntries={[ruta]}><AppRoutes repositorio={repo} /></MemoryRouter></QueryClientProvider>)
    return { repo, user: userEvent.setup() }
  }

  const ficha = () => screen.getByRole('complementary', { name: 'Resumen del expediente' })

  async function abrirGomez() {
    const { repo, user } = app('/casos')
    await user.click(await screen.findByRole('button', { name: 'Abrir Gómez Ficticia, Ana' }))
    await screen.findByRole('heading', { name: 'Carga del caso' })
    await waitFor(() => expect(ficha()).toHaveTextContent('2 tramos'))
    return { repo, user }
  }

  it('abrir un caso sin cambiar nada no sube su versión', async () => {
    const { repo } = await abrirGomez()
    await act(() => new Promise((listo) => setTimeout(listo, ESPERA_AUTOGUARDADO + 400)))
    expect((await repo.casos.obtener('caso-borrador')).version).toBe(1)
  }, 15000)

  it('«Nuevo caso» desde Casos arranca vacío y deja el anterior como estaba', async () => {
    const { repo, user } = await abrirGomez()
    await user.click(screen.getAllByRole('link', { name: /^Casos/ })[0])
    await user.click(await screen.findByRole('button', { name: /Nuevo caso/ }))
    await screen.findByRole('heading', { name: 'Carga del caso' })
    await waitFor(() => expect(ficha()).toHaveTextContent('Sin tramos aún'))
    expect(await guardados(repo, 'caso-borrador')).toHaveLength(2)
  }, 15000)

  it('al salir, la cuenta que ingresa después no ve el caso de la anterior', async () => {
    const { user } = await abrirGomez()
    await user.click(screen.getByRole('button', { name: /Cuenta de/ }))
    await user.click(await screen.findByRole('button', { name: /Salir/ }))
    await screen.findByRole('heading', { name: 'Ingresar' })
    await user.click(await screen.findByRole('button', { name: /Google/ }))
    await screen.findByRole('heading', { name: '¿Qué caso trabajamos hoy?' })
    await user.click(screen.getAllByRole('link', { name: /Carga del caso/ })[0])
    await screen.findByRole('heading', { name: 'Carga del caso' })
    await waitFor(() => expect(ficha()).toHaveTextContent('Sin tramos aún'))
  }, 15000)

  it('con un conflicto muestra los cambios y deja guardar lo propio aparte', async () => {
    const { repo, user } = await abrirGomez()
    await otraSesion(repo, 'caso-borrador', { 'carga.promedio': '5000.00' })
    await user.click(screen.getByRole('button', { name: 'Guardar' }))

    const dialogo = await screen.findByRole('dialog', { name: '«Gómez Ficticia, Ana» cambió en otra sesión' })
    expect(within(dialogo).getByRole('region', { name: 'Carga del caso' })).toHaveTextContent('$ 5.000,00')
    await user.click(within(dialogo).getByRole('button', { name: 'Guardar lo mío aparte' }))
    expect(await screen.findByText('Caso guardado: Gómez Ficticia, Ana (mi versión)')).toBeInTheDocument()
    expect(await guardados(repo, 'caso-borrador', 'carga.promedio')).toBe('5000.00')
  }, 15000)

  it('después de recargar ofrece retomar el último caso propio, sin abrirlo solo', async () => {
    const repo = createMockRepositorio({ latencia: [0, 0] })
    await repo.casos.crear({ nombre: 'Recién Guardado', tramite: 'jubilacion_ordinaria', snapshot: snapshotDe({ 'carga.servicios': [servicio] }) })
    const { user } = app('/caso', repo)
    await user.click(await screen.findByRole('button', { name: 'Retomar «Recién Guardado»' }))
    await waitFor(() => expect(ficha()).toHaveTextContent('1 tramo'))
    expect(screen.queryByRole('button', { name: /Retomar/ })).toBeNull()
  }, 15000)
})
