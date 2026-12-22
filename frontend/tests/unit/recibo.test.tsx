import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import solicitud from '../../../contracts/ejemplos/recibo.solicitud.json'
import resultado from '../../../contracts/ejemplos/recibo.resultado.json'
import solicitudPendiente from '../../../contracts/ejemplos/recibo-para-revisar.solicitud.json'
import resultadoPendiente from '../../../contracts/ejemplos/recibo-para-revisar.resultado.json'
import { LiquidacionPage } from '../../src/features/liquidacion/LiquidacionPage'
import { liquidacionVacia, parseLiquidation, type LiquidationDraft } from '../../src/features/liquidacion/liquidationDraft'
import { huecosDeCobros, textoProcedencia } from '../../src/features/liquidacion/procedenciaCobros'
import { borradorParaAutoguardar, separar, unir } from '../../src/lib/casos/resultados'
import { ReciboInput } from '../../src/features/recibo/ReciboInput'
import { prepararLote } from '../../src/features/recibo/loteRecibos'
import { choqueCon, parseRecibo, type ReciboSolicitud } from '../../src/features/recibo/reciboDraft'
import { CaseStore, CaseStoreContext } from '../../src/lib/caso/caseStore'
import { reciboDosColumnas } from './reciboFicticio'

const lectura = vi.hoisted(() => vi.fn())
const post = vi.hoisted(() => vi.fn())
vi.mock('../../src/lib/documentos/leerDocumento', () => ({
  ReadingError: class extends Error { constructor(mensaje: string) { super(mensaje); this.name = 'ReadingError' } },
  leerDocumento: lectura,
}))
vi.mock('../../src/lib/documentos/original', () => ({ Original: class { dibujar = async () => document.createElement('canvas'); cerrar() {} } }))
vi.mock('../../src/api/client', async (original) => ({ ...(await original<object>()), apiClient: { POST: post, GET: vi.fn(async () => ({})) } }))

const PERIODO = 'Mes del recibo'
const enviados = () => post.mock.calls.map(([, { body }]) => body as ReciboSolicitud)
const pagina = { lines: reciboDosColumnas(), paginas: [{ numero: 1, giro: 0 }], problems: [] }

/** Los renglones del segundo ejemplo del contrato, en una columna y con el signo menos. */
const lineasPendientes = () => [
  { page: 1, text: 'MENSUAL 06/2026' },
  ...solicitudPendiente.value.conceptos.map(({ descripcion, monto, signo }) => ({
    page: 1, text: `${descripcion}  ${signo === 'resta' ? '-' : ''}${monto.replace(/\B(?=(\d{3})+\.)/g, '#').replace('.', ',').replace(/#/g, '.')}`,
  })),
  { page: 1, text: 'NETO A COBRAR  3.888.900,00' },
]

beforeEach(() => {
  lectura.mockReset().mockResolvedValue(pagina)
  post.mockReset().mockImplementation(async (_: string, { body }: { body: ReciboSolicitud }) => ({
    data: body.periodo === '2026-06' ? resultadoPendiente.value : resultado.value,
  }))
})

function montar(existentes: Parameters<typeof choqueCon>[0] = []) {
  const onSumar = vi.fn()
  const onAplicarLote = vi.fn()
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ReciboInput existentes={existentes} periodoAlta="2020-01" onSumar={onSumar} onAplicarLote={onAplicarLote} />
    </QueryClientProvider>,
  )
  return { user: userEvent.setup(), onSumar, onAplicarLote }
}
const archivo = () => new File(['%PDF'], 'recibo-de-persona.pdf', { type: 'application/pdf' })
async function leerRecibo(user: ReturnType<typeof userEvent.setup>) {
  await user.upload(screen.getByLabelText('Elegir el recibo'), archivo())
  return screen.findByRole('dialog', { name: 'Revisar el recibo' })
}
const clasificar = (user: ReturnType<typeof userEvent.setup>, dialogo: HTMLElement) =>
  user.click(within(dialogo).getByRole('button', { name: 'Clasificar los conceptos' }))

describe('Leer un recibo (E2-02)', () => {
  it('lo leído da la solicitud del contrato, y no viaja hasta que la persona lo pide', async () => {
    const { user, onSumar } = montar()
    const dialogo = await leerRecibo(user)
    expect(within(dialogo).getByLabelText('Concepto 1')).toHaveValue('PRESTACIÓN BÁSICA UNIVERSAL')
    expect(within(dialogo).getByLabelText('Importe 4')).toHaveValue('23166.18')
    expect(within(dialogo).getByText(/El archivo, el nombre y el CUIL no salen del navegador/)).toBeVisible()
    expect(post).not.toHaveBeenCalled()

    await clasificar(user, dialogo)
    expect(await within(dialogo).findByText('$ 608.182,22', { selector: 'strong' })).toBeVisible()
    expect(enviados()).toEqual([solicitud.value])
    expect(within(dialogo).getByText(/Los importes dan el neto del recibo: \$ 565\.016,04/)).toBeVisible()
    expect(within(dialogo).getByText(/Prestación Compensatoria: integra el haber/)).toBeVisible()

    await user.click(within(dialogo).getByRole('button', { name: 'Sumar a los haberes percibidos' }))
    expect(onSumar).toHaveBeenCalledWith({ periodo: '2026-11', monto: '608182.22' },
      { version: 1, versionDatos: resultado.value.version_datos, fuente: 'recibo', paginas: [1], corregido: false, excluidos: ['descuentos'] })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByText('Se sumó 11/2026: $ 608.182,22.')).toBeVisible()
  })

  it('nada de la persona ni del archivo viaja', async () => {
    const { user } = montar()
    await clasificar(user, await leerRecibo(user))
    await waitFor(() => expect(post).toHaveBeenCalled())
    expect(JSON.stringify(post.mock.calls)).not.toMatch(/PERSONA|27-00000000|BENEFICIO|BANCO|recibo-de-persona|caja|lineas|page/i)
  })

  it('un concepto sin clasificar no deja sumar, y elegir su destino lo vuelve a controlar', async () => {
    lectura.mockResolvedValue({ ...pagina, lines: lineasPendientes() })
    const { user, onSumar } = montar()
    const dialogo = await leerRecibo(user)
    await clasificar(user, dialogo)
    expect(await within(dialogo).findByText('Falta resolver')).toBeVisible()
    expect(enviados()[0]).toEqual(solicitudPendiente.value)
    expect(within(dialogo).getByRole('button', { name: 'Sumar a los haberes percibidos' })).toBeDisabled()
    expect(within(dialogo).getByText(/\$ 7\.000,00 de diferencia/)).toBeVisible()
    const reparacion = within(dialogo).getByLabelText('Va a 5')
    expect(reparacion).toHaveDisplayValue('Elegí adónde va')
    expect(within(dialogo).getByLabelText('Va a 4')).toHaveDisplayValue('Haber del mes')

    post.mockImplementation(async (_: string, { body }: { body: ReciboSolicitud }) => ({
      data: {
        ...resultadoPendiente.value, a_confirmar: resultadoPendiente.value.a_confirmar.slice(2),
        conceptos: resultadoPendiente.value.conceptos.map((c, i) => ({ ...c, destino: body.conceptos[i].destino ?? c.destino })),
        cobrado: { periodo: '2026-06', monto: '2790000.00' },
      },
    }))
    await user.selectOptions(reparacion, 'Haber del mes')
    await user.selectOptions(within(dialogo).getByLabelText('Va a 9'), 'Descuento')
    expect(await within(dialogo).findByText('$ 2.790.000,00', { selector: 'strong' })).toBeVisible()
    expect(enviados().at(-1)?.conceptos.map(({ destino }) => destino)).toEqual(
      [undefined, undefined, undefined, undefined, 'haber_ordinario', undefined, undefined, undefined, 'descuentos'],
    )
    // El neto sigue sin coincidir: hace falta decir que se comparó.
    const sumar = within(dialogo).getByRole('button', { name: 'Sumar a los haberes percibidos' })
    expect(sumar).toBeDisabled()
    await user.click(within(dialogo).getByRole('checkbox', { name: 'Comparé los importes con el recibo' }))
    await user.click(sumar)
    expect(onSumar).toHaveBeenCalledWith({ periodo: '2026-06', monto: '2790000.00' },
      expect.objectContaining({ fuente: 'recibo', corregido: true }))
  })

  it('corregir un dígito vuelve a consultar, y mientras tanto no se puede sumar lo anterior', async () => {
    const { user } = montar()
    const dialogo = await leerRecibo(user)
    await clasificar(user, dialogo)
    await within(dialogo).findByText('$ 608.182,22', { selector: 'strong' })
    const importe = within(dialogo).getByLabelText('Importe 2')
    await user.clear(importe)
    expect(within(dialogo).queryByText('$ 608.182,22', { selector: 'strong' })).not.toBeInTheDocument()
    expect(within(dialogo).getByText('Completá los datos marcados para volver a clasificar.')).toBeVisible()
    await user.type(importe, '251.000,00')
    expect(within(dialogo).getByRole('button', { name: 'Sumar a los haberes percibidos' })).toBeDisabled()
    await waitFor(() => expect(enviados().at(-1)?.conceptos[1].monto).toBe('251000.00'))
  })

  it('cada renglón se ve en el original', async () => {
    const { user } = montar()
    const dialogo = await leerRecibo(user)
    await user.click(within(dialogo).getByRole('button', { name: 'Ver en el original: OBRA SOCIAL, importe 23166.18, página 1' }))
    expect(within(await within(dialogo).findByRole('region', { name: 'OBRA SOCIAL' })).getByText('OBRA SOCIAL  23.166,18', { normalizer: (t) => t })).toBeVisible()
    // Al pasar a otro concepto, el original lo sigue sin sacar el foco del campo.
    await user.click(within(dialogo).getByLabelText('Importe 1'))
    expect(await within(dialogo).findByRole('region', { name: 'PRESTACIÓN BÁSICA UNIVERSAL' })).toBeVisible()
    expect(within(dialogo).getByLabelText('Importe 1')).toHaveFocus()
  })

  it('un mes que ya está cargado avisa antes de reemplazarlo, y si es igual no hace falta sumarlo', async () => {
    const { user, onSumar } = montar([{ periodo: '2026-11', monto: '500000,00' }])
    const dialogo = await leerRecibo(user)
    await clasificar(user, dialogo)
    expect(await within(dialogo).findByText('Si reemplazás 11/2026, cambian estos importes')).toBeVisible()
    expect(dialogo).toHaveTextContent('Haber · Cargado $ 500.000,00 · Recibo $ 608.182,22')
    await user.click(within(dialogo).getByRole('button', { name: 'Reemplazar 11/2026' }))
    expect(onSumar).toHaveBeenCalledTimes(1)
    expect(onSumar.mock.calls[0][1]).toMatchObject({ fuente: 'recibo', reemplazo: true })

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('un cobro idéntico no se duplica aunque cambie el formato o falte el bono en cero', async () => {
    const { user, onSumar } = montar([{ periodo: '2026-11', monto: '0608182,22', subsidios: '0' }])
    const dialogo = await leerRecibo(user)
    await clasificar(user, dialogo)
    expect(await within(dialogo).findByText(/ya está cargado con los mismos importes/)).toBeVisible()
    expect(within(dialogo).queryByRole('button', { name: /Reemplazar|Sumar a los haberes/ })).toBeNull()
    expect(onSumar).not.toHaveBeenCalled()
  })

  it('expone el suplemento y el bono que se perderían y permite conservarlos', async () => {
    const { user, onSumar } = montar([{ periodo: '2026-11', monto: '608182.22', suplemento: '345,5', subsidios: '70000' }])
    const dialogo = await leerRecibo(user)
    await clasificar(user, dialogo)
    await user.click(await within(dialogo).findByRole('button', { name: 'Conservar lo cargado' }))
    expect(dialogo).toHaveTextContent('Suplemento · Cargado $ 345,50 · Recibo sin importe')
    expect(dialogo).toHaveTextContent('Bono o subsidio · Cargado $ 70.000,00 · Recibo sin importe')
    expect(await screen.findByText('No se sumó nada.')).toBeVisible()
    expect(onSumar).not.toHaveBeenCalled()
  })

  it('con varias filas del mes impide que un reemplazo borre todas', async () => {
    const { user, onSumar } = montar([{ periodo: '2026-11', monto: '608182.22' }, { periodo: '2026-11', monto: '300' }])
    const dialogo = await leerRecibo(user)
    await clasificar(user, dialogo)
    expect(await within(dialogo).findByText(/Hay 2 filas para 11\/2026/)).toBeVisible()
    expect(within(dialogo).queryByRole('button', { name: /Reemplazar|Sumar a los haberes/ })).toBeNull()
    expect(onSumar).not.toHaveBeenCalled()
  })

  it('no equipara un haber sin completar con cero y distingue un bono nuevo', () => {
    const periodo = '2026-11'
    expect(choqueCon([{ periodo, monto: '' }], { periodo, monto: '0.00' })?.tipo).toBe('distinto')
    expect(choqueCon([{ periodo, monto: '608182.22' }], { periodo, monto: '608182.22', subsidios: '70000.00' }))
      .toEqual({ tipo: 'distinto', cambios: [{ campo: 'subsidios', antes: undefined, ahora: '70000.00' }] })
  })

  it('a mano: pide los datos que faltan y marca cuáles', async () => {
    const { user } = montar()
    await user.click(screen.getByRole('button', { name: 'Cargarlo a mano' }))
    const dialogo = await screen.findByRole('dialog', { name: 'Revisar el recibo' })
    await clasificar(user, dialogo)
    expect(post).not.toHaveBeenCalled()
    expect(within(dialogo).getByText('Escribí el concepto como figura en el recibo.')).toBeVisible()
    await user.type(within(dialogo).getByLabelText('Concepto 1'), 'Haber mensual')
    await user.type(within(dialogo).getByLabelText('Importe 1'), '-5')
    expect(within(dialogo).getByText('El importe va sin signo: elegí «Resta» si es un descuento.')).toBeVisible()
    await user.click(within(dialogo).getByRole('button', { name: 'Cancelar' }))
    expect(await screen.findByText('No se sumó nada.')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Cargarlo a mano' })).toHaveFocus()
  })

  it('si la API no responde o rechaza, lo dice y deja reintentar', async () => {
    post.mockRejectedValueOnce(new TypeError('sin red'))
    const { user } = montar()
    const dialogo = await leerRecibo(user)
    await clasificar(user, dialogo)
    expect(await within(dialogo).findByText(/No pudimos clasificar los conceptos/)).toBeVisible()
    await user.click(within(dialogo).getByRole('button', { name: 'Volver a intentar' }))
    expect(await within(dialogo).findByText('$ 608.182,22', { selector: 'strong' })).toBeVisible()
  })

  it('el período y el importe se pueden escribir como en el recibo', () => {
    const fila = { id: 0, descripcion: ' PBU ', monto: '$ 1.500.000,50', signo: 'suma' as const, destino: '' as const }
    expect(parseRecibo({ periodo: '11/2026', neto: '', filas: [fila] }).body).toEqual({
      periodo: '2026-11', conceptos: [{ descripcion: 'PBU', monto: '1500000.50', signo: 'suma' }],
    })
  })
})

describe('Lote de recibos (E2-03)', () => {
  const boton = (nombre: string) => screen.getByRole('button', { name: nombre })
  const recibos = (n: number) => Array.from({ length: n }, (_, i) => new File(['%PDF'], `persona-${i}.pdf`, { type: 'application/pdf' }))
  const elegir = (user: ReturnType<typeof userEvent.setup>, n: number) =>
    user.upload(screen.getByLabelText('Importar lote'), recibos(n))

  it('conserva continuaciones, separa períodos y conserva los números originales del PDF', () => {
    const file = archivo()
    const docs = prepararLote([{
      paginas: [1, 2, 3].map((numero) => ({ numero, archivo: file, giro: 0 as const })), problemas: [],
      lineas: [
        { page: 1, text: 'Mensual 10/2026' }, { page: 1, text: 'PBU 100,00' },
        { page: 2, text: 'Mensual 10/2026' }, { page: 2, text: 'PAP 50,00' }, { page: 2, text: 'NETO 150,00' },
        { page: 3, text: 'Mensual 12/2026' }, { page: 3, text: 'PBU 200,00' }, { page: 3, text: 'NETO 200,00' },
      ],
    }])
    expect(docs.map((d) => [d.inicial.periodo, d.inicial.filas.length, d.pagina])).toEqual([['2026-10', 2, 1], ['2026-12', 1, 3]])
    expect(docs[1].inicial.filas[0].page).toBe(1)
    expect(docs[1].lectura?.paginas[0].numero).toBe(3)
  })

  it('separa dos talones cerrados en una sola hoja, incluso si el período coincide', () => {
    const docs = prepararLote([{
      paginas: [{ numero: 1, archivo: archivo(), giro: 0 }], problemas: [],
      lineas: ['Mensual 10/2026', 'PBU 100,00', 'NETO 100,00', 'Mensual 10/2026', 'PBU 200,00', 'NETO 200,00']
        .map((text) => ({ page: 1, text })),
    }])
    expect(docs.map((d) => [d.pagina, d.inicial.filas.length])).toEqual([[1, 1], [1, 1]])
  })

  it('leer no envía documentos, clasifica una sola vez un duplicado y aplica solo después de decidir', async () => {
    const { user, onSumar, onAplicarLote } = montar()
    lectura.mockResolvedValueOnce(pagina).mockResolvedValueOnce(pagina).mockRejectedValueOnce(new Error('detalle interno'))
    await elegir(user, 3)
    expect(await screen.findByText('Posible duplicado del recibo 1.')).toBeVisible()
    expect(screen.getByText(/Sin lectura útil/)).toBeVisible()
    expect(screen.queryByText(/detalle interno/)).toBeNull()
    expect(post).not.toHaveBeenCalled()
    await user.click(boton('Clasificar lote'))
    await waitFor(() => expect(screen.getAllByText(/Haber del mes ·/)).toHaveLength(2))
    expect(post).toHaveBeenCalledTimes(1)
    expect(enviados()[0]).toEqual(solicitud.value)
    await user.click(boton('Revisar recibo 1'))
    await user.click(boton('Confirmar para el lote'))
    expect(boton('Aplicar lote')).toBeDisabled()
    await user.click(boton('Revisar recibo 2'))
    expect(screen.getByText(/ya está cargado con los mismos importes/)).toBeVisible()
    await user.click(boton('Omitir recibo'))
    await user.click(boton('Omitir recibo 3'))
    expect(onAplicarLote).not.toHaveBeenCalled()
    await user.click(boton('Aplicar lote'))
    expect(onAplicarLote).toHaveBeenCalledExactlyOnceWith([{
      cobrado: resultado.value.cobrado,
      origen: { version: 1, versionDatos: resultado.value.version_datos, fuente: 'recibo', paginas: [1], corregido: false, excluidos: ['descuentos'], documento: 1, lote: 1 },
    }])
    expect(onSumar).not.toHaveBeenCalled()
    expect(post).toHaveBeenCalledTimes(1)
    expect(screen.getByLabelText('Importar lote')).toHaveFocus()
  })

  it('deshacer y cancelar después de confirmar no toca el cobro previo', async () => {
    const { user, onSumar, onAplicarLote } = montar([{ periodo: '2026-11', monto: '100.00' }])
    await elegir(user, 1)
    await user.click(await screen.findByRole('button', { name: 'Revisar recibo 1' }))
    await user.click(boton('Clasificar los conceptos'))
    await user.click(await screen.findByRole('button', { name: 'Reemplazar 11/2026' }))
    expect(boton('Aplicar lote')).toBeEnabled()
    await user.click(boton('Deshacer decisión del recibo 1'))
    expect(boton('Aplicar lote')).toBeDisabled()
    await user.click(boton('Cancelar lote'))
    expect(await screen.findByText(/Lote cancelado/)).toBeVisible()
    expect(onSumar).not.toHaveBeenCalled()
    expect(onAplicarLote).not.toHaveBeenCalled()
  })

  it('permite reintentar un error del motor y bloquea respuestas de otro mes', async () => {
    const { user } = montar()
    post.mockRejectedValueOnce(new Error('sin conexión')).mockResolvedValueOnce({ data: {
      ...resultado.value, cobrado: { periodo: '2026-01', monto: '100.00' },
    } })
    await elegir(user, 1)
    await user.click(await screen.findByRole('button', { name: 'Clasificar lote' }))
    expect(await screen.findByText(/Falló la clasificación/)).toBeVisible()
    await user.click(boton('Revisar recibo 1'))
    await user.click(boton('Clasificar los conceptos'))
    expect(await screen.findByText(/resultado corresponde a otro período/)).toBeVisible()
    expect(boton('Confirmar para el lote')).toBeDisabled()
  })

  it('cancela una clasificación en curso sin iniciar la siguiente', async () => {
    const { user, onAplicarLote } = montar()
    let signal: AbortSignal | undefined
    post.mockImplementationOnce((_ruta, opciones) => {
      signal = opciones.signal
      return new Promise((_, reject) => signal?.addEventListener('abort', () => reject(new Error('cancelado'))))
    })
    await elegir(user, 2)
    await user.click(await screen.findByRole('button', { name: 'Clasificar lote' }))
    await user.click(boton('Cancelar lote'))
    await screen.findByText(/Lote cancelado/)
    expect(signal?.aborted).toBe(true)
    expect(post).toHaveBeenCalledTimes(1)
    expect(onAplicarLote).not.toHaveBeenCalled()
  })

  it('aplica el lote de una vez y al reabrir conserva sus referencias sin duplicar una reimportación', async () => {
    const clave = 'liquidacion.borrador'
    const store = new CaseStore()
    store.load({ 'liquidacion.paso': 1, [clave]: { ...liquidacionVacia, periodo_alta: '2026-10', cobrado: [] } })
    const mostrar = (caso: CaseStore) => render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter initialEntries={['/liquidacion']}>
          <CaseStoreContext.Provider value={caso}><LiquidacionPage /></CaseStoreContext.Provider>
        </MemoryRouter>
      </QueryClientProvider>,
    )
    const vista = mostrar(store)
    const user = userEvent.setup()
    const abrir = async () => {
      for (const mes of ['10', '12']) {
        lectura.mockResolvedValueOnce({ ...pagina, lines: pagina.lines.map((line) => ({
          ...line, text: line.text.replace('MENSUAL 11', 'MENSUAL ' + mes),
        })) })
      }
      await elegir(user, 2)
      await user.click(await screen.findByRole('button', { name: 'Clasificar lote' }))
      await waitFor(() => expect(screen.getAllByText(/Haber del mes ·/)).toHaveLength(2))
    }
    post.mockImplementation(async (_, { body }: { body: ReciboSolicitud }) => ({ data: {
      ...resultado.value, periodo: body.periodo, cobrado: { ...resultado.value.cobrado, periodo: body.periodo },
    } }))
    await abrir()
    for (const i of [1, 2]) {
      await user.click(boton('Revisar recibo ' + i))
      await user.click(boton('Confirmar para el lote'))
      expect(store.get<LiquidationDraft>(clave).cobrado).toHaveLength(0)
    }
    await user.click(boton('Aplicar lote'))
    vista.unmount()
    const json = JSON.stringify(separar(store.snapshot()).borrador)
    expect(json).not.toMatch(/PERSONA|27-00000000|BENEFICIO|BANCO|lineas|descripcion|\.pdf|OBRA SOCIAL/i)
    const reabierto = new CaseStore()
    reabierto.restore(unir(JSON.parse(json), {}))
    mostrar(reabierto)
    const cobros = reabierto.get<LiquidationDraft>(clave).cobrado
    expect(cobros).toMatchObject([
      { periodo: '2026-10', procedencia: { lote: 1, documento: 1, paginas: [1] } },
      { periodo: '2026-12', procedencia: { lote: 1, documento: 2, paginas: [1] } },
    ])
    expect(screen.getByText('Períodos sin cargar entre los cobros').parentElement).toHaveTextContent('11/2026')
    await abrir()
    for (const i of [1, 2]) {
      await user.click(boton('Revisar recibo ' + i))
      expect(screen.getByText(/ya está cargado con los mismos importes/)).toBeVisible()
      await user.click(boton('Omitir recibo'))
    }
    expect(boton('Aplicar lote')).toBeDisabled()
    expect(reabierto.get<LiquidationDraft>(clave).cobrado).toEqual(cobros)
  })
})

describe('El recibo en la liquidación', () => {
  it('conserva la fuente al reabrir, distingue cambios y no envía el origen al cálculo', async () => {
    const guardar = (store: CaseStore) => {
      const snapshot = store.snapshot()
      const { borrador } = separar(snapshot)
      expect(borradorParaAutoguardar(snapshot, new Set())).toEqual(borrador)
      const json = JSON.stringify(borrador)
      expect(json).not.toMatch(/PERSONA|27-00000000|BENEFICIO|BANCO|recibo-de-persona|lineas|descripcion|\.pdf|OBRA SOCIAL/i)
      const abierto = new CaseStore()
      abierto.restore(unir(JSON.parse(json), {}))
      return abierto
    }
    const clave = 'liquidacion.borrador'
    const mostrar = (store: CaseStore) => render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter initialEntries={['/liquidacion']}>
          <CaseStoreContext.Provider value={store}><LiquidacionPage /></CaseStoreContext.Provider>
        </MemoryRouter>
      </QueryClientProvider>,
    )
    const store = new CaseStore()
    store.load({ 'liquidacion.paso': 1, [clave]: {
      ...liquidacionVacia, periodo_alta: '2026-10', fecha_reclamo: '2026-12-01', fecha_liquidacion: '2026-12-10',
      haber_inicial_judicial: '700000', cobrado: [
        { id: 1, periodo: '2026-10', monto: '100' },
        { id: 2, periodo: '2026-12', monto: '200', procedencia: { version: 1, fuente: 'movilidad' } },
      ],
    } })
    const user = userEvent.setup()
    const vista = mostrar(store)
    expect(screen.getByText('Origen sin registrar')).toBeVisible()
    expect(screen.getByText('Estimación por movilidad')).toBeVisible()
    expect(screen.getByText('Períodos sin cargar entre los cobros').parentElement).toHaveTextContent('11/2026')
    const dialogo = await leerRecibo(user)
    await clasificar(user, dialogo)
    await user.click(await within(dialogo).findByRole('button', { name: 'Sumar a los haberes percibidos' }))
    expect(screen.queryByText('Períodos sin cargar entre los cobros')).toBeNull()
    vista.unmount()
    const reabierto = guardar(store)
    const segunda = mostrar(reabierto)
    const fila = screen.getByRole('group', { name: 'Haber percibido 2' })
    expect(fila).toHaveTextContent('Recibo confirmado · pág. 1 · Fuera del cobro · Descuento')
    const calculo = parseLiquidation(reabierto.get<LiquidationDraft>(clave))
    expect(calculo.data?.cobrado[1]).toEqual({ periodo: '2026-11', monto: '608182.22' })
    expect(JSON.stringify(calculo.data)).not.toContain('procedencia')
    const importe = within(fila).getByLabelText('Importe percibido 2')
    await user.clear(importe)
    await user.type(importe, '123')
    expect(fila).toHaveTextContent('Edición manual · Origen anterior · Recibo confirmado')
    segunda.unmount()
    mostrar(guardar(reabierto))
    expect(screen.getByDisplayValue('123')).toBeVisible()
    expect(screen.getByText(/Edición manual · Origen anterior/)).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Quitar haber percibido 2' }))
    expect(screen.getByRole('group', { name: 'Haber percibido 2' })).toHaveTextContent('Estimación por movilidad')
    expect(screen.getByText('Períodos sin cargar entre los cobros').parentElement).toHaveTextContent('11/2026')
  })

  it('agrupa huecos al cambiar de año sin inventar extremos ni contar duplicados', () => {
    const filas = ['2026-04', '', '2025-11', '2025-13', '2026-02', '2026-04'].map((periodo) => ({ periodo }))
    expect(huecosDeCobros(filas)).toEqual(['12/2025 a 01/2026', '03/2026'])
    expect(huecosDeCobros([{ periodo: '2026-03' }])).toEqual([])
    expect(textoProcedencia(JSON.parse('{"version":2,"fuente":"recibo"}'))).toBe('Origen sin registrar')
  })

  it('«Tengo un recibo» abre el paso de los haberes y el mes entra al libro', async () => {
    const conBono = { ...resultado.value, cobrado: { periodo: '2026-11', monto: '608182.22', subsidios: '70000.00' } }
    post.mockImplementation(async () => ({ data: conBono }))
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter initialEntries={[{ pathname: '/liquidacion', state: { recibo: true } }]}>
          <CaseStoreContext.Provider value={new CaseStore()}><LiquidacionPage /></CaseStoreContext.Provider>
        </MemoryRouter>
      </QueryClientProvider>,
    )
    const user = userEvent.setup()
    expect(screen.getByLabelText('Elegir el recibo')).toHaveFocus()
    const dialogo = await leerRecibo(user)
    expect(within(dialogo).getByText(PERIODO)).toBeVisible()
    await clasificar(user, dialogo)
    await within(dialogo).findByText(/más \$ 70\.000,00 de bono/)
    await user.click(within(dialogo).getByRole('button', { name: 'Sumar a los haberes percibidos' }))

    expect(screen.getByRole('checkbox', { name: /Subsidios o bonos/ })).toBeChecked()
    expect(screen.getByDisplayValue('608182.22')).toBeInTheDocument()
    expect(screen.getByDisplayValue('70000.00')).toBeInTheDocument()
    expect(screen.getByText(/Recibo confirmado · pág. 1 · Fuera del cobro · Descuento/)).toBeVisible()
    await waitFor(() => expect(screen.getByText('Se sumó 11/2026: $ 608.182,22.')).toBeVisible())
  })
})
