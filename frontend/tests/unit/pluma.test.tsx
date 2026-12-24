import { render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Marcado } from '../../src/components/ui/Marcado'
import { cieloDe } from '../../src/features/inicio/cielo'
import { elegirAnimaciones, gestosPermitidos, modoMovimiento, reiniciarMovimientoParaTests } from '../../src/lib/movimiento'
import { trazar, vienePluma } from '../../src/lib/pluma'

const sistema = (reduce: boolean) => vi.stubGlobal('matchMedia', (consulta: string) => ({ matches: reduce && consulta.includes('reduce'), media: consulta }))

/** jsdom no anima: cada animación termina en el momento. */
function conAnimaciones() {
  const animar = vi.fn(() => ({ finished: Promise.resolve(), pause: vi.fn(), play: vi.fn(), cancel: vi.fn() }))
  Object.defineProperty(Element.prototype, 'animate', { configurable: true, writable: true, value: animar })
  return animar
}

beforeEach(() => {
  reiniciarMovimientoParaTests()
  window.localStorage.clear()
  sistema(false)
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  Reflect.deleteProperty(Element.prototype, 'animate')
  document.querySelectorAll('.pluma-suelta, .guia-pluma').forEach((el) => el.remove())
  reiniciarMovimientoParaTests()
  window.localStorage.clear()
})

describe('La pluma suelta (DESIGN.md §15.7)', () => {
  it('viene también en un equipo lento, y no con «Livianas», con movimiento reducido ni con la guía abierta', () => {
    conAnimaciones()
    vi.spyOn(navigator, 'hardwareConcurrency', 'get').mockReturnValue(2)
    elegirAnimaciones('automaticas')
    expect(modoMovimiento()).toBe('liviano')
    expect(vienePluma()).toBe(true)

    elegirAnimaciones('livianas')
    expect(gestosPermitidos()).toBe(false)
    expect(vienePluma()).toBe(false)

    elegirAnimaciones('completas')
    document.body.insertAdjacentHTML('beforeend', '<svg><g class="guia-pluma"></g></svg>')
    expect(vienePluma(), 'la guía usa la suya').toBe(false)
    document.querySelector('.guia-pluma')!.remove()
    sistema(true)
    expect(vienePluma()).toBe(false)
  })

  it('si no puede ubicar el trazo, la tinta se dibuja igual', async () => {
    conAnimaciones()
    const linea = document.createElementNS('http://www.w3.org/2000/svg', 'path') as SVGPathElement
    Object.assign(linea, { getScreenCTM: () => null })
    linea.style.strokeDashoffset = '1.02'
    await trazar(linea)
    expect(linea.style.strokeDashoffset).toBe('0')
  })
})

describe('Marcado', () => {
  it('no cambia lo que se lee y, sin animaciones, la tinta ya está', () => {
    sistema(true)
    const { container } = render(<h1><Marcado clave="Agenda">Agenda</Marcado></h1>)
    expect(screen.getByRole('heading', { name: 'Agenda' })).toBeVisible()
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
    expect(container.querySelector('path')!.style.strokeDashoffset).toBe('')
  })

  it('si la pantalla cambia antes de marcar, no queda la tinta escondida', () => {
    conAnimaciones()
    vi.useFakeTimers()
    const { container, unmount } = render(<Marcado espera={400}>Movilidad</Marcado>)
    const linea = container.querySelector('path')!
    expect(linea.style.strokeDashoffset).toBe('1.02')
    unmount()
    expect(linea.style.strokeDashoffset).toBe('0')
  })
})

describe('El cielo de Inicio', () => {
  it.each([[6, 'amanecer'], [12, 'dia'], [19, 'atardecer'], [23, 'noche'], [3, 'noche']] as const)('a las %i es %s', (hora, momento) => {
    const { momento: cual, estilo } = cieloDe(new Date(2026, 11, 23, hora))
    expect(cual).toBe(momento)
    const viaje = Number((estilo as Record<string, string>)['--viaje'])
    expect(viaje).toBeGreaterThanOrEqual(0)
    expect(viaje).toBeLessThanOrEqual(1)
  })
})
