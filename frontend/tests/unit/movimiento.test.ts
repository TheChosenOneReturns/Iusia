import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  CLAVE_ANIMACIONES,
  CLAVE_MOVIMIENTO,
  adornosPermitidos,
  elegirAnimaciones,
  equipoModesto,
  iniciarMovimiento,
  medirCuadros,
  medirNavegacion,
  modoMovimiento,
  reiniciarMovimientoParaTests,
  suscribirMovimiento,
} from '../../src/lib/movimiento'

const avisar = vi.hoisted(() => vi.fn())
vi.mock('../../src/lib/toast', () => ({ showToast: avisar }))

/** Un `requestAnimationFrame` que avanza a mano: cada cuadro llega con el tiempo que diga el test. */
function cuadrosManuales() {
  let pendiente: FrameRequestCallback | undefined
  const raf = vi.fn((cb: FrameRequestCallback) => {
    pendiente = cb
    return 1
  })
  vi.stubGlobal('requestAnimationFrame', raf)
  return {
    raf,
    /** Entrega cuadros separados por los huecos dados, empezando en `desde`. */
    pasar(huecos: readonly number[], desde = 0) {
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

const sinPreferenciaDelSistema = () => vi.stubGlobal('matchMedia', (consulta: string) => ({ matches: false, media: consulta }))
const equipoNormal = () => vi.spyOn(navigator, 'hardwareConcurrency', 'get').mockReturnValue(8)
const repetir = (n: number, hueco: number) => Array<number>(n).fill(hueco)

beforeEach(() => {
  vi.useFakeTimers()
  vi.spyOn(performance, 'now').mockReturnValue(0)
  reiniciarMovimientoParaTests()
  window.localStorage.clear()
})

afterEach(() => {
  vi.useRealTimers()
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

  it('pasa a liviano si va lento buena parte del tiempo, lo marca en la raíz, avisa y lo recuerda por la jornada', () => {
    sinPreferenciaDelSistema()
    const cuadros = cuadrosManuales()
    const oyente = vi.fn()
    suscribirMovimiento(oyente)
    medirCuadros(8000)
    // Un equipo cuatro veces más lento: en cada medio segundo, uno de cada cinco cuadros tarda más de 45 ms.
    const lento = [25, 30, 28, 60, 32]
    cuadros.pasar(repetir(30, 0).flatMap(() => lento))
    expect(modoMovimiento(), 'todavía no hay seis segundos medidos').toBe('completo')
    cuadros.pasar(repetir(10, 0).flatMap(() => lento), 5250)

    expect(modoMovimiento()).toBe('liviano')
    expect(adornosPermitidos()).toBe(false)
    expect(document.documentElement.dataset.movimiento).toBe('liviano')
    expect(oyente).toHaveBeenCalled()
    // No se apagan en silencio: se avisa y se puede volver atrás.
    const [mensaje, tono, accion] = avisar.mock.lastCall!
    expect([mensaje, tono, accion.label]).toEqual(['Esta computadora va lenta: los dibujos quedan quietos por hoy.', 'info', 'Animarlos igual'])
    const { hasta } = JSON.parse(window.localStorage.getItem(CLAVE_MOVIMIENTO)!)
    expect(hasta - Date.now()).toBeLessThanOrEqual(10 * 60 * 60 * 1000)
    accion.onClick()
    expect(modoMovimiento()).toBe('completo')
  })

  it('una carga pesada no hace lento a un equipo rápido: la primera visita con `npm run dev` (2026-12-15)', () => {
    sinPreferenciaDelSistema()
    const cuadros = cuadrosManuales()
    medirCuadros(8000)
    // El servidor compila y la página se congela dos segundos; después, todo va fluido.
    cuadros.pasar([703, 600, 485, 176, 91, ...repetir(1000, 6)])
    expect(modoMovimiento()).toBe('completo')
    expect(window.localStorage.getItem(CLAVE_MOVIMIENTO)).toBeNull()
  })

  it('una ventana que el sistema dejó de dibujar no cuenta', () => {
    sinPreferenciaDelSistema()
    const cuadros = cuadrosManuales()
    medirCuadros(60_000)
    // Un cuadro por segundo con la ventana tapada, y cinco segundos lentos: no llega a doce tramos.
    cuadros.pasar([...repetir(40, 1000), ...repetir(50, 100)])
    expect(modoMovimiento()).toBe('completo')
  })

  it('los cuadros de las navegaciones se suman entre sí', () => {
    sinPreferenciaDelSistema()
    const cuadros = cuadrosManuales()
    const navegar = (desde: number) => {
      vi.mocked(performance.now).mockReturnValue(desde)
      medirNavegacion()
      cuadros.pasar(repetir(16, 100), desde)
    }
    // Cada navegación trae tres tramos: con cuatro navegaciones lentas hay doce.
    for (const desde of [0, 10_000, 20_000]) {
      navegar(desde)
      expect(modoMovimiento()).toBe('completo')
    }
    navegar(30_000)
    expect(modoMovimiento()).toBe('liviano')
  })

  it('al arrancar espera a que la página cargue y borra lo que guardó la primera versión', () => {
    sinPreferenciaDelSistema()
    equipoNormal()
    const { raf } = cuadrosManuales()
    window.localStorage.setItem('iusia-movimiento', JSON.stringify({ modo: 'liviano', hasta: Date.now() + 864e5 }))
    iniciarMovimiento()
    expect(modoMovimiento()).toBe('completo')
    expect(window.localStorage.getItem('iusia-movimiento')).toBeNull()
    expect(raf).not.toHaveBeenCalled()
    vi.advanceTimersByTime(500)
    expect(raf).toHaveBeenCalledOnce()
  })

  it('lo medido vale mientras no venza; vencido, se vuelve a medir', () => {
    sinPreferenciaDelSistema()
    equipoNormal()
    cuadrosManuales()
    window.localStorage.setItem(CLAVE_MOVIMIENTO, JSON.stringify({ hasta: Date.now() + 60_000 }))
    iniciarMovimiento()
    expect(modoMovimiento()).toBe('liviano')

    reiniciarMovimientoParaTests()
    window.localStorage.setItem(CLAVE_MOVIMIENTO, JSON.stringify({ hasta: Date.now() - 1 }))
    iniciarMovimiento()
    expect(modoMovimiento()).toBe('completo')
    expect(window.localStorage.getItem(CLAVE_MOVIMIENTO)).toBeNull()
  })

  it('lo que elige la persona manda: completas no mide nunca, livianas vale ya, y automáticas vuelve a medir', () => {
    sinPreferenciaDelSistema()
    vi.spyOn(navigator, 'hardwareConcurrency', 'get').mockReturnValue(2)
    const { raf } = cuadrosManuales()

    elegirAnimaciones('completas')
    expect(window.localStorage.getItem(CLAVE_ANIMACIONES)).toBe('completas')
    iniciarMovimiento()
    vi.advanceTimersByTime(1000)
    medirNavegacion()
    expect(modoMovimiento()).toBe('completo')
    expect(raf).not.toHaveBeenCalled()

    elegirAnimaciones('livianas')
    expect(modoMovimiento()).toBe('liviano')

    equipoNormal()
    elegirAnimaciones('automaticas')
    expect(modoMovimiento()).toBe('completo')
    expect(window.localStorage.getItem(CLAVE_ANIMACIONES)).toBeNull()
    medirNavegacion()
    expect(raf).toHaveBeenCalled()
  })

  it('con movimiento reducido no mide nada: ya no hay adornos animados', () => {
    vi.stubGlobal('matchMedia', (consulta: string) => ({ matches: consulta.includes('reduce'), media: consulta }))
    const { raf } = cuadrosManuales()
    medirCuadros(8000)
    expect(raf).not.toHaveBeenCalled()
    expect(adornosPermitidos()).toBe(false)
  })
})
