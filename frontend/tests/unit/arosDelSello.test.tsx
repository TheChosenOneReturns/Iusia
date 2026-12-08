import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ArosDelSello } from '../../src/components/brand/ArosDelSello'

describe('Los aros del sello en el acceso (DESIGN.md §11.1)', () => {
  it('son los tres aros de la roseta, en dos fases cada uno, y solo decoración', () => {
    const { container } = render(<ArosDelSello animar={false} />)
    const aros = container.querySelector('.aros')!
    expect(aros).toHaveAttribute('aria-hidden', 'true')
    expect(container.querySelectorAll('.aro')).toHaveLength(3)
    expect(container.querySelectorAll('.aro-linea')).toHaveLength(6)
    // Cada aro tiene su copia clara para el brillo, que gira igual.
    expect(container.querySelectorAll('.aro-luz .aro-brillo')).toHaveLength(6)
  })

  it('cada aro gira a su ritmo, y el del medio al revés', () => {
    const { container } = render(<ArosDelSello animar={false} />)
    const ritmos = [...container.querySelectorAll<HTMLElement>('.aro')].map((aro) => [
      aro.style.getPropertyValue('--vuelta'), aro.style.getPropertyValue('--sentido'),
    ])
    expect(ritmos).toEqual([['90s', 'normal'], ['120s', 'reverse'], ['160s', 'normal']])
  })

  it('al llegar se trazan con un cometa en la punta; si ya se vieron, aparecen enteros', () => {
    const { container, rerender } = render(<ArosDelSello animar />)
    expect(container.querySelector('.aros')).toHaveAttribute('data-animar')
    expect(container.querySelectorAll('.aro-cometa')).toHaveLength(6)
    rerender(<ArosDelSello animar={false} />)
    expect(container.querySelector('.aros')).not.toHaveAttribute('data-animar')
    expect(container.querySelector('.aro-cometa')).toBeNull()
  })
})
