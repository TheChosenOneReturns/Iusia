import '../../../styles/palacio.css'
import { useEffect, useState, type CSSProperties } from 'react'
import { adornosPermitidos, useAdornos } from '../../../lib/movimiento'
import { piezasDeLaObra, type Pieza } from './dibujo'
import { PALACIO } from './obra'

/** Cada línea de la obra, con su momento: se calcula una vez, al cargar el chunk. */
const PIEZAS = piezasDeLaObra(PALACIO)
/** Lo que dura la obra entera, en segundos: después ya no queda nada que dibujar. */
const FIN = Math.max(...PIEZAS.map((pieza) => pieza.inicio + pieza.duracion))
/** El sello del frontón (scripts/generar-grabados.mjs): la luz se asienta ahí cuando termina de grabarse. */
const SELLO = { x: 640, y: 382, r: 25 }
const FIN_DEL_SELLO = Math.max(...PALACIO.fases.filter((fase) => fase.id === 'sello').map((fase) => fase.inicio + fase.duracion))

/**
 * Los aros del sello del frontón, tal como los grabó la obra: tres epitrocoides finas y el círculo que las encierra.
 * Van también en su propia capa, nítidos y sin el desvanecido del cielo, para que giren y brillen.
 */
const AROS_DEL_SELLO = PALACIO.fases.filter((fase) => fase.id === 'sello')
  .flatMap((fase) => fase.trazos)
  .flatMap(({ d, ancho }) => d.split(/(?=M)/).filter(Boolean).map((tramo) => ({ d: tramo, ancho })))
  .map((aro, indice) => ({ ...aro, vuelta: 26 + indice * 9, sentido: indice % 2 === 0 ? 'normal' : 'reverse' }))
/** El cuadro del sello en el lienzo: 60 unidades alrededor de su centro, con lugar para el halo. */
const VISTA_DEL_SELLO = `${SELLO.x - 30} ${SELLO.y - 30} 60 60`

const lienzo = {
  viewBox: `0 0 ${PALACIO.ancho} ${PALACIO.alto}`,
  focusable: 'false' as const,
  fill: 'none',
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
}

const tiempo = ({ inicio, duracion }: { inicio: number; duracion: number }): CSSProperties => ({
  animationDelay: `${inicio}s`,
  animationDuration: `${duracion}s`,
})

/**
 * La luz de la pluma es un cometa, en unidades del lienzo: una estela tenue que se desvanece, un núcleo blanco y un
 * punto de luz en la punta. Las tres terminan donde está la punta del trazo.
 */
const COMETA = [
  { clase: 'palacio-luz palacio-luz-estela', largo: 72, grosor: 1.3, minimo: 1.4 },
  { clase: 'palacio-luz', largo: 20, grosor: 1.7, minimo: 1.8 },
  { clase: 'palacio-luz palacio-luz-punta', largo: 6, grosor: 5, minimo: 6 },
] as const

const cometa = (pieza: Pieza, capa: (typeof COMETA)[number]): CSSProperties =>
  ({ ...tiempo(pieza), '--luz': Math.min(capa.largo / Math.max(pieza.largo, 1), 0.6) }) as CSSProperties

/**
 * El palacio grabado del acceso, que se construye (DESIGN.md §11.1). Es el mismo dibujo de `palacio.svg` (templo con
 * dos alas, explanada, urnas, faroles y un cielo alto), separado en fases de obra por `scripts/generar-grabados.mjs`: trazado y
 * explanada, escalinata y zócalos, columnas desde el centro, pilastras y ventanas, entablamento y áticos, frontón con
 * su sello y, al final, el cielo renglón por renglón.
 *
 * Mientras se construye, cada línea es una pieza propia (`dibujo.ts`): se traza de punta a punta a paso parejo, primero
 * los contornos y después el rayado. La luz del lienzo:
 * - los contornos llevan una luz en la punta de su propia línea, que se apaga cuando la línea termina;
 * - una luz rasante cruza el lienzo y hace brillar las líneas por donde pasa;
 * - detrás del templo sube una lumbre a medida que la obra crece, y al final se asienta en el sello del frontón.
 *
 * Al terminar, las piezas se reemplazan por las rutas completas, que se ven igual y pesan cien veces menos. `animar`
 * en falso, con movimiento reducido o en modo liviano, aparece terminado y con la lumbre quieta. Solo líneas y degradés.
 */
export function PalacioEnObra({ animar, className }: { animar: boolean; className?: string }) {
  const { alto, fases } = PALACIO
  const [enObraInicial, setEnObra] = useState(() => animar && adornosPermitidos())
  // Si el equipo resulta lento a mitad del dibujo (modo liviano), el palacio aparece terminado.
  const adornos = useAdornos()
  const enObra = enObraInicial && adornos
  useEffect(() => {
    if (!enObra) return
    const id = window.setTimeout(() => setEnObra(false), (FIN + 0.3) * 1000)
    return () => window.clearTimeout(id)
  }, [enObra])

  return (
    <div aria-hidden="true" className={['palacio-obra', className].filter(Boolean).join(' ')} data-animar={animar || undefined}>
      <span className="palacio-lumbre" />
      <div className="palacio-lienzo">
        <svg {...lienzo} className="palacio">
          <defs>
            {/* La tinta de los grabados (--grabado-tinta): lila arriba, pervinca abajo */}
            <linearGradient id="palacio-tinta" x1="0" y1="0" x2="0" y2={alto} gradientUnits="userSpaceOnUse">
              <stop offset="0" stopColor="#f1ebff" />
              <stop offset="0.42" stopColor="#c2acff" />
              <stop offset="1" stopColor="#8d8cff" />
            </linearGradient>
            <radialGradient id="palacio-sello-luz">
              <stop offset="0" stopColor="#ffffff" />
              <stop offset="0.3" stopColor="#e4d8ff" stopOpacity="0.85" />
              <stop offset="1" stopColor="#c9b5ff" stopOpacity="0" />
            </radialGradient>
          </defs>
          <circle cx={SELLO.x} cy={SELLO.y} r={SELLO.r * 3.4} fill="url(#palacio-sello-luz)" className="palacio-sello-luz"
            style={{ animationDelay: `${FIN_DEL_SELLO - 0.35}s` }} />
          <g stroke="url(#palacio-tinta)">
            {enObra
              ? PIEZAS.map((pieza, i) => (
                <path key={i} d={pieza.d} strokeWidth={pieza.ancho} pathLength={1} style={tiempo(pieza)}
                  className={pieza.guia ? 'palacio-pieza palacio-guia' : 'palacio-pieza'} />
              ))
              : fases.map((fase, i) => fase.trazos.map((trazo) => (
                <path key={`${i}-${trazo.ancho}`} d={trazo.d} strokeWidth={trazo.ancho}
                  className={fase.guia ? 'palacio-guia' : 'palacio-trazo'} />
              )))}
          </g>
        </svg>
        {enObra && (
          <svg {...lienzo} className="palacio-luces">
            {PIEZAS.map((pieza, i) => pieza.conLuz && (
              <g key={i} data-guia={pieza.guia || undefined}>
                {COMETA.map((capa) => (
                  <path key={capa.clase} d={pieza.d} strokeWidth={Math.max(pieza.ancho * capa.grosor, capa.minimo)} pathLength={1}
                    className={capa.clase} style={cometa(pieza, capa)} />
                ))}
              </g>
            ))}
          </svg>
        )}
      </div>
      {/*
        El sello del frontón, en limpio: un medallón ubicado sobre el dibujo. Cada aro gira en su propia capa, en la
        tarjeta gráfica, y brilla al pasar por una luz quieta, como los aros de la marca.
      */}
      <div className="sello-capa">
        <div className="sello-medallon" style={{ animationDelay: `${FIN_DEL_SELLO - 0.4}s` }}>
          {AROS_DEL_SELLO.map(({ d, ancho, vuelta, sentido }, indice) => {
            const aro = (clase: string, grosor: number) => (
              <div className="sello-rueda">
                <svg viewBox={VISTA_DEL_SELLO} fill="none" strokeLinecap="round" strokeLinejoin="round" focusable="false">
                  {clase === 'linea' && <path d={d} strokeWidth={ancho * 4} className="sello-aro-halo" />}
                  <path d={d} strokeWidth={ancho * grosor} className={`sello-aro-${clase}`} />
                </svg>
              </div>
            )
            return (
              <div key={indice} className="sello-aro" style={{ '--vuelta': `${vuelta}s`, '--sentido': sentido } as CSSProperties}>
                {aro('linea', 1.25)}
                <div className="sello-luz">{aro('brillo', 1.6)}</div>
              </div>
            )
          })}
        </div>
      </div>
      {/* La puerta: por acá se entra y se sale (lib/viewTransition.ts mide dónde quedó). */}
      <span className="palacio-puerta" />
      {/* De acá sale la luz que llena la pantalla al cruzarla, y el claro por el que se abre (movimiento.css). No se ven. */}
      <span className="palacio-umbral" />
      <span className="palacio-umbral es-claro" />
      <span className="palacio-rasante" />
      <span className="palacio-rasante palacio-rasante-velo" />
    </div>
  )
}
