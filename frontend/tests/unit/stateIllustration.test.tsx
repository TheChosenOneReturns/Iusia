import { describe, expect, it } from 'vitest'
import { render } from '@testing-library/react'
import { PersonajeGrabado } from '../../src/components/brand/PersonajeGrabado'
import { StateIllustration } from '../../src/components/ui/StateIllustration'

describe('StateIllustration y PersonajeGrabado', () => {
  it('renderiza retratos grabados por capas sin personajes caricaturescos heredados', () => {
    const { container, rerender } = render(<StateIllustration name="expediente-vacio" size={112} />)
    const svg = container.querySelector('svg.state-art.personaje-grabado')
    expect(svg).not.toBeNull()
    expect(svg).toHaveClass('state-art-expediente-vacio', 'is-rol-letrado', 'is-estado-reposo')
    expect(svg).toHaveAttribute('data-rol', 'letrado')
    expect(svg).toHaveAttribute('data-estado', 'reposo')
    expect(svg).toHaveAttribute('data-insignia', 'folio')
    expect(svg).toHaveAttribute('aria-hidden', 'true')
    expect(svg?.querySelectorAll('[pathLength="100"]').length).toBeGreaterThanOrEqual(4)
    expect(container.querySelector('.personaje, .elenco')).toBeNull()

    rerender(<StateIllustration name="loader-expediente" size={58} />)
    const loader = container.querySelector('svg.state-art-loader-expediente.personaje-grabado')
    expect(loader).not.toBeNull()
    expect(loader).toHaveAttribute('data-rol', 'perito')
    expect(loader).toHaveAttribute('data-estado', 'calculando')
    expect(loader).toHaveAttribute('data-insignia', 'balanza')
    expect(container.querySelector('.personaje, .elenco')).toBeNull()

    rerender(<StateIllustration name="sin-coincidencias" size={88} />)
    const busqueda = container.querySelector('svg.state-art-sin-coincidencias.personaje-grabado')
    expect(busqueda).toHaveAttribute('data-estado', 'busqueda')
    expect(busqueda).toHaveAttribute('data-insignia', 'lupa')

    rerender(<StateIllustration name="sin-datos-periodo" size={88} />)
    expect(container.querySelector('svg.state-art-sin-datos-periodo')).toHaveAttribute('data-insignia', 'reloj')

    rerender(<StateIllustration name="sin-conexion" size={88} />)
    expect(container.querySelector('svg.state-art-sin-conexion')).toHaveAttribute('data-insignia', 'enchufe')

    rerender(<StateIllustration name="exportado" size={96} />)
    const exportado = container.querySelector('svg.state-art-exportado.personaje-grabado')
    expect(exportado).not.toBeNull()
    expect(exportado).toHaveAttribute('data-rol', 'previsionalista')
    expect(exportado).toHaveAttribute('data-estado', 'exito')
    expect(exportado).toHaveAttribute('data-insignia', 'tilde')
  })

  it('renderiza los 4 roles con contraste sobre tinta oscura y etiqueta accesible opcional', () => {
    const { container, rerender } = render(
      <PersonajeGrabado rol="letrado" estado="reposo" onInk label="Letrado de estudio" />,
    )
    let svg = container.querySelector('svg.personaje-grabado')
    expect(svg).toHaveClass('is-on-ink', 'is-rol-letrado')
    expect(svg).toHaveAttribute('role', 'img')
    expect(svg).toHaveAttribute('aria-label', 'Letrado de estudio')

    for (const rol of ['previsionalista', 'perito', 'consultante'] as const) {
      rerender(<PersonajeGrabado rol={rol} onInk />)
      svg = container.querySelector('svg.personaje-grabado')
      expect(svg).toHaveClass('is-on-ink', `is-rol-${rol}`)
      expect(svg?.querySelector('.pg-anteojos')).toBe(
        rol === 'perito' || rol === 'consultante' ? svg?.querySelector('.pg-anteojos') : null,
      )
    }
  })
})
