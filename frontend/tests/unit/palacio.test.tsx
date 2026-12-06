import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, render } from '@testing-library/react'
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

  it('cada trazo se dibuja con su demora, en pocas rutas (sin canvas ni capas extra)', () => {
    const { container } = render(<PalacioEnObra animar />)
    const trazos = container.querySelectorAll('svg.palacio path')
    expect(trazos.length).toBeGreaterThan(40)
    expect(trazos.length).toBeLessThan(200)
    expect(container.querySelector('canvas')).toBeNull()
    for (const trazo of trazos) expect(trazo).toHaveAttribute('pathLength', '1')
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

    it('cada trazo lleva su luz mientras se construye, y las luces se van al terminar', () => {
      vi.useFakeTimers()
      conMovimiento(false)
      const { container } = render(<PalacioEnObra animar />)
      const base = container.querySelectorAll('svg.palacio path').length
      const luces = container.querySelectorAll('svg.palacio-luces .palacio-luz')
      expect(luces.length).toBe(base * 2)
      for (const luz of luces) {
        const fraccion = Number((luz as SVGPathElement).style.getPropertyValue('--luz'))
        expect(fraccion).toBeGreaterThan(0)
        expect(fraccion).toBeLessThanOrEqual(0.6)
      }
      const fin = Math.max(...PALACIO.fases.map((f) => f.inicio + f.duracion))
      act(() => vi.advanceTimersByTime((fin + 0.5) * 1000))
      expect(container.querySelector('svg.palacio-luces')).toBeNull()
      expect(container.querySelectorAll('svg.palacio path')).toHaveLength(base)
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
