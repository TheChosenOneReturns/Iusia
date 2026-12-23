import { gestosPermitidos } from './movimiento'

/**
 * Las secciones entran al bajar, como en la presentación (DESIGN.md §15.3): suben unos píxeles y su ícono se dibuja.
 * Nada se esconde de antemano: la animación empieza cuando la sección asoma por abajo y no deja estilos puestos. Si este
 * archivo no corre, o el navegador no sabe observar, la pantalla se ve igual, quieta.
 */
const PIEZAS = '.surface, [data-asoma]'
const BARRAS = ':is(.conciliacion-barra, .comparativo-barra, .derecho-barra, .fechas-cese-barra, .moratoria-barra, .cuenta-dias-barra) > *'
const SALIDA = 'cubic-bezier(0.22, 1, 0.36, 1)'
const vistas = new WeakSet<Element>()

/** Los trazos de un ícono aparecen como si se escribieran. */
export function dibujarIcono(icono: Element | null | undefined, demora = 0) {
  icono?.querySelectorAll('path, line, circle, rect, polyline, polygon, ellipse').forEach((trazo, i) => {
    trazo.animate([{ strokeDasharray: '0 72', opacity: 0 }, { opacity: 1, offset: 0.12 }, { strokeDasharray: '72 0', opacity: 1 }], { duration: 760, delay: demora + i * 70, easing: 'cubic-bezier(0.5, 0, 0.2, 1)', fill: 'backwards' })
  })
}

/** Las barras crecen una vez, hasta su medida: el importe ya está escrito al lado. */
function crecer(pieza: Element) {
  pieza.querySelectorAll(BARRAS).forEach((barra, i) => {
    barra.animate({ clipPath: ['inset(0 100% 0 0)', 'inset(0 0 0 0)'] }, { duration: 900, delay: 160 + i * 80, easing: SALIDA, fill: 'backwards' })
  })
}

function asomar(pieza: Element) {
  pieza.animate([{ opacity: 0, translate: '0 1.75rem' }, { opacity: 1, translate: '0 0' }], { duration: 640, easing: SALIDA })
  dibujarIcono(pieza.querySelector('.surface-icon svg'), 180)
}

/** Vigila lo que hay y lo que vaya apareciendo en la pantalla. Devuelve cómo dejar de hacerlo. */
export function vigilarEntradas(raiz: HTMLElement) {
  if (typeof IntersectionObserver !== 'function' || typeof MutationObserver !== 'function') return () => undefined
  const vigia = new IntersectionObserver((entradas) => {
    for (const { isIntersecting, boundingClientRect, target } of entradas) {
      if (!isIntersecting) continue
      vigia.unobserve(target)
      if (!gestosPermitidos()) continue
      crecer(target)
      // Solo lo que viene de abajo: lo que ya estaba a la vista entró con la pantalla.
      if (boundingClientRect.top > window.innerHeight * 0.55) asomar(target)
    }
  })
  const anotar = (nodo: ParentNode) => {
    for (const pieza of nodo.querySelectorAll(PIEZAS)) {
      if (vistas.has(pieza) || pieza.parentElement?.closest(PIEZAS)) continue
      vistas.add(pieza)
      vigia.observe(pieza)
    }
  }
  anotar(raiz)
  let pendiente = 0
  const cambios = new MutationObserver(() => {
    pendiente ||= requestAnimationFrame(() => { pendiente = 0; anotar(raiz) })
  })
  cambios.observe(raiz, { childList: true, subtree: true })
  return () => {
    cancelAnimationFrame(pendiente)
    vigia.disconnect()
    cambios.disconnect()
  }
}
