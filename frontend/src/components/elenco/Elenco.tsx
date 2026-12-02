import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'

/**
 * El elenco de Iusia (DESIGN.md §10.6): personajes propios, planos y geométricos, para los momentos y estados
 * (primer uso, vacíos, esperas, éxitos). Nunca acompañan tablas, montos ni trazabilidad. Dibujados en SVG por
 * código con la paleta de Iusia; cada uno tiene los mismos cinco ánimos y su máquina de Rive especificada.
 */

export type Quien = 'ines' | 'bruno' | 'elsa' | 'ramiro' | 'folio'
export type Animo = 'neutral' | 'feliz' | 'pensando' | 'festejando' | 'preocupado'
/** Gestos con loop mientras el personaje está en pantalla. */
export type Gesto = 'ninguno' | 'saluda' | 'calcula'

const tinta = '#1B2620'

/** Rostro común: ojos, cejas y boca en coordenadas relativas al centro de la cara. */
function Rostro({ x, y, animo, ojo = 6.5 }: { x: number; y: number; animo: Animo; ojo?: number }) {
  const mira = animo === 'pensando' ? { dx: -1.8, dy: -2 } : { dx: 0, dy: 0.6 }
  const cejaY = animo === 'feliz' || animo === 'festejando' ? -13 : animo === 'pensando' ? -12.5 : -12
  const cejaIzq = animo === 'preocupado' ? 14 : animo === 'pensando' ? -8 : 0
  const cejaDer = animo === 'preocupado' ? -14 : 0
  const contentos = animo === 'festejando'
  return (
    <g className="rostro" transform={`translate(${x} ${y})`}>
      {contentos ? (
        <g fill="none" stroke={tinta} strokeWidth="2.4" strokeLinecap="round">
          <path d={`M${-9 - 4} 1 Q-9 -5 ${-9 + 4} 1`} />
          <path d={`M${9 - 4} 1 Q9 -5 ${9 + 4} 1`} />
        </g>
      ) : (
        <g className="ojos">
          <circle cx="-9" cy="0" r={ojo} fill="#fff" />
          <circle cx="9" cy="0" r={ojo} fill="#fff" />
          <circle cx={-9 + mira.dx} cy={mira.dy} r={ojo * 0.5} fill={tinta} />
          <circle cx={9 + mira.dx} cy={mira.dy} r={ojo * 0.5} fill={tinta} />
        </g>
      )}
      <rect x="-13.5" y={cejaY} width="9" height="2.4" rx="1.2" fill={tinta} transform={`rotate(${cejaIzq} -9 ${cejaY})`} />
      <rect x="4.5" y={cejaY} width="9" height="2.4" rx="1.2" fill={tinta} transform={`rotate(${cejaDer} 9 ${cejaY})`} />
      <g transform="translate(0 15)">
        {animo === 'feliz' && <path d="M-8 -2 Q0 10 8 -2 Z" fill={tinta} />}
        {animo === 'festejando' && (
          <>
            <path d="M-9 -3 Q0 15 9 -3 Z" fill={tinta} />
            <path d="M-4.5 6 Q0 3 4.5 6 Q0 9 -4.5 6Z" fill="#E77C7C" />
          </>
        )}
        {animo === 'neutral' && <path d="M-6 -1 Q0 4 6 -1" fill="none" stroke={tinta} strokeWidth="2.2" strokeLinecap="round" />}
        {animo === 'pensando' && <path d="M-5 1 Q0 0 5 -1.5" fill="none" stroke={tinta} strokeWidth="2.2" strokeLinecap="round" />}
        {animo === 'preocupado' && <path d="M-6 3 Q0 -3 6 3" fill="none" stroke={tinta} strokeWidth="2.2" strokeLinecap="round" />}
      </g>
    </g>
  )
}

/** Brazo que cuelga del hombro (ox, oy); al festejar gira hacia arriba. */
function Brazo({ lado, ox, oy, color, piel, largo = 40, children }: {
  lado: 'izq' | 'der'
  ox: number
  oy: number
  color: string
  piel: string
  largo?: number
  children?: ReactNode
}) {
  return (
    <g className={`brazo brazo-${lado}`}>
      <rect x={ox - 5} y={oy - 2} width="10" height={largo} rx="5" fill={color} />
      <circle cx={ox} cy={oy + largo} r="5.5" fill={piel} />
      {children}
    </g>
  )
}

function Piernas({ color, zapato, y = 134, alto = 30 }: { color: string; zapato?: string; y?: number; alto?: number }) {
  return (
    <g className="piernas">
      <rect x="44" y={y} width="13" height={alto} rx="4" fill={color} />
      <rect x="63" y={y} width="13" height={alto} rx="4" fill={color} />
      <rect className={zapato ? undefined : 'zapato'} x="41" y={y + alto - 2} width="18" height="8" rx="4" fill={zapato} />
      <rect className={zapato ? undefined : 'zapato'} x="61" y={y + alto - 2} width="18" height="8" rx="4" fill={zapato} />
    </g>
  )
}

function Ines({ animo }: { animo: Animo }) {
  const piel = '#B9784F'
  const saco = '#255B48'
  return (
    <>
      <Piernas color="#1D3F66" />
      <g className="torso">
        <Brazo lado="izq" ox={33} oy={82} color={saco} piel={piel} />
        <rect x="34" y="76" width="52" height="60" rx="16" fill={saco} />
        <path d="M52 76 L60 93 L68 76Z" fill="#F3F6F2" />
        <rect x="54" y="68" width="12" height="10" fill={piel} />
        <g className="cabeza">
          <circle cx="60" cy="20" r="11" fill="#2A2320" />
          <rect x="36" y="26" width="48" height="40" rx="20" fill="#2A2320" />
          <rect x="40" y="28" width="40" height="44" rx="18" fill={piel} />
          <path d="M40 46 Q42 26 60 26 Q78 26 80 46 Q70 36 58 38 Q48 39 40 46Z" fill="#2A2320" />
          <Rostro x={60} y={53} animo={animo} />
        </g>
        <Brazo lado="der" ox={87} oy={82} color={saco} piel={piel}>
          <rect x="80" y="109" width="22" height="17" rx="2" fill="#F2D98C" />
          <rect x="80" y="106" width="9" height="5" rx="1.5" fill="#D99B38" />
        </Brazo>
      </g>
    </>
  )
}

function Bruno({ animo }: { animo: Animo }) {
  const piel = '#E8B48F'
  const barba = '#5E3D27'
  const pulover = '#3A6A9E'
  return (
    <>
      <Piernas color="#2F3B36" />
      <g className="torso">
        <Brazo lado="izq" ox={31} oy={76} color={pulover} piel={piel} largo={42} />
        <rect x="32" y="70" width="56" height="66" rx="16" fill={pulover} />
        <path d="M50 70 L60 81 L70 70Z" fill="#F3F6F2" />
        <g fill="#1D3F66" opacity="0.45">
          <rect x="44" y="96" width="7" height="7" transform="rotate(45 47.5 99.5)" />
          <rect x="57" y="104" width="7" height="7" transform="rotate(45 60.5 107.5)" />
          <rect x="70" y="96" width="7" height="7" transform="rotate(45 73.5 99.5)" />
        </g>
        <g className="cabeza">
          <circle cx="37" cy="42" r="5" fill={piel} />
          <circle cx="83" cy="42" r="5" fill={piel} />
          <rect x="38" y="14" width="44" height="50" rx="18" fill={piel} />
          <rect x="37" y="22" width="7" height="18" rx="3.5" fill={barba} />
          <rect x="76" y="22" width="7" height="18" rx="3.5" fill={barba} />
          <path d="M38 44 Q40 72 60 73 Q80 72 82 44 Q76 60 60 60 Q44 60 38 44Z" fill={barba} />
          <Rostro x={60} y={40} animo={animo} ojo={5.6} />
          <g fill="none" stroke={tinta} strokeWidth="2">
            <circle cx="51" cy="40" r="8.5" />
            <circle cx="69" cy="40" r="8.5" />
            <path d="M59.5 40 h1" />
          </g>
        </g>
        <Brazo lado="der" ox={89} oy={76} color={pulover} piel={piel} largo={42}>
          <g className="calculadora">
            <rect x="82" y="104" width="18" height="24" rx="3" fill="#CDD6CE" />
            <rect x="85" y="107" width="12" height="5" rx="1" fill="#7FC4A0" />
            <g fill="#52665C">
              <circle cx="87" cy="117" r="1.4" /><circle cx="91" cy="117" r="1.4" /><circle cx="95" cy="117" r="1.4" />
              <circle cx="87" cy="122" r="1.4" /><circle cx="91" cy="122" r="1.4" /><circle cx="95" cy="122" r="1.4" />
            </g>
          </g>
        </Brazo>
      </g>
    </>
  )
}

function Elsa({ animo }: { animo: Animo }) {
  const piel = '#F3CDB0'
  const pelo = '#DDE3E6'
  const saquito = '#D99B38'
  return (
    <>
      <g className="piernas">
        <rect x="48" y="152" width="8" height="12" fill={piel} />
        <rect x="64" y="152" width="8" height="12" fill={piel} />
        <rect className="zapato" x="44" y="162" width="15" height="8" rx="4" />
        <rect className="zapato" x="61" y="162" width="15" height="8" rx="4" />
      </g>
      <g className="torso">
        <Brazo lado="izq" ox={33} oy={88} color={saquito} piel={piel} largo={36} />
        <path d="M38 130 L82 130 L87 156 L33 156Z" fill="#3A6A9E" />
        <rect x="34" y="82" width="52" height="54" rx="18" fill={saquito} />
        <rect x="52" y="82" width="16" height="38" fill="#F3F6F2" />
        <circle cx="60" cy="95" r="1.6" fill="#8A5A12" />
        <circle cx="60" cy="105" r="1.6" fill="#8A5A12" />
        <g className="cabeza">
          <circle cx="60" cy="30" r="10" fill={pelo} />
          <rect x="38" y="36" width="44" height="36" rx="18" fill={pelo} />
          <rect x="41" y="40" width="38" height="40" rx="17" fill={piel} />
          <path d="M41 56 Q44 38 60 38 Q76 38 79 56 Q68 46 60 48 Q50 46 41 56Z" fill={pelo} />
          <circle cx="47" cy="68" r="3.5" fill="#F09A8A" opacity="0.6" />
          <circle cx="73" cy="68" r="3.5" fill="#F09A8A" opacity="0.6" />
          <Rostro x={60} y={61} animo={animo} ojo={6} />
        </g>
        <Brazo lado="der" ox={87} oy={88} color={saquito} piel={piel} largo={36} />
      </g>
    </>
  )
}

function Ramiro({ animo }: { animo: Animo }) {
  const piel = '#8D5A3B'
  const remera = '#7FC4A0'
  return (
    <>
      <Piernas color="#1D3F66" zapato="#E9ECEF" y={130} alto={34} />
      <g className="torso">
        <Brazo lado="izq" ox={33} oy={78} color={remera} piel={piel} largo={38} />
        <rect x="34" y="72" width="52" height="60" rx="16" fill={remera} />
        <path d="M50 72 L60 81 L70 72Z" fill="#4E9474" />
        <g className="cabeza">
          <rect x="40" y="24" width="40" height="44" rx="18" fill={piel} />
          <path d="M40 42 Q40 18 60 18 Q80 18 80 42 Q72 29 60 30 Q48 29 40 42Z" fill="#1E1A17" />
          <Rostro x={60} y={48} animo={animo} />
        </g>
        <Brazo lado="der" ox={87} oy={78} color={remera} piel={piel} largo={38} />
      </g>
    </>
  )
}

function Folio({ animo }: { animo: Animo }) {
  const tapa = '#F2D98C'
  const fondo = '#E9C77A'
  const brazo = '#8A6A2A'
  return (
    <>
      <g className="piernas">
        <rect x="44" y="146" width="8" height="18" rx="3" fill={brazo} />
        <rect x="68" y="146" width="8" height="18" rx="3" fill={brazo} />
        <rect className="zapato" x="40" y="162" width="15" height="8" rx="4" />
        <rect className="zapato" x="65" y="162" width="15" height="8" rx="4" />
      </g>
      <g className="torso">
        <g className="brazo brazo-izq">
          <rect x="16" y="110" width="8" height="26" rx="4" fill={brazo} />
          <circle cx="20" cy="138" r="4.5" fill={brazo} />
        </g>
        <rect x="24" y="62" width="30" height="14" rx="5" fill={fondo} />
        <rect x="24" y="70" width="72" height="76" rx="8" fill={fondo} />
        <g className="hojas">
          <rect x="31" y="58" width="58" height="60" rx="3" fill="#fff" transform="rotate(-4 60 88)" />
          <rect x="33" y="62" width="56" height="58" rx="3" fill="#FBFCFA" />
          <path d="M41 72 h36 M41 79 h40 M41 86 h28" stroke="#CDD6CE" strokeWidth="2" strokeLinecap="round" />
        </g>
        <g className="cabeza">
          <rect x="21" y="88" width="78" height="60" rx="9" fill={tapa} />
          <circle cx="86" cy="136" r="5" fill="#255B48" />
          <Rostro x={60} y={112} animo={animo} ojo={7} />
        </g>
        <g className="brazo brazo-der">
          <rect x="96" y="110" width="8" height="26" rx="4" fill={brazo} />
          <circle cx="100" cy="138" r="4.5" fill={brazo} />
        </g>
      </g>
    </>
  )
}

const cuerpos: Record<Quien, (props: { animo: Animo }) => ReactNode> = {
  ines: Ines, bruno: Bruno, elsa: Elsa, ramiro: Ramiro, folio: Folio,
}


/** Pausa los loops cuando el personaje no está en pantalla o la pestaña está oculta (DESIGN.md §9.6). */
function useEnPantalla<T extends Element>() {
  const ref = useRef<T>(null)
  const [visible, setVisible] = useState(true)
  useEffect(() => {
    const element = ref.current
    if (!element || typeof IntersectionObserver === 'undefined') return
    let enVista = true
    const update = () => setVisible(enVista && document.visibilityState !== 'hidden')
    const observer = new IntersectionObserver(([entry]) => { enVista = entry.isIntersecting; update() })
    observer.observe(element)
    document.addEventListener('visibilitychange', update)
    return () => {
      observer.disconnect()
      document.removeEventListener('visibilitychange', update)
    }
  }, [])
  return [ref, visible] as const
}

/** Un personaje solo, con su ánimo y su gesto. Decorativo salvo que reciba `label`. */
export function Personaje({ quien, animo = 'neutral', gesto = 'ninguno', alto = 120, label, className = '' }: {
  quien: Quien
  animo?: Animo
  gesto?: Gesto
  /** Alto en píxeles; el ancho sale de la proporción 2:3. */
  alto?: number
  label?: string
  className?: string
}) {
  const [ref, visible] = useEnPantalla<SVGSVGElement>()
  const Cuerpo = cuerpos[quien]
  return (
    <svg ref={ref} className={`personaje ${className}`.trim()} viewBox="0 0 120 172" width={Math.round(alto * 120 / 172)} height={alto}
      data-quien={quien} data-animo={animo} data-gesto={gesto} data-quieto={visible ? undefined : ''}
      role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true} focusable="false">
      <ellipse cx="60" cy="169" rx="34" ry="3" fill="currentColor" opacity="0.12" />
      <Cuerpo animo={animo} />
    </svg>
  )
}

/** El elenco junto, como en una foto de grupo (portada de Inicio, acceso). */
export function Elenco({ alto = 180, animo = 'feliz', className = '' }: { alto?: number; animo?: Animo; className?: string }) {
  const [ref, visible] = useEnPantalla<SVGSVGElement>()
  // Atrás los altos, adelante los bajos; Folio al frente, al medio.
  const lugares: { quien: Quien; x: number; y: number; s: number; animo: Animo; gesto: Gesto }[] = [
    { quien: 'bruno', x: 92, y: -8, s: 1.05, animo, gesto: 'ninguno' },
    { quien: 'elsa', x: 222, y: 4, s: 1, animo, gesto: 'ninguno' },
    { quien: 'ines', x: 0, y: 4, s: 1, animo, gesto: 'ninguno' },
    { quien: 'ramiro', x: 160, y: 12, s: 0.98, animo, gesto: 'ninguno' },
    { quien: 'folio', x: 66, y: 52, s: 0.72, animo: animo === 'feliz' ? 'festejando' : animo, gesto: 'saluda' },
  ]
  return (
    <svg ref={ref} className={`elenco ${className}`.trim()} viewBox="0 0 342 180" height={alto} width={Math.round(alto * 342 / 180)}
      data-quieto={visible ? undefined : ''} aria-hidden="true" focusable="false">
      {lugares.map(({ quien, x, y, s, animo: propio, gesto }, index) => {
        const Cuerpo = cuerpos[quien]
        return (
          <g key={quien} className="personaje" data-quien={quien} data-animo={propio} data-gesto={gesto}
            style={{ '--orden': index } as CSSProperties} transform={`translate(${x} ${y}) scale(${s})`}>
            <ellipse cx="60" cy="169" rx="34" ry="3" fill="currentColor" opacity="0.12" />
            <Cuerpo animo={propio} />
          </g>
        )
      })}
    </svg>
  )
}
