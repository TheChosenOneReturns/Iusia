import { describe, expect, it } from 'vitest'
import {
  claveDe, formatDiferencia, formatDiferenciaDePaso, formatValor, formatValorDePaso, nombreDeRuta,
} from '../../src/features/casos/diferencias'

describe('Presentación de las diferencias entre constancias (T-63)', () => {
  it('nombra cada dato por su ruta, con el período o el orden de la lista', () => {
    expect(nombreDeRuta('tramos_sentencia[0].hasta')).toBe('Tramos de la sentencia › 1.º › Hasta')
    expect(nombreDeRuta('cobrado[2024-03].monto')).toBe('Haberes cobrados › 03/2024 › Monto')
    expect(nombreDeRuta('totales.total')).toBe('Totales › Total')
    expect(nombreDeRuta('advertencias[]')).toBe('Advertencias')
    expect(nombreDeRuta('anios_con_aportes')).toBe('Años con aportes')
    expect(claveDe('cobrado[2024-03].monto')).toBe('monto')
  })

  it('da formato a cada valor según lo que es, sin convertirlo en número', () => {
    expect(formatValor('532751.21')).toBe('$ 532.751,21')
    expect(formatValor('2024-06')).toBe('06/2024')
    expect(formatValor('2026-11-30')).toBe('30/11/2026')
    expect(formatValor('1.93', 'movilidad')).toBe('1,93 %')
    expect(formatValor('2.084719', 'coeficiente_interes')).toBe('2,084719')
    expect(formatValor(true)).toBe('Sí')
    expect(formatValor(null)).toBe('—')
    expect(formatValor([])).toBe('Ninguno')
    expect(formatValor('ley_27426')).toBe('ley_27426')
    expect(formatValor('99999999999999999.99')).toBe('$ 99.999.999.999.999.999,99')
  })

  it('escribe el signo de la diferencia que informó la API, sin restar', () => {
    expect(formatDiferencia('246931.57')).toBe('+ $ 246.931,57')
    expect(formatDiferencia('-15431.40')).toBe('− $ 15.431,40')
    expect(formatDiferencia('0.00')).toBe('$ 0,00')
    expect(formatDiferencia('0.25', 'variacion_acumulada')).toBe('+ 0,25 p. p.')
    expect(formatDiferencia('-12')).toBe('− 12')
    expect(formatDiferencia('0.000123')).toBe('+ 0,000123')
  })

  it('los pasos usan su unidad: pesos, porcentaje, años o coeficiente', () => {
    expect(formatValorDePaso('329469.31', 'pesos')).toBe('$ 329.469,31')
    expect(formatValorDePaso('1272.79', 'porcentaje')).toBe('1.272,79 %')
    expect(formatValorDePaso('35', 'anios')).toBe('35 años')
    expect(formatValorDePaso('16', 'texto')).toBe('16')
    expect(formatDiferenciaDePaso('6165.08', 'pesos')).toBe('+ $ 6.165,08')
    expect(formatDiferenciaDePaso('-1.50', 'coeficiente')).toBe('− 1,50')
    expect(formatDiferenciaDePaso('2', 'anios')).toBe('+ 2 años')
  })
})
