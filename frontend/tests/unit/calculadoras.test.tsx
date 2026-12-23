import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import interesesRequest from '../../../contracts/ejemplos/intereses.solicitud.json'
import interesesResult from '../../../contracts/ejemplos/intereses.resultado.json'
import actualizacionRequest from '../../../contracts/ejemplos/actualizacion.solicitud.json'
import actualizacionResult from '../../../contracts/ejemplos/actualizacion.resultado.json'
import { InterestResults, UpdateResults } from '../../src/features/calculadoras/CalculadorasPage'
import {
  MAX_IMPORTES, importInterestRows, importUpdateRows, offeredUpdateSeries, parseInterest, parseUpdate, updateExample, updateSeries,
  type InterestResult, type UpdateResult,
} from '../../src/features/calculadoras/calculatorDrafts'
import { interestReport, updateReport } from '../../src/features/exportacion/reportData'
import salariosRequest from '../../../contracts/ejemplos/actualizacion-salarios.solicitud.json'
import salariosResult from '../../../contracts/ejemplos/actualizacion-salarios.resultado.json'

// T-81: calculadoras de intereses y actualización contra los ejemplos dorados de T-79.

const issues = (parsed: { success: boolean; error?: { issues: { path: PropertyKey[]; message: string }[] } }) =>
  parsed.success ? [] : parsed.error!.issues.map(({ path, message }) => [path.join('.'), message])

describe('T-81 · solicitudes', () => {
  it('arma la solicitud de intereses como el ejemplo del contrato', () => {
    const value = interesesRequest.value
    const parsed = parseInterest({
      fecha_liquidacion: value.fecha_liquidacion,
      importes: value.importes.map((importe, id) => ({ id, concepto: '', ...importe })),
    })
    expect(parsed.success && parsed.data).toEqual(value)
  })

  it('valida las fechas, los importes y el máximo como la API', () => {
    const parsed = parseInterest({
      fecha_liquidacion: '2026-11-30',
      importes: [
        { id: 0, fecha: '2026-12-01', monto: '1000' },
        { id: 1, fecha: '2026-01-31', monto: '0' },
      ],
    })
    expect(issues(parsed)).toEqual(expect.arrayContaining([
      ['importes.0.fecha', 'La fecha no puede ser posterior a la de liquidación.'],
      ['importes.1.monto', 'El importe debe ser mayor a cero.'],
    ]))
    const muchos = Array.from({ length: MAX_IMPORTES + 1 }, (_, id) => ({ id, fecha: '2026-01-31', monto: '1' }))
    expect(issues(parseInterest({ fecha_liquidacion: '2026-11-30', importes: muchos })))
      .toContainEqual(['importes', `Hasta ${MAX_IMPORTES} importes.`])
  })

  it('arma la solicitud de actualización como el ejemplo del contrato', () => {
    const value = actualizacionRequest.value
    const parsed = parseUpdate({
      serie: 'ipc',
      periodo_destino: value.periodo_destino,
      importes: value.importes.map((importe, id) => ({ id, concepto: '', ...importe })),
    })
    expect(parsed.success && parsed.data).toEqual(value)
    expect(issues(parseUpdate({ serie: '', periodo_destino: '2026-10', importes: [{ id: 0, periodo: '2020-01', monto: '1' }] })))
      .toContainEqual(['serie', 'Elegí la serie.'])
  })

  it('lee las planillas pegadas con fechas, meses e importes como los escribe una persona', () => {
    expect(importInterestRows('31/03/2024\t100.000,00\tDiferencia de marzo\n15/01/2026\t25000')).toEqual([
      { fecha: '2024-03-31', monto: '100000.00', concepto: 'Diferencia de marzo' },
      { fecha: '2026-01-15', monto: '25000', concepto: '' },
    ])
    expect(importUpdateRows('01/2020\t10.000,00\tCuota')).toEqual([{ periodo: '2020-01', monto: '10000.00', concepto: 'Cuota' }])
  })
})

describe('T-81 · resultados', () => {
  it('muestra los intereses de cada importe y los totales que informa la API', () => {
    render(<MemoryRouter><InterestResults result={interesesResult.value as InterestResult} /></MemoryRouter>)
    const tabla = screen.getByRole('table', { name: 'Intereses de cada importe' })
    const filas = within(tabla).getAllByRole('row')
    expect(filas).toHaveLength(1 + 3 + 1)
    expect(filas[1]).toHaveTextContent('31/03/2024')
    expect(filas[1]).toHaveTextContent('1,970911')
    expect(filas[1]).toHaveTextContent('$ 97.091,10')
    expect(filas[4]).toHaveTextContent('$ 295.964,03')
    expect(screen.getByRole('heading', { name: 'Total con intereses' })).toBeInTheDocument()
  })

  it('muestra cada importe actualizado con el valor de la serie', () => {
    render(<MemoryRouter><UpdateResults result={actualizacionResult.value as UpdateResult} /></MemoryRouter>)
    const tabla = screen.getByRole('table', { name: 'Cada importe actualizado' })
    expect(within(tabla).getAllByRole('row')[1]).toHaveTextContent('$ 441.152,97')
    expect(within(tabla).getAllByRole('row')[1]).toHaveTextContent('4.311,53 %')
    expect(within(tabla).getAllByRole('row').at(-1)).toHaveTextContent('$ 983.973,72')
  })

  it('arma los Excel con los importes, los totales y la trazabilidad', () => {
    const intereses = interestReport(interesesResult.value as InterestResult, false)
    expect(intereses.sheets.map(({ name }) => name)).toEqual(['Resumen', 'Importes', 'Trazabilidad', 'Valores oficiales', 'Advertencias', 'Criterios'])
    expect(intereses.sheets[1].rows).toHaveLength(3 + 1)
    const actualizacion = updateReport(actualizacionResult.value as UpdateResult, false)
    expect(actualizacion.sheets[1].headers).toContain('Valor de la serie')
  })
})

describe('T-245 · todas las series del actualizador', () => {
  it('ofrece las seis que acepta la API, cada una con su cobertura', () => {
    expect([...offeredUpdateSeries].sort()).toEqual(Object.keys(updateSeries).sort())
    expect(updateSeries.salarios_indec.help).toContain('desde octubre 2016')
    expect(updateSeries.salarios_indec_2001.help).toContain('De octubre 2001 a octubre 2015')
    expect(updateSeries.salarios_indec_2001.help).toContain('usá un tramo Badaro en Movilidad')
  })

  it('arma la solicitud del índice de salarios como el ejemplo del contrato', () => {
    const value = salariosRequest.value
    for (const serie of offeredUpdateSeries) {
      const parsed = parseUpdate({ serie, periodo_destino: value.periodo_destino, importes: value.importes.map((importe, id) => ({ id, concepto: '', ...importe })) })
      expect(parsed.success && parsed.data).toEqual({ ...value, serie })
    }
  })

  it('el sello usa el nombre corto de la serie y el resultado, los valores de la API', () => {
    const { container } = render(<MemoryRouter><UpdateResults result={salariosResult.value as UpdateResult} /></MemoryRouter>)
    expect(container).toHaveTextContent('Salarios del INDEC de 12/2006')
    expect(container).not.toHaveTextContent('2001 a 2015 de 12/2006')
    const filas = within(screen.getByRole('table', { name: 'Cada importe actualizado' })).getAllByRole('row')
    expect(filas[1]).toHaveTextContent('88,57 %')
    expect(filas[1]).toHaveTextContent('$ 1.885,65')
    expect(filas.at(-1)).toHaveTextContent('$ 4.936,31')
  })

  it('en la demostración pide el ejemplo de la serie elegida', () => {
    expect(offeredUpdateSeries.map(updateExample)).toEqual([undefined, undefined, 'salarios_2001', 'salarios_2001', undefined, 'remuneraciones'])
  })
})
