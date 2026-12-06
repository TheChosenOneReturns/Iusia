import { describe, expect, it } from 'vitest'
import { render } from '@testing-library/react'
import { PalacioEnObra } from '../../src/components/brand/palacio/PalacioEnObra'
import { PALACIO } from '../../src/components/brand/palacio/obra'

describe('El palacio que se construye en el acceso (DESIGN.md §11.1)', () => {
  it('es decoración y se graba solo cuando se le pide', () => {
    const { container, rerender } = render(<PalacioEnObra animar />)
    expect(container.querySelector('.palacio-obra')).toHaveAttribute('aria-hidden', 'true')
    expect(container.querySelector('svg.palacio')).toHaveAttribute('data-animar')
    rerender(<PalacioEnObra animar={false} />)
    expect(container.querySelector('svg.palacio')).not.toHaveAttribute('data-animar')
  })

  it('cada trazo se dibuja con su demora, en pocas rutas (sin canvas ni capas extra)', () => {
    const { container } = render(<PalacioEnObra animar />)
    const trazos = container.querySelectorAll('path')
    expect(trazos.length).toBeGreaterThan(40)
    expect(trazos.length).toBeLessThan(200)
    expect(container.querySelector('canvas')).toBeNull()
    for (const trazo of trazos) expect(trazo).toHaveAttribute('pathLength', '1')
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
