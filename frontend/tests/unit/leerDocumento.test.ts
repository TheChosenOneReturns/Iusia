import { describe, expect, it, vi } from 'vitest'
import { composeLines, leerDerecha, leerDocumento, ocrFragments, pdfError, ReadingError } from '../../src/lib/documentos/leerDocumento'

describe('Errores del lector de PDF', () => {
  it('si ya se canceló ni siquiera lee la firma del archivo', async () => {
    const controller = new AbortController()
    controller.abort()
    const archivo = new File(['%PDF-1.4'], 'ficticio.pdf', { type: 'application/pdf' })
    const leer = vi.spyOn(archivo, 'slice')
    const progreso = vi.fn()
    await expect(leerDocumento(archivo, progreso, controller.signal)).rejects.toMatchObject({ name: 'AbortError' })
    expect(leer).not.toHaveBeenCalled()
    expect(progreso).not.toHaveBeenCalled()
  })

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

describe('Lugar de cada renglón y páginas giradas (E2-01)', () => {
  it('el rectángulo de un renglón va en fracciones de la página, desde arriba a la izquierda', () => {
    const [arriba, abajo] = composeLines([
      { text: '06/2026', x: 100, y: 900, width: 50, height: 10 },
      { text: '1.500.000,00', x: 300, y: 900, width: 100, height: 10 },
      { text: '07/2026', x: 100, y: 100, width: 50, height: 10 },
    ], 1, 'texto', false, { ancho: 1000, alto: 1000 })
    expect(arriba.text).toBe('06/2026  1.500.000,00')
    expect(arriba.caja).toEqual({ izquierda: 0.1, arriba: expect.closeTo(0.09), ancho: expect.closeTo(0.3), alto: expect.closeTo(0.0125) })
    expect(abajo.caja!.arriba).toBeCloseTo(0.89)
  })

  it('una palabra con un recuadro de varios renglones no agranda el resaltado', () => {
    const fragmento = (text: string, x: number, height: number) => ({ text, x, y: 500, width: 60, height })
    const [renglon] = composeLines(
      [fragmento('EMPRESA', 100, 10), fragmento('C', 200, 90), fragmento('06/2026', 300, 10), fragmento('1.500.000,00', 400, 11)],
      1, 'ocr', true, { ancho: 1000, alto: 1000 },
    )
    expect(renglon.text).toBe('EMPRESA  C  06/2026  1.500.000,00')
    expect(renglon.caja!.alto).toBeLessThan(0.02)
    expect(renglon.caja!.ancho).toBeCloseTo(0.36)
  })

  const palabra = (texto: string, conf: number, top: number, dePie = false) => `5\t1\t1\t1\t1\t1\t10\t${top}\t${dePie ? 20 : 80}\t${dePie ? 80 : 20}\t${conf}\t${texto}`
  const hoja = (conf: number, dePie = false, palabras = 20) =>
    ocrFragments(Array.from({ length: palabras }, (_, i) => palabra(`palabra${i}`, conf, i * 30, dePie)).join('\n'), 1000)

  it('en el OCR, la altura se cuenta igual que en un PDF', () => {
    const { fragments, confidence } = ocrFragments([palabra('HABER', 90, 100), palabra('MENSUAL', 80, 400)].join('\n'), 1000)
    expect(fragments.map(({ y }) => y)).toEqual([880, 580])
    expect(confidence).toBe(85)
    expect(composeLines(fragments, 1, 'ocr', true, { ancho: 1000, alto: 1000 })[0].caja!.arriba).toBeCloseTo(0.1)
  })

  // Lo que devuelve Tesseract con cada posición, medido con la misma hoja: de costado a la derecha se entiende, pero
  // con las palabras de pie; a la izquierda y cabeza abajo, no se entiende.
  it.each([
    ['derecha', hoja(92), 0, [0]],
    ['acostada hacia la derecha', hoja(90, true), 270, [0, 270]],
    ['acostada hacia la izquierda', hoja(26, true), 90, [0, 90]],
    ['cabeza abajo', hoja(27), 180, [0, 180]],
    ['sin palabras, hasta que una posición se entiende', hoja(0, false, 0), 270, [0, 90, 270]],
  ])('una foto %s se endereza leyendo lo mínimo', async (_, primera, giro, posiciones) => {
    const leer = vi.fn(async (posicion: number) => (posicion === 0 ? primera : posicion === giro ? hoja(92) : hoja(20)))
    expect((await leerDerecha(leer)).giro).toBe(giro)
    expect(leer.mock.calls.map(([posicion]) => posicion)).toEqual(posiciones)
  })

  it('si ninguna posición se entiende mejor, queda la original', async () => {
    expect((await leerDerecha(async () => hoja(30))).giro).toBe(0)
  })
})
