import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import comparativoPedido from '../../../contracts/ejemplos/comparativo-docente.solicitud.json'
import comparativoDorado from '../../../contracts/ejemplos/comparativo-docente.resultado.json'
import liquidacionPedido from '../../../contracts/ejemplos/liquidacion-docente.solicitud.json'
import liquidacionDorada from '../../../contracts/ejemplos/liquidacion-docente.resultado.json'
import docentePedido from '../../../contracts/ejemplos/movilidad-docente.solicitud.json'
import docenteDorado from '../../../contracts/ejemplos/movilidad-docente.resultado.json'
import magistradoPedido from '../../../contracts/ejemplos/movilidad-magistrado.solicitud.json'
import magistradoDorado from '../../../contracts/ejemplos/movilidad-magistrado.resultado.json'
import generalDorado from '../../../contracts/ejemplos/movilidad.resultado.json'
import { apiClient } from '../../src/api/client'
import { ComparativoPage } from '../../src/features/comparativo/ComparativoPage'
import { paseALiquidacion, regimenDelCaso, type ComparativoResultado, type HaberInicialSolicitud } from '../../src/features/comparativo/comparativoDraft'
import { nombreDeRuta } from '../../src/features/casos/diferencias'
import { liquidationReport, movementReport } from '../../src/features/exportacion/reportData'
import type { InitialCalculation } from '../../src/features/haber-inicial/initialCalculation'
import { LiquidacionPage } from '../../src/features/liquidacion/LiquidacionPage'
import { LiquidationResults } from '../../src/features/liquidacion/LiquidationResults'
import {
  liquidacionVacia, liquidationExample, parseLiquidation, sumarHaberes,
  type LiquidationDraft, type LiquidationRequest, type LiquidationResult,
} from '../../src/features/liquidacion/liquidationDraft'
import { MobilityResults } from '../../src/features/movilidad/MobilityResults'
import { MovilidadPage } from '../../src/features/movilidad/MovilidadPage'
import { movementExample, nombresDeEscenarios, type MovementResult } from '../../src/features/movilidad/movementDraft'
import {
  avisoDePago, cargoDelCese, importarSerie, leerRegimenMovil, leerSerie, mesesPosteriores, regimenDelResultado, regimenMovilVacio,
  type FilaDelCargo, type RegimenMovil, type RegimenMovilDraft,
} from '../../src/features/movilidad/regimenMovil'
import { CaseStore, CaseStoreContext } from '../../src/lib/caso/caseStore'
import { corridas } from '../../src/lib/casos/resultados'

vi.mock('../../src/api/client', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../src/api/client')>(),
  apiEnv: { mode: 'backend' },
  apiClient: { GET: vi.fn(async () => ({ data: undefined })), POST: vi.fn() },
}))

const docente = docenteDorado.value as unknown as MovementResult
const magistrado = magistradoDorado.value as unknown as MovementResult
const general = generalDorado.value as unknown as MovementResult
const liquidacion = liquidacionDorada.value as unknown as LiquidationResult
const comparativo = comparativoDorado.value as unknown as ComparativoResultado
const casoDocente = comparativoPedido.value.haber_inicial as unknown as HaberInicialSolicitud

const filas = (serie: { periodo: string; monto: string }[]): FilaDelCargo[] => serie.map((fila, id) => ({ ...fila, id }))
const borradorDe = (regimen: Partial<RegimenMovilDraft>): RegimenMovilDraft => ({ ...regimenMovilVacio, ...regimen })

/** El haber inicial docente del comparativo dorado, con lo que la movilidad toma de él. Datos ficticios. */
const calculo = {
  criterion: 'oficial',
  request: casoDocente,
  result: {
    haber_inicial: '1148000.00', periodo_alta: '2025-06',
    regimen_especial: {
      regimen: 'docente', metodo: 'sustitutivo', base: '1400000.00', haber_regimen: '1148000.00', haber_general: '800000.00',
    },
  },
} as unknown as InitialCalculation

function enCaso(store: CaseStore, pantalla: ReactNode, estado?: unknown) {
  return (
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <CaseStoreContext value={store}>
        <MemoryRouter initialEntries={[{ pathname: '/', state: estado }]}>{pantalla}</MemoryRouter>
      </CaseStoreContext>
    </QueryClientProvider>
  )
}

const responder = (data: unknown) => vi.mocked(apiClient.POST).mockResolvedValueOnce({ data, response: new Response() } as never)
const cuerpos = () => (vi.mocked(apiClient.POST).mock.calls as unknown as [string, { body: Record<string, unknown> }][]).map(([, { body }]) => body)

beforeEach(() => vi.mocked(apiClient.POST).mockReset())

describe('T-126 · la serie del cargo', () => {
  it('viaja en orden, como en el ejemplo dorado, y sin los meses posteriores al cálculo', () => {
    const { remuneraciones_cargo } = docentePedido.value.regimen_especial
    const desordenada = filas([...remuneraciones_cargo].reverse())
    expect(leerSerie(desordenada, { base: '2026-02', hasta: '2026-08' })).toEqual({ data: remuneraciones_cargo })
    expect(leerSerie(desordenada, { base: '2026-02', hasta: '2026-06' }).data).toEqual(remuneraciones_cargo.slice(0, 2))
    expect(mesesPosteriores(desordenada, '2026-06')).toBe(1)
    expect(mesesPosteriores(desordenada, undefined)).toBe(0)
  })

  it('marca la fila con el problema: repetida, sin importe o sin la vigente en el mes base', () => {
    expect(leerSerie([]).errors).toEqual({ remuneraciones_cargo: expect.stringContaining('un importe por cada mes en que cambió') })
    expect(leerSerie(filas([{ periodo: '2026-02', monto: '1' }, { periodo: '2026-02', monto: '2' }])).errors)
      .toEqual({ 'remuneraciones_cargo.1.periodo': 'Ese mes ya está cargado.' })
    expect(leerSerie(filas([{ periodo: '2026-02', monto: '0' }])).errors)
      .toEqual({ 'remuneraciones_cargo.0.monto': 'La remuneración del cargo debe ser mayor que cero.' })
    expect(leerSerie(filas([{ periodo: '2026-08', monto: '9' }, { periodo: '2026-05', monto: '8' }]), { base: '2026-02' }).errors)
      .toEqual({ 'remuneraciones_cargo.1.periodo': 'Falta la remuneración vigente en 02/2026: la primera tiene que ser de ese mes o de uno anterior.' })
  })

  it('lee lo pegado de una planilla', () => {
    expect(importarSerie('05/2026\t3.300.000,00\n08/2026\t3.465.000,00')).toEqual([
      { periodo: '2026-05', monto: '3300000.00' }, { periodo: '2026-08', monto: '3465000.00' },
    ])
    expect(() => importarSerie('05/2026\t0')).toThrow('Fila 1')
  })
})

describe('T-126 · `regimen_especial` de la solicitud', () => {
  it('el docente y el magistrado dan las solicitudes doradas', () => {
    for (const { value } of [docentePedido, magistradoPedido]) {
      const { regimen, haber_general_inicial, remuneraciones_cargo, ...resto } = value.regimen_especial
      const leido = leerRegimenMovil(
        borradorDe({ regimen: regimen as RegimenMovil['regimen'], haber_general_inicial, ...resto }), filas(remuneraciones_cargo),
        { base: value.periodo_base, hasta: value.periodo_hasta, conTramos: false },
      )
      expect(leido).toEqual({ data: value.regimen_especial })
      expect(movementExample([], undefined, leido.data)).toBe(regimen)
    }
  })

  it('con la movilidad general no viaja nada, aunque queden datos cargados', () => {
    const resto = borradorDe({ haber_general_inicial: '1', sin_deduccion: true })
    expect(leerRegimenMovil(resto, filas([]), { base: '2026-02', conTramos: true })).toEqual({ data: undefined })
    expect(leerRegimenMovil(undefined, [], { base: '2026-02', conTramos: false })).toEqual({ data: undefined })
  })

  it('solo el título que la excluye manda `deduccion: false`, y nunca en un magistrado', () => {
    const serie = filas([{ periodo: '2026-02', monto: '3000000.00' }])
    const en = { base: '2026-02', conTramos: false }
    const campos = { haber_general_inicial: '1300000.00', haber_regimen_inicial: '3690000.00', sin_deduccion: true }
    expect(leerRegimenMovil(borradorDe({ regimen: 'investigador', ...campos }), serie, en).data)
      .toEqual({ regimen: 'investigador', haber_general_inicial: '1300000.00', remuneraciones_cargo: [{ periodo: '2026-02', monto: '3000000.00' }], deduccion: false })
    expect(leerRegimenMovil(borradorDe({ regimen: 'magistrado', ...campos }), serie, en).data).not.toHaveProperty('deduccion')
  })

  it('avisa antes de enviar lo que la API rechaza con 422', () => {
    const serie = filas([{ periodo: '2019-01', monto: '3000000.00' }])
    const regimen = borradorDe({ regimen: 'magistrado', haber_general_inicial: '1' })
    expect(leerRegimenMovil(regimen, serie, { base: '2019-01', conTramos: false }).errors).toMatchObject({
      'regimen_especial.regimen': 'La movilidad de este régimen se calcula con altas desde 04/2020.',
      'regimen_especial.haber_regimen_inicial': expect.any(String),
    })
    expect(leerRegimenMovil(regimen, serie, { base: '2026-01', conTramos: true }).errors?.['regimen_especial.regimen'])
      .toContain('no va con tramos de sentencia')
  })
})

describe('T-126 · lo que sale del haber inicial', () => {
  it('toma el haber general otorgado, el del régimen solo si se mueve, y el título que excluye la deducción', () => {
    expect(regimenDelResultado(calculo.result)).toEqual(borradorDe({ regimen: 'docente', haber_general_inicial: '800000.00' }))
    const resultado = (especial: object) => ({ regimen_especial: especial }) as unknown as InitialCalculation['result']
    expect(regimenDelResultado(resultado({
      regimen: 'magistrado', metodo: 'sustitutivo', haber_general: '2000000.00', haber_general_otorgado: '1800000.00', haber_regimen: '3690000.00',
    }))).toEqual(borradorDe({ regimen: 'magistrado', haber_general_inicial: '1800000.00', haber_regimen_inicial: '3690000.00' }))
    expect(regimenDelResultado(resultado({
      regimen: 'docente', metodo: 'sustitutivo', haber_general: '1', haber_regimen: '2', titulo_ejecucion: ['sin_deduccion'],
    }))?.sin_deduccion).toBe(true)
  })

  it('la simultaneidad no tiene una regla para moverse con el cargo', () => {
    expect(regimenDelResultado({
      regimen_especial: { regimen: 'docente_universitario', metodo: 'simultaneidad', haber_general: '1', haber_regimen: '2' },
    } as unknown as InitialCalculation['result'])).toBeUndefined()
    expect(regimenDelCaso({ ...casoDocente, regimen: 'docente_universitario', regimen_especial: { simultaneidad: {} } } as unknown as HaberInicialSolicitud))
      .toEqual({ regimen: undefined, simultaneidad: true, prorrata: false })
  })

  it('propone la remuneración del cese, que rige desde antes del alta', () => {
    expect(cargoDelCese(calculo)).toEqual({ periodo: '2025-05', monto: '1400000.00' })
    expect(cargoDelCese(undefined)).toBeUndefined()
  })
})

describe('T-126 · Movilidad', () => {
  it('desde el haber inicial llega el régimen, y compara la movilidad general con la del régimen', async () => {
    const user = userEvent.setup()
    const store = new CaseStore()
    store.set('haber.calculo', calculo)
    responder(general)
    responder(docente)
    render(enCaso(store, <MovilidadPage />, {
      haber: '1148000.00', periodo_base: '2025-06', regimen_especial: regimenDelResultado(calculo.result),
    }))
    expect(screen.getByLabelText(/^Régimen del haber/)).toHaveValue('docente')
    expect(screen.getByLabelText(/^Haber general en el período base/)).toHaveValue('800000.00')
    await user.click(screen.getByRole('button', { name: 'Empezar con esa' }))
    fireEvent.change(screen.getByLabelText(/^(Período final|Hasta)/), { target: { value: '2026-08' } })
    await user.click(screen.getByRole('button', { name: /Calcular/ }))

    expect(await screen.findByRole('heading', { name: 'Con la movilidad del régimen' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Con la movilidad general' })).toBeInTheDocument()
    const [legal, especial] = cuerpos()
    expect(legal).not.toHaveProperty('regimen_especial')
    expect(especial).toEqual({
      ...legal,
      regimen_especial: {
        regimen: 'docente', haber_general_inicial: '800000.00', remuneraciones_cargo: [{ periodo: '2025-05', monto: '1400000.00' }],
      },
    })
  })

  it('el detalle de cada mes muestra los importes de la API, con la deducción solo si el régimen la tiene', () => {
    const { rerender } = render(<MobilityResults legal={general} judicial={docente} focusResult={false} />)
    const tabla = () => screen.getByRole('table', { name: /haber del régimen, haber general/ })
    const mayo = within(tabla()).getByRole('row', { name: /05\/2026/ })
    expect(mayo).toHaveTextContent('$ 3.300.000,00')
    expect(mayo).toHaveTextContent('$ 9.046,59')
    expect(mayo).toHaveTextContent('$ 2.696.953,41')
    rerender(<MobilityResults legal={general} judicial={magistrado} focusResult={false} />)
    expect(within(tabla()).queryByRole('columnheader', { name: 'Deducción' })).not.toBeInTheDocument()
    expect(within(tabla()).getByRole('row', { name: /08\/2026/ })).toHaveTextContent('$ 4.261.950,00')
  })

  it('los nombres salen del resultado: la sentencia conserva los suyos', () => {
    expect(nombresDeEscenarios(docente).judicial).toBe('Con la movilidad del régimen')
    expect(nombresDeEscenarios(general).judicial).toBe('Con tramos de sentencia')
    expect(nombresDeEscenarios(undefined).legal).toBe('Criterio legal')
  })
})

describe('T-126 · Liquidación', () => {
  const pedido = liquidacionPedido.value as unknown as LiquidationRequest
  const { regimen_especial: especial, cobrado, periodo_alta, fecha_reclamo, fecha_liquidacion, haber_inicial_judicial } = pedido
  const borrador: LiquidationDraft = {
    ...liquidacionVacia, periodo_alta, fecha_reclamo, fecha_liquidacion, haber_inicial_judicial,
    cobrado: cobrado.map((fila, id) => ({ ...fila, id })),
    especial: borradorDe({ regimen: 'docente', haber_general_inicial: especial!.haber_general_inicial }),
  }

  it('liquida con la serie del caso y manda la solicitud dorada', async () => {
    const user = userEvent.setup()
    const store = new CaseStore()
    store.set('liquidacion.borrador', { ...borrador, tope_declarado_inconstitucional: true })
    store.set('cargo.serie', filas(especial!.remuneraciones_cargo))
    responder(liquidacion)
    render(enCaso(store, <LiquidacionPage />))
    expect(screen.getByRole('checkbox', { name: /inconstitucional el tope/ })).toBeDisabled()
    expect(screen.getByRole('checkbox', { name: /inconstitucional el tope/ })).not.toBeChecked()
    await user.click(screen.getByRole('button', { name: 'Continuar' }))
    expect(screen.getByText(/ANSES mueve el haber docente con el RIPDOC/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Calcular liquidación' }))
    expect(await screen.findByRole('heading', { name: 'Cómo sale el haber de cada mes' })).toBeInTheDocument()
    expect(cuerpos()[0]).toEqual(expect.objectContaining({
      cobrado, regimen_especial: especial, haber_inicial_judicial: '1148000.00', tope_declarado_inconstitucional: false,
    }))
    expect(liquidationExample(cuerpos()[0] as unknown as LiquidationRequest)).toBe('docente')
  }, 15000)

  it('con tramos de sentencia, los saca desde el mismo aviso', async () => {
    const user = userEvent.setup()
    const store = new CaseStore()
    store.set('liquidacion.borrador', { ...borrador, tramos_sentencia: [{ id: 0, desde: '2025-07', hasta: '2025-12', formula: 'ley_27426' }] })
    store.set('cargo.serie', filas(especial!.remuneraciones_cargo))
    render(enCaso(store, <LiquidacionPage />))
    await user.click(screen.getByRole('button', { name: 'Continuar' }))
    expect(screen.getByLabelText(/^Régimen del haber/)).toHaveAttribute('aria-invalid', 'true')
    await user.click(screen.getByRole('button', { name: 'Quitar el tramo' }))
    await user.click(screen.getByRole('button', { name: 'Continuar' }))
    expect(screen.getByRole('button', { name: 'Calcular liquidación' })).toBeInTheDocument()
  }, 15000)

  it('el tope inconstitucional no viaja con un régimen, y el mes del alta no tiene detalle', () => {
    expect(parseLiquidation({ ...borrador, tope_declarado_inconstitucional: true }).data?.tope_declarado_inconstitucional).toBe(false)
    render(<LiquidationResults result={liquidacion} focusResult={false} />)
    const tabla = screen.getByRole('table', { name: /haber del régimen, haber general/ })
    expect(within(tabla).queryByRole('row', { name: /06\/2025/ })).not.toBeInTheDocument()
    expect(within(tabla).getByRole('row', { name: /07\/2025/ })).toHaveTextContent('$ 393.400,00')
    expect(screen.getByText(/En el mes del alta rige el haber inicial/)).toBeInTheDocument()
  })

  it('sumar haberes desde otra pantalla reemplaza el mes repetido y los ordena', () => {
    const sumado = sumarHaberes({ ...borrador, cobrado: borrador.cobrado.slice(0, 2) },
      [{ periodo: '2025-06', monto: '1.00' }, { periodo: '2025-05', monto: '2.00', suplemento: '3.00' }],
      { version: 1, fuente: 'planilla' })
    expect(sumado.cobrado.map(({ procedencia }) => procedencia?.fuente)).toEqual(['planilla', 'planilla', undefined])
    expect(sumado.cobrado.map(({ periodo, monto }) => [periodo, monto])).toEqual([['2025-05', '2.00'], ['2025-06', '1.00'], ['2025-07', '1165220.00']])
    expect(new Set(sumado.cobrado.map(({ id }) => id)).size).toBe(3)
    expect(sumado.registrar).toEqual({ suplemento: true })
  })
})

describe('T-126 · comparativo', () => {
  it('con la serie suma la movilidad del régimen; en un docente pide lo cobrado', async () => {
    const user = userEvent.setup()
    const store = new CaseStore()
    store.set('haber.calculo', calculo)
    store.set('cargo.serie', filas(comparativoPedido.value.remuneraciones_cargo))
    store.set('comparativo.borrador', { fecha_reclamo: '2025-08-01', fecha_liquidacion: '2026-09-30', cobrado: 'estimado' })
    responder(comparativo)
    render(enCaso(store, <ComparativoPage />))
    expect(screen.getByText(/el retroactivo no es el que se reclamaría/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Comparar escenarios' }))
    expect(await screen.findByRole('heading', { name: 'El escenario que más paga' })).toBeInTheDocument()
    expect(cuerpos()[0]).toEqual(comparativoPedido.value)
    expect(screen.getByRole('table', { name: 'Escenarios' })).toHaveTextContent('Movilidad del régimen especial')
  }, 15000)

  it('lo cobrado que se pega queda en Liquidación y el comparativo lo usa', async () => {
    const user = userEvent.setup()
    const store = new CaseStore()
    store.set('haber.calculo', calculo)
    render(enCaso(store, <ComparativoPage />))
    const planilla = screen.getByText('Lo que cobró, desde una planilla').closest('details')!
    fireEvent.change(within(planilla).getByLabelText('Pegá las filas'), { target: { value: '07/2025\t1.165.220,00\n06/2025\t1.148.000,00' } })
    await user.click(within(planilla).getByText('Agregar las filas pegadas'))
    expect(screen.getByRole('radio', { name: /Usar los haberes cargados/ })).toBeChecked()
    expect(store.get<LiquidationDraft>('liquidacion.borrador')?.cobrado.map(({ periodo }) => periodo)).toEqual(['2025-06', '2025-07'])
    expect(screen.queryByText(/el retroactivo no es el que se reclamaría/)).not.toBeInTheDocument()
  })

  it('cambiar la serie saca los resultados que salieron de ella, y solo esos', async () => {
    const user = userEvent.setup()
    const store = new CaseStore()
    store.set('haber.calculo', calculo)
    store.set('movilidad.solicitud', { haber: '1', tramos_sentencia: [] })
    store.set('movilidad.resultado', { legal: general })
    store.set('liquidacion.solicitud', liquidacionPedido.value)
    store.set('liquidacion.resultado', liquidacion)
    render(enCaso(store, <ComparativoPage />))
    await user.click(screen.getByRole('button', { name: 'Empezar con esa' }))
    expect(store.get('cargo.serie')).toEqual([{ id: 0, periodo: '2025-05', monto: '1400000.00' }])
    expect(store.get('liquidacion.resultado')).toBeUndefined()
    expect(store.get('movilidad.resultado')).toBeDefined()
  })

  it('el pase a Liquidación lleva el régimen solo en su escenario', () => {
    const [legal, especial] = comparativo.escenarios
    expect(paseALiquidacion(comparativo, legal, { regimen: 'docente', calculo })).not.toHaveProperty('regimen_especial')
    expect(paseALiquidacion(comparativo, especial, { regimen: 'docente', calculo })?.regimen_especial)
      .toEqual(borradorDe({ regimen: 'docente', haber_general_inicial: '800000.00' }))
    // Sin el haber calculado a mano, va el régimen y Liquidación pide el importe.
    expect(paseALiquidacion(comparativo, especial, { regimen: 'docente' })?.regimen_especial).toEqual(borradorDe({ regimen: 'docente' }))
  })

  it('en el régimen general no pide el cargo ni avisa por lo cobrado', () => {
    const store = new CaseStore()
    store.set('carga.solicitud', { ...casoDocente, regimen: 'general', regimen_especial: undefined })
    render(enCaso(store, <ComparativoPage />))
    expect(screen.queryByText('Remuneración del cargo en actividad')).not.toBeInTheDocument()
    expect(avisoDePago('general')).toBeUndefined()
  })
})

describe('T-126 · planillas, constancias y comparación', () => {
  it('el Excel suma la hoja del régimen, y los escenarios llevan su nombre', () => {
    const hojas = movementReport(general, docente, false).sheets
    expect(new Set(hojas[1].rows.map(([escenario]) => escenario))).toEqual(new Set(['Con la movilidad general', 'Con la movilidad del régimen']))
    const regimen = hojas.find(({ name }) => name === 'Régimen especial')!
    expect(regimen.headers).toContain('Deducción del art. 9 ap. 2')
    expect(regimen.rows).toHaveLength(docente.meses.length)
    expect(movementReport(general, magistrado, false).sheets.find(({ name }) => name === 'Régimen especial')!.headers).not.toContain('Deducción del art. 9 ap. 2')
    expect(movementReport(general, undefined, false).sheets.map(({ name }) => name)).not.toContain('Régimen especial')
    expect(liquidationReport(liquidacion, false).sheets.find(({ name }) => name === 'Régimen especial')!.rows).toHaveLength(liquidacion.meses.length - 1)
  })

  it('al guardar, sella la movilidad general sin el régimen y la del régimen con él', () => {
    const { regimen_especial, ...base } = docentePedido.value
    const lista = corridas('movilidad', {
      solicitud: { ...base, tramos_sentencia: [], regimen_especial }, resultado: { legal: general, judicial: docente }, version_datos: '2026-12',
    })
    expect(lista).toEqual([
      { calculo: 'movilidad', solicitud: base, camino: 'legal' },
      { calculo: 'movilidad', solicitud: docentePedido.value, camino: 'judicial' },
    ])
  })

  it('la comparación de constancias nombra los datos del régimen', () => {
    expect(nombreDeRuta('regimen_especial.remuneraciones_cargo[2026-05].monto')).toMatch(/^Régimen especial › Remuneración del cargo › .*Monto$/)
  })
})
