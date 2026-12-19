import { useId } from 'react'

function buildColumnStructure(centers: number[]) {
  return centers
    .map((cx) =>
      [
        `M${cx - 12} 164 H${cx + 12} V169 H${cx - 12} Z`,
        `M${cx - 10} 169 L${cx + 10} 169 L${cx + 8} 176 L${cx - 8} 176 Z`,
        `M${cx - 8} 176 V300 H${cx + 8} V176`,
        `M${cx - 10} 300 H${cx + 10} V305 H${cx - 10} Z`,
        `M${cx - 12} 305 H${cx + 12} V312 H${cx - 12} Z`,
      ].join(' '),
    )
    .join(' ')
}

function buildColumnFluting(centers: number[]) {
  return centers
    .map((cx) =>
      [
        `M${cx - 4.2} 180 V296`,
        `M${cx - 1.4} 180 V296`,
        `M${cx + 1.4} 180 V296`,
        `M${cx + 4.2} 180 V296`,
        `M${cx - 8.5} 179 H${cx + 8.5}`,
        `M${cx - 8.5} 297 H${cx + 8.5}`,
      ].join(' '),
    )
    .join(' ')
}

const lineHorizonAndFloor = [
  'M56 368 H584',
  'M76 376 H564',
  'M120 368 L96 382 M195 368 L180 382 M260 368 L252 382 M320 368 V384 M380 368 L388 382 M445 368 L460 382 M520 368 L544 382',
].join(' ')

const lineLowerStairs = [
  'M68 364 V351 H572 V364',
  'M74 357.5 H566',
  'M84 351 V337 H556 V351',
  'M90 344 H550',
].join(' ')

const lineUpperStairsAndCheeks = [
  'M98 337 V324 H542 V337',
  'M104 330.5 H536',
  'M112 324 V312 H528 V324',
  'M112 312 H98 V324 H84 V337 H68 V364',
  'M528 312 H542 V324 H556 V337 H572 V364',
].join(' ')

const lineOuterLeftCols = buildColumnStructure([156, 200])
const lineOuterRightCols = buildColumnStructure([440, 484])
const lineInnerLeftCols = buildColumnStructure([244, 288])
const lineInnerRightCols = buildColumnStructure([352, 396])
const lineLeftFluting = buildColumnFluting([156, 200, 244, 288])
const lineRightFluting = buildColumnFluting([352, 396, 440, 484])

const lineArchitrave = [
  'M118 140 H522 V146 H118 Z',
  'M124 146 H516 V150 H124 Z',
  'M130 150 V164 H510 V150',
  'M126 164 H514',
].join(' ')

const triglyphCenters = [156, 200, 244, 288, 320, 352, 396, 440, 484]
const triglyphs = triglyphCenters
  .map((cx) => `M${cx - 4} 150 V164 M${cx} 150 V164 M${cx + 4} 150 V164`)
  .join(' ')
const metopes = [178, 222, 266, 374, 418, 462]
  .map((cx) => `M${cx - 3.2} 157 A3.2 3.2 0 1 0 ${cx + 3.2} 157 A3.2 3.2 0 1 0 ${cx - 3.2} 157`)
  .join(' ')
const dentils = Array.from({ length: 39 }, (_, idx) => {
  const x = 130 + idx * 10
  return `M${x} 142 V146`
}).join(' ')

const lineFriezeAndDentils = [triglyphs, metopes, dentils].join(' ')

const lineOuterPediment = [
  'M112 140 L320 62 L528 140 Z',
  'M104 140 L320 56 L536 140',
  'M120 138 L320 66 L520 138',
].join(' ')

const tympanumRays = [-58, -42, -26, -12, 12, 26, 42, 58]
  .map((dx) => `M320 112 L${320 + dx * 2.15} 135`)
  .join(' ')

const lineTympanum = ['M150 136 L320 76 L490 136 Z', tympanumRays].join(' ')

const lineSealAndAcroteria = [
  'M306 112 A14 14 0 1 0 334 112 A14 14 0 1 0 306 112',
  'M310.5 112 A9.5 9.5 0 1 0 329.5 112 A9.5 9.5 0 1 0 310.5 112',
  'M315.8 112 A4.2 4.2 0 1 0 324.2 112 A4.2 4.2 0 1 0 315.8 112',
  'M320 98 V104 M320 120 V126 M306 112 H312 M328 112 H334',
  'M320 56 V42 M314 48 H326 M316 44 L320 40 L324 44',
  'M111 136 A3 3 0 1 0 117 136 A3 3 0 1 0 111 136 M114 133 V127',
  'M523 136 A3 3 0 1 0 529 136 A3 3 0 1 0 523 136 M526 133 V127',
].join(' ')

const linePortalFrame = [
  'M299 312 V214 H341 V312',
  'M303 312 V218 H337 V312',
  'M293 214 L320 196 L347 214 H293',
  'M299 208 H341 M296 220 H303 M337 220 H344',
].join(' ')

const lineDoorCoffers = [
  'M320 218 V312',
  'M307 222 H333 V232 H307 Z M312 222 V232 M320 222 V232 M328 222 V232',
  'M306 237 H317 V256 H306 Z M323 237 H334 V256 H323 Z',
  'M306 261 H317 V281 H306 Z M323 261 H334 V281 H323 Z',
  'M306 286 H317 V306 H306 Z M323 286 H334 V306 H323 Z',
].join(' ')

const lineCompassArcs = [
  'M148 204 A172 172 0 1 0 492 204 A172 172 0 1 0 148 204',
  'M188 204 A132 132 0 1 0 452 204 A132 132 0 1 0 188 204',
].join(' ')

const lineDraftingGuides = [
  'M320 38 V382',
  'M86 147 L320 56 L554 147',
  'M64 164 H92 M548 164 H576 M64 312 H96 M544 312 H576',
].join(' ')

const blueprintBase = [
  lineHorizonAndFloor,
  lineLowerStairs,
  lineUpperStairsAndCheeks,
  lineOuterLeftCols,
  lineOuterRightCols,
  lineInnerLeftCols,
  lineInnerRightCols,
  lineArchitrave,
  lineOuterPediment,
  linePortalFrame,
].join(' ')

/**
 * Ilustración arquitectónica del pórtico para la portada de Inicio.
 * Compuesta por 18 trazos optimizados (`pathLength=100`) que se dibujan progresivamente
 * en bucle continuo mediante CSS puro, sobre un plano base tenue.
 */
export function PorticoIlustracion() {
  const uid = useId().replace(/:/g, '')
  const auraId = `portico-aura-${uid}`
  const arcoGradId = `portico-arco-grad-${uid}`

  return (
    <div className="inicio-portico-arte" aria-hidden="true">
      <svg
        className="portico-svg"
        viewBox="0 0 640 420"
        fill="none"
        focusable="false"
      >
        <defs>
          <radialGradient id={auraId} cx="50%" cy="48%" r="48%">
            <stop offset="0%" stopColor="#c4b5fd" stopOpacity="0.32" />
            <stop offset="56%" stopColor="#8b5cf6" stopOpacity="0.12" />
            <stop offset="100%" stopColor="#8b5cf6" stopOpacity="0" />
          </radialGradient>

          <linearGradient id={arcoGradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#c4b5fd" stopOpacity="0.62" />
            <stop offset="50%" stopColor="#a5f3fc" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#c4b5fd" stopOpacity="0.18" />
          </linearGradient>
        </defs>

        <g className="portico-aura">
          <circle cx="320" cy="198" r="184" fill={`url(#${auraId})`} />
        </g>

        <path
          className="portico-base"
          d={blueprintBase}
          stroke="currentColor"
          strokeWidth="0.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        <g strokeLinecap="round" strokeLinejoin="round">
          <path className="portico-linea portico-linea-1" pathLength={100} d={lineHorizonAndFloor} stroke="currentColor" strokeWidth="1" />
          <path className="portico-linea portico-linea-2" pathLength={100} d={lineLowerStairs} stroke="currentColor" strokeWidth="1.2" />
          <path className="portico-linea portico-linea-3" pathLength={100} d={lineUpperStairsAndCheeks} stroke="currentColor" strokeWidth="1.2" />
          <path className="portico-linea portico-linea-4" pathLength={100} d={lineOuterLeftCols} stroke="currentColor" strokeWidth="1.15" />
          <path className="portico-linea portico-linea-5" pathLength={100} d={lineOuterRightCols} stroke="currentColor" strokeWidth="1.15" />
          <path className="portico-linea portico-linea-6" pathLength={100} d={lineInnerLeftCols} stroke="currentColor" strokeWidth="1.15" />
          <path className="portico-linea portico-linea-7" pathLength={100} d={lineInnerRightCols} stroke="currentColor" strokeWidth="1.15" />
          <path className="portico-linea portico-linea-8" pathLength={100} d={lineLeftFluting} stroke="currentColor" strokeWidth="0.65" />
          <path className="portico-linea portico-linea-9" pathLength={100} d={lineRightFluting} stroke="currentColor" strokeWidth="0.65" />
          <path className="portico-linea portico-linea-10" pathLength={100} d={lineArchitrave} stroke="currentColor" strokeWidth="1.2" />
          <path className="portico-linea portico-linea-11" pathLength={100} d={lineFriezeAndDentils} stroke="currentColor" strokeWidth="0.8" />
          <path className="portico-linea portico-linea-12" pathLength={100} d={lineOuterPediment} stroke="#e9d5ff" strokeWidth="1.4" />
          <path className="portico-linea portico-linea-13" pathLength={100} d={lineTympanum} stroke="currentColor" strokeWidth="0.8" />
          <path className="portico-linea portico-linea-14" pathLength={100} d={lineSealAndAcroteria} stroke="#a5f3fc" strokeWidth="1.15" />
          <path className="portico-linea portico-linea-15" pathLength={100} d={linePortalFrame} stroke="#e9d5ff" strokeWidth="1.2" />
          <path className="portico-linea portico-linea-16" pathLength={100} d={lineDoorCoffers} stroke="#a5f3fc" strokeWidth="0.85" />
          <path className="portico-linea portico-linea-17" pathLength={100} d={lineCompassArcs} stroke={`url(#${arcoGradId})`} strokeWidth="0.9" />
          <path className="portico-linea portico-linea-18" pathLength={100} d={lineDraftingGuides} stroke="currentColor" strokeWidth="0.65" />
        </g>

        <g fill="currentColor" stroke="none">
          <path className="portico-estrella" d="M320 14q1 8 7 9-6 1-7 9-1-8-7-9 6-1 7-9Z" />
          <path className="portico-estrella" d="M128 62q1 6 5 7-4 1-5 7-1-6-5-7 4-1 5-7Z" />
          <path className="portico-estrella" d="M512 72q1 7 6 8-5 1-6 8-1-7-6-8 5-1 6-8Z" />
        </g>
      </svg>
    </div>
  )
}
