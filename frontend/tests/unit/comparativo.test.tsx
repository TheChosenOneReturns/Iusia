import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import solicitud from '../../../contracts/ejemplos/comparativo.solicitud.json'
import resultadoDorado from '../../../contracts/ejemplos/comparativo.resultado.json'
import { apiClient } from '../../src/api/client'
import { ComparativoPage } from '../../src/features/comparativo/ComparativoPage'
import { CaseThread } from '../../src/components/layout/CaseThread'
import { LiquidacionPage } from '../../src/features/liquidacion/LiquidacionPage'
import { liquidacionVacia } from '../../src/features/liquidacion/liquidationDraft'
import { resultadosDesactualizadosPorBase } from '../../src/lib/caso/estadoBase'
import { caseThreadRoutes } from '../../src/lib/caso/caseThreadRoutes'
import {
  armarSolicitud, borradorConLiquidacion, borradorVacio, paseALiquidacion, validarBorrador,
  type ComparativoResultado, type HaberInicialSolicitud,
} from '../../src/features/comparativo/comparativoDraft'
import { CaseStore, CaseStoreContext } from '../../src/lib/caso/caseStore'

vi.mock('../../src/api/client', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../src/api/client')>(),
  apiEnv: { mode: 'backend' },
  apiClient: { GET: vi.fn(async () => ({ data: undefined })), POST: vi.fn() },
}))

const caso = solicitud.value.haber_inicial as unknown as HaberInicialSolicitud
const resultado = resultadoDorado.value as unknown as ComparativoResultado

function conProveedores(store: CaseStore) {
  return (
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <CaseStoreContext value={store}><MemoryRouter><ComparativoPage /></MemoryRouter></CaseStoreContext>
    </QueryClientProvider>
  )
}

describe('Solicitud del comparativo (T-72)', () => {
  it('sin fechas ni cobrado manda solo el caso: la API propone los escenarios', () => {
    expect(armarSolicitud(caso, borradorVacio)).toEqual({ haber_inicial: caso })
  })

  it('con fechas y los haberes de Liquidación los manda tal como los pide el contrato', () => {
    const cobrado = [{ periodo: '2026-10', monto: '700000.00' }, { periodo: '2026-11', monto: '706811.90' }]
    expect(armarSolicitud(caso, { fecha_reclamo: '2026-03-31', fecha_liquidacion: '2026-11-30', cobrado: 'liquidacion' }, cobrado))
      .toEqual({ haber_inicial: caso, fecha_reclamo: '2026-03-31', fecha_liquidacion: '2026-11-30', cobrado })
    expect(validarBorrador({ fecha_reclamo: '2026-12-01', fecha_liquidacion: '2026-11-30', cobrado: 'estimado' }))
      .toEqual({ fecha_reclamo: 'El reclamo no puede ser posterior a la liquidación.' })
  })

  it('el pase a Liquidación lleva el haber, los tramos, el tope y las fechas del escenario', () => {
    const escenario = resultado.escenarios.find(({ nombre }) => nombre === 'ISBIC y Ley 27.426 en 2020')!
    expect(paseALiquidacion(resultado, escenario)).toEqual({
      haber_inicial_judicial: '7854.64',
      periodo_alta: '2015-09',
      tramos_sentencia: [{ desde: '2020-01', hasta: '2020-12', formula: 'ley_27426' }],
      tope_declarado_inconstitucional: false,
      fecha_reclamo: '2026-03-31',
      fecha_liquidacion: '2026-11-30',
    })
  })
})

describe('Pantalla del comparativo (T-72)', () => {
  it('sin caso cargado manda a la carga', () => {
    render(conProveedores(new CaseStore()))
    expect(screen.getByText('Primero cargá el caso.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ir a la carga del caso' })).toHaveAttribute('href', '/caso')
  })

  it('rechaza una solicitud incompleta y conserva el resultado aunque la carga apunte a revisión', () => {
    const store = new CaseStore()
    const calculo = { result: { haber_inicial: '7106.29' }, request: { periodo_alta: '2015-09' } }
    store.load({ 'haber.calculo': calculo, 'carga.solicitud': {}, 'carga.paso': 3 })
    render(conProveedores(store))
    expect(screen.getByRole('link', { name: 'Revisar los datos guardados' })).toHaveAttribute('href', '/caso')
    expect(screen.queryByRole('button', { name: 'Comparar escenarios' })).not.toBeInTheDocument()
    expect(store.get('haber.calculo')).toEqual(calculo)
  })

  it('identifica el promedio ausente en una simulación antigua sin descartar el borrador', () => {
    const store = new CaseStore()
    store.load({
      'haber.calculo': { result: { haber_inicial: '7106.29' } },
      'carga.datos': caso, 'carga.servicios': caso.servicios,
      'carga.modo': 'simulacion', 'carga.promedio': '', 'carga.paso': 3,
    })
    render(conProveedores(store))
    expect(screen.getByText(/Falta el promedio actualizado/)).toBeVisible()
    expect(store.get('carga.servicios')).toEqual(caso.servicios)
  })

  it('señala la fecha de cese ausente en los datos guardados', () => {
    const store = new CaseStore()
    store.load({ 'carga.solicitud': { ...caso, fecha_cese: '' } })
    render(conProveedores(store))
    expect(screen.getByText(/Falta la fecha de cese/)).toBeVisible()
  })

  it('compara el caso calculado y muestra cada escenario con los importes de la API', async () => {
    const user = userEvent.setup()
    vi.mocked(apiClient.POST).mockResolvedValueOnce({ data: resultado, response: new Response() } as never)
    const store = new CaseStore()
    store.load({ 'haber.calculo': { result: { haber_inicial: '7106.29' }, request: caso } })
    render(conProveedores(store))

    expect(screen.getByText(/120 remuneraciones/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Comparar escenarios' }))
    expect(apiClient.POST).toHaveBeenCalledWith('/v1/comparativo', { body: { haber_inicial: caso } })

    const veredicto = await screen.findByRole('region', { name: 'El escenario que más paga' })
    expect(veredicto).toHaveTextContent('ISBIC y Ley 27.426 en 2020')
    expect(veredicto).toHaveTextContent('+$ 145.589,27 por mes en 11/2026')
    expect(veredicto).toHaveTextContent('+20,60 %')

    const tabla = screen.getByRole('table')
    expect(within(tabla).getAllByRole('row')).toHaveLength(1 + resultado.escenarios.length)
    const legal = within(tabla).getByRole('row', { name: /Cálculo legal/ })
    expect(legal).toHaveTextContent('$ 7.106,29')
    expect(legal).toHaveTextContent('$ 0,00')
    const mayor = within(tabla).getByRole('row', { name: /ISBIC y Ley 27.426 en 2020/ })
    expect(mayor).toHaveTextContent('Mayor retroactivo')
    expect(mayor).toHaveTextContent('$ 4.713.524,48')

    expect(screen.getByText(/No se comparan/).closest('div')).toHaveTextContent('posterior al tramo de Badaro')
    expect(screen.getAllByRole('link', { name: /Liquidar este escenario/ })).toHaveLength(resultado.escenarios.length)
    expect(store.get('comparativo.resultado')).toEqual(resultado)
  })

  it('un escenario sin datos muestra el motivo en su fila', async () => {
    const user = userEvent.setup()
    const sinLegal: ComparativoResultado = {
      ...resultado,
      escenarios: [
        { ...resultado.escenarios[0], disponible: false, motivo: 'Faltan los coeficientes de 1995.', haber_inicial: undefined },
        ...resultado.escenarios.slice(1),
      ],
    }
    vi.mocked(apiClient.POST).mockResolvedValueOnce({ data: sinLegal, response: new Response() } as never)
    const store = new CaseStore()
    store.load({ 'carga.solicitud': caso })
    render(conProveedores(store))
    await user.click(screen.getByRole('button', { name: 'Comparar escenarios' }))

    const fila = await screen.findByRole('row', { name: /Cálculo legal/ })
    expect(fila).toHaveTextContent('No se pudo calcular. Faltan los coeficientes de 1995.')
  })
})

describe('Lo que el caso ya tiene en Liquidación (E1-09)', () => {
  const liquidacion = {
    ...liquidacionVacia, periodo_alta: '2015-09', fecha_reclamo: '2026-03-31', fecha_liquidacion: '2026-11-30',
    cobrado: [{ id: 1, periodo: '2026-10', monto: '700000.00' }, { id: 2, periodo: '2026-11', monto: '706811.90' }],
  }
  const cobrado = liquidacion.cobrado.map(({ periodo, monto }) => ({ periodo, monto }))
  const abrir = (campos: Record<string, unknown> = {}) => {
    const store = new CaseStore()
    store.load({ 'haber.calculo': { result: { haber_inicial: '7106.29' }, request: caso }, 'liquidacion.borrador': liquidacion, ...campos })
    render(conProveedores(store))
    return store
  }

  it('si desaparecen los haberes elegidos no envía una estimación en su lugar', async () => {
    const store = new CaseStore()
    store.load({
      'carga.solicitud': caso, 'comparativo.borrador': { ...borradorVacio, cobrado: 'liquidacion', propio: true },
    })
    render(conProveedores(store))
    vi.mocked(apiClient.POST).mockClear()
    await userEvent.click(screen.getByRole('button', { name: 'Comparar escenarios' }))
    expect(apiClient.POST).not.toHaveBeenCalled()
    expect(screen.getAllByText(/No hay haberes cargados/).length).toBeGreaterThan(0)
  })

  it('marca la comparación vieja al cambiar la fuente o la fecha y permite recuperar la original', async () => {
    const user = userEvent.setup()
    const store = new CaseStore()
    store.load({
      'carga.solicitud': caso, 'liquidacion.borrador': liquidacion,
      'comparativo.borrador': { ...borradorVacio, propio: true },
      'comparativo.solicitud': { haber_inicial: caso }, 'comparativo.resultado': resultado,
    })
    render(conProveedores(store))
    const pase = () => screen.queryAllByRole('link', { name: /Liquidar este escenario/ })
    expect(pase().length).toBeGreaterThan(0)
    await user.click(screen.getByRole('radio', { name: /Usar los haberes cargados/ }))
    expect(screen.getByText(/Cambió el origen de lo cobrado/)).toBeVisible()
    expect(pase()).toHaveLength(0)
    await user.click(screen.getByRole('radio', { name: /Estimarlo con el cálculo legal/ }))
    expect(pase().length).toBeGreaterThan(0)
    fireEvent.change(screen.getByLabelText(/^Fecha de liquidación/), { target: { value: '2026-11-30' } })
    expect(screen.getByText(/Cambiaron las fechas de la comparación/)).toBeVisible()
    expect(pase()).toHaveLength(0)
    expect(store.get('comparativo.resultado')).toEqual(resultado)
  })

  it('propone las fechas y lo cobrado, y compara contra eso', async () => {
    const user = userEvent.setup()
    vi.mocked(apiClient.POST).mockResolvedValueOnce({ data: { ...resultado, cobrado: 'informado' }, response: new Response() } as never)
    const store = abrir()
    expect(screen.getByLabelText(/^Fecha del reclamo administrativo/)).toHaveValue('2026-03-31')
    expect(screen.getByLabelText(/^Fecha de liquidación/)).toHaveValue('2026-11-30')
    expect(screen.getAllByText(/^La misma que en Liquidación/)).toHaveLength(2)
    expect(screen.getByRole('radio', { name: /Usar los haberes cargados en Liquidación/ })).toBeChecked()
    await user.click(screen.getByRole('button', { name: 'Comparar escenarios' }))
    expect(apiClient.POST).toHaveBeenLastCalledWith('/v1/comparativo', {
      body: { haber_inicial: caso, fecha_reclamo: '2026-03-31', fecha_liquidacion: '2026-11-30', cobrado },
    })
    // Lo comparado queda en el caso: si Liquidación cambia después, se sabe que la comparación es anterior.
    expect(store.get('comparativo.borrador')).toMatchObject({ fecha_reclamo: '2026-03-31', cobrado: 'liquidacion' })
  })

  it('no vuelve a completar lo que la persona vació', async () => {
    const user = userEvent.setup()
    abrir()
    await user.clear(screen.getByLabelText(/^Fecha del reclamo administrativo/))
    await user.clear(screen.getByLabelText(/^Fecha de liquidación/))
    await user.click(screen.getByRole('radio', { name: /Estimarlo con el cálculo legal/ }))
    expect(screen.getByLabelText(/^Fecha del reclamo administrativo/)).toHaveValue('')
    expect(screen.getByLabelText(/^Fecha de liquidación/)).toHaveValue('')
    expect(screen.getByRole('radio', { name: /Estimarlo con el cálculo legal/ })).toBeChecked()
  })

  it('respeta lo elegido antes y no usa haberes incompletos', () => {
    const previo = { fecha_reclamo: '2025-01-10', fecha_liquidacion: '', cobrado: 'estimado' as const }
    expect(borradorConLiquidacion(previo, liquidacion, { validos: cobrado, invalidos: 0 })).toBe(previo)
    expect(borradorConLiquidacion(borradorVacio, liquidacion, { validos: cobrado, invalidos: 1 }).cobrado).toBe('estimado')
    expect(borradorConLiquidacion(borradorVacio, undefined, { validos: [], invalidos: 0 })).toEqual(borradorVacio)
  })

  it('avisa si compara con lo cobrado estimado y los recibos están en Liquidación', () => {
    abrir({ 'comparativo.resultado': resultado })
    expect(resultado.cobrado).toBe('estimado')
    expect(screen.getByText(/Esta comparación estima lo que pagó ANSES/)).toHaveTextContent('En Liquidación hay 2 meses con lo que cobró')
  })

  it('tiene la barra del caso, con la etapa de comparación', () => {
    expect(caseThreadRoutes.has('/comparativo')).toBe(true)
    render(<CaseStoreContext value={new CaseStore()}><MemoryRouter><CaseThread pathname="/comparativo" /></MemoryRouter></CaseStoreContext>)
    expect(screen.getByRole('button', { name: 'Comparación · 3 de 6' })).toBeInTheDocument()
  })
})

describe('Liquidación con el escenario del comparativo (T-72)', () => {
  it('al volver a comparar con otra fecha advierte sobre la liquidación anterior hasta recalcularla', () => {
    const store = new CaseStore()
    const escenario = resultado.escenarios[0]
    const pase = paseALiquidacion(resultado, escenario)!
    store.load({
      'comparativo.resultado': { ...resultado, fecha_reclamo: '2025-11-01' },
      'liquidacion.solicitud': pase,
      'liquidacion.resultado': { version_datos: resultado.version_datos },
      'liquidacion.borrador': {
        ...liquidacionVacia, ...pase,
        origen: { fuente: 'comparativo', escenario: escenario.nombre, conFechas: true },
      },
    })
    store.markStage('liquidacion', { at: '2026-12-19T05:00:00Z', path: '/liquidacion' })
    store.markStage('comparacion', { at: '2026-12-19T06:00:00Z', path: '/comparativo' })
    expect(resultadosDesactualizadosPorBase(store)).toMatchObject([{ etapa: 'liquidacion' }])
    store.markStage('liquidacion', { at: '2026-12-19T07:00:00Z', path: '/liquidacion' })
    expect(resultadosDesactualizadosPorBase(store)).toEqual([])
  })

  it.each(['lateral', 'historial'])('no propone ni aplica un comparativo vencido desde el acceso %s', (acceso) => {
    const store = new CaseStore()
    store.load({
      'comparativo.solicitud': { haber_inicial: caso },
      'comparativo.resultado': resultado,
      'comparativo.borrador': { ...borradorVacio, fecha_reclamo: '2025-10-10' },
    })
    const state = acceso === 'historial' ? paseALiquidacion(resultado, resultado.escenarios[0]) : undefined
    render(
      <QueryClientProvider client={new QueryClient()}>
        <CaseStoreContext value={store}>
          <MemoryRouter initialEntries={[{ pathname: '/liquidacion', state }]}>
            <LiquidacionPage />
          </MemoryRouter>
        </CaseStoreContext>
      </QueryClientProvider>,
    )
    expect(screen.getByText(/Cambiaron las fechas de la comparación/)).toBeVisible()
    expect(screen.getByLabelText(/^Haber inicial judicial/)).toHaveValue('')
    expect(screen.queryByRole('region', { name: 'Propuesta de base y período' })).not.toBeInTheDocument()
  })

  it('recibe el haber, el alta, el tope y las fechas, y lo dice', () => {
    const escenario = resultado.escenarios.find(({ nombre }) => nombre === 'ISBIC y Ley 27.426 en 2020')!
    const pase = { ...paseALiquidacion(resultado, escenario)!, tope_declarado_inconstitucional: true }
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter initialEntries={[{ pathname: '/liquidacion', state: pase }]}>
          <LiquidacionPage />
        </MemoryRouter>
      </QueryClientProvider>,
    )
    expect(screen.getByLabelText(/^Haber inicial judicial/)).toHaveValue('7854.64')
    expect(screen.getByLabelText(/^Período de alta/)).toHaveValue('2015-09')
    expect(screen.getByLabelText(/^Fecha del reclamo administrativo/)).toHaveValue('2026-03-31')
    expect(screen.getByLabelText(/^Fecha de liquidación/)).toHaveValue('2026-11-30')
    expect(screen.getByRole('checkbox', { name: /declaró inconstitucional el tope/ })).toBeChecked()
    const aviso = screen.getByText(/Usamos el escenario del comparativo/)
    expect(aviso).toHaveTextContent('el tramo de la sentencia, sin el tope del haber máximo.')
    expect(aviso).toHaveTextContent('Las fechas también vienen del comparativo.')
  })
})
