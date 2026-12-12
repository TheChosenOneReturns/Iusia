import { ArrowDown } from 'lucide-react'
import { m, useScroll, useTransform } from 'motion/react'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Marca } from '../../components/brand/Marca'
import { usePrimeraVez } from '../../components/elenco/entradas'
import { BotonMagnetico } from './MotionLanding'
import { EASE_IMPRENTA } from './movimientoLanding'
import { LlamadoPrincipal } from './partes'
import { cuandoQuedeLibre, usePausado, usePuedeAnimar } from './vista'

// El palacio que se construye viaja aparte (el mismo chunk que el acceso) y llega cuando el navegador queda libre.
const PalacioEnObra = lazy(() => import('../../components/brand/palacio/PalacioEnObra').then((m) => ({ default: m.PalacioEnObra })))
// Los aros pesan 66 kB y llegan con el palacio, cuando el navegador queda libre: nunca demoran el h1.
const ArosDelSello = lazy(() => import('../../components/brand/ArosDelSello').then((m) => ({ default: m.ArosDelSello })))

/**
 * El héroe, en la noche (DESIGN.md §11.17): el palacio que se construye abajo, con su gloria; los aros del sello y la
 * marca que se levanta; el `h1`, que es texto y se pinta primero. El palacio y los aros llegan cuando el navegador
 * queda libre; los aros se pausan fuera de vista y con la pestaña oculta.
 */
export function Heroe() {
  const ref = useRef<HTMLElement>(null)
  const pausado = usePausado(ref)
  // Se construye la primera vez de la carga; al volver a la landing aparece terminado.
  const primeraVez = usePrimeraVez('landing-palacio')
  const [palacio, setPalacio] = useState(false)
  // En el servidor (el sitio de Astro) el héroe sale quieto; el paralaje llega después de hidratarse.
  const puedeAnimar = usePuedeAnimar({ conObservador: false })
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end start'] })
  const yContenido = useTransform(scrollYProgress, [0, 1], [0, 52])
  const opacidadContenido = useTransform(scrollYProgress, [0, 0.85, 1], [1, 0.55, 0.2])
  const ySello = useTransform(scrollYProgress, [0, 1], [0, -34])
  const escalaSello = useTransform(scrollYProgress, [0, 1], [1, 0.94])
  const yPalacio = useTransform(scrollYProgress, [0, 1], [0, 24])
  const opacidadGuia = useTransform(scrollYProgress, [0, 0.12], [1, 0])

  useEffect(() => {
    // Sin un motor que dibuje (matchMedia ausente, como en las pruebas), no se monta.
    if (typeof window.matchMedia !== 'function') return
    return cuandoQuedeLibre(() => setPalacio(true))
  }, [])

  return (
    <section ref={ref} className="landing-heroe landing-noche" aria-labelledby="landing-titulo"
      data-paused={pausado || undefined} data-obra={(palacio && primeraVez) || undefined}>
      {palacio && (
        <m.div className="landing-palacio-marco" style={puedeAnimar ? { y: yPalacio } : undefined}>
          <Suspense fallback={null}>
            <PalacioEnObra animar={primeraVez} className="landing-palacio" />
          </Suspense>
        </m.div>
      )}
      <m.div
        className="landing-heroe-contenido"
        style={puedeAnimar ? { y: yContenido, opacity: opacidadContenido } : undefined}
      >
        <m.span
          className="landing-sello"
          aria-hidden="true"
          style={puedeAnimar ? { y: ySello, scale: escalaSello } : undefined}
        >
          <span className="landing-sello-roseta" />
          {palacio && (
            <Suspense fallback={null}>
              <ArosDelSello animar={primeraVez} className="landing-aros" />
            </Suspense>
          )}
          <Marca tamano={84} animar className="landing-marca-grande" />
        </m.span>
        {/* El h1 nunca arranca oculto para proteger el LCP. */}
        <h1 id="landing-titulo" className="landing-titulo">
          Cálculo previsional que se defiende <span className="landing-titulo-acento">número por número</span>
        </h1>
        <m.p
          className="landing-lema"
          initial={puedeAnimar ? { opacity: 0, y: 12 } : false}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.52, delay: 0.14, ease: EASE_IMPRENTA }}
        >
          Cada monto, con su fórmula, su norma y su fuente.
        </m.p>
        <m.div
          className="landing-heroe-acciones"
          initial={puedeAnimar ? { opacity: 0, y: 12 } : false}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.52, delay: 0.24, ease: EASE_IMPRENTA }}
        >
          <BotonMagnetico><LlamadoPrincipal grande /></BotonMagnetico>
          <BotonMagnetico>
            <a href="#trazabilidad" className="landing-secundario is-noche is-grande">
              Ver un cálculo <ArrowDown aria-hidden="true" size={18} />
            </a>
          </BotonMagnetico>
        </m.div>
        <m.p
          className="landing-heroe-alcance"
          initial={puedeAnimar ? { opacity: 0, y: 8 } : false}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.52, delay: 0.34, ease: EASE_IMPRENTA }}
        >
          Ley 24.241 · Fallos CSJN (Badaro, Elliff, Blanco, Rapisarda) · Constancias Ed25519 · Historia Laboral local
        </m.p>
      </m.div>
      <m.div
        className="landing-scroll-guia"
        aria-hidden="true"
        style={puedeAnimar ? { opacity: opacidadGuia } : undefined}
      >
        <span className="landing-scroll-gota" />
      </m.div>
    </section>
  )
}
