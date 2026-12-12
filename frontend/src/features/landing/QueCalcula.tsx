import { ArrowRight, FileCheck2, FileUp, Scale } from 'lucide-react'
import { m } from 'motion/react'
import { useRef, type CSSProperties } from 'react'
import { allNavItems } from '../../components/layout/navigation'
import { TarjetaInclinada } from './MotionLanding'
import { FileteDeSeccion } from './OrnamentosLanding'
import { useEntorno } from './entorno'
import { MODULOS } from './modulos'
import { EASE_IMPRENTA, RESORTE_TACTIL, onPointerBrillo } from './movimientoLanding'
import { EncabezadoDeSeccion, Seccion } from './partes'
import { useEntraEnVista, usePausado, usePuedeAnimar } from './vista'

const FLUJO = [
  { icono: FileUp, titulo: 'Cargá la Historia Laboral', detalle: 'Una sola vez, desde el PDF de ANSES o a mano.' },
  { icono: Scale, titulo: 'Calculá y compará criterios', detalle: 'Haber inicial, movilidad oficial y tramos judiciales.' },
  { icono: FileCheck2, titulo: 'Entregá con constancia sellada', detalle: 'Planilla Excel, informe A4 y verificación con QR.' },
] as const

/**
 * «Qué calcula» (DESIGN.md §11.17): flujo de 3 pasos con pulso viajero y un billete 3D foil por módulo, con su
 * viñeta, su ícono, su color de denominación (`--hue-*`) y reflejo holográfico reactivo al puntero.
 */
export function QueCalcula() {
  const cuerpoRef = useRef<HTMLDivElement>(null)
  const enVista = useEntraEnVista(cuerpoRef, { umbral: 0.08 })
  const pausado = usePausado(cuerpoRef)
  const puedeAnimar = usePuedeAnimar()

  return (
    <Seccion id="que-calcula" tono="papel" titulo="calcula-titulo" className="landing-calcula">
      <div ref={cuerpoRef} className="landing-contenedor">
        <div className="landing-calcula-cabeza">
          <EncabezadoDeSeccion id="calcula-titulo" rotulo="Del primer cálculo a la liquidación" titulo="Qué calcula">
            <p>Del haber inicial a la liquidación, más las herramientas sueltas del día a día. El caso se carga una vez y cada cálculo toma lo que necesita.</p>
          </EncabezadoDeSeccion>
          <FileteDeSeccion />
        </div>
        <div className="landing-flujo-marco" data-paused={pausado || undefined}>
          <svg className="landing-flujo-hilo" viewBox="0 0 900 18" preserveAspectRatio="none" aria-hidden="true" focusable="false">
            <path d="M28 9 H872" pathLength={1} />
            <path className="landing-flujo-pulso" d="M28 9 H872" pathLength={1} />
          </svg>
          <ol className="landing-flujo" aria-label="Recorrido del caso">
            {FLUJO.map(({ icono: Icono, titulo, detalle }, indice) => (
              <m.li
                key={titulo}
                style={{ '--orden': indice } as CSSProperties}
                initial={puedeAnimar ? { opacity: 0, y: 12 } : false}
                animate={!puedeAnimar || enVista ? { opacity: 1, y: 0 } : { opacity: 0, y: 12 }}
                transition={{ duration: 0.4, delay: indice * 0.09, ease: EASE_IMPRENTA }}
              >
                <span className="landing-flujo-icono" aria-hidden="true"><Icono size={18} strokeWidth={1.8} /></span>
                <div>
                  <p className="landing-flujo-titulo">{indice + 1}. {titulo}</p>
                  <p className="landing-flujo-detalle">{detalle}</p>
                </div>
              </m.li>
            ))}
          </ol>
        </div>
        <Billetes puedeAnimar={puedeAnimar} enVista={enVista} />
      </div>
    </Seccion>
  )
}

/**
 * Los billetes de los módulos, en el orden del riel de la plataforma (`modulos.ts`). En la app, cada uno lleva a su
 * pantalla, o al ingreso y de vuelta al módulo; en el sitio, a la página del módulo (`EnlaceDeModulo` del entorno).
 * Sin animar (la página `/funciones/` del sitio, sin JavaScript), son enlaces quietos.
 */
export function Billetes({ puedeAnimar = false, enVista = true }: { puedeAnimar?: boolean; enVista?: boolean }) {
  const { EnlaceDeModulo } = useEntorno()
  return (
    <ul className="landing-billetes">
      {MODULOS.map(({ slug, modulo, grabado, linea }, indice) => {
        const item = allNavItems.find((nav) => nav.modulo === modulo)
        if (!item) return null
        const Icono = item.icon
        return (
          <m.li
            key={slug}
            initial={puedeAnimar ? { opacity: 0, y: 14 } : false}
            animate={!puedeAnimar || enVista ? { opacity: 1, y: 0 } : { opacity: 0, y: 14 }}
            whileHover={puedeAnimar ? { y: -3 } : undefined}
            whileTap={puedeAnimar ? { scale: 0.99 } : undefined}
            transition={{ duration: 0.4, delay: Math.min(indice, 5) * 0.045, ...RESORTE_TACTIL }}
          >
            <TarjetaInclinada maxGrados={2.6} className="landing-billete-marco">
              <EnlaceDeModulo destino={{ slug, ruta: item.to }} className="landing-billete" data-modulo={modulo} onPointerMove={onPointerBrillo}>
                <span className="landing-billete-grabado" data-grabado={grabado} aria-hidden="true" />
                <span className="landing-billete-serie" aria-hidden="true">{String(indice + 1).padStart(2, '0')}</span>
                <span className="landing-billete-icono" aria-hidden="true"><Icono size={20} strokeWidth={1.8} /></span>
                <span className="landing-billete-nombre">{item.label}</span>
                <span className="landing-billete-linea">{linea}</span>
                <ArrowRight aria-hidden="true" size={18} className="landing-billete-flecha" />
              </EnlaceDeModulo>
            </TarjetaInclinada>
          </m.li>
        )
      })}
    </ul>
  )
}
