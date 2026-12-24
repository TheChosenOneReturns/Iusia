import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import liquidacionBase from '../../../contracts/ejemplos/liquidacion.resultado.json'
import { PASO_ADICIONAL } from '../../src/features/intereses/adicionalTitulo'
import { LiquidationResults } from '../../src/features/liquidacion/LiquidationResults'
import { liquidacionVacia, type LiquidationResult } from '../../src/features/liquidacion/liquidationDraft'
import { CourtIntervals } from '../../src/features/movilidad/CourtIntervals'
import { ResumenExcepciones } from '../../src/features/movilidad/ResumenExcepciones'
import {
  resumenExcepcionesComparativo,
  resumenExcepcionesLiquidacion,
  resumenExcepcionesMovilidad,
} from '../../src/features/movilidad/excepcionesCalculo'
import { construirLineaTemporalTramos, siguienteMes } from '../../src/features/movilidad/tramosTimeline'
import {
  MAX_VERSIONES_SUPUESTOS,
  registrarCambioSupuesto,
  restaurarVersionSupuesto,
} from '../../src/features/movilidad/versionesSupuestos'
import { CaseStore } from '../../src/lib/caso/caseStore'
import { separar, unir } from '../../src/lib/casos/resultados'

describe('E3-05 · Línea temporal de tramos y vigencias (B24)', () => {
  it('calcula el mes siguiente cruzando el cambio de año', () => {
    expect(siguienteMes('2026-01')).toBe('2026-02')
    expect(siguienteMes('2026-12')).toBe('2027-01')
    expect(siguienteMes('')).toBe('')
  })

  it('detecta repetición de fórmula recalculada y huecos legales automáticos con fuentes', () => {
    const res = construirLineaTemporalTramos(
      [
        { id: 1, desde: '2021-01', hasta: '2021-12', formula: 'ley_27426' },
        { id: 2, desde: '2023-01', hasta: '2023-12', formula: 'ley_27426' },
      ],
      { desde: '2021-01', hasta: '2025-06' },
    )
    expect(res.solapamientos).toEqual([])
    expect(res.huecosAutomaticos).toBe(3)
    expect(res.repeticiones).toEqual([
      { formula: 'ley_27426', etiqueta: 'Ley 27.426', apariciones: 2 },
      { formula: 'ley_27609', etiqueta: 'Ley 27.609', apariciones: 2 },
    ])
    expect(res.segmentos.map((s) => `${s.desde}..${s.hasta}:${s.formula}`)).toEqual([
      '2021-01..2021-12:ley_27426',
      '2022-01..2022-12:ley_27609',
      '2023-01..2023-12:ley_27426',
      '2024-01..2024-03:ley_27609',
      '2024-04..2025-06:dnu_274_2024',
    ])
    expect(res.segmentos[0].recalculado).toBe(true)
    expect(res.segmentos[0].repetida).toBe(true)
    expect(res.segmentos[2].repetida).toBe(true)
    expect(res.segmentos[1].repetida).toBe(true) // Ley 27.609 también reaparece.
  })

  it('detecta reaparición de la movilidad legal antes y después de Badaro', () => {
    const res = construirLineaTemporalTramos(
      [{ id: 1, desde: '2002-01', hasta: '2006-12', formula: 'badaro', indice_badaro: 'indec' }],
      { desde: '1996-01', hasta: '2008-12' },
    )
    expect(res.repeticiones).toEqual([{ formula: 'ley_24463', etiqueta: 'Ley 24.463', apariciones: 2 }])
    expect(res.segmentos[1].etiquetaFormula).toContain('INDEC exacto')
  })

  it('detecta solapamientos, huecos sin tabla (< 04/1995), fórmulas fuera de vigencia y tramos fuera de ventana', () => {
    const solapado = construirLineaTemporalTramos(
      [
        { id: 1, desde: '2021-01', hasta: '2022-06', formula: 'ley_27426' },
        { id: 2, desde: '2022-01', hasta: '2023-06', formula: 'dnu_274_2024' },
      ],
      { desde: '2021-01', hasta: '2023-06' },
    )
    expect(solapado.solapamientos).toHaveLength(1)
    expect(solapado.solapamientos[0]).toMatchObject({ tramoA: 1, tramoB: 2, desde: '2022-01', hasta: '2022-06' })
    expect(solapado.segmentos.some((s) => s.tipo === 'solapado')).toBe(true)

    const sinTabla = construirLineaTemporalTramos([], { desde: '1994-01', hasta: '1995-06' })
    expect(sinTabla.huecosSinTabla).toEqual(['01/1994 a 03/1995'])

    const fueraVigencia = construirLineaTemporalTramos(
      [{ id: 1, desde: '2021-01', hasta: '2021-12', formula: 'ley_26417' }],
      { desde: '2021-01', hasta: '2022-01' },
    )
    expect(fueraVigencia.fueraDeVigenciaNoRecalculables).toHaveLength(1)
    expect(fueraVigencia.segmentos[0].fueraDeVigenciaNoRecalculable).toBe(true)

    const fueraVentana = construirLineaTemporalTramos(
      [{ id: 1, desde: '2018-01', hasta: '2018-12', formula: 'ley_27426' }],
      { desde: '2024-01', hasta: '2025-01' },
    )
    expect(fueraVentana.tramosFueraDeVentana).toEqual([1])
  })
})

describe('E3-05 · Resumen de excepciones y adicional separado (B40, B21)', () => {
  it('separa ajustes activos de los restantes y expone el adicional del título con sentencia', () => {
    const versiones = registrarCambioSupuesto([], {
      clave: 'adicional',
      resumenCambio: 'Antes de cambiar adicional',
      anterior: { activo: false },
      actual: { activo: true },
      autor: 'Laura Ficticia',
      fecha: '2026-12-21T15:00:00.000Z',
    })
    const liq = resumenExcepcionesLiquidacion(
      {
        ...liquidacionVacia,
        tope_declarado_inconstitucional: true,
        adicional: { activo: true, porcentaje: '1', sentencia: 'CF Córdoba, Sala B, Autos 123', desde: '2025-01-01' },
      },
      { versiones },
    )
    expect(liq.activos.map((a) => a.clave)).toEqual(['tope_declarado_inconstitucional', 'adicional'])
    const adicional = liq.activos.find((a) => a.clave === 'adicional')!
    expect(adicional.referencia).toContain('CF Córdoba, Sala B, Autos 123')
    expect(adicional.nota).toContain('redondeo')
    expect(adicional.cambio?.autor).toBe('Laura Ficticia')
    expect(liq.restantes.length).toBeGreaterThan(5)

    const mov = resumenExcepcionesMovilidad({
      tramos_sentencia: [{ id: 1, desde: '2021-01', hasta: '2021-12', formula: 'ley_27426' }],
      treinta_anios_efectivos: true,
      minimo_garantizado: false,
      zona_austral: '',
    })
    expect(mov.activos.map((a) => a.clave)).toEqual(['tramos_sentencia', 'treinta_anios_efectivos'])

    const comp = resumenExcepcionesComparativo({
      modoEscenarios: 'personalizado',
      escenarios: [{ nombre: 'Base' }, { nombre: 'Alt' }],
      cobrado: 'estimado',
      fecha_reclamo: '2026-03-01',
      fecha_liquidacion: '',
    })
    expect(comp.activos.map((a) => a.clave)).toEqual(['escenarios', 'fecha_reclamo'])
  })
})

describe('E3-05 · Historial y restauración de versiones de supuestos', () => {
  it('agrupa ráfagas de edición, respeta el máximo y permite restaurar y reabrir desde CaseStore', () => {
    let hist = registrarCambioSupuesto<{ zona: string }>(undefined, {
      clave: 'zona_austral',
      resumenCambio: 'Antes de cambiar zona',
      anterior: { zona: '' },
      actual: { zona: 'patagonia' },
      autor: 'Ana',
    })
    // Ráfaga sobre la misma clave conserva el estado previo original ('').
    hist = registrarCambioSupuesto(hist, {
      clave: 'zona_austral',
      resumenCambio: 'Antes de cambiar zona',
      anterior: { zona: 'patagonia' },
      actual: { zona: 'la_pampa' },
      autor: 'Ana',
    })
    expect(hist).toHaveLength(1)
    expect(hist[0].datos).toEqual({ zona: '' })

    // Cap en MAX_VERSIONES_SUPUESTOS.
    for (let i = 0; i < MAX_VERSIONES_SUPUESTOS + 2; i += 1) {
      hist = registrarCambioSupuesto(hist, {
        clave: `clave_${i}`,
        resumenCambio: `Cambio ${i}`,
        anterior: { zona: `v${i}` },
        actual: { zona: `v${i + 1}` },
        autor: 'Ana',
        nuevaRonda: true,
      })
    }
    expect(hist).toHaveLength(MAX_VERSIONES_SUPUESTOS)

    const restaurada = restaurarVersionSupuesto(hist, hist[1].id, {
      actual: { zona: 'actual' },
      autor: 'Ana',
    })!
    expect(restaurada.datos).toEqual(hist[1].datos)
    expect(restaurada.historial[0].clave).toBe('restauracion')

    // Sobrevive a separar / unir en CaseStore.
    const store = new CaseStore()
    store.load({ 'movilidad.versiones': restaurada.historial })
    const { borrador, resultados } = separar(store.snapshot())
    const reabierto = new CaseStore()
    reabierto.restore(unir(JSON.parse(JSON.stringify(borrador)), JSON.parse(JSON.stringify(resultados))))
    expect(reabierto.get('movilidad.versiones')).toEqual(restaurada.historial)
  })
})

describe('E3-05 · Componentes UI', () => {
  it('CourtIntervals renderiza línea temporal con solapamiento y repetición antes de calcular', () => {
    render(
      <CourtIntervals
        intervals={[
          { id: 1, desde: '2021-01', hasta: '2022-06', formula: 'ley_27426' },
          { id: 2, desde: '2022-01', hasta: '2023-06', formula: 'ley_27426' },
        ]}
        errors={{}}
        disabled={false}
        description="Tramos"
        ventana={{ desde: '2021-01', hasta: '2025-01' }}
        onChange={() => undefined}
      />,
    )
    const timeline = screen.getByRole('region', { name: 'Línea temporal de movilidad' })
    expect(within(timeline).getByRole('alert')).toHaveTextContent('Tramo 1 y Tramo 2 se superponen')
    expect(within(timeline).getByText(/reaparecen en la cadena/i)).toHaveTextContent('Ley 27.426')
  })

  it('ResumenExcepciones despliega ajustes sin efecto y permite restaurar versión previa', async () => {
    const user = userEvent.setup()
    const onRestaurar = vi.fn()
    const resumen = resumenExcepcionesMovilidad({
      tramos_sentencia: [],
      treinta_anios_efectivos: true,
    })
    render(
      <ResumenExcepciones
        resumen={resumen}
        versiones={[{ id: 1, clave: 'treinta_anios_efectivos', fecha: '2026-12-21T15:00:00Z', autor: 'Ana', resumenCambio: 'Antes de activar 82 %', datos: {} }]}
        onRestaurarVersion={onRestaurar}
      />,
    )
    await user.click(screen.getByText(/ver los 4 que se pueden activar/))
    expect(screen.getByText('Zona austral:')).toBeVisible()
    await user.click(screen.getByText(/Versiones previas de supuestos/))
    await user.click(screen.getByRole('button', { name: 'Restaurar esta versión' }))
    expect(onRestaurar).toHaveBeenCalledWith(1)
  })

  it('LiquidationResults separa el adicional de la sentencia (B21) y muestra excepciones activas', () => {
    const base = liquidacionBase.value as LiquidationResult
    const conAdicional: LiquidationResult = {
      ...base,
      trazabilidad: [
        ...base.trazabilidad,
        {
          paso: PASO_ADICIONAL,
          valor: '1 % mensual',
          unidad: 'texto',
          formula: 'Tasa pasiva + 1 % mensual simple',
          norma: 'Juzgado Federal 1, autos 999',
          fuente: 'Sentencia',
        },
      ],
    }
    const excepciones = resumenExcepcionesLiquidacion({
      ...liquidacionVacia,
      adicional: { activo: true, porcentaje: '1', sentencia: 'Juzgado Federal 1, autos 999', desde: '' },
    })
    render(<LiquidationResults result={conAdicional} excepciones={excepciones} focusResult={false} />)
    expect(screen.getByRole('region', { name: 'Excepciones y ajustes aplicados' })).toHaveTextContent('Juzgado Federal 1, autos 999')
    expect(screen.getByRole('region', { name: 'Control de conceptos y descuentos' })).toHaveTextContent('Adicional de la sentencia (tasa pasiva)')
    expect(screen.getByRole('region', { name: 'Control de conceptos y descuentos' })).toHaveTextContent('igualdad de redondeo')
  })
})
