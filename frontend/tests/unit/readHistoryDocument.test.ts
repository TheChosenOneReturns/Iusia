import { describe, expect, it } from 'vitest'
import { pdfError, ReadingError } from '../../src/features/caso/readHistoryDocument'

describe('Errores del lector de PDF', () => {
  it('si el worker de PDF.js no carga, dice que el archivo no tiene la culpa', () => {
    const traducido = pdfError(new Error('Setting up fake worker failed: "Failed to fetch dynamically imported module: /assets/pdf.worker.min.js".'))
    expect(traducido).toBeInstanceOf(ReadingError)
    expect((traducido as Error).message).toBe('No se pudo preparar el lector de PDF. Recargá la página y volvé a intentar: el problema no es el archivo.')
  })

  it('traduce la contraseña y deja pasar lo que no conoce', () => {
    const conClave = Object.assign(new Error('No password given'), { name: 'PasswordException' })
    expect((pdfError(conClave) as Error).message).toMatch(/^El PDF está protegido con contraseña/)
    const otro = new Error('algo interno')
    expect(pdfError(otro)).toBe(otro)
  })
})
