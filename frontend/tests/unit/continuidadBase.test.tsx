import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import haberResult from '../../../contracts/ejemplos/haber-inicial.resultado.json'
import haberRequest from '../../../contracts/ejemplos/haber-inicial.solicitud.json'
import liquidacionResult from '../../../contracts/ejemplos/liquidacion.resultado.json'
import movilidadResult from '../../../contracts/ejemplos/movilidad.resultado.json'
import pensionResult from '../../../contracts/ejemplos/pension.resultado.json'
import retiroResult from '../../../contracts/ejemplos/retiro-invalidez.resultado.json'
import { CaseThread } from '../../src/components/layout/CaseThread'
import { EntregaPage } from '../../src/features/exportacion/EntregaPage'
import { HaberInicialPage } from '../../src/features/haber-inicial/HaberInicialPage'
import type { InitialCalculation } from '../../src/features/haber-inicial/initialCalculation'
import { LiquidacionPage } from '../../src/features/liquidacion/LiquidacionPage'
import { liquidacionVacia, type LiquidationDraft, type LiquidationResult } from '../../src/features/liquidacion/liquidationDraft'
import { MovilidadPage } from '../../src/features/movilidad/MovilidadPage'
import type { MovementResult } from '../../src/features/movilidad/movementDraft'
import {
  normalizarMonto,
  propuestaLiquidacionDesdeCaso,
  propuestaMovilidadDesdeCaso,
  resultadosDesactualizadosPorBase,
} from '../../src/lib/caso/baseDelCaso'
import { CaseStore, CaseStoreContext } from '../../src/lib/caso/caseStore'
import { SessionProvider } from '../../src/lib/casos/SessionProvider'
import { createMockRepositorio } from '../../src/lib/casos/mock'

function renderEnCaso(store: CaseStore, element: ReactNode, initialEntry: string | { pathname: string; state?: unknown } = '/') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <CaseStoreContext value={store}>
        <SessionProvider repositorio={createMockRepositorio({ latencia: [0, 0] })}>
          <MemoryRouter initialEntries={[initialEntry]}>{element}</MemoryRouter>
        </SessionProvider>
      </CaseStoreContext>
    </QueryClientProvider>,
  )
}

function movimientoFicticio(haber: string, periodoBase: string, periodoFinal: string): MovementResult {
  const base = movilidadResult.value as unknown as MovementResult
  return {
    ...base,
    haber_base: haber,
    periodo_base: periodoBase,
    periodo_final: periodoFinal,
    meses: [{ ...base.meses[0], periodo: periodoBase, haber }],
  }
}

function storeConMovilidad450() {
  const store = new CaseStore()
  const legal = movimientoFicticio('450000.00', '2025-01', '2025-12')
  store.load({
    'movilidad.borrador': {
      haber: '450000.00',
      periodo_base: '2025-01',
      periodo_hasta: '2025-12',
      tramos_sentencia: [{ id: 0, desde: '2025-01', hasta: '2025-12', formula: 'dnu_274_2024' }],
      treinta_anios_efectivos: false,
      zona_austral: '',
      minimo_garantizado: false,
    },
    'movilidad.solicitud': {
      haber: '450000.00',
      periodo_base: '2025-01',
      periodo_hasta: '2025-12',
      tramos_sentencia: [{ desde: '2025-01', hasta: '2025-12', formula: 'dnu_274_2024' }],
      treinta_anios_efectivos: false,
    },
    'movilidad.resultado': { legal },
  })
  store.markStage('movilidad', { at: '2026-12-19T05:00:00Z', path: '/movilidad', versionDatos: legal.version_datos })
  return store
}

function borradorLiquidacionPrevio(): LiquidationDraft {
  return {
    ...liquidacionVacia,
    haber_inicial_judicial: '300000.00',
    periodo_alta: '2024-06',
    fecha_reclamo: '2025-06-01',
    fecha_liquidacion: '2025-12-31',
    cobrado: [{ id: 1, periodo: '2024-06', monto: '250000.00' }],
  }
}

describe('E1-05 · Continuidad de base y período ($450.000,00 de 2025-01 a 2025-12)', () => {
  it('normaliza importes con coma, punto o sin decimales para comparar sin falsos positivos', () => {
    expect(normalizarMonto('450000')).toBe('450000.00')
    expect(normalizarMonto('450000,00')).toBe('450000.00')
    expect(normalizarMonto('450000.00')).toBe('450000.00')
  })

  it('acceso guiado a Liquidación vacía: aplica $450.000,00 y 2025-01, informa origen y lo persiste al volver sin state', () => {
    const store = storeConMovilidad450()
    const first = renderEnCaso(store, <LiquidacionPage />, {
      pathname: '/liquidacion',
      state: {
        haber_inicial_judicial: '450000.00',
        periodo_alta: '2025-01',
        periodo_hasta: '2025-12',
        tramos_sentencia: [{ desde: '2025-01', hasta: '2025-12', formula: 'dnu_274_2024' }],
      },
    })

    expect(screen.getByLabelText(/^Haber inicial judicial/)).toHaveValue('450000.00')
    expect(screen.getByLabelText(/^Período de alta/)).toHaveValue('2025-01')
    expect(screen.getByText(/Usamos la movilidad calculada/)).toHaveTextContent('$ 450.000,00')
    expect(screen.getByRole('link', { name: 'Ver ese mes en Movilidad' })).toHaveAttribute('href', '/movilidad')
    expect(screen.queryByRole('region', { name: 'Propuesta de base y período' })).not.toBeInTheDocument()
    first.unmount()

    renderEnCaso(store, <LiquidacionPage />, '/liquidacion')
    expect(screen.getByLabelText(/^Haber inicial judicial/)).toHaveValue('450000.00')
    expect(screen.getByText(/Usamos la movilidad calculada/)).toHaveTextContent('01/2025')
  })

  it('acceso por barra lateral a Liquidación vacía: ofrece la misma base, deja cancelar sin escribir o aplicarla con origen', async () => {
    const user = userEvent.setup()
    const store = storeConMovilidad450()
    renderEnCaso(store, <LiquidacionPage />, '/liquidacion')

    const propuesta = screen.getByRole('region', { name: 'Propuesta de base y período' })
    expect(propuesta).toHaveTextContent('la movilidad calculada')
    expect(propuesta).toHaveTextContent('$ 450.000,00')
    expect(propuesta).toHaveTextContent('01/2025')
    expect(propuesta).toHaveTextContent('12/2025')

    await user.click(within(propuesta).getByRole('button', { name: 'Cancelar y comenzar aparte' }))
    expect(screen.getByLabelText(/^Haber inicial judicial/)).toHaveValue('')
    expect(screen.getByLabelText(/^Período de alta/)).toHaveValue('')
    expect(screen.getByRole('button', { name: 'Ver base disponible del caso' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Ver base disponible del caso' }))
    await user.click(screen.getByRole('button', { name: /Usar esta base y período/ }))
    expect(screen.getByLabelText(/^Haber inicial judicial/)).toHaveValue('450000.00')
    expect(screen.getByLabelText(/^Período de alta/)).toHaveValue('2025-01')
    expect(screen.getByText(/Usamos la movilidad calculada/)).toBeInTheDocument()
  })

  it('Liquidación con datos previos: ni el acceso lateral ni el guiado sobrescriben; cancelar conserva todo y reemplazar conserva lo cobrado', async () => {
    const user = userEvent.setup()
    const store = storeConMovilidad450()
    const liqRes = liquidacionResult.value as unknown as LiquidationResult
    store.load({
      'liquidacion.borrador': borradorLiquidacionPrevio(),
      'liquidacion.solicitud': {
        haber_inicial_judicial: '300000.00',
        periodo_alta: '2024-06',
        fecha_reclamo: '2025-06-01',
        fecha_liquidacion: '2025-12-31',
        cobrado: [{ periodo: '2024-06', monto: '250000.00' }],
        incluir_aguinaldo: true,
        tope_declarado_inconstitucional: false,
      },
      'liquidacion.resultado': liqRes,
    })

    const { unmount } = renderEnCaso(store, <LiquidacionPage />, {
      pathname: '/liquidacion',
      state: {
        haber_inicial_judicial: '450000.00',
        periodo_alta: '2025-01',
        periodo_hasta: '2025-12',
        tramos_sentencia: [{ desde: '2025-01', hasta: '2025-12', formula: 'dnu_274_2024' }],
      },
    })

    const propuesta = screen.getByRole('region', { name: 'Propuesta de base y período' })
    expect(propuesta).toHaveTextContent('Hay una base más reciente en la movilidad calculada')
    expect(propuesta).toHaveTextContent('$ 300.000,00')
    expect(propuesta).toHaveTextContent('Los haberes percibidos y los pagos cargados se conservan.')
    expect(screen.getByLabelText(/^Haber inicial judicial/)).toHaveValue('300000.00')
    expect(screen.getByLabelText(/^Período de alta/)).toHaveValue('2024-06')

    await user.click(within(propuesta).getByRole('button', { name: 'Cancelar y conservar lo escrito' }))
    expect(screen.getByLabelText(/^Haber inicial judicial/)).toHaveValue('300000.00')
    expect(screen.getByLabelText(/^Período de alta/)).toHaveValue('2024-06')
    expect(store.get('liquidacion.resultado')).toEqual(liqRes)
    expect((store.get<LiquidationDraft>('liquidacion.borrador')).cobrado).toHaveLength(1)
    unmount()

    renderEnCaso(store, <LiquidacionPage />, '/liquidacion')
    await user.click(screen.getByRole('button', { name: /Reemplazar base y período/ }))
    expect(screen.getByLabelText(/^Haber inicial judicial/)).toHaveValue('450000.00')
    expect(screen.getByLabelText(/^Período de alta/)).toHaveValue('2025-01')
    expect((store.get<LiquidationDraft>('liquidacion.borrador')).cobrado).toEqual([
      { id: 1, periodo: '2024-06', monto: '250000.00' },
    ])
    expect(store.get('liquidacion.resultado')).toBeUndefined()
  })

  it('Movilidad ofrece la base de Haber inicial, Retiro y omite Pensión especial', async () => {
    const user = userEvent.setup()
    const store = new CaseStore()
    const calculo = { result: haberResult.value, request: haberRequest.value, criterion: 'oficial' } as unknown as InitialCalculation
    store.set('haber.calculo', calculo)
    store.markStage('haber', { at: '2026-12-19T04:00:00Z', path: '/haber-inicial', versionDatos: haberResult.value.version_datos })
    store.set('movilidad.borrador', {
      haber: '200000.00',
      periodo_base: '2023-01',
      periodo_hasta: '2024-12',
      tramos_sentencia: [],
      treinta_anios_efectivos: false,
      zona_austral: '',
      minimo_garantizado: false,
    })

    renderEnCaso(store, <MovilidadPage />, '/movilidad')
    const propuesta = screen.getByRole('region', { name: 'Propuesta de base y período' })
    expect(propuesta).toHaveTextContent('haber inicial (Coeficientes oficiales)')
    expect(propuesta).toHaveTextContent('$ 1.253.182,22')
    await user.click(within(propuesta).getByRole('button', { name: 'Cancelar y conservar lo escrito' }))
    expect(screen.getByLabelText(/^Haber de partida/)).toHaveValue('200000.00')

    const storeRetiro = new CaseStore()
    storeRetiro.set('retiro.resultado', retiroResult.value)
    storeRetiro.markStage('haber', { at: '2026-12-19T04:00:00Z', path: '/retiro-invalidez', versionDatos: retiroResult.value.version_datos })
    expect(propuestaMovilidadDesdeCaso(storeRetiro)?.origen.fuente).toBe('retiro_invalidez')

    const storePensionEspecial = new CaseStore()
    storePensionEspecial.set('pension.resultado', { ...pensionResult.value, regimen_especial: { regimen: 'docente', porcentaje: '82' } })
    storePensionEspecial.markStage('haber', { at: '2026-12-19T04:00:00Z', path: '/pension', versionDatos: pensionResult.value.version_datos })
    expect(propuestaMovilidadDesdeCaso(storePensionEspecial)).toBeUndefined()
  })

  it('al cambiar la base en Movilidad advierte resultados desactualizados en Movilidad, Liquidación, CaseThread y EntregaPage', async () => {
    const user = userEvent.setup()
    const store = storeConMovilidad450()
    const liqRes = liquidacionResult.value as unknown as LiquidationResult
    store.load({
      'liquidacion.borrador': {
        ...liquidacionVacia,
        haber_inicial_judicial: '450000.00',
        periodo_alta: '2025-01',
        fecha_reclamo: '2025-06-01',
        fecha_liquidacion: '2025-12-31',
        tramos_sentencia: [{ id: 0, desde: '2025-01', hasta: '2025-12', formula: 'dnu_274_2024' }],
        cobrado: [{ id: 1, periodo: '2025-01', monto: '400000.00' }],
        origen: { fuente: 'movilidad', etiqueta: 'la movilidad calculada', ruta: '/movilidad', haber: '450000.00', periodo: '2025-01' },
      },
      'liquidacion.solicitud': {
        haber_inicial_judicial: '450000.00',
        periodo_alta: '2025-01',
        fecha_reclamo: '2025-06-01',
        fecha_liquidacion: '2025-12-31',
        cobrado: [{ periodo: '2025-01', monto: '400000.00' }],
        tramos_sentencia: [{ desde: '2025-01', hasta: '2025-12', formula: 'dnu_274_2024' }],
        incluir_aguinaldo: true,
        tope_declarado_inconstitucional: false,
      },
      'liquidacion.resultado': liqRes,
    })
    store.markStage('liquidacion', { at: '2026-12-19T05:10:00Z', path: '/liquidacion', versionDatos: liqRes.version_datos })

    expect(resultadosDesactualizadosPorBase(store)).toEqual([])

    const { unmount } = renderEnCaso(store, <MovilidadPage />, '/movilidad')
    const haberInput = screen.getByLabelText(/^Haber de partida/)
    await user.clear(haberInput)
    await user.type(haberInput, '520000.00')

    // Movilidad se rehace ahí mismo y lo dice el pie; el aviso queda para la liquidación, que se hizo en otra pantalla.
    const aviso = await screen.findByText(/Un resultado quedó desactualizado por cambio de base/)
    expect(aviso.closest('[role="status"]')).toHaveTextContent('Liquidación de sentencias:')
    expect(aviso.closest('[role="status"]')).not.toHaveTextContent('Movilidad:')
    expect(document.querySelector('.mesa-lectura')).toHaveTextContent(/Cambiaste un dato|Rehaciendo la cuenta/)
    unmount()

    renderEnCaso(store, <CaseThread pathname="/liquidacion" />)
    const thread = screen.getByRole('navigation', { name: 'Etapas del caso' })
    expect(within(thread).getByText('Movilidad').closest('li')).toHaveAttribute('data-outdated', 'true')
    expect(within(thread).getByText('Liquidación', { selector: 'li *' }).closest('li')).toHaveAttribute('data-outdated', 'true')

    renderEnCaso(store, <EntregaPage />)
    expect(screen.getByText(/2 resultados quedaron desactualizados por cambio de base/)).toBeInTheDocument()
  })

  it('al recalcular Haber inicial advierte en HaberInicialPage que Movilidad y Liquidación quedaron desactualizadas', () => {
    const store = storeConMovilidad450()
    const calculo = { result: haberResult.value, request: haberRequest.value, criterion: 'oficial' } as unknown as InitialCalculation
    store.load({
      'haber.calculo': calculo,
      'carga.solicitud': haberRequest.value,
      'movilidad.borrador': {
        haber: '450000.00',
        periodo_base: '2025-01',
        periodo_hasta: '2025-12',
        tramos_sentencia: [],
        treinta_anios_efectivos: false,
        origen: { fuente: 'haber_inicial', etiqueta: 'haber inicial (Coeficientes oficiales)', ruta: '/haber-inicial', haber: '450000.00', periodo: '2025-01' },
      },
      'liquidacion.borrador': {
        ...liquidacionVacia,
        haber_inicial_judicial: '450000.00',
        periodo_alta: '2025-01',
        origen: { fuente: 'movilidad', etiqueta: 'la movilidad calculada', ruta: '/movilidad', haber: '450000.00', periodo: '2025-01' },
      },
      'liquidacion.solicitud': {
        haber_inicial_judicial: '450000.00',
        periodo_alta: '2025-01',
        fecha_reclamo: '2025-06-01',
        fecha_liquidacion: '2025-12-31',
        cobrado: [{ periodo: '2025-01', monto: '400000.00' }],
        incluir_aguinaldo: true,
        tope_declarado_inconstitucional: false,
      },
      'liquidacion.resultado': liquidacionResult.value,
    })
    store.markStage('haber', { at: '2026-12-19T06:00:00Z', path: '/haber-inicial', versionDatos: haberResult.value.version_datos })
    store.markStage('liquidacion', { at: '2026-12-19T05:10:00Z', path: '/liquidacion', versionDatos: liquidacionResult.value.version_datos })

    renderEnCaso(store, <HaberInicialPage calculation={calculo} />)
    const aviso = screen.getByText(/2 resultados quedaron desactualizados por cambio de base/).closest('[role="status"]')!
    expect(aviso).toHaveTextContent('Movilidad:')
    expect(aviso).toHaveTextContent('Liquidación de sentencias:')
  })

  it('no marca falsos positivos si la liquidación se desvinculó manualmente', () => {
    const store = storeConMovilidad450()
    store.load({
      'liquidacion.borrador': {
        ...borradorLiquidacionPrevio(),
        origen: { fuente: 'manual', etiqueta: 'carga manual', haber: '300000.00', periodo: '2024-06' },
      },
      'liquidacion.solicitud': {
        haber_inicial_judicial: '300000.00',
        periodo_alta: '2024-06',
        fecha_reclamo: '2025-06-01',
        fecha_liquidacion: '2025-12-31',
        cobrado: [{ periodo: '2024-06', monto: '250000.00' }],
        incluir_aguinaldo: true,
        tope_declarado_inconstitucional: false,
      },
      'liquidacion.resultado': liquidacionResult.value,
    })
    store.set('movilidad.borrador', {
      ...(store.get<Record<string, unknown>>('movilidad.borrador')),
      haber: '520000.00',
    })
    const etapas = resultadosDesactualizadosPorBase(store).map((i) => i.etapa)
    expect(etapas).toEqual(['movilidad'])
    expect(propuestaLiquidacionDesdeCaso(store)?.origen.fuente).toBe('movilidad')
  })
})
