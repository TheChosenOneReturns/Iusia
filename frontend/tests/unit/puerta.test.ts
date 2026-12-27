import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cruzarPuerta, cuadrosDelCruce, medirPuerta, type Puerta } from '../../src/lib/puerta'

const puerta = { x: 374, y: 608, ancho: 60, alto: 196 }
const pantallas: [string, number, number, Puerta][] = [
  ['computadora', 1440, 810, puerta],
  ['pantalla muy ancha', 2560, 1080, { x: 666, y: 810, ancho: 78, alto: 260 }],
  ['teléfono', 390, 844, { x: 195, y: 270, ancho: 40, alto: 128 }],
  ['teléfono acostado', 844, 390, { x: 422, y: 330, ancho: 86, alto: 275 }],
]
const escala = (cuadro: Keyframe) => Number(/scale\(([\d.]+)\)/.exec(String(cuadro.transform))![1])
/** El valor de un cuadro en un momento del cruce, con el anterior y el siguiente. */
const opacidad = (cuadros: Keyframe[], momento: number) => {
  const i = cuadros.findIndex((c) => c.offset! >= momento)
  const [a, b] = [cuadros[Math.max(0, i - 1)], cuadros[i]]
  const parte = b.offset === a.offset ? 1 : (momento - a.offset!) / (b.offset! - a.offset!)
  return Number(a.opacity) + (Number(b.opacity) - Number(a.opacity)) * parte
}
/** Las medidas con las que `movimiento.css` dibuja la luz, en partes del lado mayor de la pantalla. */
const css = readFileSync('src/styles/movimiento.css', 'utf8')
const regla = css.slice(css.indexOf('::view-transition-group(claro) {'))
const [ancho, alto, claro] = [...regla.matchAll(/(?:inline|block)-size: ([\d.]+)vmax/g)].map((m) => Number(m[1]) / 100)
const pareja = Number(/--l\) (\d+)%/.exec(regla)![1]) / 100

afterEach(() => {
  document.body.innerHTML = ''
  vi.unstubAllGlobals()
  delete document.documentElement.dataset.cruce
})

describe('Entrar y salir por la puerta del palacio (DESIGN.md §9.3)', () => {
  it('la fachada se acerca sin volver atrás, y no tanto como para verse borrosa', () => {
    const escalas = cuadrosDelCruce(puerta, 1440, 810).fachada.map(escala)
    expect(escalas[0]).toBe(1)
    expect(escalas).toEqual([...escalas].sort((a, b) => a - b))
    expect(escalas.at(-1)).toBeLessThanOrEqual(5)
  })

  it.each(pantallas)('en %s, la fachada le deja su lugar a la aplicación recién cuando la luz tapa todo', (_, W, H, donde) => {
    const { luz, claro: abre, relevo } = cuadrosDelCruce(donde, W, H)
    const cambio = relevo.find((c) => c.opacity === 0)!.offset!
    const tapada = luz.filter((c) => c.offset! <= cambio).at(-1)!
    expect(tapada.opacity).toBe(1)
    expect(opacidad(relevo, cambio - 0.03)).toBeGreaterThan(0.99)
    // Las cuatro esquinas quedan dentro de la parte en que la luz es casi pareja (el css llega un poco más allá de `pareja`).
    const lado = Math.max(W, H)
    const [a, b] = [ancho, alto].map((medida) => (medida / 2) * lado * escala(tapada) * (pareja + 0.06))
    for (const [cx, cy] of [[0, 0], [W, 0], [0, H], [W, H]]) {
      expect(((cx - donde.x) / a) ** 2 + ((cy - donde.y) / b) ** 2).toBeLessThanOrEqual(1)
    }
    // Y la que se abre ya está puesta, de borde a borde, antes de que la primera se vaya.
    const puesta = abre.filter((c) => c.offset! <= cambio).at(-1)!
    expect(puesta.opacity).toBe(1)
    const alcance = (claro / 2) * lado * escala(puesta)
    expect(alcance).toBeGreaterThan(Math.max(donde.x, W - donde.x, donde.y, H - donde.y))
  })

  it('la aplicación termina en su tamaño justo y sin nada adelante', () => {
    const { adentro, luz, claro: abre, relevo } = cuadrosDelCruce(puerta, 1440, 810)
    expect(escala(adentro.at(-1)!)).toBe(1)
    for (const capa of [luz, abre, relevo]) expect(capa.at(-1)).toMatchObject({ offset: 1, opacity: 0 })
    for (const capa of [adentro, luz, abre, relevo]) {
      const momentos = capa.map((c) => c.offset!)
      expect(momentos).toEqual([...momentos].sort((a, b) => a - b))
    }
  })

  it('mide la puerta del palacio y, si no se dibujó, usa el lugar donde estaría', () => {
    expect(medirPuerta()).toMatchObject({ x: window.innerWidth * 0.26 })
    document.body.innerHTML = '<span class="palacio-puerta"></span>'
    document.querySelector('.palacio-puerta')!.getBoundingClientRect = () => ({ left: 100, top: 200, width: 40, height: 120 }) as DOMRect
    expect(medirPuerta()).toEqual({ x: 120, y: 260, ancho: 40, alto: 120 })
    // Con el teléfono acostado queda debajo de la pantalla: se cruza por el borde.
    document.querySelector('.palacio-puerta')!.getBoundingClientRect = () => ({ left: 100, top: window.innerHeight + 50, width: 40, height: 120 }) as DOMRect
    expect(medirPuerta().y).toBe(window.innerHeight)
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
      expect(captura.pause).toHaveBeenCalledTimes(5)
      expect(document.documentElement.dataset.cruce).toBe('espera')
      pasar(16)
      // La placa de video tardó en preparar la pantalla: la calma se cuenta de nuevo.
      pasar(500)
      for (let i = 0; i < 5; i++) pasar(16)
      expect(captura.play).not.toHaveBeenCalled()
      pasar(16)
      expect(captura.play).toHaveBeenCalledTimes(5)
      expect(document.documentElement.dataset.cruce).toBeUndefined()
      // Al terminar se sueltan: si no, la transición siguiente heredaría sus medidas.
      soltar!()
      expect(captura.cancel).toHaveBeenCalledTimes(5)
    } finally {
      delete (document.documentElement as { animate?: unknown }).animate
      vi.mocked(performance.now).mockRestore()
    }
  })
})
