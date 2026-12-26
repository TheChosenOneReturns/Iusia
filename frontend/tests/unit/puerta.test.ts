import { afterEach, describe, expect, it, vi } from 'vitest'
import { cruzarPuerta, cuadrosDelCruce, huecoDeLaPuerta, medirPuerta } from '../../src/lib/puerta'

const W = 1440
const H = 810
const puerta = { x: 374, y: 608, ancho: 60, alto: 196 }
const escala = (cuadro: Keyframe) => Number(/scale\(([\d.]+)\)/.exec(String(cuadro.transform))![1])
const bordes = (cuadro: Keyframe) => [...String(cuadro.clipPath).matchAll(/([\d.]+)px/g)].map((m) => Number(m[1]))

afterEach(() => {
  document.body.innerHTML = ''
  vi.unstubAllGlobals()
  delete document.documentElement.dataset.cruce
})

describe('Entrar y salir por la puerta del palacio (DESIGN.md §9.3)', () => {
  it('la fachada se acerca hasta que no queda nada de ella a la vista', () => {
    const { fachada } = cuadrosDelCruce(puerta, W, H)
    const escalas = fachada.map(escala)
    expect(escalas[0]).toBe(1)
    expect(escalas).toEqual([...escalas].sort((a, b) => a - b))
    const final = escalas.at(-1)!
    for (const [centro, medida, lado] of [[puerta.x, puerta.ancho, W], [puerta.y, puerta.alto, H]]) {
      expect(centro - (medida / 2) * final).toBeLessThan(0)
      expect(centro + (medida / 2) * final).toBeGreaterThan(lado)
    }
  })

  it('al salir, el recorte de la aplicación mide siempre lo que la puerta de la fachada', () => {
    const { fachada, recorte } = cuadrosDelCruce(puerta, W, H)
    recorte.forEach((cuadro, i) => {
      const [arriba, derecha, abajo, izquierda] = bordes(cuadro)
      const fondo = escala(cuadro)
      const enPantalla = (x: number) => puerta.x + (x - puerta.x) * fondo
      const enAltura = (y: number) => H + (y - H) * fondo
      const media = (medida: number) => (medida / 2) * escala(fachada[i])
      expect(enPantalla(izquierda)).toBeCloseTo(Math.max(enPantalla(0), puerta.x - media(puerta.ancho)), 0)
      expect(enPantalla(W - derecha)).toBeCloseTo(Math.min(enPantalla(W), puerta.x + media(puerta.ancho)), 0)
      expect(enAltura(arriba)).toBeCloseTo(Math.max(enAltura(0), puerta.y - media(puerta.alto)), 0)
      expect(enAltura(H - abajo)).toBeCloseTo(Math.min(H, puerta.y + media(puerta.alto)), 0)
    })
    expect(bordes(recorte.at(-1)!)).toEqual([0, 0, 0, 0])
  })

  it('lo de adentro ya ocupa toda la pantalla cuando el hueco toca los bordes', () => {
    const { fachada, adentro } = cuadrosDelCruce(puerta, W, H)
    fachada.forEach((cuadro, i) => {
      if (puerta.x - (puerta.ancho / 2) * escala(cuadro) <= 0) expect(escala(adentro[i])).toBe(1)
    })
  })

  it('mide la puerta del palacio y, si no se dibujó, usa el lugar donde estaría', () => {
    expect(medirPuerta()).toMatchObject({ x: window.innerWidth * 0.26 })
    document.body.innerHTML = '<span class="palacio-puerta"></span>'
    document.querySelector('.palacio-puerta')!.getBoundingClientRect = () => ({ left: 100, top: 200, width: 40, height: 120 }) as DOMRect
    expect(medirPuerta()).toEqual({ x: 120, y: 260, ancho: 40, alto: 120 })
    expect(huecoDeLaPuerta(medirPuerta())).toContain('100.0px 200.0px, 100.0px 320.0px, 140.0px 320.0px, 140.0px 200.0px')
  })

  it('espera a que el navegador termine de pintar y recién ahí avanza', () => {
    let ahora = 0
    const cuadros: FrameRequestCallback[] = []
    vi.spyOn(performance, 'now').mockImplementation(() => ahora)
    vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => cuadros.push(f))
    const pasar = (ms: number) => { ahora += ms; cuadros.shift()!(ahora) }
    const captura = { pause: vi.fn(), play: vi.fn(), cancel: vi.fn() }
    document.documentElement.animate = vi.fn(() => captura) as unknown as Element['animate']
    try {
      const soltar = cruzarPuerta('entrar', puerta)
      expect(captura.pause).toHaveBeenCalledTimes(2)
      expect(document.documentElement.dataset.cruce).toBe('espera')
      pasar(16)
      // La placa de video tardó en preparar la pantalla: la calma se cuenta de nuevo.
      pasar(500)
      for (let i = 0; i < 5; i++) pasar(16)
      expect(captura.play).not.toHaveBeenCalled()
      pasar(16)
      expect(captura.play).toHaveBeenCalledTimes(2)
      expect(document.documentElement.dataset.cruce).toBeUndefined()
      // Al terminar se sueltan: si no, la transición siguiente heredaría sus medidas.
      soltar!()
      expect(captura.cancel).toHaveBeenCalledTimes(2)
    } finally {
      delete (document.documentElement as { animate?: unknown }).animate
      vi.mocked(performance.now).mockRestore()
    }
  })
})
