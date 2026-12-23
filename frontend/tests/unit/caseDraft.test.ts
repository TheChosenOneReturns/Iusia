import { describe, expect, it } from 'vitest'
import fixture from '../../../contracts/ejemplos/haber-inicial.solicitud.json'
import { detailsSchema, payDetailsSchema, prepareCase, servicesSchema } from '../../src/features/caso/caseDraft'
import { importPayRows, importServiceRows } from '../../src/features/caso/historyCsv'

describe('Solicitud de haber inicial', () => {
  const details = detailsSchema.parse(fixture.value)
  const services = servicesSchema.parse(fixture.value)

  it('conserva el caso dorado y emite los importes como texto decimal', () => {
    const pay = payDetailsSchema.parse({ modo: 'simulacion', promedio_actualizado: '2000000,0' })
    expect(prepareCase(details, services, pay)).toEqual(fixture.value)
  })

  it('conserva servicios sin aportes y omite montos ausentes', () => {
    const withoutContributions = servicesSchema.parse({
      servicios: [{ ...fixture.value.servicios[0], con_aportes: false }],
    })
    const pay = payDetailsSchema.parse({ modo: 'mensual', remuneraciones: [] })
    expect(prepareCase(details, withoutContributions, pay)).toMatchObject({ servicios: [{ con_aportes: false }] })
    expect(prepareCase(details, withoutContributions, pay)).not.toHaveProperty('remuneraciones')
  })

  it('rechaza fechas de calendario imposibles y períodos con fin anterior al inicio', () => {
    expect(detailsSchema.safeParse({ ...fixture.value, fecha_cese: '2026-02-29' }).success).toBe(false)
    expect(servicesSchema.safeParse({
      servicios: [{ desde: '2026-12-01', hasta: '2026-11-01', tipo: 'autonomo', con_aportes: true }],
    }).success).toBe(false)
  })

  it('preserva el importe exacto aunque sea superior al rango entero de JavaScript', () => {
    const pay = payDetailsSchema.parse({
      modo: 'mensual',
      remuneraciones: [{ periodo: '2026-10', monto: '9007199254740993,21', tipo: 'dependencia' }],
    })
    expect(prepareCase(details, services, pay).remuneraciones?.[0].monto).toBe('9007199254740993.21')
    expect(prepareCase(details, services, pay)).not.toHaveProperty('promedio_actualizado')
  })

  it('con remuneraciones pide el detalle de los 120 meses para el Excel; sin ellas, no (contrato T-85)', () => {
    const mensual = payDetailsSchema.parse({
      modo: 'mensual',
      remuneraciones: [{ periodo: '2026-10', monto: '850000', tipo: 'dependencia' }],
    })
    expect(prepareCase(details, services, mensual).detalle_promedio).toBe(true)
    expect(prepareCase(details, services, mensual)).not.toHaveProperty('modo_promedio')

    const diezAnios = payDetailsSchema.parse({
      modo: 'mensual',
      remuneraciones: [{ periodo: '2026-10', monto: '850000', tipo: 'dependencia' }],
      modo_promedio: 'ultimos_10_anios_calendario',
    })
    expect(prepareCase(details, services, diezAnios).modo_promedio).toBe('ultimos_10_anios_calendario')

    const simulacion = payDetailsSchema.parse({ modo: 'simulacion', promedio_actualizado: '2000000' })
    expect(prepareCase(details, services, simulacion)).not.toHaveProperty('detalle_promedio')
  })
})

describe('Importación de historia laboral', () => {
  it('acepta UTF-8 con BOM, separador regional y servicios simultáneos', () => {
    expect(importServiceRows(
      '\uFEFFdesde;hasta;tipo;con_aportes\r\n2026-10-01;2026-10-31;dependencia;sí\r\n2026-10-01;2026-10-31;autonomo;no\r\n',
    )).toEqual([
      { desde: '2026-10-01', hasta: '2026-10-31', tipo: 'dependencia', con_aportes: true },
      { desde: '2026-10-01', hasta: '2026-10-31', tipo: 'autonomo', con_aportes: false },
    ])
  })

  it('acepta un decimal entre comillas y aplica el tipo predeterminado del contrato', () => {
    expect(importPayRows('periodo,monto\n2026-10,"105000,25"\n')).toEqual([
      { periodo: '2026-10', monto: '105000.25', tipo: 'dependencia' },
    ])
  })

  it('rechaza columnas ambiguas y devuelve la fila del primer importe inválido', () => {
    expect(() => importPayRows('periodo,monto,monto\n2026-10,100,200\n')).toThrow('encabezados')
    expect(() => importPayRows('periodo;monto\n2026-10;100,25\n2026-11;1.20.50\n')).toThrow('Fila de remuneraciones 2')
  })

  it('lee lo que se pega desde una planilla: tabuladores, sin encabezado, MM/AAAA y separador de miles (T-66)', () => {
    expect(importPayRows('10/2026\t$ 1.250.000,50\n11/2026\t1,300,000.00\tAutónomo\n')).toEqual([
      { periodo: '2026-10', monto: '1250000.50', tipo: 'dependencia' },
      { periodo: '2026-11', monto: '1300000.00', tipo: 'autonomo' },
    ])
    expect(importServiceRows('01/03/1990\t31/12/1999\tRelación de dependencia\tSí\n')).toEqual([
      { desde: '1990-03-01', hasta: '1999-12-31', tipo: 'dependencia', con_aportes: true },
    ])
    expect(() => importPayRows('10/2026\t1000\tdependencia\t\textra\n')).toThrow('van periodo, monto')
    // La cuarta columna es la moneda (T-239).
    expect(() => importPayRows('10/2026\t1000\tdependencia\textra\n')).toThrow('Fila de remuneraciones 1: No reconocemos la moneda «extra».')
    expect(() => importPayRows('periodo\tmonto\n')).toThrow('no tiene filas')
  })
})
