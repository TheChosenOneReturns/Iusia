import { describe, expect, it } from 'vitest'
import { largoTramo, piezasDeLaObra } from '../../src/components/brand/palacio/dibujo'
import { PALACIO } from '../../src/components/brand/palacio/obra'
import type { Obra } from '../../src/components/brand/palacio/tipos'

const obra: Obra = {
  ancho: 100,
  alto: 100,
  fases: [
    { id: 'guias', inicio: 0, duracion: 1, guia: true, trazos: [{ ancho: 0.9, largo: 200, d: 'M0 50L100 50M50 0L50 100' }] },
    {
      id: 'columna', inicio: 1, duracion: 2, guia: false,
      trazos: [
        { ancho: 0.9, largo: 300, d: 'M10 0L10 100M20 0L20 100M30 0L30 100' },
        { ancho: 1.4, largo: 40, d: 'M0 0L10 0L10 10L0 10Z' },
        { ancho: 2.2, largo: 300, d: 'M5 0L5 150M35 0L35 150' },
      ],
    },
  ],
}

describe('El dibujo del palacio', () => {
  it('mide cada tramo de polilínea, con el cierre', () => {
    expect(largoTramo('M0 0L3 4')).toBe(5)
    expect(largoTramo('M0 0L10 0L10 10L0 10Z')).toBe(40)
  })

  it('cada contorno con luz es una pieza propia, y el rayado va de a pasadas de hasta veinticuatro líneas', () => {
    const piezas = piezasDeLaObra(obra)
    // Dos guías, dos contornos largos con luz, el rectángulo corto en su pasada y una pasada con el rayado.
    expect(piezas).toHaveLength(6)
    expect(piezas.filter(({ conLuz }) => conLuz).every(({ d }) => (d.match(/M/g) ?? []).length === 1)).toBe(true)
    const rayado = piezas.find(({ ancho, guia }) => ancho === 0.9 && !guia)!
    expect(rayado.d.match(/M/g)).toHaveLength(3)
    expect(rayado.conLuz).toBe(false)

    const palacio = piezasDeLaObra(PALACIO)
    expect(palacio.every(({ d }) => (d.match(/M/g) ?? []).length <= 24)).toBe(true)
    // Pocas piezas y pocas luces, aunque el palacio tiene más de tres mil líneas: con más, un equipo lento se trababa.
    const lineas = PALACIO.fases.flatMap(({ trazos }) => trazos).reduce((suma, { d }) => suma + (d.match(/M/g) ?? []).length, 0)
    expect(lineas).toBeGreaterThan(3500)
    expect(palacio.length).toBeLessThan(450)
    expect(palacio.filter(({ conLuz }) => conLuz).length).toBeLessThan(220)
  })

  it('una fase con luz traza cada línea sola y con su luz, aunque sea fina: la gloria del frontón', () => {
    const conGloria: Obra = {
      ...obra,
      fases: [{ id: 'gloria', inicio: 5, duracion: 1.5, guia: false, luz: true, trazos: [{ ancho: 0.9, largo: 300, d: 'M50 40L50 0M40 40L20 0M60 40L80 0' }] }],
    }
    const piezas = piezasDeLaObra(conGloria)
    expect(piezas).toHaveLength(3)
    expect(piezas.every(({ conLuz, guia }) => conLuz && !guia)).toBe(true)

    const gloria = PALACIO.fases.find(({ id }) => id === 'gloria')
    expect(gloria?.luz).toBe(true)
    // La gloria llega cuando el sello termina de grabarse.
    const sello = PALACIO.fases.find(({ id }) => id === 'sello')!
    expect(gloria!.inicio).toBeGreaterThanOrEqual(sello.inicio)
  })

  it('traza primero los contornos y después el rayado, dentro de la ventana de la fase', () => {
    const columna = piezasDeLaObra(obra).filter(({ guia }) => !guia)
    const contornos = columna.filter(({ ancho }) => ancho >= 1.4)
    const rayado = columna.filter(({ ancho }) => ancho < 1.4)

    // Los de más grosor primero; ninguno termina después del 60 % de la ventana.
    expect(contornos.map(({ ancho }) => ancho)).toEqual([2.2, 2.2, 1.4])
    expect(contornos[0].inicio).toBe(1)
    expect(Math.max(...contornos.map(({ inicio, duracion }) => inicio + duracion))).toBeLessThanOrEqual(1 + 2 * 0.6 + 1e-9)
    // El rayado empieza al 30 % y termina con la fase.
    expect(Math.min(...rayado.map(({ inicio }) => inicio))).toBeCloseTo(1.6)
    expect(Math.max(...rayado.map(({ inicio, duracion }) => inicio + duracion))).toBeLessThanOrEqual(3 + 1e-9)
    // El frente avanza en el orden del dibujo.
    const inicios = contornos.map(({ inicio }) => inicio)
    expect(inicios).toEqual([...inicios].sort((a, b) => a - b))
    expect(new Set(inicios).size).toBe(inicios.length)
  })

  it('pone luz solo en las guías y en los contornos largos', () => {
    const piezas = piezasDeLaObra(obra)
    expect(piezas.filter(({ guia }) => guia).every(({ conLuz }) => conLuz)).toBe(true)
    expect(piezas.filter(({ ancho, guia }) => !guia && ancho < 1.4).some(({ conLuz }) => conLuz)).toBe(false)
    // Los contornos de 150 unidades llevan luz; el rectángulo de 40 es corto y no. Ninguna línea dura menos de lo que
    // se ve como parpadeo.
    expect(piezas.filter(({ ancho }) => ancho === 2.2).every(({ conLuz }) => conLuz)).toBe(true)
    expect(piezas.find(({ ancho }) => ancho === 1.4)?.conLuz).toBe(false)
    expect(Math.min(...piezas.map(({ duracion }) => duracion))).toBeGreaterThanOrEqual(0.22)
  })
})
