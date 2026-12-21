import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { StrictMode } from 'react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import solicitud from '../../../contracts/ejemplos/comparativo.solicitud.json'
import respuesta from '../../../contracts/ejemplos/comparativo.resultado.json'
import { apiClient } from '../../src/api/client'
import { ComparativoPage } from '../../src/features/comparativo/ComparativoPage'
import { LiquidacionPage } from '../../src/features/liquidacion/LiquidacionPage'
import { liquidacionVacia, type LiquidationDraft } from '../../src/features/liquidacion/liquidationDraft'
import { MovilidadPage } from '../../src/features/movilidad/MovilidadPage'
import { revisarCobros } from '../../src/features/traspasos/datos'
import { historial, periodosDe } from '../../src/features/traspasos/registro'
import { CaseStore, CaseStoreContext } from '../../src/lib/caso/caseStore'
import { separar, unir } from '../../src/lib/casos/resultados'

vi.mock('../../src/api/client', async (original) => ({
  ...await original<typeof import('../../src/api/client')>(),
  apiEnv: { mode: 'backend' },
  apiClient: { GET: vi.fn(), POST: vi.fn() },
}))

const clave = 'traspasos.historial'
const leer = (store: CaseStore) => historial(store.get(clave))
const cobros: LiquidationDraft = {
  ...liquidacionVacia, cobrado: [
    { id: 1, periodo: '2026-01', monto: '100', suplemento: '20', subsidios: '30',
      procedencia: { version: 1, fuente: 'recibo', paginas: [2], documento: 1, lote: 7 } },
    { id: 2, periodo: '2026-03', monto: '110', procedencia: { version: 1, fuente: 'movilidad' } },
    { id: 3, periodo: '2026-04', monto: '120', procedencia: { version: 1, fuente: 'recibo', editado: true } },
  ],
}
function mostrar(store: CaseStore, ruta: string, state?: object) {
  return render(
    <StrictMode>
      <QueryClientProvider client={new QueryClient()}>
        <CaseStoreContext value={store}>
          <MemoryRouter initialEntries={[{ pathname: ruta, state }]}>
            {ruta === '/movilidad' ? <MovilidadPage /> : ruta === '/liquidacion' ? <LiquidacionPage /> : <ComparativoPage />}
          </MemoryRouter>
        </CaseStoreContext>
      </QueryClientProvider>
    </StrictMode>,
  )
}
const abrir = () => userEvent.click(screen.getByText('Datos del cálculo'))

describe('E2-08 · Traspasos', () => {
  it('registra una sola vez el acceso guiado y conserva su versión al editar, guardar y reabrir', async () => {
    const store = new CaseStore()
    const pase = { haber: '123.45', periodo_base: '2026-01', origen: 'haber inicial', versionDatos: '2026-04' }
    const vista = mostrar(store, '/movilidad', pase)
    expect(leer(store)).toHaveLength(1)
    const monto = screen.getByLabelText(/^Haber de partida/)
    await userEvent.clear(monto)
    await userEvent.type(monto, '180')
    vista.unmount()
    const copia = new CaseStore()
    copia.restore(unir(JSON.parse(JSON.stringify(separar(store.snapshot()).borrador)), {}))
    mostrar(copia, '/movilidad')
    await abrir()
    const lista = await screen.findByRole('list', { name: 'Traspasos del caso' })
    expect(lista).toHaveTextContent('Datos 2026-04')
    expect(lista).toHaveTextContent('123,45')
    expect(lista.querySelector('time')?.dateTime).toMatch(/^\d{4}-\d\d-\d\dT/)
    expect(screen.getByText(/Antes de la edición/)).toBeVisible()
    expect(leer(copia)).toEqual(leer(store))
  })

  it('descartar conserva la carga y no registra un pase. Aceptar después deja constancia', async () => {
    const store = new CaseStore()
    store.load({ 'liquidacion.borrador': cobros })
    mostrar(store, '/liquidacion', { haber_inicial_judicial: '125.00', periodo_alta: '2026-01', versionDatos: '2026-03' })
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar y conservar lo escrito' }))
    expect(leer(store)).toEqual([])
    await userEvent.click(screen.getByRole('button', { name: 'Ver base disponible del caso' }))
    await userEvent.click(screen.getByRole('button', { name: 'Reemplazar base y período' }))
    expect(leer(store)).toMatchObject([{ destino: 'liquidacion', versionDatos: '2026-03' }])
    expect(store.get<LiquidationDraft>('liquidacion.borrador').cobrado).toEqual(cobros.cobrado)
  })

  it('separa recibo, estimación y edición manual. Solo transfiere el haber ordinario', async () => {
    const store = new CaseStore()
    store.load({ 'liquidacion.borrador': cobros, 'carga.solicitud': solicitud.value.haber_inicial })
    mostrar(store, '/comparativo')
    await abrir()
    const lista = await screen.findByRole('list', { name: 'Origen de cada cobro' })
    const filas = within(lista).getAllByRole('listitem')
    expect(filas[0]).toHaveTextContent('Confirmado · Recibo confirmado · Lote 7, archivo 1')
    expect(filas[1]).toHaveTextContent('Estimado · Estimación por movilidad')
    expect(filas[2]).toHaveTextContent('Informado · Edición manual')
    expect(screen.getByText(/Meses sin cobro entre/)).toHaveTextContent('02/2026')
    const post = vi.mocked(apiClient.POST)
    post.mockResolvedValueOnce({ data: respuesta.value, response: new Response() } as never)
    await userEvent.click(screen.getByRole('button', { name: 'Comparar escenarios' }))
    await waitFor(() => expect(leer(store)).toHaveLength(1))
    expect(post).toHaveBeenCalledWith('/v1/comparativo', { body: {
      haber_inicial: solicitud.value.haber_inicial,
      cobrado: cobros.cobrado.map(({ periodo, monto }) => ({ periodo, monto: monto + '.00' })),
    } })
    expect(leer(store)[0]).toMatchObject({ destino: 'comparativo', versionDatos: respuesta.value.version_datos })
    expect(leer(store)[0].detalle).toContain('01/2026 · 03/2026 a 04/2026')
    await userEvent.click(screen.getByRole('radio', { name: /Estimarlo con el cálculo legal/ }))
    expect(screen.queryByRole('list', { name: 'Origen de cada cobro' })).toBeNull()
    expect(screen.getByText(/quedan fuera por la opción/)).toBeVisible()
    expect(leer(store)).toHaveLength(1)
  })

  it('distingue campos que no viajan de una fila pendiente y admite casos viejos', () => {
    const actual = { ...liquidacionVacia, registrar: { suplemento: true }, cobrado: [
      { id: 1, periodo: '2026-12', monto: '2', suplemento: 'incorrecto' },
      { id: 2, periodo: '2027-01', monto: '' },
    ] }
    expect(revisarCobros(actual, true).totales).toMatchObject({ informados: 1, pendientes: 1 })
    expect(revisarCobros(actual, false).invalidos).toBe(2)
    expect(periodosDe(actual.cobrado)).toBe('2 cobros · 12/2026 a 01/2027')
    expect(historial([null, { fecha: 'incompleta' }])).toEqual([])
    expect(historial(undefined)).toEqual([])
  })

  it('no registra una comparación rechazada ni envía la serie si se pidió estimar', async () => {
    const store = new CaseStore()
    store.load({ 'liquidacion.borrador': cobros, 'carga.solicitud': solicitud.value.haber_inicial,
      'comparativo.borrador': { propio: true, cobrado: 'estimado', fecha_reclamo: '', fecha_liquidacion: '' } })
    mostrar(store, '/comparativo')
    const post = vi.mocked(apiClient.POST)
    post.mockResolvedValueOnce({ error: { mensaje: 'Rechazo de prueba' } } as never)
    const comparar = screen.getByRole('button', { name: 'Comparar escenarios' })
    await userEvent.click(comparar)
    await waitFor(() => expect(comparar).toBeEnabled())
    expect(post).toHaveBeenLastCalledWith('/v1/comparativo', { body: { haber_inicial: solicitud.value.haber_inicial } })
    expect(leer(store)).toEqual([])
    post.mockResolvedValueOnce({ data: respuesta.value, response: new Response() } as never)
    await userEvent.click(comparar)
    await waitFor(() => expect(leer(store)[0]?.detalle).toContain('Cobros estimados por el motor'))
    expect(leer(store)[0].origen).toBe('Carga del caso')
  })
})
