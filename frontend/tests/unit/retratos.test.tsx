import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import { Avatar } from '../../src/components/ui/Avatar'
import { retratoPorDefecto, retratos, setRetrato, useMiRetrato } from '../../src/lib/retrato'

function Mio({ id }: { id: string }) {
  const retrato = useMiRetrato(id)
  return <Avatar nombre="Laura Ficticia" retrato={retrato} />
}

describe('Retratos grabados de la cuenta (DESIGN.md §3.3.3)', () => {
  afterEach(() => localStorage.clear())

  it('cada retrato tiene su grabado', () => {
    for (const { valor } of retratos) {
      if (valor !== 'iniciales') expect(existsSync(resolve(`src/assets/grabados/retrato-${valor}.svg`)), String(valor)).toBe(true)
    }
  })

  it('a cada persona le toca siempre el mismo retrato si no eligió', () => {
    expect(retratoPorDefecto('usr-01')).toBe(retratoPorDefecto('usr-01'))
    for (const id of ['usr-01', 'usr-02', 'abc', '']) expect([1, 2, 3, 4, 5, 6]).toContain(retratoPorDefecto(id))
  })

  it('el avatar dibuja el retrato y guarda las iniciales para los colores forzados', () => {
    const { container } = render(<Avatar nombre="Laura Ficticia" retrato={4} />)
    const avatar = container.querySelector('.avatar')
    expect(avatar).toHaveAttribute('data-retrato', '4')
    expect(avatar).toHaveAttribute('aria-hidden', 'true')
    expect(avatar).toHaveTextContent('LF')
  })

  it('lo que elige la persona se recuerda en el equipo, por cuenta', () => {
    const { container } = render(<><Mio id="usr-01" /><Mio id="usr-02" /></>)
    act(() => setRetrato('usr-01', 'iniciales'))
    const [mio, otro] = container.querySelectorAll('.avatar')
    expect(mio).not.toHaveAttribute('data-retrato')
    expect(otro).toHaveAttribute('data-retrato', String(retratoPorDefecto('usr-02')))
    act(() => setRetrato('usr-01', 2))
    expect(container.querySelector('.avatar')).toHaveAttribute('data-retrato', '2')
    expect(screen.getAllByText('LF')).toHaveLength(2)
  })
})
