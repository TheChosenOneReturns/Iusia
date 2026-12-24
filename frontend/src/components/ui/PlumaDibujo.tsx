import { gestosPermitidos } from '../../lib/movimiento'

/** La pluma de la casa, con la punta en el origen. Los trazos son los de `lib/pluma.ts`. */
export function PlumaDibujo() {
  return (
    <g className="pluma-inclinada">
      <path className="pluma-cuerpo" d="M-4.1-25-3.1-58C-2.8-63.5 2.8-63.5 3.1-58L4.1-25Z" />
      <path className="pluma-brillo" d="M-1.9-27-1.5-56" />
      <path className="pluma-aro" d="M-4.5-28.4h9v3.8h-9z" />
      <path className="pluma-punta" d="M0 0C-1-4.4-5.2-8.8-5.5-14.4-5.7-18.4-4.4-21.4-3.8-24.6H3.8C4.4-21.4 5.7-18.4 5.5-14.4 5.2-8.8 1-4.4 0 0Z" />
      <path className="pluma-corte" d="M0-1.5V-12" />
      <circle className="pluma-ojo" cy={-13.4} r={1.5} />
    </g>
  )
}

/** La pluma que lee un gráfico: su punta va al punto elegido y lo sigue. Va adentro del SVG del gráfico. */
export function PlumaLectora({ x, y }: { x: number; y: number }) {
  if (!gestosPermitidos()) return null
  return <g className="pluma-lectora" style={{ transform: `translate(${x}px, ${y}px)` }}><PlumaDibujo /></g>
}

/** Mientras se calcula, la pluma escribe un renglón. */
export function PlumaQueEscribe() {
  if (!gestosPermitidos()) return null
  return (
    <svg className="pluma-escribe" viewBox="0 -46 150 64" width={118} height={50} aria-hidden="true" focusable="false">
      <path className="pluma-renglon" pathLength={1} d="M6 6C12-6 18-6 19 2S25 10 31 0 42-8 44 2 51 10 57 0 68-8 70 2 78 9 85 0 96-7 99 2 108 9 116 1 130-4 142 3" />
      <g className="pluma-escribe-mano"><PlumaDibujo /></g>
    </svg>
  )
}
