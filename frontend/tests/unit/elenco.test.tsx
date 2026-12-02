import { describe, expect, it } from 'vitest'
import { render } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import haberResult from '../../../contracts/ejemplos/haber-inicial.resultado.json'
import type { components } from '../../src/api/schema'
import { Elenco, Personaje } from '../../src/components/elenco/Elenco'
import { StateIllustration } from '../../src/components/ui/StateIllustration'
import { HaberInicialPage } from '../../src/features/haber-inicial/HaberInicialPage'

describe('Elenco de Iusia (DESIGN.md §10.6)', () => {
  it('cada personaje expone su ánimo y su gesto, y es decorativo salvo que tenga etiqueta', () => {
    const { container, rerender } = render(<Personaje quien="bruno" animo="pensando" gesto="calcula" />)
    const svg = container.querySelector('svg.personaje')!
    expect(svg).toHaveAttribute('data-quien', 'bruno')
    expect(svg).toHaveAttribute('data-animo', 'pensando')
    expect(svg).toHaveAttribute('data-gesto', 'calcula')
    expect(svg).toHaveAttribute('aria-hidden', 'true')

    rerender(<Personaje quien="ines" animo="festejando" label="Inés festeja" />)
    expect(container.querySelector('svg.personaje')).toHaveAttribute('role', 'img')
    // Al festejar los ojos son arcos contentos: no hay círculos de ojos.
    expect(container.querySelector('.ojos')).toBeNull()
  })

  it('el grupo tiene a los cinco y no se anuncia', () => {
    const { container } = render(<Elenco />)
    const elenco = container.querySelector('svg.elenco')!
    expect(elenco).toHaveAttribute('aria-hidden', 'true')
    expect([...elenco.querySelectorAll('.personaje')].map((g) => g.getAttribute('data-quien')).sort())
      .toEqual(['bruno', 'elsa', 'folio', 'ines', 'ramiro'])
  })

  it('los estados usan su personaje y conservan el dibujo de línea para colores forzados', () => {
    const { container } = render(<StateIllustration name="expediente-vacio" size={100} />)
    expect(container.querySelector('.personaje')).toHaveAttribute('data-quien', 'folio')
    expect(container.querySelector('.personaje')).toHaveAttribute('data-gesto', 'saluda')
    expect(container.querySelector('.state-art-linea')).toBeInTheDocument()
  })

  it('Folio festeja un cálculo nuevo y, al volver, queda contento sin festejo', () => {
    const result = { ...(haberResult.value as components['schemas']['HaberInicialResultado']) }
    const first = render(<MemoryRouter><HaberInicialPage calculation={{ result }} /></MemoryRouter>)
    expect(first.container.querySelector('.verdict-folio')).toHaveAttribute('data-animo', 'festejando')
    first.unmount()
    const again = render(<MemoryRouter><HaberInicialPage calculation={{ result }} /></MemoryRouter>)
    expect(again.container.querySelector('.verdict-folio')).toHaveAttribute('data-animo', 'feliz')
  })
})
