import { describe, expect, it } from 'vitest'
import { render } from '@testing-library/react'
import { TemploIusia } from '../../src/components/brand/templo/TemploIusia'

describe('El templo de Inicio (DESIGN.md §11.2)', () => {
  it('es decoración: el SVG no se anuncia ni toma el foco', () => {
    const { container } = render(<TemploIusia animar />)
    const svg = container.querySelector('svg.templo')
    expect(svg).toHaveAttribute('aria-hidden', 'true')
    expect(svg).toHaveAttribute('focusable', 'false')
  })

  it('se construye solo cuando se le pide; si no, aparece terminado', () => {
    const { container, rerender } = render(<TemploIusia animar />)
    expect(container.querySelector('svg')).toHaveAttribute('data-animar')
    rerender(<TemploIusia animar={false} />)
    expect(container.querySelector('svg')).not.toHaveAttribute('data-animar')
  })

  it('no trae los aros de la animación original ni sus bucles', () => {
    const { container } = render(<TemploIusia animar />)
    // Las elipses del medallón (rx 344 y 362) y el círculo de proporción (r 186) quedaron afuera.
    expect(container.querySelector('ellipse[rx="362"], ellipse[rx="344"], circle[r="186"]')).toBeNull()
    expect(container.querySelector('.templo-star-twinkle')).toBeNull()
    // El cartel con IUSIA y las seis columnas siguen.
    expect(container.querySelectorAll('.templo-draw').length).toBeGreaterThan(40)
  })
})
