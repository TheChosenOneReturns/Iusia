import { ArrowRight, FileCheck2, FileUp, Scale } from 'lucide-react'
import { m } from 'motion/react'
import { useRef, useState, type CSSProperties } from 'react'
import { allNavItems, type Modulo } from '../../components/layout/navigation'
import { ShellLink } from '../../components/layout/ShellLink'
import { movimientoPermitido } from '../../lib/movimiento'
import { TarjetaInclinada } from './MotionLanding'
import { FileteDeSeccion } from './OrnamentosLanding'
import { useAcceso } from './ayudas'
import { EASE_IMPRENTA, RESORTE_TACTIL, onPointerBrillo } from './movimientoLanding'
import { EncabezadoDeSeccion, Seccion } from './partes'
import { useEntraEnVista, usePausado } from './vista'

/** La viñeta grabada de cada módulo: la misma que lleva su pantalla (DESIGN.md §3.3.2). */
type Grabado = 'balanza' | 'faro' | 'arbol' | 'reloj-arena' | 'reloj' | 'monedas' | 'sello' | 'abaco'

const FLUJO = [
  { icono: FileUp, titulo: 'Cargá la Historia Laboral', detalle: 'Una sola vez, desde el PDF de ANSES o a mano.' },
  { icono: Scale, titulo: 'Calculá y compará criterios', detalle: 'Haber inicial, movilidad oficial y tramos judiciales.' },
  { icono: FileCheck2, titulo: 'Entregá con constancia sellada', detalle: 'Planilla Excel, informe A4 y verificación con QR.' },
] as const

const BILLETES: { modulo: Modulo; grabado: Grabado; linea: string }[] = [
  { modulo: 'haber', grabado: 'balanza', linea: 'PBU, PC y PAP de la Ley 24.241, con los regímenes especiales y diferenciales.' },
  { modulo: 'retiro', grabado: 'faro', linea: 'El retiro sobre el ingreso base, con sus requisitos y garantías.' },
  { modulo: 'pension', grabado: 'arbol', linea: 'La pensión del grupo y la parte de cada beneficiario, con la prorrata cuando pasa del 100 %.' },
  { modulo: 'moratoria', grabado: 'reloj-arena', linea: 'Qué meses faltan y cuáles se pueden regularizar con las Leyes 24.476 y 27.705.' },
  { modulo: 'movilidad', grabado: 'reloj', linea: 'El haber mes a mes desde 1995, con la ley de cada período o los tramos de una sentencia.' },
  { modulo: 'liquidacion', grabado: 'monedas', linea: 'Diferencias, aguinaldo, prescripción e intereses a tasa pasiva, con los pagos a cuenta.' },
  { modulo: 'comparativo', grabado: 'sello', linea: 'Qué paga cada criterio y cada fallo para el mismo caso, en un solo cuadro.' },
  { modulo: 'calculadoras', grabado: 'abaco', linea: 'Intereses y actualización de importes con las series oficiales.' },
  { modulo: 'indices', grabado: 'abaco', linea: 'IPC, RIPTE, tasa pasiva del BCRA e ISBIC, mes a mes y con su fuente.' },
]

/**
 * «Qué calcula» (DESIGN.md §11.17): flujo de 3 pasos con pulso viajero y un billete 3D foil por módulo, con su
 * viñeta, su ícono, su color de denominación (`--hue-*`) y reflejo holográfico reactivo al puntero.
 */
export function QueCalcula() {
  const acceso = useAcceso()
  const cuerpoRef = useRef<HTMLDivElement>(null)
  const enVista = useEntraEnVista(cuerpoRef, { umbral: 0.08 })
  const pausado = usePausado(cuerpoRef)
  const [puedeAnimar] = useState(
    () => typeof IntersectionObserver !== 'undefined' && typeof window.matchMedia === 'function' && movimientoPermitido(),
  )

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
        <ul className="landing-billetes">
          {BILLETES.map(({ modulo, grabado, linea }, indice) => {
            const item = allNavItems.find((nav) => nav.modulo === modulo)
            if (!item) return null
            const Icono = item.icon
            // Sin sesión, el billete lleva al ingreso y vuelve al módulo.
            const destino = acceso === 'abierta' ? item.to : `/ingresar?volver=${encodeURIComponent(item.to)}`
            return (
              <m.li
                key={modulo}
                initial={puedeAnimar ? { opacity: 0, y: 14 } : false}
                animate={!puedeAnimar || enVista ? { opacity: 1, y: 0 } : { opacity: 0, y: 14 }}
                whileHover={puedeAnimar ? { y: -3 } : undefined}
                whileTap={puedeAnimar ? { scale: 0.99 } : undefined}
                transition={{ duration: 0.4, delay: Math.min(indice, 5) * 0.045, ...RESORTE_TACTIL }}
              >
                <TarjetaInclinada maxGrados={2.6} className="landing-billete-marco">
                  <ShellLink to={destino} className="landing-billete" data-modulo={modulo} onPointerMove={onPointerBrillo}>
                    <span className="landing-billete-grabado" data-grabado={grabado} aria-hidden="true" />
                    <span className="landing-billete-serie" aria-hidden="true">{String(indice + 1).padStart(2, '0')}</span>
                    <span className="landing-billete-icono" aria-hidden="true"><Icono size={20} strokeWidth={1.8} /></span>
                    <span className="landing-billete-nombre">{item.label}</span>
                    <span className="landing-billete-linea">{linea}</span>
                    <ArrowRight aria-hidden="true" size={18} className="landing-billete-flecha" />
                  </ShellLink>
                </TarjetaInclinada>
              </m.li>
            )
          })}
        </ul>
      </div>
    </Seccion>
  )
}
