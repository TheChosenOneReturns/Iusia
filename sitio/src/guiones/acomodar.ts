/**
 * Una sección por pantalla: al bajar, la página termina de acomodarse sola en la que llega, así nunca quedan dos a medias.
 * No reemplaza a la rueda ni la frena: espera a que la persona deje de mover y completa el tramo hacia donde iba. Con el
 * dedo, en una ventana chica o si se pidió menos movimiento, la página se mueve como cualquier otra.
 */
const CON_MOUSE = matchMedia('(width >= 62rem) and (height >= 35rem) and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)')
const PARADAS = '.es-pantalla, .cierre, .heroe .texto, .heroe .pasos li, .estudio li'
const TECLAS: Record<string, number> = { ArrowDown: 1, PageDown: 1, ' ': 1, ArrowUp: -1, PageUp: -1 }

/** Adónde ir: `paradas` en orden, `y` donde quedó, `origen` donde empezó el gesto y `rumbo` hacia dónde iba. */
export function destino(paradas: readonly number[], y: number, origen: number, rumbo: number, alto: number): number | undefined {
  const i = paradas.findLastIndex((parada) => parada <= y + 1)
  const antes = paradas[i], despues = paradas[i + 1]
  if (antes === undefined || despues === undefined || y - antes < 2) return undefined
  // Un tramo más largo que la pantalla se lee entero, sin saltos.
  if (despues - antes > alto * 1.05) return undefined
  // Dentro del mismo tramo, sigue hacia donde iba. Si ya pasó una parada con el envión, se queda en la más cercana.
  if (origen >= antes - 2 && origen <= despues + 2) return rumbo > 0 ? despues : antes
  const parte = (y - antes) / (despues - antes)
  return parte > (rumbo > 0 ? 0.35 : 0.65) ? despues : antes
}

/** Dónde empieza una pieza en la página. No se mide en pantalla: mientras entra, está corrida por su animación. */
function lugar(pieza: HTMLElement) {
  let y = 0
  for (let e: HTMLElement | null = pieza; e; e = e.offsetParent as HTMLElement | null) y += e.offsetTop
  return y
}

export function acomodar() {
  let rumbo = 0
  let origen: number | undefined
  let ultimo = 0
  const pedir = (hacia: number) => {
    rumbo = hacia
    origen ??= scrollY
    ultimo = performance.now()
  }
  const alFrenar = () => {
    if (origen === undefined || !CON_MOUSE.matches) return
    const fin = document.documentElement.scrollHeight - innerHeight
    const paradas = [...document.querySelectorAll<HTMLElement>(PARADAS)].map(lugar).filter((y) => y < fin)
    const top = destino([...new Set(paradas), fin].sort((a, b) => a - b), scrollY, origen, rumbo, innerHeight)
    // Recién llegó y ya empezó otro gesto: este aviso es del anterior.
    if (top === undefined && performance.now() - ultimo < 150) return
    origen = undefined
    if (top !== undefined) scrollTo({ top, behavior: 'smooth' })
  }
  addEventListener('wheel', (e) => { if (e.deltaY && !e.ctrlKey) pedir(Math.sign(e.deltaY)) }, { passive: true })
  addEventListener('keydown', (e) => {
    const hacia = TECLAS[e.key]
    const propia = (e.target as Element).closest('input, button, summary, [role="tab"], [popover]')
    if (hacia && !propia && !e.ctrlKey && !e.altKey && !e.metaKey) pedir(e.key === ' ' && e.shiftKey ? -1 : hacia)
  })
  if ('onscrollend' in window) { addEventListener('scrollend', alFrenar); return }
  let espera = 0
  addEventListener('scroll', () => { clearTimeout(espera); espera = setTimeout(alFrenar, 160) as unknown as number }, { passive: true })
}
