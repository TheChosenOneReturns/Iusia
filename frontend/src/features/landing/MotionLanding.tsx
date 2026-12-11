import { LazyMotion, MotionConfig, domMax, m, useMotionValue, useScroll, useSpring, useTransform } from 'motion/react'
import { useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { movimientoPermitido } from '../../lib/movimiento'
import { EASE_IMPRENTA, RESORTE_MAGNETICO, RESORTE_SUAVE } from './movimientoLanding'
import { useEntraEnVista } from './vista'

function soportaMotionInteractivo() {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && movimientoPermitido()
}

/**
 * Proveedor aislado de `motion/react` exclusivo de la landing (`domMax` para soportar `layoutId`).
 * Respeta automáticamente `prefers-reduced-motion: reduce` en todas las piezas hijas.
 */
export function ProveedorMotionLanding({ children }: { children: ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <LazyMotion features={domMax} strict>
        {children}
      </LazyMotion>
    </MotionConfig>
  )
}

/**
 * Entrada suave en vista ligada a `useEntraEnVista`. Con movimiento reducido o sin `IntersectionObserver`
 * (entornos de prueba) renderiza directo en su cuadro final para que nada quede oculto.
 */
export function RevelaBloque({ children, className, delay = 0, y = 16 }: {
  children: ReactNode
  className?: string
  delay?: number
  y?: number
}) {
  const ref = useRef<HTMLDivElement>(null)
  const enVista = useEntraEnVista(ref, { umbral: 0.1 })
  const [puedeAnimar] = useState(
    () => typeof IntersectionObserver !== 'undefined' && soportaMotionInteractivo(),
  )

  return (
    <m.div
      ref={ref}
      className={className}
      initial={puedeAnimar ? { opacity: 0, y } : false}
      animate={!puedeAnimar || enVista ? { opacity: 1, y: 0 } : { opacity: 0, y }}
      transition={{ duration: 0.48, delay, ease: EASE_IMPRENTA }}
    >
      {children}
    </m.div>
  )
}

/**
 * Barra superior de emisión ligada al desplazamiento global con física `useSpring` y destello en el cabezal.
 */
export function BarraEmisionScroll() {
  const [puedeAnimar] = useState(soportaMotionInteractivo)
  const { scrollYProgress } = useScroll()
  const scaleX = useSpring(scrollYProgress, { stiffness: 220, damping: 32, restDelta: 0.001 })

  return (
    <m.span
      className="landing-progreso"
      aria-hidden="true"
      style={puedeAnimar ? { scaleX } : undefined}
    >
      <span className="landing-progreso-destello" />
    </m.span>
  )
}

/**
 * Contenedor 3D sutil (`perspective: 1100px`) que inclina la superficie suavemente hacia el puntero y actualiza
 * `--mx` / `--my` para capas de brillo nacarado/foil. Totalmente plano en dispositivos táctiles y movimiento reducido.
 */
export function TarjetaInclinada({ children, className = '', maxGrados = 3.5, brillo = true }: {
  children: ReactNode
  className?: string
  maxGrados?: number
  brillo?: boolean
}) {
  const [puedeAnimar] = useState(soportaMotionInteractivo)
  const rawX = useMotionValue(0)
  const rawY = useMotionValue(0)
  const sx = useSpring(rawX, RESORTE_SUAVE)
  const sy = useSpring(rawY, RESORTE_SUAVE)
  const rotateX = useTransform(sy, [-0.5, 0.5], [maxGrados, -maxGrados])
  const rotateY = useTransform(sx, [-0.5, 0.5], [-maxGrados, maxGrados])

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!puedeAnimar || event.pointerType === 'touch') return
    const rect = event.currentTarget.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return
    const relX = event.clientX - rect.left
    const relY = event.clientY - rect.top
    rawX.set(relX / rect.width - 0.5)
    rawY.set(relY / rect.height - 0.5)
    if (brillo) {
      event.currentTarget.style.setProperty('--mx', `${Math.round(relX)}px`)
      event.currentTarget.style.setProperty('--my', `${Math.round(relY)}px`)
    }
  }

  function onPointerLeave() {
    rawX.set(0)
    rawY.set(0)
  }

  return (
    <m.div
      className={['landing-tarjeta-3d', className].filter(Boolean).join(' ')}
      style={puedeAnimar ? { rotateX, rotateY, transformPerspective: 1100 } : undefined}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
    >
      {children}
    </m.div>
  )
}

/**
 * Wrapper magnético (`<div>`, nunca un `<button>` para no romper enlaces hijos) que atrae levemente el llamado
 * hacia el puntero en hover y vuelve elásticamente al salir.
 */
export function BotonMagnetico({ children, className = '', fuerza = 5 }: {
  children: ReactNode
  className?: string
  fuerza?: number
}) {
  const [puedeAnimar] = useState(soportaMotionInteractivo)
  const rawX = useMotionValue(0)
  const rawY = useMotionValue(0)
  const x = useSpring(rawX, RESORTE_MAGNETICO)
  const y = useSpring(rawY, RESORTE_MAGNETICO)

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!puedeAnimar || event.pointerType === 'touch') return
    const rect = event.currentTarget.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return
    const dx = ((event.clientX - rect.left) / rect.width - 0.5) * 2
    const dy = ((event.clientY - rect.top) / rect.height - 0.5) * 2
    rawX.set(dx * fuerza)
    rawY.set(dy * fuerza)
  }

  function onPointerLeave() {
    rawX.set(0)
    rawY.set(0)
  }

  return (
    <m.div
      className={['landing-magnetico', className].filter(Boolean).join(' ')}
      style={puedeAnimar ? { x, y } : undefined}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
    >
      {children}
    </m.div>
  )
}
