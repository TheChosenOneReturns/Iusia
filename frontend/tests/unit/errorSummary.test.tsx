import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ErrorSummary } from '../../src/components/ui/ErrorSummary'

function Form({ errors }: { errors: Record<string, string> }) {
  return (
    <form>
      <ErrorSummary errors={errors} title="Revisá estos campos antes de seguir" />
      <label htmlFor="alta">Período de alta *</label>
      <input id="alta" aria-invalid={Boolean(errors.alta)} aria-describedby={errors.alta ? 'alta-error' : undefined} />
      {errors.alta && <p id="alta-error">{errors.alta}</p>}
      <input id="importe" aria-label="Importe percibido 3" aria-invalid={Boolean(errors.importe)} aria-describedby={errors.importe ? 'importe-error' : undefined} />
      {errors.importe && <p id="importe-error">{errors.importe}</p>}
    </form>
  )
}

describe('Resumen de errores', () => {
  it('nombra cada campo con problema y lleva a él', async () => {
    const user = userEvent.setup()
    render(<Form errors={{ alta: 'Ingresá un período AAAA-MM válido.', importe: 'Ingresá un importe.' }} />)

    const summary = screen.getByRole('group', { name: 'Revisá estos campos antes de seguir (2)' })
    expect(summary.className).toContain('error-summary-floating')
    expect(document.querySelector('form')).not.toContainElement(summary)
    const link = screen.getByRole('link', { name: 'Período de alta' })
    expect(summary).toContainElement(link)
    expect(screen.getByRole('link', { name: 'Importe percibido 3' })).toBeInTheDocument()

    await user.click(link)
    expect(document.getElementById('alta')).toHaveFocus()

    await user.click(screen.getByRole('button', { name: 'Cerrar aviso de errores' }))
    expect(screen.queryByRole('group', { name: /Revisá estos campos/ })).not.toBeInTheDocument()
  })
})
