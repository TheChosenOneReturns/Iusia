import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import movilidad from '../../../contracts/ejemplos/movilidad.resultado.json'
import { EncabezadoDeHoja } from '../../src/components/layout/EncabezadoDeHoja'
import { conCaso, movementReport } from '../../src/features/exportacion/reportData'

/** E1-08: suelto, un papel o una planilla tienen que decir de qué caso son. */
describe('De qué caso es lo que se entrega', () => {
  it('el encabezado de cada hoja lleva el caso, el resultado y la fecha, también en las apaisadas', () => {
    const { container } = render(<EncabezadoDeHoja caso="Expediente 12" titulo="Movilidad" />)
    const css = container.querySelector('style')!.textContent!
    expect(css.match(/Iusia · Expediente 12/g)).toHaveLength(2)
    expect(css).toContain('@page iusia-wide')
    expect(css).toMatch(/Movilidad · emitido el \d{1,2} de \p{L}+ de \d{4}/u)
  })

  it('un nombre no puede cerrar el texto ni agregar reglas', () => {
    const { container } = render(<EncabezadoDeHoja caso={'Caso"; } body { display: none } \\'} titulo="Movilidad" />)
    const css = container.querySelector('style')!.textContent!
    expect(css).not.toContain('Caso"')
    expect(css).toContain('Caso\\22 ; } body { display: none } \\5c ')
    expect(render(<EncabezadoDeHoja titulo="Movilidad" />).container.querySelector('style')!.textContent).toContain('Caso sin guardar')
  })

  it('el resumen de la planilla dice el caso, la emisión y la moneda, sin tocar las otras hojas', () => {
    const informe = movementReport(movilidad.value as never, undefined, false)
    const con = conCaso(informe, 'Expediente 12')
    expect(con.sheets[0].rows.slice(0, 5).map(([concepto]) => concepto)).toEqual(['Caso', 'Emitido', 'Moneda', 'Informe', 'Versión de datos'])
    expect(con.sheets[0].rows[0][1]).toBe('Expediente 12')
    expect(con.sheets.slice(1)).toEqual(informe.sheets.slice(1))
    expect(conCaso(informe, undefined).sheets[0].rows[0][1]).toBe('Caso sin guardar')
  })
})
