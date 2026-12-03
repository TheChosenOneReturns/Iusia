import { describe, expect, it } from 'vitest'
import { render, waitFor } from '@testing-library/react'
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

  it('el grupo tiene a los cuatro y no se anuncia', () => {
    const { container } = render(<Elenco />)
    const elenco = container.querySelector('svg.elenco')!
    expect(elenco).toHaveAttribute('aria-hidden', 'true')
    expect([...elenco.querySelectorAll('.personaje')].map((g) => g.getAttribute('data-quien')).sort())
      .toEqual(['bruno', 'elsa', 'ines', 'ramiro'])
  })

  it('los estados usan su personaje y su escena, y conservan el dibujo de línea para colores forzados', async () => {
    const { container, rerender } = render(<StateIllustration name="expediente-vacio" size={100} />)
    // Mientras llega el chunk del elenco, la reserva ya tiene el tamaño y los datos del personaje.
    const personaje = container.querySelector('.personaje')!
    expect(personaje).toHaveAttribute('data-quien', 'ines')
    expect(personaje).toHaveAttribute('data-gesto', 'saluda')
    expect(personaje).toHaveAttribute('data-escena', 'bienvenida')
    expect(personaje).toHaveAttribute('width', String(Math.round(100 * 160 / 172)))
    await waitFor(() => expect(container.querySelector('.personaje .esc-arco')).toBeInTheDocument())
    expect(container.querySelector('.state-art-linea')).toBeInTheDocument()

    // En la espera chica no hay escena: solo Bruno con su calculadora.
    rerender(<StateIllustration name="loader-expediente" size={56} />)
    expect(container.querySelector('.personaje')).not.toHaveAttribute('data-escena')
    expect(container.querySelector('.esc-arco')).toBeNull()
  })

  it('la entrada de una escena se ve una vez: al volver, el personaje ya está', () => {
    const first = render(<Personaje quien="ramiro" animo="preocupado" escena="conexion" />)
    expect(first.container.querySelector('.personaje')).not.toHaveAttribute('data-entrada')
    first.unmount()
    const again = render(<Personaje quien="ramiro" animo="preocupado" escena="conexion" />)
    expect(again.container.querySelector('.personaje')).toHaveAttribute('data-entrada', 'no')
  })

  it('Elsa festeja un cálculo nuevo y, al volver, queda contenta sin festejo', () => {
    const result = { ...(haberResult.value as components['schemas']['HaberInicialResultado']) }
    const first = render(<MemoryRouter><HaberInicialPage calculation={{ result }} /></MemoryRouter>)
    expect(first.container.querySelector('.verdict-elenco')).toHaveAttribute('data-animo', 'festejando')
    expect(first.container.querySelector('.verdict-elenco')).toHaveAttribute('data-quien', 'elsa')
    first.unmount()
    const again = render(<MemoryRouter><HaberInicialPage calculation={{ result }} /></MemoryRouter>)
    expect(again.container.querySelector('.verdict-elenco')).toHaveAttribute('data-animo', 'feliz')
  })
})
