import type { Animo, Escena, Gesto, Quien } from '../elenco/Elenco'
import { Personaje } from '../elenco/ElencoDiferido'
/**
 * Ilustraciones de estado de Iusia (DESIGN.md §10.3): trazo de línea en verde
 * bosque e índigo, sin personas, en SVG en línea para heredar el tema. Cada
 * una anima una sola vez (o en loop mientras dura la espera) y queda quieta
 * con movimiento reducido.
 */
export type IllustrationName =
  | 'expediente-vacio'
  | 'sin-coincidencias'
  | 'sin-datos-periodo'
  | 'sin-conexion'
  | 'loader-expediente'
  | 'exportado'

function Artwork({ name }: { name: IllustrationName }) {
  switch (name) {
    case 'expediente-vacio':
      return (
        <>
          <path className="relleno" d="M18 30h30l6 7h48a4 4 0 0 1 4 4v41a4 4 0 0 1-4 4H18a4 4 0 0 1-4-4V34a4 4 0 0 1 4-4Z" />
          <g className="art-hoja art-hoja-1">
            <rect className="papel" x="30" y="16" width="52" height="40" rx="3" />
            <path d="M38 28h30M38 35h36M38 42h22" />
          </g>
          <g className="art-hoja art-hoja-2">
            <rect className="papel" x="40" y="22" width="52" height="40" rx="3" />
            <path className="acento" d="M48 34h24M48 41h32" />
          </g>
          <path d="M14 48h92v34a4 4 0 0 1-4 4H18a4 4 0 0 1-4-4Z" className="frente" />
          <path d="M52 62h16" />
        </>
      )
    case 'sin-coincidencias':
      return (
        <>
          <rect className="relleno" x="12" y="18" width="76" height="60" rx="5" />
          <path d="M12 32h76M12 48h76M12 64h76M36 18v60" />
          <path className="acento" d="M44 40h30M44 56h18" strokeDasharray="3 4" />
          <g className="art-lupa">
            <circle className="papel" cx="86" cy="58" r="14" />
            <path d="m96 68 12 12" strokeWidth="3" />
            <path className="acento" d="M80 58h12" />
          </g>
        </>
      )
    case 'sin-datos-periodo':
      return (
        <>
          <rect className="relleno" x="14" y="20" width="80" height="62" rx="5" />
          <path d="M14 36h80M34 14v12M74 14v12" />
          <g className="art-grilla">
            {[0, 1, 2, 3].map((row) =>
              [0, 1, 2, 3, 4].map((col) => (
                <rect key={`${row}-${col}`} x={22 + col * 14} y={42 + row * 9} width="8" height="5" rx="1"
                  className={row === 2 && col === 3 ? 'acento-relleno' : 'celda'} />
              )),
            )}
          </g>
          <g className="art-lupa art-lupa-recorre">
            <circle className="papel" cx="92" cy="62" r="12" />
            <path d="m100 71 10 10" strokeWidth="3" />
          </g>
        </>
      )
    case 'sin-conexion':
      return (
        <>
          <path className="acento" d="M10 48h22" />
          <g className="art-enchufe">
            <rect className="relleno" x="32" y="36" width="22" height="24" rx="4" />
            <path d="M54 42h10M54 54h10" strokeWidth="3" />
          </g>
          <path className="art-chispa acento" d="M70 40l4 6-4 4 4 6" />
          <rect className="relleno" x="78" y="32" width="26" height="32" rx="5" />
          <path d="M87 42v10M95 42v10" strokeWidth="2.5" />
          <path d="M104 48h8" />
        </>
      )
    case 'loader-expediente':
      return (
        <>
          <path className="relleno" d="M20 70h80v10a4 4 0 0 1-4 4H24a4 4 0 0 1-4-4Z" />
          <g className="art-pila art-pila-1"><rect className="papel" x="28" y="58" width="64" height="12" rx="2" /></g>
          <g className="art-pila art-pila-2"><rect className="papel" x="32" y="46" width="56" height="12" rx="2" /></g>
          <g className="art-pila art-pila-3"><rect className="papel acento" x="36" y="34" width="48" height="12" rx="2" /></g>
        </>
      )
    case 'exportado':
      return (
        <>
          <path className="relleno" d="M34 12h36l18 18v52a4 4 0 0 1-4 4H34a4 4 0 0 1-4-4V16a4 4 0 0 1 4-4Z" />
          <path d="M70 12v18h18" />
          <path d="M40 40h28M40 48h36" />
          <path className="art-check acento" d="m44 64 9 9 20-20" strokeWidth="3" pathLength={1} />
        </>
      )
  }
}

/**
 * Cada estado tiene su personaje del elenco (DESIGN.md §10.3 y §10.6). El nombre del estado se conserva para
 * no tocar a quienes la usan; el dibujo de línea anterior queda como respaldo con colores forzados (§14).
 */
const elencoPorEstado: Record<IllustrationName, { quien: Quien; animo: Animo; gesto?: Gesto; escena?: Escena }> = {
  'expediente-vacio': { quien: 'ines', animo: 'feliz', gesto: 'saluda', escena: 'bienvenida' },
  'sin-coincidencias': { quien: 'bruno', animo: 'pensando', escena: 'busqueda' },
  'sin-datos-periodo': { quien: 'elsa', animo: 'preocupado', escena: 'calendario' },
  'sin-conexion': { quien: 'ramiro', animo: 'preocupado', escena: 'conexion' },
  'loader-expediente': { quien: 'bruno', animo: 'pensando', gesto: 'calcula' },
  exportado: { quien: 'ines', animo: 'festejando', escena: 'entrega' },
}

/** Debajo de este alto la escena no se lee: queda solo el personaje (por ejemplo, en la espera de un cálculo). */
const ALTO_CON_ESCENA = 80

export function StateIllustration({
  name,
  size = 120,
  className = '',
}: {
  name: IllustrationName
  size?: number
  className?: string
}) {
  const { quien, animo, gesto, escena } = elencoPorEstado[name]
  return (
    <>
      <Personaje quien={quien} animo={animo} gesto={gesto} escena={size >= ALTO_CON_ESCENA ? escena : undefined} alto={size} className={`state-art state-art-${name} ${className}`.trim()} />
      {/* Con colores forzados el elenco se oculta y queda el dibujo de línea, que hereda los colores del sistema. */}
      <svg
        className={`state-art state-art-linea state-art-${name} ${className}`.trim()}
        width={size}
        height={size * 0.8}
        viewBox="0 0 120 96"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        focusable="false"
      >
        <Artwork name={name} />
      </svg>
    </>
  )
}

/** Espera de un cálculo: loader del expediente y texto, con la barra accesible. */
export function CalculatingState({ label }: { label: string }) {
  return (
    <div className="calculating-state" role="status">
      <StateIllustration name="loader-expediente" size={56} />
      <span>{label}</span>
      <progress aria-label={label} className="visually-hidden" />
    </div>
  )
}
