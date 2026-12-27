import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, render } from '@testing-library/react'
import { piezasDeLaObra } from '../../src/components/brand/palacio/dibujo'
import { PalacioEnObra } from '../../src/components/brand/palacio/PalacioEnObra'
import { PALACIO } from '../../src/components/brand/palacio/obra'

describe('El palacio que se construye en el acceso (DESIGN.md §11.1)', () => {
  it('es decoración y se graba solo cuando se le pide', () => {
    const { container, rerender } = render(<PalacioEnObra animar />)
    expect(container.querySelector('.palacio-obra')).toHaveAttribute('aria-hidden', 'true')
    expect(container.querySelector('.palacio-obra')).toHaveAttribute('data-animar')
    rerender(<PalacioEnObra animar={false} />)
    expect(container.querySelector('.palacio-obra')).not.toHaveAttribute('data-animar')
  })

  it('terminado, son pocas rutas completas (sin canvas ni capas extra)', () => {
    const { container } = render(<PalacioEnObra animar={false} />)
    const trazos = container.querySelectorAll('svg.palacio path')
    expect(trazos.length).toBeGreaterThan(40)
    expect(trazos.length).toBeLessThan(200)
    expect(container.querySelector('canvas')).toBeNull()
    expect(container.querySelector('.palacio-pieza')).toBeNull()
  })

  it('el sello del frontón va en limpio: sus aros giran en su propia capa y brillan, también ya construido', () => {
    const { container } = render(<PalacioEnObra animar={false} />)
    const medallon = container.querySelector('.sello-capa .sello-medallon')!
    expect(medallon).not.toBeNull()
    // Las tres epitrocoides y el círculo del sello, como los grabó la obra.
    const aros = medallon.querySelectorAll('.sello-aro')
    expect(aros).toHaveLength(4)
    for (const aro of aros) {
      expect(aro.querySelector('.sello-rueda .sello-aro-linea')).not.toBeNull()
      expect(aro.querySelector('.sello-luz .sello-rueda .sello-aro-brillo')).not.toBeNull()
    }
    // Giran a su ritmo, alternando el sentido.
    expect([...aros].map((aro) => (aro as HTMLElement).style.getPropertyValue('--sentido'))).toEqual(['normal', 'reverse', 'normal', 'reverse'])
    // El cuadro del sello en el lienzo de 2400 × 900: 60 unidades alrededor de (640, 382), el eje del templo.
    expect(medallon.querySelector('svg')).toHaveAttribute('viewBox', '610 352 60 60')
  })

  describe('la luz que dibuja', () => {
    afterEach(() => {
      vi.useRealTimers()
      vi.unstubAllGlobals()
    })

    const conMovimiento = (reducido: boolean) => vi.stubGlobal('matchMedia', (consulta: string) => ({
      matches: reducido && consulta.includes('reduce'),
      media: consulta,
      addEventListener: () => {},
      removeEventListener: () => {},
    }))

    it('mientras se construye, cada línea es una pieza y los contornos llevan su cometa; al terminar, vuelven las rutas', () => {
      vi.useFakeTimers()
      conMovimiento(false)
      const { container } = render(<PalacioEnObra animar />)
      const piezas = piezasDeLaObra(PALACIO)
      const dibujadas = container.querySelectorAll('svg.palacio .palacio-pieza')
      expect(dibujadas).toHaveLength(piezas.length)
      for (const pieza of dibujadas) expect(pieza).toHaveAttribute('pathLength', '1')
      // Estela, núcleo y punta: tres capas por contorno con luz.
      const luces = container.querySelectorAll('svg.palacio-luces .palacio-luz')
      expect(luces.length).toBe(piezas.filter(({ conLuz }) => conLuz).length * 3)
      for (const luz of luces) {
        const fraccion = Number((luz as SVGPathElement).style.getPropertyValue('--luz'))
        expect(fraccion).toBeGreaterThan(0)
        expect(fraccion).toBeLessThanOrEqual(0.6)
      }
      const fin = Math.max(...piezas.map(({ inicio, duracion }) => inicio + duracion))
      act(() => vi.advanceTimersByTime((fin + 0.5) * 1000))
      expect(container.querySelector('svg.palacio-luces')).toBeNull()
      expect(container.querySelector('.palacio-pieza')).toBeNull()
      expect(container.querySelectorAll('svg.palacio path.palacio-trazo, svg.palacio path.palacio-guia').length)
        .toBe(PALACIO.fases.reduce((suma, fase) => suma + fase.trazos.length, 0))
    })

    it('sin movimiento, o si ya se construyó, no hay luces', () => {
      conMovimiento(true)
      const { container, rerender } = render(<PalacioEnObra animar />)
      expect(container.querySelector('svg.palacio-luces')).toBeNull()
      rerender(<PalacioEnObra animar={false} />)
      expect(container.querySelector('svg.palacio-luces')).toBeNull()
    })
  })

  it('cada trazo sabe cuánto mide, para la estela de su luz', () => {
    for (const fase of PALACIO.fases) for (const trazo of fase.trazos) expect(trazo.largo).toBeGreaterThan(0)
  })

  it('sigue el orden de una obra: trazado primero, el cielo al final, y sin cartel', () => {
    const fase = (id: string) => PALACIO.fases.find((f) => f.id === id)
    expect(fase('guias')?.guia).toBe(true)
    expect(fase('guias')!.inicio).toBeLessThan(fase('escalinata')!.inicio)
    expect(fase('escalinata')!.inicio).toBeLessThan(fase('fronton')!.inicio)
    const fin = Math.max(...PALACIO.fases.map((f) => f.inicio + f.duracion))
    expect(fase('cielo')!.inicio + fase('cielo')!.duracion).toBe(fin)
    expect(PALACIO.fases.some((f) => /cartel/i.test(f.id))).toBe(false)
  })
})
