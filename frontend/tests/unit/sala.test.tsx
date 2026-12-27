import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AppRoutes } from '../../src/App'
import { Carteles } from '../../src/features/acceso/Carteles'
import { sonar } from '../../src/lib/sonido'
import { showToast } from '../../src/lib/toast'
import { createMockRepositorio, MOCK_CUENTA } from '../../src/lib/casos/mock'

vi.mock('../../src/lib/sonido', async (original) => ({ ...await original<typeof import('../../src/lib/sonido')>(), sonar: vi.fn() }))

const ingreso = () => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={['/ingresar']}><AppRoutes repositorio={createMockRepositorio({ latencia: [0, 0] })} /></MemoryRouter>
  </QueryClientProvider>,
)

beforeEach(() => {
  sessionStorage.clear()
  vi.mocked(sonar).mockClear()
})
afterEach(() => localStorage.removeItem('iusia-sonido'))

describe('La sala del acceso (DESIGN.md §11.1)', () => {
  it('muestra solo el nombre y los carteles, y no suena al llegar', async () => {
    const { container } = ingreso()
    expect(await screen.findByRole('heading', { name: 'Ingresar' })).toBeInTheDocument()
    expect(container).not.toHaveTextContent('Cálculos previsionales con trazabilidad')
    expect(container.querySelectorAll('.cartel')).toHaveLength(3)
    // Todo lo de la izquierda es dibujo: el lector de pantalla va derecho al formulario.
    expect(container.querySelector('.acceso-tinta')).toHaveAttribute('aria-hidden', 'true')
    expect(sonar).not.toHaveBeenCalled()
  })

  it('si no se admite, el mazo llama al orden y la tarjeta queda sellada hasta que se corrige', async () => {
    const persona = userEvent.setup()
    const { container } = ingreso()
    await persona.type(await screen.findByLabelText('Correo'), 'nadie@ejemplo.test')
    await persona.type(screen.getByLabelText('Contraseña'), 'no-es-esta')
    await persona.click(screen.getByRole('button', { name: 'Ingresar' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('El correo o la contraseña no coinciden.')
    expect(container.querySelector('.sala-mazo')).toHaveAttribute('data-hace', 'rechaza')
    expect(container.querySelector('.acceso-resuelto')).toHaveTextContent('No ha lugar')
    expect(sonar).toHaveBeenCalledWith('orden', expect.anything())
    await persona.type(screen.getByLabelText('Contraseña'), '1')
    expect(container.querySelector('.acceso-resuelto')).toBeNull()
  })

  it('con los campos vacíos suena una sola vez', async () => {
    ingreso()
    await userEvent.click(await screen.findByRole('button', { name: 'Ingresar' }))
    expect(screen.getByLabelText('Correo')).toBeInvalid()
    expect(vi.mocked(sonar).mock.calls.filter(([que]) => que === 'orden')).toHaveLength(1)
  })

  it('al admitir suena el golpe con la sala, y entra', async () => {
    const persona = userEvent.setup()
    ingreso()
    await persona.type(await screen.findByLabelText('Correo'), MOCK_CUENTA.correo)
    await persona.type(screen.getByLabelText('Contraseña'), MOCK_CUENTA.contrasena)
    await persona.click(screen.getByRole('button', { name: 'Ingresar' }))
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Ingresar' })).toBeNull(), { timeout: 8000 })
    expect(sonar).toHaveBeenCalledWith('admision', expect.anything())
    expect(sonar).not.toHaveBeenCalledWith('orden', expect.anything())
  }, 15_000)

  it('los sonidos se apagan desde el acceso, y es la misma preferencia de la cuenta', async () => {
    ingreso()
    const boton = await screen.findByRole('button', { name: 'Sonidos de la sala' })
    expect(boton).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(boton)
    expect(boton).toHaveAttribute('aria-pressed', 'false')
    expect(localStorage.getItem('iusia-sonido')).toBe('apagado')
  })
})

describe('Los carteles', () => {
  const alFrente = (container: HTMLElement) => container.querySelector('[data-lugar="0"]')!.getAttribute('data-cartel')

  it('pasan al terminar su tiempo o al tocarlos, y vuelven a empezar', () => {
    const { container } = render(<Carteles pasan />)
    expect(alFrente(container)).toBe('haber')
    // jsdom no conoce las animaciones: React escucha el nombre con prefijo.
    act(() => { container.querySelector('[data-activa]')!.dispatchEvent(new Event('webkitAnimationEnd', { bubbles: true })) })
    expect(alFrente(container)).toBe('movilidad')
    expect(container.querySelector('[data-cartel="haber"]')).toHaveAttribute('data-paso')
    act(() => container.querySelector<HTMLElement>('.carteles-pila')!.click())
    expect(alFrente(container)).toBe('trazabilidad')
    act(() => container.querySelector<HTMLElement>('.carteles-pila')!.click())
    expect(alFrente(container)).toBe('haber')
    expect(sonar).toHaveBeenCalledWith('foja')
  })

  it('dan tres vueltas y quedan quietos', () => {
    const { container } = render(<Carteles pasan />)
    for (let i = 0; i < 9; i++) {
      expect(container.querySelector('.carteles')).toHaveAttribute('data-pasan')
      act(() => container.querySelector<HTMLElement>('.carteles-pila')!.click())
    }
    expect(container.querySelector('.carteles')).not.toHaveAttribute('data-pasan')
    expect(alFrente(container)).toBe('haber')
  })
})

describe('Cómo suena cada aviso', () => {
  it.each([['success', 'sello'], ['info', 'aviso'], ['error', 'orden']] as const)('%s: %s', (tono, sonido) => {
    act(() => { showToast('Un aviso', tono) })
    expect(sonar).toHaveBeenCalledWith(sonido)
  })
})
