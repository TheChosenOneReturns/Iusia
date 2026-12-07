import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { encode } from 'uqr'
import { CodigoQr } from '../../src/components/ui/CodigoQr'
import { trazadoQr } from '../../src/lib/qr'

/** Vuelve a armar la matriz desde el trazado, para comprobar que el dibujo es exactamente el código. */
function matrizDelTrazado(d: string, lado: number): boolean[][] {
  const matriz = Array.from({ length: lado }, () => Array<boolean>(lado).fill(false))
  for (const [, x, y, ancho] of d.matchAll(/M(\d+) (\d+)h(\d+)v1h-\3z/g)) {
    for (let i = 0; i < Number(ancho); i++) matriz[Number(y)][Number(x) + i] = true
  }
  return matriz
}

describe('Código QR (§14)', () => {
  it('une los módulos contiguos de cada fila en un solo rectángulo', () => {
    expect(trazadoQr([
      [true, true, false, true],
      [false, false, false, false],
      [true, true, true, true],
    ])).toBe('M0 0h2v1h-2zM3 0h1v1h-1zM0 2h4v1h-4z')
  })

  it('dibuja exactamente la matriz que codifica el enlace, con su margen y su nombre', () => {
    const enlace = 'https://iusia.test/verificacion/K3V9Q2M8ZT4A-P8ZBS996'
    render(<CodigoQr valor={enlace} etiqueta="QR para verificar la constancia K3V9Q2M8ZT4A-P8ZBS996" />)

    const qr = screen.getByRole('img', { name: 'QR para verificar la constancia K3V9Q2M8ZT4A-P8ZBS996' })
    const esperado = encode(enlace, { ecc: 'M', border: 0 })
    expect(qr).toHaveAttribute('data-modulos', String(esperado.size))
    expect(qr).toHaveAttribute('viewBox', `-2 -2 ${esperado.size + 4} ${esperado.size + 4}`)
    const d = qr.querySelector('.codigo-qr-modulos')!.getAttribute('d')!
    expect(matrizDelTrazado(d, esperado.size)).toEqual(esperado.data)
  })
})
