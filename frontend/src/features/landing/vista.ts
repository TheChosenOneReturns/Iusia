import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type RefObject } from 'react'
import { movimientoPermitido } from '../../lib/movimiento'

const sinSuscripcion = () => () => {}

/**
 * `false` en el servidor y mientras una isla del sitio se hidrata; `true` desde el render siguiente. En la app no hay
 * hidratación, así que es `true` desde el primer render. Con esto el HTML del servidor y el primer render del cliente
 * coinciden, y React no rearma la pieza (error 418): lo que solo existe con movimiento llega un render después.
 */
export function useEnCliente() {
  return useSyncExternalStore(sinSuscripcion, () => true, () => false)
}

/**
 * ¿La pieza puede animar? Solo en el cliente, con movimiento permitido y con `matchMedia`; con `conObservador`, además
 * con IntersectionObserver (lo que espera la vista). Sin eso (pruebas, servidor), cada pieza sale en su cuadro final.
 */
export function usePuedeAnimar({ conObservador = true } = {}) {
  const enCliente = useEnCliente()
  const [permitido] = useState(
    () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && movimientoPermitido()
      && (!conObservador || typeof IntersectionObserver !== 'undefined'),
  )
  return enCliente && permitido
}

/**
 * `true` desde que el elemento entra en vista, una sola vez. Sin IntersectionObserver (pruebas, navegadores viejos)
 * se considera en vista enseguida: lo que espera la vista nunca queda escondido.
 */
export function useEntraEnVista(ref: RefObject<Element | null>, { umbral = 0.35, margen = '0px' } = {}) {
  const [enVista, setEnVista] = useState(false)
  // Una isla del sitio que se hidrata ya a la vista cuenta como vista antes de pintar: lo que se lee en el HTML del
  // servidor no se esconde para volver a entrar. En la app no hay hidratación y esto no corre.
  const delServidor = useRef(!useEnCliente())
  useLayoutEffect(() => {
    const elemento = ref.current
    if (!delServidor.current || !elemento) return
    const { top, bottom } = elemento.getBoundingClientRect()
    if (bottom > 0 && top < window.innerHeight) setEnVista(true)
  }, [ref])
  useEffect(() => {
    const elemento = ref.current
    if (!elemento || enVista) return
    if (typeof IntersectionObserver === 'undefined') {
      setEnVista(true)
      return
    }
    const observador = new IntersectionObserver((entradas) => {
      if (entradas.some((entrada) => entrada.isIntersecting)) {
        setEnVista(true)
        observador.disconnect()
      }
    }, { threshold: umbral, rootMargin: margen })
    observador.observe(elemento)
    return () => observador.disconnect()
  }, [ref, enVista, umbral, margen])
  return enVista
}

/**
 * `true` mientras el elemento está fuera de vista o la pestaña está oculta: los bucles (los aros que giran) se pausan
 * (DESIGN.md §15.5). Sin IntersectionObserver solo cuenta la pestaña.
 */
export function usePausado(ref: RefObject<Element | null>) {
  const [fuera, setFuera] = useState(false)
  const [oculta, setOculta] = useState(false)
  useEffect(() => {
    const actualizar = () => setOculta(document.visibilityState === 'hidden')
    actualizar()
    document.addEventListener('visibilitychange', actualizar)
    return () => document.removeEventListener('visibilitychange', actualizar)
  }, [])
  useEffect(() => {
    const elemento = ref.current
    if (!elemento || typeof IntersectionObserver === 'undefined') return
    const observador = new IntersectionObserver(([entrada]) => setFuera(!entrada.isIntersecting), { threshold: 0 })
    observador.observe(elemento)
    return () => observador.disconnect()
  }, [ref])
  return fuera || oculta
}

/** Corre `accion` cuando el navegador queda libre (o enseguida de un respiro, si no sabe decirlo). */
export function cuandoQuedeLibre(accion: () => void, espera = 600) {
  if (typeof window.requestIdleCallback === 'function') {
    const id = window.requestIdleCallback(accion, { timeout: espera })
    return () => window.cancelIdleCallback(id)
  }
  const id = window.setTimeout(accion, 150)
  return () => window.clearTimeout(id)
}

/**
 * Scrollspy de la barra superior: usa `scroll-target-group` / `:target-current` cuando está disponible
 * y refleja `aria-current`; en navegadores sin soporte observa las secciones con `IntersectionObserver`.
 */
export function useScrollspy(navRef: RefObject<HTMLElement | null>, sectionIds: readonly string[]) {
  useEffect(() => {
    const nav = navRef.current
    if (!nav) return
    const links = Array.from(nav.querySelectorAll<HTMLAnchorElement>('a[href^="#"]'))
    if (links.length === 0) return

    const supportsTargetGroup =
      typeof CSS !== 'undefined' && typeof CSS.supports === 'function' && CSS.supports('scroll-target-group: auto')

    if (supportsTargetGroup) {
      const syncAriaCurrent = () => {
        const currentLink = nav.querySelector<HTMLAnchorElement>('a:target-current')
        for (const link of links) {
          link.setAttribute('aria-current', link === currentLink ? 'true' : 'false')
        }
      }
      syncAriaCurrent()
      document.addEventListener('scrollend', syncAriaCurrent)
      return () => document.removeEventListener('scrollend', syncAriaCurrent)
    }

    if (typeof IntersectionObserver === 'undefined') return
    const sections = sectionIds
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => el !== null)
    if (sections.length === 0) return

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue
          const id = entry.target.getAttribute('id')
          for (const link of links) {
            const isActive = link.getAttribute('href') === `#${id}`
            link.classList.toggle('target-current', isActive)
            link.setAttribute('aria-current', String(isActive))
          }
        }
      },
      { rootMargin: '-45% 0px -45% 0px', threshold: 0 },
    )
    for (const section of sections) observer.observe(section)
    return () => observer.disconnect()
  }, [navRef, sectionIds])
}
