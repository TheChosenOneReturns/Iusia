import { interestSchema, issuesByPath } from '../../src/features/calculadoras/calculatorDrafts'
import { erroresPorCampo } from '../../src/lib/erroresPorCampo'

describe('Errores por campo', () => {
  it('de un campo con varios errores queda el primero', () => {
    expect(erroresPorCampo([
      { path: ['importes', 0, 'fecha'], message: 'Ingresá una fecha válida.' },
      { path: ['importes', 0, 'fecha'], message: 'La fecha no puede ser posterior a la de liquidación.' },
      { path: ['tasa'], message: 'Elegí una tasa.' },
    ])).toEqual({ 'importes.0.fecha': 'Ingresá una fecha válida.', tasa: 'Elegí una tasa.' })
  })

  it('una fecha mal escrita pide corregirla, no compararla con otra', () => {
    const leido = interestSchema.safeParse({ fecha_liquidacion: '2026-11-30', importes: [{ fecha: 'x', monto: '1000', concepto: '' }], tasa: 'pasiva_bcra' })
    expect(leido.success).toBe(false)
    expect(issuesByPath(leido.error!.issues)).toEqual({ 'importes.0.fecha': 'Ingresá una fecha válida.' })
  })
})
