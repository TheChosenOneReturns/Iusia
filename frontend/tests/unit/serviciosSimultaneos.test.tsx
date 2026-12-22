import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import simultaneos from '../../../contracts/ejemplos/haber-inicial-simultaneos.resultado.json'
import solicitud from '../../../contracts/ejemplos/haber-inicial-simultaneos.solicitud.json'
import detalle from '../../../contracts/ejemplos/haber-inicial-detalle.resultado.json'
import type { components } from '../../src/api/schema'
import { hojaCalendarioRemuneraciones, hojaRemuneraciones, type DatosDelDetalle } from '../../src/features/exportacion/remuneracionesWorkbook'
import { initialReport } from '../../src/features/exportacion/reportData'
import { ReclamosPosibles } from '../../src/features/reclamos/ReclamosPosibles'
import { initialExample } from '../../src/features/haber-inicial/initialCalculation'

// T-156: dependencia y autónomo a la vez, con el ejemplo del contrato.

type Result = components['schemas']['HaberInicialResultado']
type Request = components['schemas']['HaberInicialSolicitud']
const result = simultaneos.value as unknown as DatosDelDetalle['result']
const request = solicitud.value as unknown as Request
const TITULO = 'Sin el tope a la suma de trabajos simultáneos'
const texto = (celda: unknown) => (celda as { value?: unknown } | null)?.value

describe('Dependencia y autónomo a la vez', () => {
  it('el reclamo es de la Corte, sobre el haber y sin umbral', () => {
    render(<ReclamosPosibles criterios={result.criterios_judiciales} />)
    const tarjeta = screen.getByRole('article', { name: TITULO })
    const reclamo = result.criterios_judiciales!.find(({ criterio }) => criterio === 'sin_tope_servicios_simultaneos')!
    expect(within(tarjeta).getByText(/«Lohle, María Teresa Inés c\/ ANSES»/)).toBeVisible()
    expect(within(tarjeta).getByText('Precedente')).toBeVisible()
    expect(within(tarjeta).getByText('Quita sobre el haber')).toBeVisible()
    expect(within(tarjeta).queryByText(/15 %/)).not.toBeInTheDocument()
    expect(within(tarjeta).getByText(reclamo.descripcion)).toBeVisible()
    expect(within(tarjeta).getByRole('link')).toHaveAttribute('href', reclamo.fuente_url)
    expect(screen.getByText(/que la Corte Suprema declaró inconstitucionales/)).toBeVisible()
  })

  it.each([
    ['Remuneraciones', hojaRemuneraciones],
    ['Calendario', hojaCalendarioRemuneraciones],
  ])('la hoja %s suma la renta y el excedente antes de la actualizada', (_nombre, armar) => {
    const { data, columns } = armar({ result, request })
    const encabezado = data.find((fila) => texto(fila[1]) === 'Remuneración declarada')!
    expect(encabezado.map(texto).slice(-3)).toEqual(['Renta de autónomo', 'Excedente descontado', 'Remuneración actualizada'])
    expect(columns).toHaveLength(11)
    const octubre = data.find(([primera]) => texto(primera) === '10/2026')!
    expect(octubre.map(texto).slice(-3)).toEqual([1800000, 721540.67, 3378459.33])
    // Un mes anterior, solo en dependencia: las dos columnas van vacías.
    const anterior = data.find(([primera]) => texto(primera) === '10/2024')!
    expect(anterior.map(texto).slice(-3, -1)).toEqual(['', ''])
    const todo = JSON.stringify(data)
    expect(todo).toContain('24 con excedente')
    expect(todo).toContain('«Excedente descontado»: en ese mes también aportó como autónomo')
    // Ninguna fila se pasa de la tabla: el Excel saldría con celdas sueltas a la derecha.
    for (const fila of data) expect(fila.length).toBeLessThanOrEqual(11)
  })

  it('sin autónomo, la planilla sigue con sus nueve columnas', () => {
    const { data, columns } = hojaRemuneraciones({ result: detalle.value as unknown as DatosDelDetalle['result'] })
    expect(columns).toHaveLength(9)
    expect(JSON.stringify(data)).not.toContain('Renta de autónomo')
  })

  it('el Excel del haber lleva el reclamo como de la Corte', () => {
    const hoja = initialReport({ result }, false).sheets.find(({ name }) => name === 'Reclamos')!
    expect(hoja.rows.find(([nombre]) => nombre === TITULO)).toContain('Corte Suprema')
  })

  it('la demostración muestra el ejemplo de las dos actividades', () => {
    expect(initialExample(request)).toBe('servicios_simultaneos')
    expect(initialExample({ ...request, servicios: request.servicios.slice(0, 1) } as Request)).toBe('detalle_promedio')
    const soloHaber: Result = result
    expect(soloHaber.anios_computados).toEqual({ pc: 4, pap: 32, total: 36 })
  })
})
