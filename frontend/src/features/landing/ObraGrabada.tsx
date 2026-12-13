import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { piezasDeLaObra, type Pieza } from '../../components/brand/palacio/dibujo'
import type { FaseObra, Obra } from '../../components/brand/palacio/tipos'
import { movimientoPermitido } from '../../lib/movimiento'

/** Lo que pide la pieza cuando se acerca a la vista: el módulo de su obra (`import()`), que llega en un chunk aparte. */
export type CargarObra = () => Promise<Obra>

/** En qué está la obra: esperando su turno, dibujándose o terminada (con movimiento reducido, terminada de entrada). */
export type EstadoObra = 'espera' | 'dibujando' | 'lista'

/** Desde este grosor, la línea es un contorno; las más finas son el rayado (igual que en `dibujo.ts`). */
const GROSOR_CONTORNO = 1.4

/** El cometa de la pluma, en unidades del lienzo: estela, núcleo y punta (como en el palacio del acceso). */
const COMETA = [
  { clase: 's-obra-luz is-estela', largo: 64, grosor: 1.3, minimo: 1.4 },
  { clase: 's-obra-luz', largo: 18, grosor: 1.7, minimo: 1.8 },
  { clase: 's-obra-luz is-punta', largo: 6, grosor: 4.4, minimo: 5 },
] as const

const tiempo = ({ inicio, duracion }: { inicio: number; duracion: number }): CSSProperties => ({
  animationDelay: `${inicio}s`,
  animationDuration: `${duracion}s`,
})

const cometa = (pieza: Pieza, capa: (typeof COMETA)[number]): CSSProperties =>
  ({ ...tiempo(pieza), '--luz': Math.min(capa.largo / Math.max(pieza.largo, 1), 0.6) }) as CSSProperties

/** Las obras ya pedidas: volver a una pieza no la vuelve a bajar. */
const pedidas = new Map<CargarObra, Promise<Obra>>()
function pedir(cargar: CargarObra) {
  let pedido = pedidas.get(cargar)
  if (!pedido) {
    pedido = cargar()
    pedidas.set(cargar, pedido)
  }
  return pedido
}

/** Si la obra de esta clave ya se dibujó en la sesión (`sessionStorage`). Sin almacenamiento, nunca. */
function yaDibujada(clave: string | undefined) {
  if (!clave) return false
  try {
    return sessionStorage.getItem(clave) === '1'
  } catch {
    return false
  }
}

function marcarDibujada(clave: string | undefined) {
  if (!clave) return
  try {
    sessionStorage.setItem(clave, '1')
  } catch {
    // Sin almacenamiento: se vuelve a dibujar en la próxima visita.
  }
}

/** Las rutas de una fase terminada, de a una por grosor, con su clase de tinta. */
function FaseTerminada({ fase }: { fase: FaseObra }) {
  return (
    <g data-fase={fase.id} data-tinta={fase.tinta}>
      {fase.trazos.map((trazo) => (
        <path key={trazo.ancho} d={trazo.d} strokeWidth={trazo.ancho}
          className={fase.guia ? 's-obra-guia' : trazo.ancho >= GROSOR_CONTORNO ? 's-obra-contorno' : 's-obra-rayado'} />
      ))}
    </g>
  )
}

/**
 * Una lámina grabada que se dibuja sola (frontend/sitio/DESIGN.md §6): generaliza el palacio del acceso
 * (`PalacioEnObra`). Mientras se dibuja, cada línea es una pieza propia con `stroke-dashoffset` sobre `pathLength="1"`,
 * el rayado va de a pasadas de hasta doce líneas, las piezas que esperan quedan con `visibility: hidden` y cada
 * contorno lleva un cometa en la punta. Al terminar, las piezas se juntan en las rutas completas.
 *
 * - En el servidor y mientras se hidrata no hay obra: solo el lugar reservado, con la proporción del lienzo. Sin
 *   JavaScript, el sitio muestra el dibujo quieto (`quieta`, una máscara que solo aparece en `<noscript>`).
 * - La obra se pide con `import()` cuando la pieza se acerca a la vista, o cuando `activa` pasa a verdadero.
 * - `dibujar` en falso, con movimiento reducido o si `sesion` dice que ya se dibujó: aparece terminada.
 * - `capas`: al terminar, las fases se reparten en un SVG por capa (el paralaje del héroe, las hojas de la entrega).
 */
export function ObraGrabada({
  cargar,
  ancho,
  alto,
  dibujar = true,
  activa,
  margen = '320px 0px',
  sesion,
  capas,
  quieta,
  className,
  onEstado,
}: {
  cargar: CargarObra
  /** El lienzo de la obra, para reservar su lugar antes de que llegue. */
  ancho: number
  alto: number
  dibujar?: boolean
  /** Sin este valor, la pieza se carga sola al acercarse a la vista. */
  activa?: boolean
  margen?: string
  /** La clave de `sessionStorage` de las obras que se dibujan una vez por sesión (el héroe). */
  sesion?: string
  capas?: Readonly<Record<string, readonly string[]>>
  /** La dirección del dibujo quieto (`.svg?url`), para el sitio sin JavaScript. */
  quieta?: string
  className?: string
  onEstado?: (estado: EstadoObra) => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [cerca, setCerca] = useState(false)
  const [obra, setObra] = useState<Obra | null>(null)
  const [enObra, setEnObra] = useState(false)
  const avisar = useRef(onEstado)
  useEffect(() => {
    avisar.current = onEstado
  })

  // Sin `activa`, la pieza mira su propia distancia a la vista. Un contenedor oculto (display: none) nunca entra.
  useEffect(() => {
    if (activa !== undefined || cerca) return
    const elemento = ref.current
    if (!elemento || typeof IntersectionObserver === 'undefined') {
      setCerca(true)
      return
    }
    const observador = new IntersectionObserver((entradas) => {
      if (entradas.some((entrada) => entrada.isIntersecting)) setCerca(true)
    }, { rootMargin: margen })
    observador.observe(elemento)
    return () => observador.disconnect()
  }, [activa, cerca, margen])

  const pedida = activa ?? cerca
  useEffect(() => {
    if (!pedida || obra) return
    let vigente = true
    void pedir(cargar).then((llegada) => {
      if (!vigente) return
      const animar = dibujar && movimientoPermitido() && !yaDibujada(sesion)
      setObra(llegada)
      setEnObra(animar)
      if (animar) marcarDibujada(sesion)
    })
    return () => {
      vigente = false
    }
  }, [pedida, obra, cargar, dibujar, sesion])

  const piezas = useMemo(() => (obra && enObra ? piezasDeLaObra(obra) : []), [obra, enObra])
  const fin = useMemo(() => Math.max(0, ...piezas.map((pieza) => pieza.inicio + pieza.duracion)), [piezas])

  useEffect(() => {
    if (!obra) {
      avisar.current?.('espera')
      return
    }
    if (!enObra) {
      avisar.current?.('lista')
      return
    }
    avisar.current?.('dibujando')
    const id = window.setTimeout(() => setEnObra(false), (fin + 0.25) * 1000)
    return () => window.clearTimeout(id)
  }, [obra, enObra, fin])

  const lienzo = {
    viewBox: `0 0 ${ancho} ${alto}`,
    preserveAspectRatio: 'xMidYMid meet',
    focusable: 'false' as const,
    fill: 'none',
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  }

  const grupos = useMemo(() => {
    if (!obra) return []
    if (!capas) return [{ capa: 'todo', fases: obra.fases }]
    const asignadas = new Set(Object.values(capas).flat())
    const resto = obra.fases.filter((fase) => !asignadas.has(fase.id))
    return [
      ...(resto.length ? [{ capa: 'fondo', fases: resto }] : []),
      ...Object.entries(capas).map(([capa, ids]) => ({ capa, fases: obra.fases.filter((fase) => ids.includes(fase.id)) })),
    ]
  }, [obra, capas])

  return (
    <div ref={ref} aria-hidden="true" className={['s-obra', className].filter(Boolean).join(' ')}
      data-estado={!obra ? 'espera' : enObra ? 'dibujando' : 'lista'}
      style={{ aspectRatio: `${ancho} / ${alto}`, ...(quieta ? { '--quieta': `url("${quieta}")` } : {}) } as CSSProperties}>
      {quieta && <span className="s-obra-quieta" />}
      {obra && enObra && (
        <>
          <svg {...lienzo} className="s-obra-lienzo">
            {piezas.map((pieza, i) => (
              <path key={i} d={pieza.d} strokeWidth={pieza.ancho} pathLength={1} style={tiempo(pieza)}
                data-tinta={pieza.tinta} data-rayado={(!pieza.guia && pieza.ancho < GROSOR_CONTORNO) || undefined}
                className={pieza.guia ? 's-obra-pieza is-guia' : 's-obra-pieza'} />
            ))}
          </svg>
          <svg {...lienzo} className="s-obra-luces">
            {piezas.map((pieza, i) => pieza.conLuz && (
              <g key={i} data-guia={pieza.guia || undefined}>
                {COMETA.map((capa) => (
                  <path key={capa.clase} d={pieza.d} strokeWidth={Math.max(pieza.ancho * capa.grosor, capa.minimo)} pathLength={1}
                    className={capa.clase} style={cometa(pieza, capa)} />
                ))}
              </g>
            ))}
          </svg>
        </>
      )}
      {obra && !enObra && grupos.map(({ capa, fases }) => (
        <svg key={capa} {...lienzo} className="s-obra-lienzo s-obra-capa" data-capa={capa}>
          {fases.map((fase) => <FaseTerminada key={fase.id} fase={fase} />)}
        </svg>
      ))}
    </div>
  )
}
