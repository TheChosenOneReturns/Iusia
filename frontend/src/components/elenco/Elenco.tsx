import { Fragment, useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { usePrimeraVez } from './entradas'

/**
 * El elenco de Iusia (DESIGN.md §10.6): cuatro personas propias, planas y redondeadas, para los momentos y
 * estados (primer uso, vacíos, esperas, éxitos). Nunca acompañan tablas, montos ni trazabilidad.
 *
 * - **Esqueleto común** (viewBox 120 × 172, piso en y = 168): hombros en (41,5 · 84) y (78,5 · 84), codos
 *   17 más abajo, manos 18 más abajo del codo, cuello en (60 · 78), ojos en y = 56,5. Los orígenes de las
 *   animaciones viven en el CSS y valen para cualquiera.
 * - **Pose por variables:** cada brazo gira con `--hombro` y su antebrazo con `--codo` (propiedades
 *   registradas en el CSS). El ánimo y el gesto solo cambian esas variables; el objeto de la mano gira al
 *   revés para quedar derecho.
 * - **Tintas con volumen:** cada material tiene un degradé que sale de su color mezclado con el tono de luz y
 *   el de sombra del tema (`--elenco-luz-tono`, `--elenco-sombra-tono`). Cambia solo entre claro, oscuro y
 *   tinta, sin tocar el dibujo.
 */

export type Quien = 'ines' | 'bruno' | 'elsa' | 'ramiro'
export type Animo = 'neutral' | 'feliz' | 'pensando' | 'festejando' | 'preocupado'
/** Gestos: `saluda` una vez al entrar; `calcula` en loop mientras se espera. */
export type Gesto = 'ninguno' | 'saluda' | 'calcula'
/** Fondo de un estado: el arco del estudio con el objeto que cuenta qué pasa. */
export type Escena = 'bienvenida' | 'busqueda' | 'calendario' | 'conexion' | 'entrega'

const TINTA = '#1B2620'
const BOCA = '#3A1D18'
const LENGUA = '#E7837A'

const CABEZA = 'M60 28C73.2 28 82 37.4 82 50.5V55C82 67.6 72.4 76.5 60 76.5S38 67.6 38 55V50.5C38 37.4 46.8 28 60 28Z'
const TORSO = 'M46 79H74C77.5 79 80 81.5 80.3 85L82.5 131C82.7 134.8 80 137.5 76.5 137.5H43.5C40 137.5 37.3 134.8 37.5 131L39.7 85C40 81.5 42.5 79 46 79Z'
const ESTRELLA = 'M0-5C.6-1 1-.6 5 0C1 .6.6 1 0 5C-.6 1-1 .6-5 0C-1-.6-.6-1 0-5Z'

/* ── Tintas ─────────────────────────────────────────────────────────── */

const luz = (color: string, k = 1) => `color-mix(in oklab, ${color}, var(--elenco-luz-tono) calc(var(--elenco-luz) * ${k}))`
const sombra = (color: string, k = 1) => `color-mix(in oklab, ${color}, var(--elenco-sombra-tono) calc(var(--elenco-osc) * ${k}))`

type Paleta = Record<string, string>
/** `t('saco')` es el volumen (luz arriba a la izquierda); `t('saco', true)`, el cilindro de brazos y piernas. */
type Tinta = (material: string, cilindro?: boolean) => string

function tintas(id: string, paleta: Paleta): [ReactNode, Tinta] {
  const defs = (
    <defs>
      {Object.entries(paleta).map(([material, color]) => (
        <Fragment key={material}>
          <linearGradient id={`${id}-${material}`} x1="0.15" y1="0" x2="0.85" y2="1">
            <stop offset="0" style={{ stopColor: luz(color) }} />
            <stop offset="0.48" style={{ stopColor: color }} />
            <stop offset="1" style={{ stopColor: sombra(color) }} />
          </linearGradient>
          <linearGradient id={`${id}-${material}-c`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" style={{ stopColor: sombra(color, 0.7) }} />
            <stop offset="0.36" style={{ stopColor: luz(color, 0.8) }} />
            <stop offset="0.62" style={{ stopColor: color }} />
            <stop offset="1" style={{ stopColor: sombra(color, 1.1) }} />
          </linearGradient>
        </Fragment>
      ))}
      {/* Oclusión al costado del torso, debajo de cada brazo: se va cuando el brazo sube. */}
      {(['izq', 'der'] as const).map((lado) => (
        <linearGradient key={lado} id={`${id}-axila-${lado}`} x1={lado === 'izq' ? 0 : 1} y1="0" x2={lado === 'izq' ? 1 : 0} y2="0">
          <stop offset="0" className="oclusion-tono" style={{ stopOpacity: 0.34 }} />
          <stop offset="1" className="oclusion-tono" style={{ stopOpacity: 0 }} />
        </linearGradient>
      ))}
    </defs>
  )
  return [defs, (material, cilindro = false) => `url(#${id}-${material}${cilindro ? '-c' : ''})`]
}

/** Sombras que dependen de la pose: la del mentón (se corre al inclinar la cabeza) y las de las axilas. */
function Oclusiones({ id }: { id: string }) {
  return (
    <>
      <path className="sombra-axila izq" d="M39.9 86H46.4L45 127H38Z" fill={`url(#${id}-axila-izq)`} />
      <path className="sombra-axila der" d="M80.1 86H73.6L75 127H82Z" fill={`url(#${id}-axila-der)`} />
      <ellipse className="sombra-menton oclusion" cx="60" cy="80.6" rx="11" ry="4.6" />
    </>
  )
}

/* ── Rostro ─────────────────────────────────────────────────────────── */

const cejas: Record<Animo, [string, string]> = {
  neutral: ['M47.5 49.2Q51 47.4 54.5 49', 'M65.5 49Q69 47.4 72.5 49.2'],
  feliz: ['M47.5 48Q51 45.8 54.5 47.6', 'M65.5 47.6Q69 45.8 72.5 48'],
  festejando: ['M47.5 47.4Q51 45 54.5 47', 'M65.5 47Q69 45 72.5 47.4'],
  pensando: ['M47.5 46.4Q51 43.6 54.5 46', 'M65.5 49.6Q69 48.8 72.5 49.6'],
  preocupado: ['M47.5 49.8Q51.4 49.2 54.5 46.8', 'M65.5 46.8Q68.6 49.2 72.5 49.8'],
}

function Boca({ animo, y }: { animo: Animo; y: number }) {
  if (animo === 'feliz') {
    return (
      <>
        <path d={`M55.4 ${y - 1}Q60 ${y + 0.6} 64.6 ${y - 1}Q60 ${y + 7} 55.4 ${y - 1}Z`} fill={BOCA} />
        <ellipse cx="60" cy={y + 2.2} rx="1.8" ry="0.8" fill={LENGUA} />
      </>
    )
  }
  if (animo === 'festejando') {
    return (
      <>
        <path d={`M54.6 ${y - 1.6}Q60 ${y} 65.4 ${y - 1.6}Q60 ${y + 10.4} 54.6 ${y - 1.6}Z`} fill={BOCA} />
        <ellipse cx="60" cy={y + 3.2} rx="2.4" ry="1.1" fill={LENGUA} />
      </>
    )
  }
  const d = {
    neutral: `M56.2 ${y}Q60 ${y + 3} 63.8 ${y}`,
    pensando: `M57 ${y + 1}Q60 ${y + 0.6} 63.2 ${y - 0.6}`,
    preocupado: `M55.6 ${y + 1.6}Q57.8 ${y - 0.6} 60 ${y + 0.8}Q62.2 ${y + 2.2} 64.4 ${y + 0.2}`,
  }[animo]
  return <path d={d} fill="none" stroke={TINTA} strokeWidth="1.8" strokeLinecap="round" />
}

function Rostro({ animo, ceja, bocaY }: { animo: Animo; ceja: string; bocaY: number }) {
  const [dx, dy] = animo === 'pensando' ? [-1.3, -1.7] : [0, 0]
  return (
    <g className="rostro">
      {animo === 'festejando' ? (
        <g fill="none" stroke={TINTA} strokeWidth="2.1" strokeLinecap="round">
          <path d="M47.6 57.8Q51 53.6 54.4 57.8" />
          <path d="M65.6 57.8Q69 53.6 72.4 57.8" />
        </g>
      ) : (
        <g className="ojos">
          {[51, 69].map((x) => (
            <g key={x}>
              <ellipse cx={x + dx} cy={56.5 + dy} rx="2.7" ry="3.4" fill={TINTA} />
              <circle cx={x + dx + 0.9} cy={55.3 + dy} r="0.95" fill="#fff" />
            </g>
          ))}
        </g>
      )}
      <g fill="none" stroke={ceja} strokeWidth="2.1" strokeLinecap="round">
        <path d={cejas[animo][0]} />
        <path d={cejas[animo][1]} />
      </g>
      <Boca animo={animo} y={bocaY} />
    </g>
  )
}

function Cabeza({ t, piel, ceja, animo, bocaY = 66, rubor = 0.28, detras, peinado, delante }: {
  t: Tinta
  piel: string
  ceja: string
  animo: Animo
  bocaY?: number
  rubor?: number
  detras?: ReactNode
  peinado?: ReactNode
  delante?: ReactNode
}) {
  return (
    <g className="cabeza">
      {detras}
      <circle cx="38.6" cy="57" r="4.2" style={{ fill: sombra(piel, 0.45) }} />
      <circle cx="81.4" cy="57" r="4.2" style={{ fill: sombra(piel, 0.7) }} />
      <path d={CABEZA} fill={t('piel')} />
      {peinado}
      <g fill="#E46F62" opacity={rubor}>
        <ellipse cx="45.4" cy="63.8" rx="3.4" ry="2.1" />
        <ellipse cx="74.6" cy="63.8" rx="3.4" ry="2.1" />
      </g>
      <path d="M59 60.6Q60.2 62.8 61.4 60.9" fill="none" strokeWidth="1.4" strokeLinecap="round" style={{ stroke: sombra(piel, 1.4) }} />
      <Rostro animo={animo} ceja={ceja} bocaY={bocaY} />
      {delante}
      {animo === 'preocupado' && (
        <path className="gota" d="M87 39C87 39 84 43.6 84 45.8A3 3 0 0 0 90 45.8C90 43.6 87 39 87 39Z" fill="#A3CFEC" />
      )}
    </g>
  )
}

/* ── Cuerpo ─────────────────────────────────────────────────────────── */

/**
 * Brazo en dos tramos: el brazo gira en el hombro y el antebrazo en el codo. Los extremos redondeados del
 * mismo ancho se superponen en el codo, así la articulación no se corta al doblarse. El objeto queda entre el
 * antebrazo y la mano, y gira al revés de la pose para quedar derecho.
 */
function Brazo({ lado, t, corta = false, children }: {
  lado: 'izq' | 'der'
  t: Tinta
  corta?: boolean
  children?: ReactNode
}) {
  const x = lado === 'izq' ? 41.5 : 78.5
  return (
    <g className={`brazo brazo-${lado}`}>
      {corta ? (
        <>
          <rect x={x - 4.3} y="81" width="8.6" height="24" rx="4.3" fill={t('piel', true)} />
          <path d={`M${x - 4.7} 96V85.4A4.7 4.7 0 0 1 ${x + 4.7} 85.4V96Z`} fill={t('manga', true)} />
          <rect x={x - 4.7} y="94.4" width="9.4" height="1.6" className="oclusion" />
        </>
      ) : (
        <rect x={x - 4.3} y="81" width="8.6" height="24" rx="4.3" fill={t('manga', true)} />
      )}
      <g className="antebrazo">
        <rect x={x - 4} y="97" width="8" height="22" rx="4" fill={corta ? t('piel', true) : t('manga', true)} />
        {!corta && <rect x={x - 4} y="111.2" width="8" height="3" rx="1.2" className="oclusion puno" />}
        {children && <g className="objeto">{children}</g>}
        <circle cx={x} cy="119" r="4.5" fill={t('piel')} />
      </g>
    </g>
  )
}

/** Zapatos con la punta hacia afuera. Sin color, toman el del tema (`.zapato`). */
function Zapatos({ color }: { color?: string }) {
  const props = { className: color ? undefined : 'zapato', fill: color }
  return (
    <>
      <path {...props} d="M57.5 168H44.2C41.6 168 40.8 165.6 42.4 164C44 162.4 46.4 161.6 49 161.6H57.5Z" />
      <path {...props} d="M62.5 168H75.8C78.4 168 79.2 165.6 77.6 164C76 162.4 73.6 161.6 71 161.6H62.5Z" />
      <path className="zapato-brillo" d="M45 163.6Q47.4 162.6 50 162.6M75 163.6Q72.6 162.6 70 162.6" />
    </>
  )
}

function Piernas({ t, children }: { t: Tinta; children?: ReactNode }) {
  return (
    <g className="piernas">
      <rect x="47.5" y="130" width="10" height="33" rx="3.5" fill={t('pantalon', true)} />
      <rect x="62.5" y="130" width="10" height="33" rx="3.5" fill={t('pantalon', true)} />
      <g className="oclusion" opacity="0.5">
        <rect x="47.5" y="136.6" width="10" height="5" />
        <rect x="62.5" y="136.6" width="10" height="5" />
      </g>
      {children ?? <Zapatos />}
    </g>
  )
}

const cuello = (piel: string) => <rect x="55" y="70" width="10" height="12" rx="2" style={{ fill: sombra(piel, 1.25) }} />

type CuerpoProps = { animo: Animo; id: string }

function Ines({ animo, id }: CuerpoProps) {
  const piel = '#B97A56'
  const pelo = '#2B211C'
  const brillo = '#4D3B33'
  const solapa = '#1C4739'
  const [defs, t] = tintas(id, { piel, pelo, saco: '#255B48', manga: '#21523F', pantalon: '#1F3552', carpeta: '#EAD49A' })
  return (
    <g className="cuerpo">
      {defs}
      <Piernas t={t} />
      <g className="torso">
        {cuello(piel)}
        <path d={TORSO} fill={t('saco')} />
        <path d="M53 79H67L60 97Z" fill="#F5F2E9" />
        <path d="M52.6 79L46.8 80L56 101.6L60 97ZM67.4 79L73.2 80L64 101.6L60 97Z" fill={solapa} />
        <path d="M45 95.6L47.9 92.2L50.8 95.6Z" fill="#8FCDAE" />
        <path d="M43.8 95.8H51.2" stroke={solapa} strokeWidth="1.5" strokeLinecap="round" />
        <circle cx="60" cy="110" r="1.7" fill={solapa} />
        <Oclusiones id={id} />
        <Cabeza
          t={t}
          piel={piel}
          ceja={pelo}
          animo={animo}
          detras={
            <g className="rodete">
              <circle cx="60" cy="22.4" r="8.6" fill={t('pelo')} />
              <path d="M55.2 18.6Q60 15.6 64.8 18.6" fill="none" stroke={brillo} strokeWidth="1.7" strokeLinecap="round" />
            </g>
          }
          peinado={
            <>
              <path d="M37.6 54C36.6 37.6 46.6 28 60 28S83.4 37.6 82.4 54C81.6 50 80 46.6 77.6 44.2C72.8 47.2 66 47.4 60.6 44.6C56 42.2 51.4 41.8 47 43.8C43 45.6 40 49.6 37.6 54Z" fill={t('pelo')} />
              <path d="M47.6 34.4Q53.4 30.8 59.4 30.8" fill="none" stroke={brillo} strokeWidth="1.7" strokeLinecap="round" />
              <rect x="54.6" y="27.4" width="10.8" height="2.8" rx="1.4" fill="#D9A441" />
            </>
          }
          delante={
            <g fill="#D9A441">
              <circle cx="38.4" cy="62.2" r="1.6" />
              <circle cx="81.6" cy="62.2" r="1.6" />
            </g>
          }
        />
        <Brazo lado="izq" t={t} />
        <Brazo lado="der" t={t}>
          <path d="M76 112H92.6A2.4 2.4 0 0 1 95 114.4V136.6A2.4 2.4 0 0 1 92.6 139H76Z" fill={t('carpeta')} />
          <path d="M76 112H81.4V139H76Z" fill="#D6BB76" />
          <rect x="76" y="129" width="19" height="2.4" fill="#2F5E4A" />
        </Brazo>
      </g>
    </g>
  )
}

function Bruno({ animo, id }: CuerpoProps) {
  const piel = '#EDBE9C'
  const pelo = '#6E4A33'
  const borde = '#2B527D'
  const [defs, t] = tintas(id, { piel, pelo, barba: '#7C5339', pulover: '#3A6A9E', manga: '#33608F', pantalon: '#3D4A44', calculadora: '#E3E8E1' })
  return (
    <g className="cuerpo">
      {defs}
      <Piernas t={t} />
      <g className="torso">
        {cuello(piel)}
        <path d={TORSO} fill={t('pulover')} />
        <path d="M37.7 130.6H82.3" stroke={borde} strokeWidth="1.6" />
        <path d="M53 79H67L60 90Z" fill="#F5F2E9" />
        <path d="M53.6 79L59.6 84L55.4 86.8ZM66.4 79L60.4 84L64.6 86.8Z" fill="#fff" />
        <path d="M52.4 79.4L60 91L67.6 79.4" fill="none" stroke={borde} strokeWidth="1.8" strokeLinejoin="round" />
        <g fill={borde} opacity="0.55">
          <path d="M47 101l3 3.6-3 3.6-3-3.6ZM60 107l3 3.6-3 3.6-3-3.6ZM73 101l3 3.6-3 3.6-3-3.6Z" />
        </g>
        <Oclusiones id={id} />
        <Cabeza
          t={t}
          piel={piel}
          ceja={pelo}
          animo={animo}
          bocaY={67.6}
          peinado={
            <>
              <rect x="36.6" y="40.6" width="6.2" height="15" rx="3.1" fill={t('pelo')} />
              <rect x="77.2" y="40.6" width="6.2" height="15" rx="3.1" fill={t('pelo')} />
              <ellipse cx="50.6" cy="35" rx="4.8" ry="2.1" fill="#fff" opacity="0.38" transform="rotate(-24 50.6 35)" />
              <path d="M38.5 55C38.5 71 48 79.5 60 79.5S81.5 71 81.5 55C80 62 77 67 72 69.5C68 71.5 64 71.8 60 71.8S52 71.5 48 69.5C43 67 40 62 38.5 55Z" fill={t('barba')} />
              <path d="M52.4 65.2C54.4 62 57.6 62 60 63.6C62.4 62 65.6 62 67.6 65.2C65 66 62.4 65.6 60 64.6C57.6 65.6 55 66 52.4 65.2Z" fill="#5E3E2A" />
            </>
          }
          delante={
            <>
              <g fill="#fff" opacity="0.16">
                <circle cx="51" cy="56.6" r="6.4" />
                <circle cx="69" cy="56.6" r="6.4" />
              </g>
              <g fill="none" stroke="#2A2320" strokeWidth="1.7" strokeLinecap="round">
                <circle cx="51" cy="56.6" r="6.6" />
                <circle cx="69" cy="56.6" r="6.6" />
                <path d="M57.6 56Q60 54.4 62.4 56M44.4 55.2L39 53.8M75.6 55.2L81 53.8" />
              </g>
            </>
          }
        />
        {/* La mano libre va adelante: es la que teclea la calculadora o sostiene el mentón. */}
        <Brazo lado="der" t={t}>
          <g className="calculadora">
            <rect x="67" y="98" width="16.4" height="21.6" rx="2.6" fill={t('calculadora')} />
            <rect className="pantalla" x="69.6" y="100.6" width="11.2" height="5" rx="1" fill="#A6DABD" />
            <g fill="#52665C">
              {[109, 112.4, 115.8].flatMap((cy) => [71.6, 75.2, 78.8].map((cx) => <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="0.95" />))}
            </g>
          </g>
        </Brazo>
        <Brazo lado="izq" t={t} />
      </g>
    </g>
  )
}

const rizos: [number, number, number][] = [[44, 41, 8], [51.6, 34, 9], [60.4, 31, 9.6], [69.4, 34, 9], [76, 41, 8], [80.4, 50, 5.6], [39.6, 50, 5.6]]
const perlas: [number, number][] = [[53.6, 81], [55.4, 83.6], [57.6, 85.2], [60, 85.8], [62.4, 85.2], [64.6, 83.6], [66.4, 81]]

function Elsa({ animo, id }: CuerpoProps) {
  const piel = '#F4D2BA'
  const borde = '#B57A22'
  const [defs, t] = tintas(id, { piel, pelo: '#EEF1F2', saco: '#D99B38', manga: '#CC8E2E', pollera: '#3F6E9E' })
  return (
    <g className="cuerpo">
      {defs}
      <g className="piernas">
        <rect x="49" y="146" width="8" height="18" rx="3" fill={t('piel', true)} />
        <rect x="63" y="146" width="8" height="18" rx="3" fill={t('piel', true)} />
        <g className="oclusion" opacity="0.6">
          <rect x="49" y="152.6" width="8" height="3.4" />
          <rect x="63" y="152.6" width="8" height="3.4" />
        </g>
        <Zapatos />
      </g>
      <g className="torso">
        <path d="M40.6 124H79.4L85 149.4C85.4 151.4 84 153 82 153H38C36 153 34.6 151.4 35 149.4Z" fill={t('pollera')} />
        <path d="M48 138L46.8 152.4M72 138L73.2 152.4" stroke="#36608B" strokeWidth="1.3" strokeLinecap="round" />
        <rect x="38.4" y="137" width="43.4" height="4.4" className="oclusion" opacity="0.55" />
        {cuello(piel)}
        <path d={TORSO} fill={t('saco')} />
        <path d="M53.4 79.6H66.6L60 99Z" fill="#F7F3EA" />
        <path d="M60 99V137M37.7 131H82.3" stroke={borde} strokeWidth="1.4" />
        <g fill="#8A5A12">
          <circle cx="62.6" cy="106" r="1.5" />
          <circle cx="62.6" cy="114.4" r="1.5" />
          <circle cx="62.6" cy="122.8" r="1.5" />
        </g>
        <Oclusiones id={id} />
        <g fill="#FBF8F1" stroke="#E3D9C5" strokeWidth="0.5">
          {perlas.map(([cx, cy]) => <circle key={cx} cx={cx} cy={cy} r="1.45" />)}
        </g>
        <Cabeza
          t={t}
          piel={piel}
          ceja="#B4BCC0"
          animo={animo}
          rubor={0.34}
          peinado={
            <>
              <g style={{ fill: sombra('#EEF1F2', 0.9) }}>{rizos.map(([cx, cy, r]) => <circle key={cx} cx={cx} cy={cy + 1.8} r={r} />)}</g>
              <g fill={t('pelo')}>{rizos.map(([cx, cy, r]) => <circle key={cx} cx={cx} cy={cy} r={r} />)}</g>
              <path d="M53.6 27.6Q58 24.6 62.6 25.4M70.6 30.8Q74 31.6 76 34.6" fill="none" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" />
            </>
          }
        />
        <Brazo lado="izq" t={t} />
        <Brazo lado="der" t={t} />
      </g>
    </g>
  )
}

function Ramiro({ animo, id }: CuerpoProps) {
  const piel = '#8E5B3D'
  const cuelloPolo = '#5E9E7E'
  const [defs, t] = tintas(id, { piel, pelo: '#221B17', polo: '#86C7A5', manga: '#79BC99', pantalon: '#2E5078' })
  return (
    <g className="cuerpo">
      {defs}
      <Piernas t={t}>
        <g stroke="#B9C4BC" strokeWidth="0.8">
          <Zapatos color="#F2F4F0" />
        </g>
        <path d="M41.6 166.2H57.5V168H44.2C42.9 168 42 167.3 41.6 166.2ZM78.4 166.2H62.5V168H75.8C77.1 168 78 167.3 78.4 166.2Z" fill="#9FAEA5" />
        <path d="M49 164.2L53.4 162.4M71 164.2L66.6 162.4" stroke={cuelloPolo} strokeWidth="1.3" strokeLinecap="round" />
      </Piernas>
      <g className="torso">
        {cuello(piel)}
        <path d={TORSO} fill={t('polo')} />
        <path d="M60 83V96M37.7 131H82.3" stroke={cuelloPolo} strokeWidth="1.3" />
        <g fill="#EAF4EE">
          <circle cx="60" cy="88" r="1.1" />
          <circle cx="60" cy="92.6" r="1.1" />
        </g>
        <Oclusiones id={id} />
        <path d="M51.8 78.6L60 83L55.4 88.4L49.4 81.2ZM68.2 78.6L60 83L64.6 88.4L70.6 81.2Z" fill={cuelloPolo} />
        <Cabeza
          t={t}
          piel={piel}
          ceja="#221B17"
          animo={animo}
          rubor={0.22}
          peinado={
            <>
              <path d="M38.6 52.4C37.4 36.8 46.8 26.4 60.4 26.4C73.4 26.4 82.4 35.4 81.8 50.6C80.4 46.6 78.4 44.2 75.6 43.2C74.2 39.4 70.6 38 66.6 39.4C61.6 41.2 55.4 41.2 50.6 39.6C46.6 38.4 43 40.6 41.6 44.6C40.4 47 39.2 49.6 38.6 52.4Z" fill={t('pelo')} />
              <path d="M48.4 33.2Q54.6 29.4 62 29.8" fill="none" stroke="#3D312A" strokeWidth="1.8" strokeLinecap="round" />
            </>
          }
        />
        <Brazo lado="izq" t={t} corta />
        <Brazo lado="der" t={t} corta />
      </g>
    </g>
  )
}

const cuerpos: Record<Quien, (props: CuerpoProps) => ReactNode> = {
  ines: Ines, bruno: Bruno, elsa: Elsa, ramiro: Ramiro,
}

/** Lo que acompaña al ánimo: los puntos de pensar y los destellos del festejo, que se van solos. */
function Extras({ animo }: { animo: Animo }) {
  if (animo === 'pensando') {
    return (
      <g className="piensa">
        {[[89, 40, 1.7], [95, 32.4, 2.4], [102.6, 23, 3.3]].map(([cx, cy, r], i) => (
          <circle key={cx} cx={cx} cy={cy} r={r} style={{ '--i': i } as CSSProperties} />
        ))}
      </g>
    )
  }
  if (animo !== 'festejando') return null
  const destellos: [number, number, number, string][] = [[14, 40, 1, '#E0A245'], [106, 30, 1.2, '#E0A245'], [6, 74, 0.72, '#7FC4A0'], [114, 66, 0.8, '#E0A245']]
  return (
    <g className="destellos">
      {destellos.map(([x, y, s, color], i) => (
        <g key={x} transform={`translate(${x} ${y}) scale(${s})`}>
          <path className="destello" d={ESTRELLA} fill={color} style={{ '--i': i } as CSSProperties} />
        </g>
      ))}
    </g>
  )
}

/** Objeto de cada escena, en el lado libre del personaje. */
const objetos: Record<Escena, ReactNode> = {
  bienvenida: (
    <>
      <g className="esc-prop" style={{ '--i': 0 } as CSSProperties}>
        <g className="esc-hojas">
          <path d="M0 148C-8 144-11 134-8 125C-1 128 2 139 0 148Z" fill="#4E9474" />
          <path d="M1.6 148C1 138 5 129 12 125C14 134 10 143 1.6 148Z" fill="#3C7A5E" />
          <path d="M.8 148C-3.6 139-3 129 .8 120C5 129 5 139 .8 148Z" fill="#68AD89" />
        </g>
        <path d="M-8 150H10L8.4 167.4H-6.4Z" fill="#C4876A" />
        <rect x="-9.4" y="147.6" width="20.8" height="4" rx="1.6" fill="#B27556" />
      </g>
      <g className="esc-prop" style={{ '--i': 1 } as CSSProperties}>
        <rect className="esc-papel" x="90" y="66" width="18" height="14" rx="1.4" stroke="#C9A15A" strokeWidth="1.3" />
        <path className="esc-trazo" d="M93.6 71H104.4M93.6 74.4H100.6" />
        <circle cx="104.4" cy="76.6" r="1.9" fill="#C8435D" />
      </g>
    </>
  ),
  busqueda: (
    <g className="esc-prop">
      <rect className="esc-papel" x="96" y="160.6" width="26" height="7" rx="1.2" transform="rotate(-5 109 164)" />
      <rect className="esc-papel" x="94" y="163.4" width="24" height="4.6" rx="1" />
      <circle className="esc-vidrio esc-metal-trazo" cx="112" cy="148" r="8" strokeWidth="2.6" />
      <path className="esc-metal-trazo" d="M117.6 153.8L124 160.4" strokeWidth="3.6" strokeLinecap="round" />
    </g>
  ),
  calendario: (
    <g className="esc-prop">
      <rect className="esc-papel" x="90" y="72" width="20" height="23" rx="2.2" />
      <path d="M90 77.6V74.2A2.2 2.2 0 0 1 92.2 72H107.8A2.2 2.2 0 0 1 110 74.2V77.6Z" fill="#D99B38" />
      <g fill="#7A4109">
        <circle cx="94.6" cy="72" r="1.2" />
        <circle cx="105.4" cy="72" r="1.2" />
      </g>
      <g className="esc-tinta">
        {[80.6, 85.2, 89.8].flatMap((y, fila) => [93.4, 98.6, 103.8].map((x, col) => (
          fila === 2 && col === 2 ? null : <rect key={`${x}-${y}`} x={x} y={y} width="3" height="2.8" rx="0.6" />
        )))}
      </g>
      <rect className="esc-falta" x="103.8" y="89.8" width="3" height="2.8" rx="0.6" fill="none" stroke="#D99B38" strokeWidth="0.9" strokeDasharray="1.2 0.9" />
    </g>
  ),
  conexion: (
    <g className="esc-prop">
      <rect className="esc-papel" x="96" y="124" width="14" height="16" rx="3" />
      <g className="esc-tinta">
        <rect x="99.8" y="129.6" width="1.8" height="4.6" rx="0.9" />
        <rect x="104.4" y="129.6" width="1.8" height="4.6" rx="0.9" />
      </g>
      <path className="esc-metal-trazo" d="M108 164C116 167 124 165.6 134 167.4" fill="none" strokeWidth="2" strokeLinecap="round" />
      <g transform="rotate(-24 104 160)">
        <rect className="esc-metal" x="98" y="156" width="11" height="8.6" rx="2.2" />
        <g fill="#9AA79F">
          <rect x="101" y="151.6" width="1.6" height="4.6" />
          <rect x="104.4" y="151.6" width="1.6" height="4.6" />
        </g>
      </g>
      <path className="esc-chispa" d="M98.4 146.6l-2.4-1.6M103.6 144.6l1.4-2.6M106.8 148l2.8-.6" fill="none" stroke="#D99B38" strokeWidth="1.3" strokeLinecap="round" />
    </g>
  ),
  entrega: (
    <g className="esc-prop">
      <g transform="rotate(7 106 112)">
        <rect className="esc-papel" x="95" y="97" width="22" height="29" rx="2" />
        <path className="esc-trazo" d="M98.6 103.6H113.4M98.6 107.6H110M98.6 111.6H112" />
        <circle cx="109.6" cy="119.4" r="4.6" fill="#255B48" />
        <path d="M107.4 119.4l1.6 1.6 2.8-3" fill="none" stroke="#fff" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    </g>
  ),
}

/** El arco del estudio detrás del personaje: sube del piso y su filete se dibuja desde las bases. */
function Fondo({ escena }: { escena: Escena }) {
  return (
    <g className="escena">
      <path className="esc-arco" d="M4 168V94A56 56 0 0 1 116 94V168Z" />
      <path className="esc-hilo" d="M10 168V94A50 50 0 0 1 60 44" pathLength={1} />
      <path className="esc-hilo" d="M110 168V94A50 50 0 0 0 60 44" pathLength={1} />
      <path className="esc-piso" d="M-16 168H136" />
      {objetos[escena]}
    </g>
  )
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

const idSeguro = (id: string) => id.replace(/[^\w-]/g, '')

/** Un personaje solo, con su ánimo, su gesto y, si tiene, su escena. Decorativo salvo que reciba `label`. */
export function Personaje({ quien, animo = 'neutral', gesto = 'ninguno', escena, alto = 120, label, className = '' }: {
  quien: Quien
  animo?: Animo
  gesto?: Gesto
  escena?: Escena
  /** Alto en píxeles; el ancho sale del viewBox (más ancho con escena). */
  alto?: number
  label?: string
  className?: string
}) {
  const [ref, visible] = useEnPantalla<SVGSVGElement>()
  const id = idSeguro(useId())
  const entra = usePrimeraVez(escena && `${quien}:${escena}`)
  const Cuerpo = cuerpos[quien]
  const ancho = escena ? 160 : 120
  return (
    <svg ref={ref} className={`personaje ${className}`.trim()} viewBox={`${escena ? -20 : 0} 0 ${ancho} 172`}
      width={Math.round(alto * ancho / 172)} height={alto}
      data-quien={quien} data-animo={animo} data-gesto={gesto} data-escena={escena}
      data-entrada={escena && !entra ? 'no' : undefined} data-quieto={visible ? undefined : ''}
      style={escena && entra ? { '--retraso': '760ms' } as CSSProperties : undefined}
      role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true} focusable="false">
      {escena && <Fondo escena={escena} />}
      <ellipse className="sombra" cx="60" cy="168.4" rx="27" ry="3.1" />
      {/* El recorte queda fijo debajo del piso y el personaje sube adentro: al entrar, sube al estrado. */}
      <g clipPath={escena ? `url(#${id}-clip)` : undefined}>
        <g className="escenario">
          <Cuerpo animo={animo} id={id} />
          <Extras animo={animo} />
        </g>
      </g>
      {escena && <clipPath id={`${id}-clip`}><rect x="-20" y="-60" width="160" height="229" /></clipPath>}
    </svg>
  )
}

const lugares: { quien: Quien; centro: number; s: number; gesto: Gesto }[] = [
  { quien: 'ines', centro: 70, s: 0.98, gesto: 'saluda' },
  { quien: 'bruno', centro: 140, s: 1.04, gesto: 'ninguno' },
  { quien: 'ramiro', centro: 206, s: 1, gesto: 'ninguno' },
  { quien: 'elsa', centro: 274, s: 0.93, gesto: 'ninguno' },
]

/** El elenco junto, delante del arco del estudio (portada de Inicio, acceso). */
export function Elenco({ alto = 180, animo = 'feliz', className = '' }: { alto?: number; animo?: Animo; className?: string }) {
  const [ref, visible] = useEnPantalla<SVGSVGElement>()
  const id = idSeguro(useId())
  const entra = usePrimeraVez('elenco')
  return (
    <svg ref={ref} className={`elenco ${className}`.trim()} viewBox="0 0 342 180" height={alto} width={Math.round(alto * 342 / 180)}
      data-entrada={entra ? undefined : 'no'} data-quieto={visible ? undefined : ''} aria-hidden="true" focusable="false">
      <g className="escena">
        <path className="esc-arco" d="M66 176V108A105 88 0 0 1 276 108V176Z" />
        <path className="esc-hilo" d="M73 176V108A98 81 0 0 1 171 27" pathLength={1} />
        <path className="esc-hilo" d="M269 176V108A98 81 0 0 0 171 27" pathLength={1} />
        <path className="esc-piso" d="M8 176H334" />
      </g>
      {lugares.map(({ quien, centro, s }, orden) => (
        <ellipse key={quien} className="sombra" cx={centro} cy="176" rx={27 * s} ry="3.1" style={{ '--orden': orden } as CSSProperties} />
      ))}
      <g clipPath={`url(#${id}-clip)`}>
        {lugares.map(({ quien, centro, s, gesto }, orden) => {
          const Cuerpo = cuerpos[quien]
          return (
            <g key={quien} className="personaje" data-quien={quien} data-animo={animo} data-gesto={entra ? gesto : 'ninguno'}
              style={{ '--orden': orden, '--retraso': `${1000 + orden * 80}ms` } as CSSProperties}
              transform={`translate(${centro - 60 * s} ${176 - 168 * s}) scale(${s})`}>
              <Cuerpo animo={animo} id={`${id}-${quien}`} />
            </g>
          )
        })}
      </g>
      <clipPath id={`${id}-clip`}><rect x="-40" y="-90" width="422" height="267" /></clipPath>
    </svg>
  )
}
