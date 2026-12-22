import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, useLocation } from 'react-router'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import casoEjemplo from '../../../contracts/ejemplos/caso.json'
import detalleEjemplo from '../../../contracts/ejemplos/entrega-detalle.json'
import liquidacionPedida from '../../../contracts/ejemplos/liquidacion-badaro.solicitud.json'
import liquidacionDada from '../../../contracts/ejemplos/liquidacion-badaro.resultado.json'
import publishedAmounts from '../../../contracts/ejemplos/montos-2026-11.json'
import sinCopiaEjemplo from '../../../contracts/ejemplos/entrega-sin-copia.json'
import { AppRoutes } from '../../src/App'
import { versionDelCalculo } from '../../src/features/exportacion/versionDelCalculo'
import { CaseStore } from '../../src/lib/caso/caseStore'
import { createApiRepositorio } from '../../src/lib/casos/api'
import { createMockRepositorio, MOCK_CUENTA } from '../../src/lib/casos/mock'
import type { DatosDeEntrega, Repositorio } from '../../src/lib/casos/types'
import { preloadAllRoutes, preloadRoute } from '../../src/routes'

/** E4-03: un enlace que pide la cuenta abre lo que se entregó, aunque después se haya recalculado. */

vi.mock('../../src/api/client', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../src/api/client')>()
  return {
    ...original,
    getLatestPublishedAmounts: vi.fn(async () => publishedAmounts.value),
    apiClient: { ...original.apiClient, GET: vi.fn(async () => ({ data: { version_datos: '2026-12' } })) },
  }
})
const downloadWorkbook = vi.fn<(libro: unknown) => Promise<void>>(async () => undefined)
vi.mock('../../src/features/exportacion/download', () => ({ downloadWorkbook: (libro: unknown) => downloadWorkbook(libro) }))

const CASO = 'caso-calculado'
const HABER = '$ 1.253.182,22'

let repo: Repositorio
let direccion = ''
function Direccion() {
  const { pathname, search, hash } = useLocation()
  direccion = pathname + search + hash
  return null
}

function abrir(ruta: string) {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[ruta]}><AppRoutes repositorio={repo} /><Direccion /></MemoryRouter>
    </QueryClientProvider>,
  )
}

async function codigoDelCaso() {
  const store = new CaseStore()
  store.restore((await repo.casos.obtener(CASO)).snapshot)
  return versionDelCalculo(store)!
}

/** Entrega lo que hay guardado, como lo hace la pantalla. */
async function entregar(datos: Partial<DatosDeEntrega> = {}) {
  const { version } = await repo.casos.obtener(CASO)
  const entrega = await repo.entregas.registrar(CASO, { alcance: 'resumen', formato: 'pdf', version_calculo: await codigoDelCaso(), ...datos }, version)
  return `/casos/${CASO}/entregas/${entrega.id}`
}

/** Suma una liquidación guardada: con un solo resultado no se nota si se muestra de más. */
async function sumarLiquidacion() {
  const { snapshot, version } = await repo.casos.obtener(CASO)
  const liquidacion = { 'liquidacion.solicitud': liquidacionPedida.value, 'liquidacion.resultado': liquidacionDada.value }
  await repo.casos.guardar(CASO, { version, snapshot: { ...snapshot, fields: { ...snapshot.fields, ...liquidacion } } })
}

/** Vuelve a calcular el haber y lo guarda. */
async function recalcular(haber = '999999.99') {
  await new Promise((listo) => setTimeout(listo, 5))
  const { snapshot, version } = await repo.casos.obtener(CASO)
  const calculo = snapshot.fields['haber.calculo'] as { result: object }
  await repo.casos.guardar(CASO, {
    version,
    snapshot: {
      fields: { ...snapshot.fields, 'haber.calculo': { ...calculo, result: { ...calculo.result, haber_inicial: haber } } },
      stages: { ...snapshot.stages, haber: { ...snapshot.stages.haber!, at: new Date().toISOString() } },
    },
  })
}

beforeAll(async () => {
  preloadAllRoutes()
  await Promise.all(['/casos', '/entregas/x', '/ingresar'].map(preloadRoute))
})

beforeEach(async () => {
  repo = createMockRepositorio({ latencia: [0, 0] })
  await repo.sesion.ingresar(MOCK_CUENTA.correo, MOCK_CUENTA.contrasena)
  downloadWorkbook.mockClear()
})

describe('Lo entregado', () => {
  it('sigue igual después de recalcular, y dice qué hay ahora', async () => {
    const ruta = await entregar({ recomendacion: 'Conviene iniciar el trámite antes de marzo.' })
    await recalcular()
    abrir(ruta)
    const titulo = await screen.findByRole('heading', { level: 1, name: /^Lo entregado el / })
    await waitFor(() => expect(titulo).toHaveFocus())
    expect(screen.getByText('De un cálculo anterior')).toBeVisible()
    const hoja = screen.getByRole('article', { name: 'Pérez Ficticio, Juan' })
    expect(within(hoja).getByText(HABER, { selector: '.hoja-resumen-importe' })).toBeVisible()
    expect(within(hoja).getByText('Conviene iniciar el trámite antes de marzo.')).toBeVisible()
    expect(within(hoja).queryByText('$ 999.999,99')).not.toBeInTheDocument()

    const tabla = await screen.findByRole('table', { name: 'Después se volvió a calcular' })
    const [, fila] = within(tabla).getAllByRole('row')
    expect(within(fila).getAllByRole('cell').map(({ textContent }) => textContent)).toEqual([
      expect.stringContaining(HABER), expect.stringContaining('$ 999.999,99'),
    ])
    expect(screen.getByText('El último cálculo todavía no se entregó.')).toBeVisible()
  })

  it('si el importe no cambió, lo dice en lugar de repetirlo', async () => {
    const ruta = await entregar()
    await recalcular('1253182.22')
    abrir(ruta)
    const tabla = await screen.findByRole('table', { name: 'Después se volvió a calcular' })
    expect(within(tabla).getAllByRole('cell').map(({ textContent }) => textContent)).toEqual([expect.stringContaining(HABER), 'El mismo importe'])
  })

  it('lleva a la entrega del último cálculo, si ya se hizo', async () => {
    const user = userEvent.setup()
    const vieja = await entregar()
    await recalcular()
    const nueva = await entregar()
    abrir(vieja)
    await user.click(await screen.findByRole('link', { name: 'Abrir la entrega del último cálculo' }))
    await waitFor(() => expect(direccion).toBe(nueva))
    expect(await screen.findByText('Del último cálculo')).toBeVisible()
    expect(screen.queryByText('Después se volvió a calcular')).not.toBeInTheDocument()
  })

  it('si la siguiente no se puede abrir, no deja a la vista la anterior', async () => {
    const user = userEvent.setup()
    const vieja = await entregar()
    await recalcular()
    await entregar()
    abrir(vieja)
    const enlace = await screen.findByRole('link', { name: 'Abrir la entrega del último cálculo' })
    vi.spyOn(repo.entregas, 'abrir').mockRejectedValue(new Error('Sin conexión con el servidor.'))
    await user.click(enlace)
    expect(await screen.findByRole('alert')).toHaveTextContent('Sin conexión con el servidor.')
    expect(document.body).not.toHaveTextContent(HABER)
  })

  it('no se confunde con el caso abierto: no lo cambia ni ofrece entregarlo desde adentro', async () => {
    const user = userEvent.setup()
    const registrar = vi.spyOn(repo.entregas, 'registrar')
    const imprimir = vi.fn()
    vi.stubGlobal('print', imprimir)
    const ruta = await entregar({ alcance: 'expediente' })
    const antes = await repo.casos.obtener(CASO)
    registrar.mockClear()
    abrir(ruta)
    expect(await screen.findByRole('region', { name: 'Pérez Ficticio, Juan' })).toHaveTextContent('Expediente previsional')
    // La ficha dice de quién es, como en el papel: lo toma de la copia y no del caso abierto.
    expect(screen.getByRole('region', { name: 'Ficha del caso' })).toHaveTextContent('Pérez Ficticio, Juan')
    expect(screen.queryByRole('button', { name: 'Entregar' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Guardar/ })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Volver a imprimir' }))
    expect(imprimir).toHaveBeenCalledOnce()
    await act(async () => undefined)
    expect(registrar).not.toHaveBeenCalled()
    expect(await repo.casos.obtener(CASO)).toEqual(antes)
    vi.unstubAllGlobals()
  })

  it('cada etapa tiene su enlace, y abre ahí', async () => {
    const user = userEvent.setup()
    await sumarLiquidacion()
    const ruta = await entregar({ alcance: 'expediente' })
    abrir(`${ruta}#entrega-liquidacion`)
    const seccion = await screen.findByRole('heading', { level: 2, name: '2. Liquidación de sentencia' })
    await waitFor(() => expect(seccion).toHaveFocus())
    // La liquidación trae su menú «Entregar»: en una copia no va.
    expect(screen.queryByRole('button', { name: 'Entregar' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Copiar el enlace a Haber inicial' }))
    expect(await navigator.clipboard.readText()).toBe(`${window.location.origin}${ruta}#entrega-haber`)
    await user.click(screen.getByRole('button', { name: 'Copiar el enlace a esta entrega' }))
    expect(await navigator.clipboard.readText()).toBe(window.location.origin + ruta)
  })

  it('un resultado suelto muestra solo ese, y su planilla se vuelve a bajar', async () => {
    const user = userEvent.setup()
    await sumarLiquidacion()
    abrir(await entregar({ alcance: 'resultado', seccion: 'haber_inicial', formato: 'xlsx' }))
    expect(await screen.findByText(/^Haber inicial, en Excel\. Lo generó Laura Ficticia/)).toBeVisible()
    expect(screen.queryByRole('navigation', { name: 'Índice del expediente' })).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { level: 2, name: /Liquidación de sentencia/ })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Descargar en Excel' }))
    await waitFor(() => expect(downloadWorkbook).toHaveBeenCalledOnce())
    const { sheets } = downloadWorkbook.mock.calls[0][0] as { sheets: { name: string }[] }
    expect(sheets.map(({ name }) => name)).toContain('Haber · Resumen')
    expect(sheets.some(({ name }) => name.startsWith('Liquidación'))).toBe(false)
  })

  it('avisa si la copia no da la versión que decía el papel', async () => {
    abrir(await entregar({ version_calculo: '7KQ2-M9XD' }))
    expect(await screen.findByText(/El papel dice versión 7KQ2-M9XD y esta copia da/)).toBeVisible()
  })
})

describe('El enlace', () => {
  it('pide la cuenta y vuelve a la etapa', async () => {
    const user = userEvent.setup()
    const ruta = `${await entregar({ alcance: 'expediente' })}#entrega-haber`
    await repo.sesion.salir()
    abrir(ruta)
    await waitFor(() => expect(direccion).toBe(`/ingresar?volver=${encodeURIComponent(ruta)}`))
    await user.type(await screen.findByLabelText('Correo'), MOCK_CUENTA.correo)
    await user.type(screen.getByLabelText('Contraseña'), MOCK_CUENTA.contrasena)
    await user.click(screen.getByRole('button', { name: 'Ingresar' }))
    await waitFor(() => expect(direccion).toBe(ruta), { timeout: 5000 })
    expect(await screen.findByRole('heading', { level: 2, name: '1. Haber inicial' })).toBeVisible()
  }, 15_000)

  it('a quien no ve el caso no le dice que existe', async () => {
    const ruta = await entregar()
    await repo.casos.reservar(CASO, true)
    await repo.sesion.salir()
    await repo.sesion.ingresar('tomas@ejemplo.test', 'x')
    abrir(ruta)
    expect(await screen.findByRole('alert')).toHaveTextContent('No encontramos ese caso.')
    expect(screen.getByText(/se haya borrado o que no tengas acceso/)).toBeVisible()
    expect(document.body).not.toHaveTextContent('Pérez')
    expect(screen.getByRole('link', { name: 'Ver tus casos' })).toHaveAttribute('href', '/casos')
  })

  it('una entrega de antes se explica en lugar de abrirse', async () => {
    vi.spyOn(repo.entregas, 'abrir').mockResolvedValue({ ...sinCopiaEjemplo.value, alcance: 'resumen', formato: 'pdf' })
    abrir(`/casos/${CASO}/entregas/ent_vieja`)
    const titulo = await screen.findByRole('heading', { level: 1, name: 'De esta entrega no quedó una copia' })
    await waitFor(() => expect(titulo).toHaveFocus())
    expect(screen.getByText(/20 de noviembre de 2026/)).toBeVisible()
  })
})

describe('La portada del caso', () => {
  it('abre cada entrega y copia su enlace; una de antes solo figura', async () => {
    const user = userEvent.setup()
    const ruta = await entregar({ alcance: 'resultado', seccion: 'haber_inicial' })
    const { entregas } = await repo.entregas.delCaso(CASO)
    vi.spyOn(repo.entregas, 'delCaso').mockResolvedValue({ entregas: [...entregas, { ...entregas[0], id: 'ent_vieja', alcance: 'resumen', seccion: undefined, recuperable: false }] })
    abrir(`/casos/${CASO}`)
    const cuadro = await screen.findByRole('region', { name: 'Entregas' })
    expect(await within(cuadro).findByText('Haber inicial, impreso o en PDF')).toBeVisible()
    expect(within(cuadro).getAllByRole('link')).toHaveLength(1)
    expect(within(cuadro).getByText(/Anotada antes de que Iusia guardara una copia/)).toBeVisible()
    await user.click(within(cuadro).getByRole('button', { name: /^Copiar el enlace a Haber inicial, del / }))
    expect(await navigator.clipboard.readText()).toBe(window.location.origin + ruta)
    await user.click(within(cuadro).getByRole('link', { name: /^Abrir Haber inicial, del / }))
    await waitFor(() => expect(direccion).toBe(ruta))
    expect(await screen.findByRole('heading', { level: 1, name: /^Lo entregado el / })).toBeVisible()
  })
})

describe('El adaptador de la API', () => {
  it('arma el caso como estaba, con sus constancias, y manda la versión al anotar', async () => {
    const pedidos: [string, string | null][] = []
    const api = createApiRepositorio('http://api.test', (async (url: RequestInfo | URL, init: RequestInit = {}) => {
      pedidos.push([`${init.method} ${String(url).replace('http://api.test', '')}`, new Headers(init.headers).get('If-Match')])
      return new Response(JSON.stringify(String(url).endsWith('vieja') ? sinCopiaEjemplo.value : detalleEjemplo.value), { status: 200 })
    }) as typeof fetch)
    const abierta = await api.entregas.abrir('caso_1', 'ent_1')
    expect(abierta.recomendacion).toBe(detalleEjemplo.value.recomendacion)
    expect(abierta.caso!.snapshot.fields['haber.calculo']).toMatchObject({ result: casoEjemplo.value.resultados.haber_inicial.resultado })
    expect(abierta.caso!.sellos.haber_inicial!.constancias).toEqual(casoEjemplo.value.resultados.haber_inicial.constancias)
    expect((await api.entregas.abrir('caso_1', 'vieja')).caso).toBeUndefined()
    await api.entregas.registrar('caso_1', { alcance: 'resumen', formato: 'pdf' }, 7)
    expect(pedidos).toEqual([
      ['GET /v1/casos/caso_1/entregas/ent_1', null],
      ['GET /v1/casos/caso_1/entregas/vieja', null],
      ['POST /v1/casos/caso_1/entregas', '"7"'],
    ])
  })
})
