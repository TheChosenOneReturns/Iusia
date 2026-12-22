import { describe, expect, it } from 'vitest'
import { contar, formatIsoDate, formatPeriodo, formatPesos } from '../../src/lib/format'
import { getApiEnvironment } from '../../src/lib/env'

describe('formatPesos (presentación pura sin cálculo flotante)', () => {
  it('formatea Decimal en string exacto estilo caso dorado del informe', () => {
    expect(formatPesos('1253182.22')).toBe('$ 1.253.182,22')
    expect(formatPesos('203182.22')).toBe('$ 203.182,22')
    expect(formatPesos('0')).toBe('$ 0,00')
  })

  it('conserva signo negativo en saldos o diferencias', () => {
    expect(formatPesos('-5000.5')).toBe('-$ 5.000,50')
  })

  it('devuelve Indeterminado ante entradas inválidas', () => {
    expect(formatPesos('sin-recibo')).toBe('Indeterminado')
  })
})

describe('contar', () => {
  it('la cantidad concuerda con la palabra', () => {
    expect([0, 1, 2].map((n) => contar(n, 'mes', 'meses'))).toEqual(['0 meses', '1 mes', '2 meses'])
  })
})

describe('formatIsoDate y formatPeriodo', () => {
  it('presenta fechas ISO AAAA-MM-DD como DD/MM/AAAA', () => {
    expect(formatIsoDate('2026-11-30')).toBe('30/11/2026')
  })

  it('presenta períodos AAAA-MM como MM/AAAA', () => {
    expect(formatPeriodo('2026-11')).toBe('11/2026')
  })
})

describe('getApiEnvironment', () => {
  it('detecta modo mock en puerto 4010 y modo backend en puerto 8000', () => {
    expect(getApiEnvironment('http://localhost:4010/')).toEqual({
      baseUrl: 'http://localhost:4010',
      mode: 'mock',
    })
    expect(getApiEnvironment('http://localhost:8000')).toEqual({
      baseUrl: 'http://localhost:8000',
      mode: 'backend',
    })
  })
})
