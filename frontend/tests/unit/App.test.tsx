import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { AppRoutes } from '../../src/App'

describe('AppShell y navegación principal', () => {
  it('renderiza landmarks accesibles, skip-link y redirige a /caso con aria-current="page"', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <AppRoutes />
      </MemoryRouter>,
    )

    expect(
      screen.getByRole('link', { name: /saltar al contenido principal/i }),
    ).toBeInTheDocument()

    const nav = screen.getByRole('navigation', { name: 'Principal' })
    expect(nav).toBeInTheDocument()

    const activeLink = screen.getByRole('link', { name: 'Carga del caso' })
    expect(activeLink).toHaveAttribute('aria-current', 'page')

    expect(
      screen.getByRole('heading', {
        level: 1,
        name: /carga del caso e historia laboral/i,
      }),
    ).toBeInTheDocument()
  })

  it('navega a Haber inicial, actualiza document.title y muestra pasos trazables sin recalcular', async () => {
    const user = userEvent.setup()

    render(
      <MemoryRouter initialEntries={['/caso']}>
        <AppRoutes />
      </MemoryRouter>,
    )

    await user.click(screen.getByRole('link', { name: 'Haber inicial' }))

    expect(document.title).toBe('Haber inicial | Iusia')
    expect(screen.getByText('$ 1.253.182,22')).toBeInTheDocument()
    expect(
      screen.getByText(/Ley 24\.241 art\. 20 · Res\. ANSES 304\/2026 art\. 4/i),
    ).toBeInTheDocument()
  })
})
