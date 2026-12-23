import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import unRecibo from '../../../contracts/ejemplos/haberes-cobrados.resultado.json'
import paraRevisar from '../../../contracts/ejemplos/haberes-cobrados-para-revisar.resultado.json'
import { apiClient } from '../../src/api/client'
import { completarCobrado, mesesSinHaber, recibosCargados, type HaberesCobradosResultado } from '../../src/features/liquidacion/completarCobrado'
import { CompletarHaberes } from '../../src/features/liquidacion/CompletarHaberes'
import { liquidacionVacia, type LiquidationDraft, type PaymentRow } from '../../src/features/liquidacion/liquidationDraft'
import { textoProcedencia } from '../../src/features/liquidacion/procedenciaCobros'
import { clasificarSerieCobros } from '../../src/features/liquidacion/serieCobros'
import { CaseStore, CaseStoreContext } from '../../src/lib/caso/caseStore'

/** T-242: completar los haberes percibidos desde lo cargado, contra los ejemplos dorados de T-240. Datos ficticios. */

vi.mock('../../src/api/client', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../src/api/client')>(),
  apiEnv: { mode: 'real' },
  apiClient: { POST: vi.fn() },
}))

const UN_RECIBO = unRecibo.value as HaberesCobradosResultado
const PARA_REVISAR = paraRevisar.value as HaberesCobradosResultado

const fila = (id: number, periodo: string, monto: string, cambios: Partial<PaymentRow> = {}): PaymentRow =>
  ({ id, periodo, monto, procedencia: { version: 1, fuente: 'recibo' }, ...cambios })
const borrador = (cobrado: PaymentRow[], cambios: Partial<LiquidationDraft> = {}): LiquidationDraft => ({
  ...liquidacionVacia, periodo_alta: '2025-11', fecha_liquidacion: '2026-12-31', cobrado, ...cambios,
})

describe('Qué se manda y qué se guarda', () => {
  it('solo lo que cargó la persona vale como recibo', () => {
    expect(recibosCargados([
      fila(0, '2026-11', '608182.22'),
      fila(1, '2026-10', '596666.56', { procedencia: { version: 1, fuente: 'movilidad' } }),
      fila(2, '2026-09', '580000.00', { procedencia: { version: 1, fuente: 'movilidad', editado: true } }),
      fila(3, '2026-08', '570000', { procedencia: undefined }),
      fila(4, '2026-07', ''), fila(5, '', '10.00'), fila(6, '2026-06', '0.00'),
    ])).toEqual([
      { periodo: '2026-11', haber: '608182.22' }, { periodo: '2026-09', haber: '580000.00' }, { periodo: '2026-08', haber: '570000.00' },
    ])
  })

  it('suma los meses tal como llegan, en orden, sin tocar lo cargado', () => {
    const { cobrado, agregadas } = completarCobrado(borrador([fila(7, '2026-11', '608182.22'), fila(8, '2026-03', '500000.00')]), UN_RECIBO, 'cargados')
    expect(cobrado.map(({ periodo }) => periodo)).toEqual(UN_RECIBO.meses.map(({ periodo }) => periodo))
    expect(cobrado.find(({ periodo }) => periodo === '2026-03')).toMatchObject({ id: 8, monto: '500000.00', procedencia: { fuente: 'recibo' } })
    expect(cobrado[0]).toEqual({
      id: 9, periodo: '2025-11', monto: '456090.87', procedencia: { version: 1, fuente: 'movilidad', versionDatos: '2026-12', recibo: '2026-11' },
    })
    expect(agregadas).toHaveLength(12)
    expect(new Set(cobrado.map(({ id }) => id)).size).toBe(14)
  })

  it('rehace las estimaciones anteriores y saca las que ya no se saben', () => {
    const estimada = (id: number, periodo: string) => fila(id, periodo, '700.00', { procedencia: { version: 1, fuente: 'movilidad' } })
    const { cobrado } = completarCobrado(borrador([
      fila(0, '2008-08', '690.00'), estimada(1, '2008-07'), estimada(2, '2008-10'), fila(3, '2009-06', '980.00'), fila(4, '', ''),
    ]), PARA_REVISAR, 'cargados')
    const por = Object.fromEntries(cobrado.map(({ periodo, monto }) => [periodo, monto]))
    expect(por['2008-07']).toBe('690.00')
    expect(por['2008-10']).toBeUndefined()
    expect(por['2009-09']).toBe('1051.93')
    expect(cobrado.some(({ periodo }) => !periodo)).toBe(false)
  })

  it('el suplemento entra solo si el caso lo registra', () => {
    const resultado = { ...UN_RECIBO, meses: UN_RECIBO.meses.map((mes) => ({ ...mes, suplemento_smvm: '1500.00' })) }
    expect(completarCobrado(borrador([]), resultado, 'alta').cobrado[0]).not.toHaveProperty('suplemento')
    expect(completarCobrado(borrador([], { registrar: { suplemento: true } }), resultado, 'alta').cobrado[0]).toMatchObject({ suplemento: '1500.00' })
  })

  it('cada mes dice que es una estimación y de dónde sale', () => {
    const { cobrado } = completarCobrado(borrador([fila(0, '2008-08', '690.00')]), PARA_REVISAR, 'cargados')
    expect(textoProcedencia(cobrado[0].procedencia)).toBe('Estimación por movilidad · desde 08/2008 · haber mínimo')
    expect(textoProcedencia(cobrado.at(-1)!.procedencia)).toBe('Estimación por movilidad · desde 06/2009')
    expect(textoProcedencia(completarCobrado(borrador([]), UN_RECIBO, 'alta').cobrado[0].procedencia)).toBe('Estimación por movilidad')
    const serie = clasificarSerieCobros(completarCobrado(borrador([fila(0, '2026-11', '608182.22')]), UN_RECIBO, 'cargados').cobrado)
    expect(serie).toMatchObject({ estado: 'mixta', confirmados: 1, estimados: 13, huecos: [] })
  })

  it('junta los meses que no se saben si son seguidos y por lo mismo', () => {
    const grupos = mesesSinHaber(PARA_REVISAR.meses)
    expect(grupos.map(({ desde, hasta, motivo }) => [desde, hasta, motivo])).toEqual([
      ['2007-12', '2008-02', 'haber_propio_desconocido'], ['2008-09', '2009-05', 'recibos_no_coinciden'],
    ])
    expect(grupos[0]).toMatchObject({ menor_posible: '596.20', mayor_posible: '597.08' })
    // En marzo 2009 hubo un ajuste: los importes cambian y no van.
    expect(grupos[1].menor_posible).toBeUndefined()
    // Dos motivos en meses seguidos van aparte.
    const seguidos = ['uno', 'uno', 'otro'].map((detalle, i) => ({ ...PARA_REVISAR.meses[0], periodo: `2008-0${i + 1}`, detalle }))
    expect(mesesSinHaber(seguidos).map(({ desde, hasta }) => [desde, hasta])).toEqual([['2008-01', '2008-02'], ['2008-03', '2008-03']])
  })
})

describe('La tarjeta', () => {
  beforeEach(() => { vi.mocked(apiClient.POST).mockReset() })
  const responder = (data: HaberesCobradosResultado) => vi.mocked(apiClient.POST).mockResolvedValueOnce({ data, response: new Response(null, { status: 200 }) } as never)

  function Pantalla({ inicial, conSuplemento }: { inicial: LiquidationDraft; conSuplemento?: boolean }) {
    const [draft, setDraft] = useState(inicial)
    return <>
      <CompletarHaberes periodoAlta={draft.periodo_alta} fechaLiquidacion={draft.fecha_liquidacion} cobrado={draft.cobrado} conSuplemento={conSuplemento}
        onCompletar={(resultado, fuente) => { const { cobrado, agregadas } = completarCobrado(draft, resultado, fuente); setDraft({ ...draft, cobrado }); return agregadas }} />
      <p data-testid="meses">{draft.cobrado.length}</p>
    </>
  }
  function abrir(inicial: LiquidationDraft, { sugerido, conSuplemento }: { sugerido?: string; conSuplemento?: boolean } = {}) {
    const store = new CaseStore()
    if (sugerido) store.load({ 'haber.calculo': { result: { haber_inicial: sugerido }, request: {} } })
    render(
      <QueryClientProvider client={new QueryClient()}>
        <CaseStoreContext value={store}><MemoryRouter><Pantalla inicial={inicial} conSuplemento={conSuplemento} /></MemoryRouter></CaseStoreContext>
      </QueryClientProvider>,
    )
    return userEvent.setup()
  }
  const completar = { name: 'Completar los haberes' }

  it('con un recibo cargado, completa desde ahí', async () => {
    responder(UN_RECIBO)
    const user = abrir(borrador([fila(0, '2026-11', '608182.22')]), { sugerido: '450000.00' })
    expect(screen.getByRole('radio', { name: /Desde lo que ya cargaste/ })).toBeChecked()
    expect(screen.getByText('1 mes cargado. Completa para atrás y para adelante.')).toBeInTheDocument()
    expect(screen.queryByLabelText('Haber que otorgó ANSES al alta')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', completar))
    expect(apiClient.POST).toHaveBeenCalledWith('/v1/haberes-cobrados', { body: {
      recibos: [{ periodo: '2026-11', haber: '608182.22' }], desde: '2025-11', hasta: '2026-12', minimo_garantizado: true,
    } })
    expect(await screen.findByText(/^Se agregaron 13 haberes, de 11\/2025 a 12\/2026\. Son una estimación/)).toBeInTheDocument()
    expect(screen.getByTestId('meses')).toHaveTextContent('14')
  })

  it('sin recibos, parte del haber del alta que calculó Iusia', async () => {
    responder(UN_RECIBO)
    const user = abrir(borrador([]), { sugerido: '456090.87', conSuplemento: true })
    expect(screen.getByLabelText('Haber que otorgó ANSES al alta')).toHaveValue('456090.87')
    expect(screen.getByText(/Es el haber inicial que calculó Iusia en este caso/)).toBeInTheDocument()
    expect(screen.getByText(/¿Tenés un recibo\?/)).toBeInTheDocument()
    await user.click(screen.getByRole('checkbox', { name: /Le garantizan el haber mínimo/ }))
    await user.click(screen.getByRole('button', completar))
    expect(apiClient.POST).toHaveBeenCalledWith('/v1/haberes-cobrados', { body: {
      recibos: [{ periodo: '2025-11', haber: '456090.87' }], desde: '2025-11', hasta: '2026-12', minimo_garantizado: false, treinta_anios_efectivos: true,
    } })
    await waitFor(() => expect(screen.getByTestId('meses')).toHaveTextContent('14'))
    // Lo estimado no pasa a valer como recibo.
    expect(screen.queryByRole('radio')).not.toBeInTheDocument()
  })

  it('con recibos también se puede partir del alta, y pide un importe válido', async () => {
    const user = abrir(borrador([fila(0, '2026-11', '608182.22')]))
    await user.click(screen.getByRole('radio', { name: /Desde el haber del alta/ }))
    await user.type(screen.getByLabelText('Haber que otorgó ANSES al alta'), 'mucho')
    await user.click(screen.getByRole('button', completar))
    expect(screen.getByLabelText('Haber que otorgó ANSES al alta')).toHaveAccessibleDescription(/Ingresá el haber que otorgó ANSES/)
    expect(apiClient.POST).not.toHaveBeenCalled()
  })

  it('si no coinciden, dice cuánto y qué meses quedan sin cargar', async () => {
    responder(PARA_REVISAR)
    const user = abrir(borrador([fila(0, '2008-08', '690.00'), fila(1, '2009-06', '980.00')], { periodo_alta: '2007-12', fecha_liquidacion: '2009-09-30' }))
    expect(screen.getByText(/2 meses cargados\. Completa para atrás y para adelante y controla que coincidan entre sí\./)).toBeInTheDocument()
    await user.click(screen.getByRole('button', completar))
    const estado = await screen.findByRole('status')
    await waitFor(() => expect(estado).toHaveTextContent('Hay recibos que no coinciden con la movilidad legal'))
    expect(within(estado).getByText(PARA_REVISAR.controles[0].detalle)).toBeInTheDocument()
    expect(within(estado).getByText('De 09/2008 a 05/2009, entre esos recibos.')).toBeInTheDocument()
    expect(within(estado).getByText(/^De 12\/2007 a 02\/2008: .* Está entre \$ 596,20 y \$ 597,08\.$/)).toBeInTheDocument()
    expect(screen.getByTestId('meses')).toHaveTextContent('10')
  })

  it('muestra el rechazo del motor y lo saca al corregir', async () => {
    const mensaje = 'El recibo de agosto 2026 ($ 300.000,00) está por debajo del haber mínimo de ese mes.'
    vi.mocked(apiClient.POST).mockResolvedValueOnce({ error: { codigo: 'SOLICITUD_INVALIDA', mensaje }, response: new Response(null, { status: 422 }) } as never)
    const user = abrir(borrador([fila(0, '2026-08', '300000.00')]))
    await user.click(screen.getByRole('button', completar))
    expect(await screen.findByRole('alert')).toHaveTextContent(mensaje)
    await user.click(screen.getByRole('checkbox', { name: /Le garantizan el haber mínimo/ }))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('sin las fechas de la sentencia, dice qué falta', () => {
    abrir(borrador([], { periodo_alta: '', fecha_liquidacion: '' }))
    expect(screen.getByText('Completá el período de alta y la fecha de liquidación en el paso Sentencia.')).toBeInTheDocument()
    expect(screen.queryByRole('button', completar)).not.toBeInTheDocument()
  })
})
