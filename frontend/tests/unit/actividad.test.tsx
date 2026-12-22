import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, useLocation } from 'react-router'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import casosEjemplo from '../../../contracts/ejemplos/casos.json'
import entregaEjemplo from '../../../contracts/ejemplos/entrega.json'
import entregasEjemplo from '../../../contracts/ejemplos/caso-entregas.json'
import haberResult from '../../../contracts/ejemplos/haber-inicial.resultado.json'
import publishedAmounts from '../../../contracts/ejemplos/montos-2026-11.json'
import { AppRoutes } from '../../src/App'
import { DeliveryPanel } from '../../src/features/exportacion/DeliveryPanel'
import { EntregaPage } from '../../src/features/exportacion/EntregaPage'
import { ExportToolbar } from '../../src/features/exportacion/ExportToolbar'
import type { WorkbookReport } from '../../src/features/exportacion/reportData'
import { CaseStore, CaseStoreContext } from '../../src/lib/caso/caseStore'
import { createApiRepositorio } from '../../src/lib/casos/api'
import { marcarResultadosGuardados, reiniciarAutoguardado } from '../../src/lib/casos/autoguardado'
import { createMockRepositorio, MOCK_CUENTA } from '../../src/lib/casos/mock'
import { SessionContext, type SessionValue } from '../../src/lib/casos/session'
import { CasosError, type Repositorio } from '../../src/lib/casos/types'
import { preloadAllRoutes, preloadRoute } from '../../src/routes'

/** E4-05: cada número de Casos abre la lista que lo explica. Qué cuenta cada señal se prueba en el servidor. */

vi.mock('../../src/api/client', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../src/api/client')>()
  return {
    ...original,
    getLatestPublishedAmounts: vi.fn(async () => publishedAmounts.value),
    apiClient: { ...original.apiClient, GET: vi.fn(async () => ({ data: { version_datos: '2026-12' } })) },
  }
})
const downloadWorkbook = vi.fn(async () => undefined)
vi.mock('../../src/features/exportacion/download', () => ({ downloadWorkbook: () => downloadWorkbook() }))

const TOMAS = { id: 'usr-02', correo: 'tomas@ejemplo.test' }

/** La demostración con la sesión de quien se pida. */
async function como(correo = MOCK_CUENTA.correo, preparar?: (repo: Repositorio) => Promise<unknown>) {
  const repo = createMockRepositorio({ latencia: [0, 0] })
  await repo.sesion.ingresar(MOCK_CUENTA.correo, MOCK_CUENTA.contrasena)
  await preparar?.(repo)
  await repo.sesion.salir()
  await repo.sesion.ingresar(correo, correo === MOCK_CUENTA.correo ? MOCK_CUENTA.contrasena : 'x')
  return repo
}

let direccion = ''
function Direccion() {
  const { pathname, search } = useLocation()
  direccion = pathname + search
  return null
}

function abrir(repo: Repositorio, ruta: string) {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[ruta]}><AppRoutes repositorio={repo} /><Direccion /></MemoryRouter>
    </QueryClientProvider>,
  )
}

const cifras = async () => within(await screen.findByRole('group', { name: 'Ver los casos por situación' })).getAllByRole('button')
const filas = () => within(screen.getByRole('table', { name: 'Casos del estudio' })).queryAllByRole('rowheader').map((fila) => within(fila).getByRole('link').textContent)
const numero = (boton: HTMLElement) => Number(/^\d+/.exec(boton.textContent ?? '')![0])

beforeAll(async () => {
  preloadAllRoutes()
  await Promise.all(['/casos', '/agenda', '/inicio'].map(preloadRoute))
})

describe('Los números de Casos', () => {
  const reservado = async (repo: Repositorio) => {
    await repo.casos.reservar('caso-calculado', true)
    await repo.tareas.crear('caso-calculado', { tipo: 'revision', titulo: 'Revisar el cálculo' })
  }

  it.each([
    ['quien ve todos', MOCK_CUENTA.correo, [1, 1, 1, 1, 1]],
    ['quien no ve el caso reservado', TOMAS.correo, [1, 0, 0, 1, 1]],
  ])('cada uno abre las filas que cuenta, para %s', async (_, correo, esperados) => {
    const user = userEvent.setup()
    abrir(await como(correo, reservado), '/casos')
    // «Con datos anteriores» espera la versión vigente.
    await waitFor(async () => expect((await cifras()).map(numero)).toEqual(esperados))
    const total = filas().length
    for (const boton of await cifras()) {
      const cuenta = numero(boton)
      if (cuenta === 0) {
        expect(boton).toBeDisabled()
        continue
      }
      await user.click(boton)
      expect(boton).toHaveAttribute('aria-pressed', 'true')
      expect(filas()).toHaveLength(cuenta)
      expect(numero(boton)).toBe(cuenta)
      await user.click(boton)
      expect(filas()).toHaveLength(total)
    }
  })

  it('cuentan sobre los demás filtros, y la fila dice por qué está', async () => {
    const user = userEvent.setup()
    abrir(await como(), '/casos')
    const [detenidos, , sinEntregar] = await cifras()
    await user.type(screen.getByLabelText('Buscar por caso o cliente'), 'perez')
    expect([detenidos, sinEntregar].map(numero)).toEqual([0, 1])
    await user.click(sinEntregar)
    expect(filas()).toEqual(['Pérez Ficticio, Juan'])
    expect(within(screen.getByRole('table', { name: 'Casos del estudio' })).getByText('Sin entregar')).toBeVisible()
    expect(screen.getByText(/ninguna entrega anotada después del último/)).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Ver todos' }))
    expect(sinEntregar).toHaveAttribute('aria-pressed', 'false')
  })

  it('la lista filtrada tiene dirección propia, sin lo que se buscó, y se vuelve a ella desde un caso', async () => {
    const user = userEvent.setup()
    abrir(await como(), '/casos?ver=borrador_detenido&estado=borrador')
    await waitFor(() => expect(filas()).toEqual(['Gómez Ficticia, Ana']))
    expect(screen.getByLabelText('Estado')).toHaveValue('borrador')
    await user.type(screen.getByLabelText('Buscar por caso o cliente'), 'Ana')
    expect(direccion).toBe('/casos?ver=borrador_detenido&estado=borrador')
    await user.click(screen.getByRole('link', { name: 'Gómez Ficticia, Ana' }))
    await user.click(await screen.findByRole('link', { name: 'Volver a los casos' }))
    await waitFor(() => expect(filas()).toEqual(['Gómez Ficticia, Ana']))
    expect(direccion).toBe('/casos?ver=borrador_detenido&estado=borrador')
  })

  it('una dirección que no existe no filtra ni rompe la lista', async () => {
    abrir(await como(), '/casos?ver=toString&estado=constructor&responsable=nadie')
    await cifras()
    expect(filas()).toHaveLength(3)
    expect(screen.getByLabelText('Estado')).toHaveValue('todos')
  })
})

describe('Pedir una revisión', () => {
  it('llega como tarea a la otra persona, que la completa sin poder cambiar el caso', async () => {
    const user = userEvent.setup()
    const repo = await como()
    const pantalla = abrir(repo, '/casos/caso-calculado')
    await user.click(await screen.findByRole('button', { name: 'Pedir una revisión' }))
    const dialogo = await screen.findByRole('dialog', { name: 'Pedir una revisión' })
    expect(within(dialogo).getByText(/No bloquea el caso ni valida el cálculo/)).toBeVisible()
    expect(within(dialogo).getByLabelText('Qué hay que revisar')).toHaveValue('Revisar el cálculo')
    await waitFor(() => expect(within(dialogo).getByLabelText('Quién revisa')).toHaveValue(TOMAS.id))
    await user.click(within(dialogo).getByRole('button', { name: 'Pedir revisión' }))
    const tareas = await screen.findByRole('region', { name: 'Tareas y vencimientos' })
    expect(await within(tareas).findByText('Revisión')).toBeVisible()
    // Con una pendiente alcanza: no se ofrece pedir otra.
    expect(within(tareas).queryByRole('button', { name: 'Pedir una revisión' })).not.toBeInTheDocument()
    pantalla.unmount()

    await repo.sesion.salir()
    await repo.sesion.ingresar(TOMAS.correo, 'x')
    const [caso] = (await repo.casos.listar()).filter(({ senales }) => senales.includes('en_revision'))
    expect([caso.id, caso.permisos.editar]).toEqual(['caso-calculado', false])
    abrir(repo, '/casos/caso-calculado')
    await user.click(await screen.findByRole('checkbox', { name: 'Hecha: Revisar el cálculo' }))
    expect(await screen.findByText(/Lo revisó Tomás Ficticio/)).toBeInTheDocument()
    expect((await repo.casos.obtener('caso-calculado')).senales).toEqual(['sin_entregar'])
  })

  it('no se ofrece sin resultados: no hay qué revisar', async () => {
    abrir(await como(), '/casos/caso-borrador')
    expect(await screen.findByRole('button', { name: 'Nueva tarea' })).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Pedir una revisión' })).not.toBeInTheDocument()
  })
})

describe('Las entregas en la portada', () => {
  it('dicen qué se entregó, quién y si es del último cálculo', async () => {
    const repo = await como(undefined, (r) => r.entregas.registrar('caso-calculado', { alcance: 'expediente', formato: 'pdf', version_calculo: '7KQ2-M9XD' }))
    abrir(repo, '/casos/caso-calculado')
    const entregas = await screen.findByRole('region', { name: 'Entregas' })
    expect(await within(entregas).findByText('Expediente técnico, impreso o en PDF')).toBeVisible()
    expect(within(entregas).getByText('Del último cálculo')).toBeVisible()
    expect(within(entregas).getByText(/Laura Ficticia/)).toHaveTextContent('Versión 7KQ2-M9XD')
    expect(within(entregas).getByText(/No dice si el documento llegó/)).toBeVisible()
  })

  it('avisa si el último cálculo no se entregó, y no suma un cuadro vacío a un borrador', async () => {
    const pantalla = abrir(await como(), '/casos/caso-calculado')
    expect(await screen.findByText('El último cálculo no tiene ninguna entrega anotada.')).toBeVisible()
    pantalla.unmount()
    abrir(await como(), '/casos/caso-borrador')
    await screen.findByRole('region', { name: 'Tareas y vencimientos' })
    expect(screen.queryByRole('region', { name: 'Entregas' })).not.toBeInTheDocument()
  })
})

describe('Qué se anota al imprimir y descargar', () => {
  const reporte = (): WorkbookReport => ({ filename: 'x.xlsx', title: 'x', sheets: [] }) as unknown as WorkbookReport
  const registrar = vi.fn(async () => entregaEjemplo.value)
  let store: CaseStore
  const permisos = { editar: true, emitir: true, archivar: true, gestionar: true, borrar: true }

  function montar(pantalla: React.ReactNode, { guardado = true, abierto = true, emitir = true, ruta = '/' } = {}) {
    if (guardado) marcarResultadosGuardados('caso-1', store.snapshot())
    const repo = { entregas: { registrar } } as unknown as Repositorio
    const sesion = {
      estado: 'activa', sesion: null, privado: false, casoAbierto: abierto ? { id: 'caso-1', nombre: 'Uno', version: 2, permisos: { ...permisos, emitir } } : null,
      conSesion: (accion: (r: Repositorio) => Promise<unknown>) => accion(repo),
    } as unknown as SessionValue
    return render(
      <SessionContext value={sesion}><CaseStoreContext value={store}>
        <QueryClientProvider client={new QueryClient()}><MemoryRouter initialEntries={[ruta]}>{pantalla}</MemoryRouter></QueryClientProvider>
      </CaseStoreContext></SessionContext>,
    )
  }
  const version = expect.stringMatching(/^[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/)
  const imprimir = vi.fn()

  beforeEach(() => {
    store = new CaseStore()
    store.load({ 'haber.calculo': { result: haberResult.value, criterion: 'oficial' }, 'carga.solicitud': {} })
    registrar.mockClear()
    downloadWorkbook.mockClear()
    imprimir.mockClear()
    vi.stubGlobal('print', imprimir)
  })
  afterEach(() => {
    reiniciarAutoguardado()
    vi.unstubAllGlobals()
  })

  it.each([
    ['imprime', 'Imprimir / Guardar PDF', 'pdf'],
    ['descarga', 'Descargar Excel', 'xlsx'],
  ])('al que %s un resultado guardado, con su versión', async (_, opcion, formato) => {
    const user = userEvent.setup()
    montar(<ExportToolbar buildReport={reporte} seccion="haber_inicial" />)
    await user.click(screen.getByRole('button', { name: 'Entregar' }))
    await user.click(screen.getByRole('button', { name: opcion }))
    await waitFor(() => expect(registrar).toHaveBeenCalledExactlyOnceWith('caso-1', { alcance: 'resultado', seccion: 'haber_inicial', formato, version_calculo: version }, 2))
    expect(store.getStages().entrega).toBeDefined()
  })

  it('nada al descargar una calculadora: no es parte del caso abierto', async () => {
    const user = userEvent.setup()
    montar(<ExportToolbar buildReport={reporte} />)
    await user.click(screen.getByRole('button', { name: 'Entregar' }))
    await user.click(screen.getByRole('button', { name: 'Descargar Excel' }))
    await waitFor(() => expect(downloadWorkbook).toHaveBeenCalled())
    await act(async () => undefined)
    expect(registrar).not.toHaveBeenCalled()
  })

  it('la recomendación viaja con el documento que la lleva, y no con el expediente', async () => {
    const user = userEvent.setup()
    store.set('entrega.recomendacion', '  Conviene iniciar el trámite.  ')
    const vista = montar(<EntregaPage />, { ruta: '/entrega?documento=resumen' })
    await user.click(screen.getByRole('button', { name: 'Imprimir o guardar PDF' }))
    await waitFor(() => expect(registrar).toHaveBeenLastCalledWith('caso-1', { alcance: 'resumen', formato: 'pdf', version_calculo: version, recomendacion: 'Conviene iniciar el trámite.' }, 2))
    vista.unmount()
    montar(<EntregaPage />, { ruta: '/entrega' })
    await user.click(screen.getByRole('button', { name: 'Imprimir o guardar PDF' }))
    await waitFor(() => expect(registrar).toHaveBeenLastCalledWith('caso-1', { alcance: 'expediente', formato: 'pdf', version_calculo: version }, 2))
  })

  it.each([
    ['un cálculo sin guardar', { guardado: false }],
    ['un caso que no se guardó nunca', { abierto: false }],
    ['alguien que solo puede leer', { emitir: false }],
  ])('nada con %s: el documento sale igual', async (_, opciones) => {
    const user = userEvent.setup()
    montar(<ExportToolbar buildReport={reporte} seccion="haber_inicial" />, opciones)
    await user.click(screen.getByRole('button', { name: 'Entregar' }))
    await user.click(screen.getByRole('button', { name: 'Imprimir / Guardar PDF' }))
    expect(imprimir).toHaveBeenCalledOnce()
    expect(registrar).not.toHaveBeenCalled()
  })

  it('un resultado que cambió después de guardar tampoco', async () => {
    const user = userEvent.setup()
    montar(<ExportToolbar buildReport={reporte} seccion="haber_inicial" />)
    act(() => store.set('haber.calculo', { result: { ...haberResult.value, haber_inicial: '1.00' }, criterion: 'oficial' }))
    await user.click(screen.getByRole('button', { name: 'Entregar' }))
    await user.click(screen.getByRole('button', { name: 'Imprimir / Guardar PDF' }))
    expect(registrar).not.toHaveBeenCalled()
  })

  it('el expediente se anota al imprimirlo y no al abrir su vista', async () => {
    const user = userEvent.setup()
    const panel = montar(<DeliveryPanel buildReport={reporte} onClose={() => undefined} />)
    await user.click(screen.getByRole('radio', { name: 'Expediente técnico' }))
    await user.click(screen.getByRole('button', { name: 'Ver el expediente para imprimir' }))
    expect(registrar).not.toHaveBeenCalled()
    panel.unmount()
    montar(<EntregaPage />, { ruta: '/entrega?documento=ambos' })
    await user.click(screen.getByRole('button', { name: 'Imprimir o guardar PDF' }))
    await waitFor(() => expect(registrar).toHaveBeenCalledExactlyOnceWith('caso-1', { alcance: 'ambos', formato: 'pdf', version_calculo: version }, 2))
  })

  it.each([
    ['el servidor no contesta', new Error('sin conexión'), 'no pudimos anotar la entrega'],
    ['el caso cambió en otra sesión', new CasosError('CONFLICTO', 'Otra persona lo cambió.'), 'el caso cambió en otra sesión: la entrega no quedó anotada'],
  ])('si %s, el documento sale y se avisa', async (_, problema, aviso) => {
    const user = userEvent.setup()
    registrar.mockRejectedValueOnce(problema)
    const toasts = await import('../../src/lib/toast')
    const avisar = vi.spyOn(toasts, 'showToast')
    montar(<ExportToolbar buildReport={reporte} seccion="haber_inicial" />)
    await user.click(screen.getByRole('button', { name: 'Entregar' }))
    await user.click(screen.getByRole('button', { name: 'Imprimir / Guardar PDF' }))
    expect(imprimir).toHaveBeenCalledOnce()
    await waitFor(() => expect(avisar).toHaveBeenCalledWith(expect.stringContaining(aviso), 'info'))
  })
})

describe('El adaptador de la API', () => {
  it('trae las señales de cada caso y habla con las entregas', async () => {
    const pedidos: string[] = []
    const repo = createApiRepositorio('http://api.test', (async (url: RequestInfo | URL, init: RequestInit = {}) => {
      const ruta = String(url).replace('http://api.test', '')
      pedidos.push([init.method, ruta, init.body].filter(Boolean).join(' '))
      const cuerpo = !ruta.includes('/entregas') ? { ...casosEjemplo.value, siguiente: null } : init.method === 'GET' ? entregasEjemplo.value : entregaEjemplo.value
      return new Response(JSON.stringify(cuerpo), { status: 200 })
    }) as typeof fetch)
    expect((await repo.casos.listar()).map(({ senales }) => senales)).toEqual(casosEjemplo.value.casos.map(({ senales }) => senales))
    pedidos.length = 0
    expect(await repo.entregas.delCaso('caso_1')).toEqual(entregasEjemplo.value)
    await repo.entregas.registrar('caso_1', { alcance: 'resumen', formato: 'pdf' })
    expect(pedidos).toEqual(['GET /v1/casos/caso_1/entregas', 'POST /v1/casos/caso_1/entregas {"alcance":"resumen","formato":"pdf"}'])
  })
})
