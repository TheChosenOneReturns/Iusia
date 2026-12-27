import { afterEach, describe, expect, it, vi } from 'vitest'

const { preloadControl } = vi.hoisted(() => ({
  preloadControl: { override: null as ((path: string) => Promise<void>) | null },
}))

vi.mock('../../src/routes', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/routes')>()
  return {
    ...actual,
    preloadRoute: (path: string) => (preloadControl.override ? preloadControl.override(path) : actual.preloadRoute(path)),
  }
})

import * as routes from '../../src/routes'
import { setThemePreference } from '../../src/lib/theme'
import { estaSaliendo, navigateWithTransition, salirConTransicion } from '../../src/lib/viewTransition'

const flushMicrotasks = async () => {
  for (let i = 0; i < 6; i += 1) await Promise.resolve()
}

/** Con movimiento permitido, entrar y salir cruzan la puerta (lib/puerta.ts). */
const conMovimiento = () => {
  window.matchMedia = vi.fn().mockReturnValue({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })
}

afterEach(() => {
  delete (window as { matchMedia?: unknown }).matchMedia
  preloadControl.override = null
  document.body.innerHTML = ''
  delete document.documentElement.dataset.navDirection
  delete document.documentElement.dataset.transicion
  delete document.documentElement.dataset.themeTransition
  delete (document as { startViewTransition?: unknown }).startViewTransition
})

describe('View Transitions resilientes (DESIGN.md §9.3)', () => {
  it('maneja rechazos en ready y finished sin unhandledRejection y limpia los atributos', async () => {
    let rejectReady: ((reason?: unknown) => void) | undefined
    let rejectFinished: ((reason?: unknown) => void) | undefined

    const unhandled: unknown[] = []
    const onUnhandled = (reason: unknown) => unhandled.push(reason)
    process.on('unhandledRejection', onUnhandled)

    try {
      document.startViewTransition = ((update: () => unknown) => {
        void Promise.resolve(update()).catch(() => undefined)
        return {
          ready: new Promise<void>((_, reject) => { rejectReady = reject }),
          finished: new Promise<void>((_, reject) => { rejectFinished = reject }),
          updateCallbackDone: Promise.resolve(),
          skipTransition: () => undefined,
        } as unknown as ViewTransition
      }) as typeof document.startViewTransition

      document.body.innerHTML = '<div class="app-content"></div>'
    const navigate = vi.fn()
      navigateWithTransition(navigate, '/inicio', '/moratoria')
      // Carga la pantalla de verdad: con la suite completa puede tardar más que el segundo de siempre.
      await vi.waitFor(() => expect(navigate).toHaveBeenCalledWith('/moratoria', undefined), { timeout: 8000 })
      await vi.waitFor(() => expect(typeof rejectReady).toBe('function'))
      expect(document.documentElement.dataset.navDirection).toBe('down')

      rejectReady?.(new DOMException('Transition aborted', 'AbortError'))
      rejectFinished?.(new DOMException('Transition timed out', 'TimeoutError'))
      await vi.waitFor(() => expect(document.documentElement.dataset.navDirection).toBeUndefined())
      expect(unhandled).toEqual([])
    } finally {
      process.off('unhandledRejection', onUnhandled)
    }
  })

  it('salirConTransicion maneja finished rechazado, limpia los atributos y recién ahí avisa', async () => {
    let rejectFinished: ((reason?: unknown) => void) | undefined
    const unhandled: unknown[] = []
    const onUnhandled = (reason: unknown) => unhandled.push(reason)
    process.on('unhandledRejection', onUnhandled)

    try {
      document.startViewTransition = ((update: () => unknown) => {
        void Promise.resolve(update()).catch(() => undefined)
        return {
          ready: Promise.resolve(),
          finished: new Promise<void>((_, reject) => { rejectFinished = reject }),
          updateCallbackDone: Promise.resolve(),
          skipTransition: () => undefined,
        } as unknown as ViewTransition
      }) as typeof document.startViewTransition

      document.body.innerHTML = '<div class="acceso"><div class="palacio-obra"></div></div>'
      conMovimiento()
      const alTerminar = vi.fn()
      let saliendoAlMontar = false
      salirConTransicion(() => { saliendoAlMontar = estaSaliendo() }, alTerminar)
      await vi.waitFor(() => expect(typeof rejectFinished).toBe('function'))
      expect(document.documentElement.dataset.transicion).toBe('salir')
      // El acceso se monta ya terminado: la captura muestra la sala entera.
      expect(saliendoAlMontar).toBe(true)
      expect(alTerminar).not.toHaveBeenCalled()
      expect(document.documentElement.dataset.navDirection).toBe('up')

      rejectFinished?.(new DOMException('Abort', 'AbortError'))
      await vi.waitFor(() => {
        expect(document.documentElement.dataset.transicion).toBeUndefined()
        expect(document.documentElement.dataset.navDirection).toBeUndefined()
      })
      expect(estaSaliendo()).toBe(false)
      expect(alTerminar).toHaveBeenCalledTimes(1)
      expect(unhandled).toEqual([])
    } finally {
      process.off('unhandledRejection', onUnhandled)
    }
  })

  it('descarta navegaciones previas si se dispara otra antes de terminar la precarga', async () => {
    let resolveFirst!: () => void
    let resolveSecond!: () => void
    let finishSecond!: () => void

    preloadControl.override = (path: string) => {
      if (path === '/moratoria') return new Promise<void>((resolve) => { resolveFirst = resolve })
      if (path === '/caso') return new Promise<void>((resolve) => { resolveSecond = resolve })
      return Promise.resolve()
    }

    const startSpy = vi.fn((update: () => unknown) => {
      void Promise.resolve(update()).catch(() => undefined)
      return {
        ready: Promise.resolve(),
        finished: new Promise<void>((resolve) => { finishSecond = resolve }),
        updateCallbackDone: Promise.resolve(),
        skipTransition: () => undefined,
      } as unknown as ViewTransition
    })
    document.startViewTransition = startSpy as unknown as typeof document.startViewTransition

    document.body.innerHTML = '<div class="app-content"></div>'
    const navigate = vi.fn()
    conMovimiento()
    navigateWithTransition(navigate, '/inicio', '/moratoria')
    navigateWithTransition(navigate, '/inicio', '/caso', undefined, { tipo: 'acceso' })

    resolveSecond()
    await vi.waitFor(() => expect(startSpy).toHaveBeenCalledTimes(1))
    expect(navigate).toHaveBeenCalledWith('/caso', undefined)
    expect(document.documentElement.dataset.transicion).toBe('entrar')

    // La primera precarga termina tarde: no debe disparar su transición ni limpiar los atributos activos.
    resolveFirst()
    await flushMicrotasks()
    expect(startSpy).toHaveBeenCalledTimes(1)
    expect(document.documentElement.dataset.transicion).toBe('entrar')

    finishSecond()
    await flushMicrotasks()
    expect(document.documentElement.dataset.transicion).toBeUndefined()
    expect(document.documentElement.dataset.navDirection).toBeUndefined()
  })

  it('si otra navegación se adelanta al salir, la pantalla igual queda sin cuenta', async () => {
    document.startViewTransition = vi.fn() as unknown as typeof document.startViewTransition
    const irAlAcceso = vi.fn()
    const alTerminar = vi.fn()
    let soltarPrecarga!: () => void
    preloadControl.override = (path) => (path === '/ingresar' ? new Promise<void>((listo) => { soltarPrecarga = listo }) : Promise.resolve())
    salirConTransicion(irAlAcceso, alTerminar)
    navigateWithTransition(vi.fn(), '/caso', '/caso')
    expect(irAlAcceso).not.toHaveBeenCalled()
    soltarPrecarga()
    await vi.waitFor(() => expect(irAlAcceso).toHaveBeenCalledTimes(1))
    expect(alTerminar).toHaveBeenCalledTimes(1)
    expect(document.startViewTransition).not.toHaveBeenCalled()
  })

  it('setThemePreference limpia data-theme-transition aunque finished rechace', async () => {
    let rejectFinished!: (reason?: unknown) => void
    const unhandled: unknown[] = []
    const onUnhandled = (reason: unknown) => unhandled.push(reason)
    process.on('unhandledRejection', onUnhandled)

    try {
      document.startViewTransition = ((update: () => unknown) => {
        void Promise.resolve(update()).catch(() => undefined)
        return {
          ready: Promise.resolve(),
          finished: new Promise<void>((_, reject) => { rejectFinished = reject }),
          updateCallbackDone: Promise.resolve(),
          skipTransition: () => undefined,
        } as unknown as ViewTransition
      }) as typeof document.startViewTransition

      setThemePreference('dark')
      expect(document.documentElement.dataset.themeTransition).toBe('reveal')

      rejectFinished(new DOMException('Aborted', 'AbortError'))
      await flushMicrotasks()
      expect(document.documentElement.dataset.themeTransition).toBeUndefined()
      expect(unhandled).toEqual([])
    } finally {
      setThemePreference('system')
      process.off('unhandledRejection', onUnhandled)
    }
  })

  it('preloadRoute resuelve todas las rutas y subrutas navegables', async () => {
    preloadControl.override = null
    const paths = [
      '/moratoria',
      '/casos/cas-01',
      '/verificar',
      '/invitacion',
      '/recuperar#token=abc',
      '/crear-cuenta?volver=%2Fcaso',
    ]
    await expect(Promise.all(paths.map((path) => routes.preloadRoute(path)))).resolves.toHaveLength(paths.length)
  })
})
