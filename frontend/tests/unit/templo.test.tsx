import { describe, expect, it } from 'vitest'
import { render } from '@testing-library/react'
import { TemploIusia } from '../../src/components/brand/templo/TemploIusia'

describe('El templo del acceso (DESIGN.md §11.1)', () => {
  it('es decoración: la lámina no se anuncia y el SVG no toma el foco', () => {
    const { container } = render(<TemploIusia animar />)
    expect(container.querySelector('.templo-lamina')).toHaveAttribute('aria-hidden', 'true')
    expect(container.querySelector('svg.templo')).toHaveAttribute('focusable', 'false')
  })

  it('se construye solo cuando se le pide; si no, aparece construido y con su capa iluminada', () => {
    const { container, rerender } = render(<TemploIusia animar />)
    expect(container.querySelector('svg')).toHaveAttribute('data-animar')
    // Mientras se construye, la capa iluminada todavía no está (repintaba todo dos veces por cuadro).
    expect(container.querySelector('.templo-capa-luz')).toBeNull()
    rerender(<TemploIusia key="otra" animar={false} />)
    expect(container.querySelector('svg')).not.toHaveAttribute('data-animar')
    expect(container.querySelector('.templo-capa-luz')).not.toBeNull()
    expect(container.querySelector('.templo-lamina')).toHaveAttribute('data-construido')
  })

  it('es fiel a la animación de Figma: el medallón, las estrellas y el cartel siguen', () => {
    const { container } = render(<TemploIusia animar />)
    expect(container.querySelector('ellipse[rx="362"]')).not.toBeNull()
    expect(container.querySelectorAll('.templo-star-twinkle')).toHaveLength(9)
    expect(container.querySelector('.templo-chispas')).not.toBeNull()
  })

  it('suma las alas del palacio con sus ventanas en arco', () => {
    const { container } = render(<TemploIusia animar={false} />)
    // Siete ventanas por ala, en la capa grabada y en la iluminada.
    expect(container.querySelectorAll('path[d*="A12 12"]').length).toBeGreaterThanOrEqual(14)
  })

  it('se detiene con la pestaña oculta', () => {
    const { container } = render(<TemploIusia animar pausado />)
    expect(container.querySelector('.templo-lamina')).toHaveAttribute('data-pausado')
  })
})
