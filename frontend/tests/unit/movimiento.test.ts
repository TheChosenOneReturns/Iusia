import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  CLAVE_MOVIMIENTO,
  adornosPermitidos,
  equipoModesto,
  iniciarMovimiento,
  medirCuadros,
  medirNavegacion,
  modoMovimiento,
  reiniciarMovimientoParaTests,
  suscribirMovimiento,
} from '../../src/lib/movimiento'

/** Un `requestAnimationFrame` que avanza a mano: cada cuadro llega con el tiempo que diga el test. */
function cuadrosManuales() {
  let pendiente: FrameRequestCallback | undefined
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
    pendiente = cb
    return 1
  })
  return {
    /** Entrega cuadros separados por los huecos dados, empezando en `desde`. */
    pasar(huecos: number[], desde = 1000) {
      let t = desde
      pendiente?.(t)
      for (const hueco of huecos) {
        t += hueco
        const cb = pendiente
        pendiente = undefined
        cb?.(t)
      }
    },
  }
}

const sinPreferencia = () => vi.stubGlobal('matchMedia', (consulta: string) => ({ matches: false, media: consulta }))

beforeEach(() => {
  reiniciarMovimientoParaTests()
  window.localStorage.clear()
  vi.spyOn(performance, 'now').mockReturnValue(0)
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  reiniciarMovimientoParaTests()
  window.localStorage.clear()
})

describe('Modo liviano (DESIGN.md §15.5)', () => {
  it('reconoce un equipo modesto por sus núcleos, su memoria o el ahorro de datos', () => {
    const equipo = (extra: Record<string, unknown>) => ({ hardwareConcurrency: 8, ...extra }) as unknown as Navigator
    expect(equipoModesto(equipo({}))).toBe(false)
    expect(equipoModesto(equipo({ hardwareConcurrency: 2 }))).toBe(true)
    expect(equipoModesto(equipo({ deviceMemory: 2 }))).toBe(true)
    expect(equipoModesto(equipo({ deviceMemory: 8 }))).toBe(false)
    expect(equipoModesto(equipo({ connection: { saveData: true } }))).toBe(true)
  })

  it('ocho tirones mientras algo se mueve lo activan, lo marcan en la raíz y lo recuerdan', () => {
    sinPreferencia()
    const cuadros = cuadrosManuales()
    const oyente = vi.fn()
    suscribirMovimiento(oyente)
    expect(adornosPermitidos()).toBe(true)

    medirCuadros(10_000)
    cuadros.pasar([16, 16, 120, 16, 90, 200, 16, 75, 60, 16, 300, 16, 110, 70])

    expect(modoMovimiento()).toBe('liviano')
    expect(adornosPermitidos()).toBe(false)
    expect(document.documentElement.dataset.movimiento).toBe('liviano')
    expect(oyente).toHaveBeenCalledTimes(1)
    const guardado = JSON.parse(window.localStorage.getItem(CLAVE_MOVIMIENTO)!)
    expect(guardado.modo).toBe('liviano')
    expect(guardado.hasta).toBeGreaterThan(Date.now())
  })

  it('un equipo fluido o una ventana que el sistema dejó de dibujar no cuentan como lentos', () => {
    sinPreferencia()
    const cuadros = cuadrosManuales()
    medirCuadros(60_000)
    // Cuadros parejos y huecos de un segundo (la pantalla apagada o la ventana tapada).
    cuadros.pasar([...Array(200).fill(16), ...Array(20).fill(1000), ...Array(5).fill(60)])
    expect(modoMovimiento()).toBe('completo')
    expect(window.localStorage.getItem(CLAVE_MOVIMIENTO)).toBeNull()
  })

  it('al navegar, solo los cuadros de más de 100 ms cuentan, y se suman entre navegaciones', () => {
    sinPreferencia()
    const cuadros = cuadrosManuales()
    medirNavegacion()
    // Armar la pantalla nueva: cuadros de 50 a 100 ms que el modo liviano no evitaría.
    cuadros.pasar([16, 80, 16, 90, 16, 70, 16, 80, 16, 60, 95, 85, 16], 0)
    expect(modoMovimiento()).toBe('completo')
    // Cuatro tirones de verdad en una navegación y cuatro en la siguiente: ocho.
    vi.mocked(performance.now).mockReturnValue(5000)
    medirNavegacion()
    cuadros.pasar([16, 150, 16, 150, 16, 150, 16, 150, 16], 5000)
    expect(modoMovimiento()).toBe('completo')
    vi.mocked(performance.now).mockReturnValue(10_000)
    medirNavegacion()
    cuadros.pasar([16, 150, 16, 150, 16, 150, 16, 150, 16], 10_000)
    expect(modoMovimiento()).toBe('liviano')
  })

  it('con movimiento reducido no mide nada: ya no hay adornos animados', () => {
    vi.stubGlobal('matchMedia', (consulta: string) => ({ matches: consulta.includes('reduce'), media: consulta }))
    const raf = vi.fn()
    vi.stubGlobal('requestAnimationFrame', raf)
    medirCuadros(8000)
    expect(raf).not.toHaveBeenCalled()
    expect(adornosPermitidos()).toBe(false)
  })

  it('al arrancar usa lo recordado si sigue vigente; vencido, lo borra y vuelve a medir', () => {
    sinPreferencia()
    vi.spyOn(navigator, 'hardwareConcurrency', 'get').mockReturnValue(8)
    const raf = vi.fn()
    vi.stubGlobal('requestAnimationFrame', raf)

    window.localStorage.setItem(CLAVE_MOVIMIENTO, JSON.stringify({ modo: 'liviano', hasta: Date.now() + 60_000 }))
    iniciarMovimiento()
    expect(modoMovimiento()).toBe('liviano')
    expect(raf).not.toHaveBeenCalled()

    reiniciarMovimientoParaTests()
    window.localStorage.setItem(CLAVE_MOVIMIENTO, JSON.stringify({ modo: 'liviano', hasta: Date.now() - 1 }))
    iniciarMovimiento()
    expect(modoMovimiento()).toBe('completo')
    expect(window.localStorage.getItem(CLAVE_MOVIMIENTO)).toBeNull()
    expect(raf).toHaveBeenCalledTimes(1)
  })

  it('«completo» recordado deja todo animado sin medir, aunque el equipo sea modesto', () => {
    sinPreferencia()
    vi.spyOn(navigator, 'hardwareConcurrency', 'get').mockReturnValue(2)
    const raf = vi.fn()
    vi.stubGlobal('requestAnimationFrame', raf)
    window.localStorage.setItem(CLAVE_MOVIMIENTO, JSON.stringify({ modo: 'completo', hasta: Date.now() + 60_000 }))
    iniciarMovimiento()
    medirNavegacion()
    expect(modoMovimiento()).toBe('completo')
    expect(raf).not.toHaveBeenCalled()
  })

  it('un equipo modesto arranca liviano sin medir y sin recordarlo', () => {
    sinPreferencia()
    vi.spyOn(navigator, 'hardwareConcurrency', 'get').mockReturnValue(2)
    iniciarMovimiento()
    expect(modoMovimiento()).toBe('liviano')
    expect(window.localStorage.getItem(CLAVE_MOVIMIENTO)).toBeNull()
  })
})
