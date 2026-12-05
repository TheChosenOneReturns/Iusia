import { act, render, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { Marca } from '../../src/components/brand/Marca'
import { Mazo } from '../../src/components/brand/Mazo'
import { golpeDeMazo, setSonidoActivo, sonidoActivo, useSonido } from '../../src/lib/sonido'

afterEach(() => localStorage.removeItem('iusia-sonido'))

describe('Identidad v5.4 (DESIGN.md §3.2 y §15.6)', () => {
  it('la marca es decorativa y se levanta solo cuando se pide', () => {
    const { container, rerender } = render(<Marca />)
    const svg = container.querySelector('svg.marca')!
    expect(svg).toHaveAttribute('aria-hidden', 'true')
    expect(svg).not.toHaveAttribute('data-animar')
    rerender(<Marca animar />)
    expect(container.querySelector('svg.marca')).toHaveAttribute('data-animar')
  })

  it('el mazo descansa y golpea cada vez que cambia `golpe`', () => {
    const { container, rerender } = render(<Mazo tamano={112} />)
    const mazo = container.querySelector<HTMLElement>('.mazo')!
    expect(mazo).toHaveAttribute('aria-hidden', 'true')
    expect(mazo).not.toHaveAttribute('data-golpe')
    // El martillo de Figma: estrado, eco y las tres piezas, escalados desde la escena de 448 px.
    expect(mazo.querySelectorAll('img')).toHaveLength(6)
    expect(mazo.style.getPropertyValue('--mazo-escala')).toBe('0.25')
    rerender(<Mazo tamano={112} golpe={1} />)
    expect(mazo).toHaveAttribute('data-golpe')
  })

  it('la preferencia de sonido se recuerda y avisa a quien la usa', () => {
    expect(sonidoActivo()).toBe(true)
    const { result } = renderHook(() => useSonido())
    act(() => setSonidoActivo(false))
    expect(result.current[0]).toBe(false)
    expect(localStorage.getItem('iusia-sonido')).toBe('apagado')
    act(() => result.current[1](true))
    expect(sonidoActivo()).toBe(true)
  })

  it('sin Web Audio el golpe no hace nada ni falla', () => {
    expect(() => golpeDeMazo({ demora: 0.38 })).not.toThrow()
  })
})
