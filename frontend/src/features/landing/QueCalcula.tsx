import { ArrowRight } from 'lucide-react'
import { m } from 'motion/react'
import { useRef } from 'react'
import { allNavItems } from '../../components/layout/navigation'
import { TarjetaInclinada } from './MotionLanding'
import { useEntorno } from './entorno'
import { FAMILIAS, MODULOS } from './modulos'
import { RESORTE_TACTIL, moverBrillo } from './movimientoLanding'
import { EncabezadoDeSeccion, Seccion } from './partes'
import { useEntraEnVista, usePuedeAnimar } from './vista'

/**
 * «Qué calcula» (frontend/sitio/DESIGN.md §7, fila 4): los nueve módulos, en tres familias, como billetes con su
 * viñeta, su ícono y su color de denominación (`--hue-*`). El reflejo holográfico sigue al puntero (±6°).
 */
export function QueCalcula() {
  const cuerpoRef = useRef<HTMLDivElement>(null)
  const enVista = useEntraEnVista(cuerpoRef, { umbral: 0.08 })
  const puedeAnimar = usePuedeAnimar()

  return (
    <Seccion id="que-calcula" tono="papel" titulo="calcula-titulo" className="landing-calcula">
      <div ref={cuerpoRef} className="landing-contenedor">
        <EncabezadoDeSeccion id="calcula-titulo" rotulo="Nueve cálculos, un mismo caso" titulo={<>Qué <em>calcula</em></>}>
          <p>Del haber inicial a la liquidación, más las herramientas sueltas del día a día. Cada uno tiene su página, con un ejemplo y las normas que cita.</p>
        </EncabezadoDeSeccion>
        <Billetes puedeAnimar={puedeAnimar} enVista={enVista} compacto />
      </div>
    </Seccion>
  )
}

/**
 * Los billetes de los módulos, agrupados por familia y en el orden del riel de la plataforma (`modulos.ts`). En la
 * app, cada uno lleva a su pantalla, o al ingreso y de vuelta al módulo; en el sitio, a la página del módulo
 * (`EnlaceDeModulo` del entorno). Sin animar (la página `/funciones/` del sitio, sin JavaScript), son enlaces quietos.
 */
export function Billetes({ puedeAnimar = false, enVista = true, nivel = 3, compacto = false }: {
  puedeAnimar?: boolean
  enVista?: boolean
  /** En la portada, en el teléfono: dos columnas y la línea de cada billete solo para el lector de pantalla. */
  compacto?: boolean
  /** El nivel del título de cada familia: debajo del `h2` de la sección, o del `h1` de la página de funciones. */
  nivel?: 2 | 3
}) {
  const { EnlaceDeModulo } = useEntorno()
  const Titulo = nivel === 2 ? 'h2' : 'h3'
  return (
    <div className="s-familias" data-compacto={compacto || undefined}>
      {FAMILIAS.map((familia) => (
        <section key={familia.id} className="s-familia" aria-labelledby={`familia-${familia.id}`}>
          <Titulo id={`familia-${familia.id}`} className="s-familia-titulo">{familia.nombre}</Titulo>
          <ul className="landing-billetes" data-cantidad={familia.modulos.length}>
            {familia.modulos.map((slug) => {
              const publico = MODULOS.find((modulo) => modulo.slug === slug)
              const item = publico && allNavItems.find((nav) => nav.modulo === publico.modulo)
              if (!publico || !item) return null
              const indice = MODULOS.indexOf(publico)
              const Icono = item.icon
              return (
                <m.li
                  key={slug}
                  // §8: nada empieza invisible. A lo sumo 0,4 de opacidad y 8 px.
                  initial={puedeAnimar ? { opacity: 0.4, y: 8 } : false}
                  animate={!puedeAnimar || enVista ? { opacity: 1, y: 0 } : { opacity: 0.4, y: 8 }}
                  whileHover={puedeAnimar ? { y: -3 } : undefined}
                  whileTap={puedeAnimar ? { scale: 0.99 } : undefined}
                  transition={{ duration: 0.4, delay: Math.min(indice, 5) * 0.04, ...RESORTE_TACTIL }}
                >
                  <TarjetaInclinada maxGrados={6} brillo={false} className="landing-billete-marco">
                    <EnlaceDeModulo destino={{ slug, ruta: item.to }} className="landing-billete" data-modulo={publico.modulo} onPointerMove={moverBrillo}>
                      <span className="landing-billete-brillo" aria-hidden="true" />
                      <span className="landing-billete-grabado" data-grabado={publico.grabado} aria-hidden="true" />
                      <span className="landing-billete-serie" aria-hidden="true">{String(indice + 1).padStart(2, '0')}</span>
                      <span className="landing-billete-icono" aria-hidden="true"><Icono size={20} strokeWidth={1.8} /></span>
                      <span className="landing-billete-nombre">{item.label}</span>
                      <span className="landing-billete-linea">{publico.linea}</span>
                      <ArrowRight aria-hidden="true" size={18} className="landing-billete-flecha" />
                    </EnlaceDeModulo>
                  </TarjetaInclinada>
                </m.li>
              )
            })}
          </ul>
        </section>
      ))}
    </div>
  )
}
