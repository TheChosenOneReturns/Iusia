import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import detalle from '../../../contracts/ejemplos/haber-inicial-detalle.resultado.json'
import solicitud from '../../../contracts/ejemplos/haber-inicial-detalle.solicitud.json'
import topes from '../../../contracts/ejemplos/haber-inicial-topes.resultado.json'
import type { components } from '../../src/api/schema'
import { initialReport } from '../../src/features/exportacion/reportData'
import { hojaRemuneraciones } from '../../src/features/exportacion/remuneracionesWorkbook'
import { ReclamosPosibles } from '../../src/features/reclamos/ReclamosPosibles'

// T-153: el tope a la remuneración ya actualizada, con el ejemplo del contrato.

type Result = components['schemas']['HaberInicialResultado']
const result = detalle.value as unknown as Result & { detalle_promedio: components['schemas']['DetallePromedio'] }
const TITULO = 'Sin el tope a la remuneración actualizada'

describe('El tope a la remuneración actualizada', () => {
  it('el reclamo dice quién lo sostiene, con qué condición y cuánto cambia el haber', () => {
    render(<ReclamosPosibles criterios={result.criterios_judiciales} />)
    // No todos son de la Corte: la sección lo dice.
    expect(screen.getByText(/la Corte Suprema o una cámara federal/)).toBeVisible()
    const tarjeta = screen.getByRole('article', { name: TITULO })
    const reclamo = result.criterios_judiciales!.find(({ criterio }) => criterio === 'sin_tope_remuneracion_actualizada')!
    expect(within(tarjeta).getByText('$ 1.394.909,64')).toBeVisible()
    expect(within(tarjeta).getByText('+ $ 7.809,91')).toBeVisible()
    expect(within(tarjeta).getByText('Quita sobre el haber')).toBeVisible()
    expect(within(tarjeta).getByText('No supera el 15 %')).toBeVisible()
    expect(within(tarjeta).getByText('Fallos de cámara')).toBeVisible()
    expect(within(tarjeta).getByText('Con condiciones')).toBeVisible()
    expect(within(tarjeta).getByText(reclamo.en_contra!)).toBeVisible()
    expect(within(tarjeta).getByRole('link')).toHaveAttribute('href', reclamo.fuente_url)
  })

  it('los demás topes siguen con el umbral de Rapisarda', () => {
    render(<ReclamosPosibles criterios={(topes.value as unknown as Result).criterios_judiciales} />)
    expect(screen.getByText('Llega al 15 %')).toBeVisible()
    expect(screen.getByText(/que la Corte Suprema declaró inconstitucionales/)).toBeVisible()
    expect(screen.queryByText('Con condiciones')).not.toBeInTheDocument()
  })

  it('la planilla marca «Al cese» en el mes que lo pasa y explica qué es', () => {
    const { data } = hojaRemuneraciones({ result, request: solicitud.value as unknown as components['schemas']['HaberInicialSolicitud'] })
    const texto = (celda: unknown) => (celda as { value?: unknown } | null)?.value
    const fila = (periodo: string) => data.find(([primera]) => texto(primera) === periodo)!
    expect(texto(fila('11/2023')[5])).toBe('Al cese')
    expect(texto(fila('11/2023')[8])).toBe(4861685.38)
    expect(texto(fila('03/2026')[5])).toBe('Sí')
    expect(texto(fila('10/2026')[5])).toBe('No')
    const todo = JSON.stringify(data)
    expect(todo).toContain('1 con tope al cese')
    expect(todo).toContain('pasaba la base imponible máxima del cese ($ 4.861.685,38)')
  })

  it('un resultado guardado con un motor anterior no trae el tope y la planilla sale igual', () => {
    const viejo = structuredClone(result.detalle_promedio)
    delete viejo.tope_al_cese
    delete viejo.meses_con_tope_al_cese
    viejo.meses.forEach((mes) => delete mes.actualizada_sin_tope)
    const { data } = hojaRemuneraciones({ result: { ...result, detalle_promedio: viejo } })
    expect(JSON.stringify(data)).not.toMatch(/Al cese»|tope al cese/)
  })

  it('el Excel del haber lleva el respaldo y la condición', () => {
    const hoja = initialReport({ result }, false).sheets.find(({ name }) => name === 'Reclamos')!
    const fila = hoja.rows.find(([nombre]) => nombre === TITULO)!
    expect(fila).toContain('Fallos de cámara')
    expect(fila.some((celda) => String(celda).includes('Torre'))).toBe(true)
  })
})
