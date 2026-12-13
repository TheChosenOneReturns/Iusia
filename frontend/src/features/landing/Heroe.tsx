import { ArrowDown, FileLock2, ScrollText, ShieldCheck } from 'lucide-react'
import { m, useScroll, useTransform } from 'motion/react'
import { useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import columnaQuietaUrl from '../../assets/grabados/landing/columna-laurel.svg?url'
import { movimientoPermitido } from '../../lib/movimiento'
import { BotonMagnetico } from './MotionLanding'
import { ObraGrabada, type EstadoObra } from './ObraGrabada'
import { useAcceso } from './entorno'
import { EASE_IMPRENTA } from './movimientoLanding'
import { LlamadoPrincipal } from './partes'
import { usePausado, usePuedeAnimar } from './vista'

/** La obra del héroe llega en su propio chunk, cuando la isla se hidrata. */
const cargarColumna = () => import('../../assets/grabados/landing/columna-laurel').then((modulo) => modulo.COLUMNA_LAUREL)

/** La clave de `sessionStorage`: la columna se dibuja una vez por sesión (el sitio la lee antes de pintar). */
export const SESION_OBRA_HEROE = 'iusia-obra-heroe'

/** Las capas del paralaje: al terminar la obra siguen al puntero, más cerca cuanto más adelante (§8). */
const CAPAS = {
  rayos: ['rayos', 'aro'],
  laurel: ['laurel-izq', 'laurel-der'],
  columna: ['basa', 'fuste', 'capitel'],
} as const

const GARANTIAS = [
  { icono: ScrollText, texto: 'Cada monto con su norma y su fuente' },
  { icono: ShieldCheck, texto: 'Constancia firmada que el juzgado puede comprobar' },
  { icono: FileLock2, texto: 'Tu Historia Laboral no sale de tu equipo' },
] as const

/**
 * El héroe, en marfil (frontend/sitio/DESIGN.md §7, filas 1 y 1b): el `h1`, que es texto y se pinta primero (es el
 * LCP); la columna de la marca entre laureles, que se dibuja al cargar una vez por sesión; y las tres garantías, que
 * se asientan al terminar la obra. Con la obra lista, el aro gira y las capas siguen al puntero.
 */
export function Heroe() {
  const ref = useRef<HTMLElement>(null)
  const pausado = usePausado(ref)
  const acceso = useAcceso()
  const [estado, setEstado] = useState<EstadoObra>('espera')
  const puedeAnimar = usePuedeAnimar({ conObservador: false })
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end start'] })
  const yPieza = useTransform(scrollYProgress, [0, 1], [0, 36])

  // Antes de pintar: si la columna se va a dibujar, las garantías esperan su turno (el sitio lo marca en el <head>).
  useLayoutEffect(() => {
    const raiz = document.documentElement
    if (raiz.dataset.obraHeroe) return
    let dibujada = false
    try {
      dibujada = sessionStorage.getItem(SESION_OBRA_HEROE) === '1'
    } catch {
      dibujada = false
    }
    if (!dibujada && movimientoPermitido()) raiz.dataset.obraHeroe = 'dibujar'
  }, [])

  // sitio-paralaje: rayos 4 px, laurel 8 px y columna 12 px. Solo con puntero fino y la obra terminada.
  function seguirPuntero(event: PointerEvent<HTMLDivElement>) {
    if (estado !== 'lista' || !puedeAnimar || event.pointerType !== 'mouse') return
    const caja = event.currentTarget.getBoundingClientRect()
    event.currentTarget.style.setProperty('--px', ((event.clientX - caja.left) / caja.width - 0.5).toFixed(3))
    event.currentTarget.style.setProperty('--py', ((event.clientY - caja.top) / caja.height - 0.5).toFixed(3))
  }

  function soltarPuntero(event: PointerEvent<HTMLDivElement>) {
    event.currentTarget.style.setProperty('--px', '0')
    event.currentTarget.style.setProperty('--py', '0')
  }

  return (
    <section ref={ref} className="landing-heroe" aria-labelledby="landing-titulo"
      data-paused={pausado || undefined} data-obra={estado === 'espera' ? undefined : estado}>
      <div className="landing-contenedor">
        <div className="landing-heroe-grilla">
          <div className="landing-heroe-texto">
            <p className="landing-rotulo">Cálculo previsional argentino</p>
            {/* El h1 nunca arranca oculto: es el LCP. */}
            <h1 id="landing-titulo" className="landing-titulo">
              Cálculo previsional que se defiende <span className="landing-titulo-acento">número por número</span>
            </h1>
            <m.p
              className="landing-lema"
              initial={puedeAnimar ? { opacity: 0.4, y: 6 } : false}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.52, delay: 0.12, ease: EASE_IMPRENTA }}
            >
              Haber inicial, movilidad y liquidación de sentencias, con la fórmula, la norma y la fuente de cada peso.
            </m.p>
            <div className="landing-heroe-acciones">
              <div className="landing-heroe-llamado">
                <BotonMagnetico><LlamadoPrincipal grande /></BotonMagnetico>
                {acceso !== 'abierta' && (
                  <p className="landing-heroe-nota" data-espera={acceso === 'cargando' || undefined}>30 días de prueba</p>
                )}
              </div>
              <BotonMagnetico>
                <a href="#como-funciona" className="landing-secundario is-grande">
                  Ver cómo funciona <ArrowDown aria-hidden="true" size={18} />
                </a>
              </BotonMagnetico>
            </div>
          </div>
          <m.div className="landing-heroe-pieza" style={puedeAnimar && estado === 'lista' ? { y: yPieza } : undefined}
            onPointerMove={seguirPuntero} onPointerLeave={soltarPuntero}>
            <span className="landing-heroe-aro" aria-hidden="true" />
            <div className="landing-heroe-capa">
              <ObraGrabada cargar={cargarColumna} ancho={600} alto={640} activa sesion={SESION_OBRA_HEROE}
                capas={CAPAS} quieta={columnaQuietaUrl} onEstado={setEstado} />
            </div>
          </m.div>
        </div>
        <ul className="landing-garantias-heroe" aria-label="Garantías">
          {GARANTIAS.map(({ icono: Icono, texto }, orden) => (
            <li key={texto} style={{ '--orden': orden } as CSSProperties}>
              <Icono aria-hidden="true" size={20} strokeWidth={1.7} />
              <span>{texto}</span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
