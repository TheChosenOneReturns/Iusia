import { useEffect, useRef, useState, type CSSProperties } from 'react'
import {
  ALA,
  ALAS,
  AMBIENT_FILAMENTS,
  BUILD_TRACES,
  CENTER_X,
  COLUMN_FLUTE_OFFSETS,
  COLUMNS,
  DENTILS,
  ESCENA,
  EXPLANADA,
  FRIEZE_STARS,
  GUILLOCHE_WAVES,
  IUSIA_LETTERS,
  PORTAL_H_LINES,
  PORTAL_V_LINES,
  SCANLINE_PULSES,
  seq,
  STYLOBATE_TIERS,
  TEMPLE_OFFSET_Y,
  TOTAL_BUILD_DURATION,
  VIEW_H,
  VIEW_W,
} from './geometria'

/*
 * El templo que se construye en el acceso (DESIGN.md §11.1): la animación «Temple Engraving Animation» que el humano
 * armó en Figma Make, fiel al original.
 *
 * - El templo con sus dos capas: la grabada y la iluminada, que se ve bajo el barrido holográfico y bajo el foco que
 *   sigue al puntero. La lámina se inclina apenas con el puntero (hasta 6°).
 * - El canvas: la punta del lápiz que traza cada tramo con sus chispas, los destellos del vértice y del sello y, con la
 *   obra terminada, los filamentos de luz que la recorren.
 * - Los aros de la lámina (rosetas de registro, círculo de proporción y medallón), el titileo de las estrellas, el giro
 *   del rosetón, el pulso del portal y los pulsos de barrido.
 * - Agregado de Iusia: las alas del palacio y la explanada se construyen con el templo, como el palacio grabado que
 *   tenía el acceso. La escena se ensancha a los costados (`ESCENA`) y se recorta por los costados en pantallas angostas.
 * - `animar` en falso: aparece construido (las luces siguen). Con movimiento reducido: construido y quieto, sin canvas.
 */

const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3)

function drawStyle(delay: number, duration: number): CSSProperties {
  return {
    animationDelay: `${delay.toFixed(3)}s`,
    animationDuration: `${duration.toFixed(3)}s`,
  }
}

function fillStyle(delay: number, duration: number, targetOpacity = 1): CSSProperties {
  return {
    animationDelay: `${delay.toFixed(3)}s`,
    animationDuration: `${duration.toFixed(3)}s`,
    ['--target-opacity' as string]: targetOpacity,
  }
}

/** Las rosetas de registro van en las esquinas de la escena, como en las de la lámina de Figma. */
const ESQUINAS = [
  { x: ESCENA.minX + 60, y: 58 },
  { x: ESCENA.minX + ESCENA.ancho - 60, y: 58 },
  { x: ESCENA.minX + 60, y: 567 },
  { x: ESCENA.minX + ESCENA.ancho - 60, y: 567 },
]

/** El templo pieza por pieza, en el orden de la obra. `iluminada` es la segunda capa que solo se ve bajo el barrido y el foco. */
function Arquitectura({ variant }: { variant: 'base' | 'highlight' }) {
  const isHighlight = variant === 'highlight'
  const mainStroke = isHighlight ? '#F3E8FF' : '#B598FF'
  const fineStroke = isHighlight ? '#EDE9FE' : '#A78BFA'
  const brightStroke = isHighlight ? '#FFFFFF' : '#D8C4FF'
  const surfaceFill = isHighlight ? 'none' : '#26124B'
  const deepFill = isHighlight ? 'none' : '#180B36'

  return (
    <g>
      {/* Corner Banknote Registration Rosettes anchored to full 960x625 plate */}
      <g fill="none" stroke={fineStroke} strokeWidth={0.85}>
        {ESQUINAS.map((pt, idx) => (
          <g key={idx} transform={`translate(${pt.x} ${pt.y})`}>
            <path
              pathLength={1}
              d="M-18 0 H18 M0 -18 V18"
              className="templo-draw"
              opacity={isHighlight ? 0.9 : 0.46}
              style={drawStyle(0.45 + idx * 0.06, 0.5)}
            />
            <path
              pathLength={1}
              d="M0 -8 L8 0 L0 8 L-8 0 Z"
              className="templo-draw"
              opacity={isHighlight ? 0.95 : 0.6}
              style={drawStyle(0.62 + idx * 0.06, 0.45)}
            />
            <circle
              r={12.5}
              strokeDasharray="1.5 3.5"
              className="templo-fill"
              style={fillStyle(0.76 + idx * 0.05, 0.45, isHighlight ? 0.8 : 0.42)}
            />
          </g>
        ))}
      </g>

      {/* Full-Height Central Plumb Axis tying IUSIA Cartel to Temple Foundation */}
      <g fill="none" stroke={brightStroke} strokeWidth={isHighlight ? 0.8 : 0.65}>
        <path
          pathLength={1}
          d="M480 26 V576"
          className="templo-guide"
          style={drawStyle(0.02, 0.78)}
        />
      </g>

      {/* PHASE VI: Sovereign Roman-AI Cartel "IUSIA" (Tabula Ansata) Above Temple */}
      <g>
        {/* Architectural crown brace rising from temple apex (y=145) to cartel base (y=104) */}
        <g fill="none" stroke={fineStroke} strokeWidth={isHighlight ? 1.05 : 0.8}>
          <path
            pathLength={1}
            d="M480 145 V110"
            className="templo-draw"
            style={drawStyle(5.04, 0.28)}
          />
          <path
            pathLength={1}
            d="M480 124 L452 104 M480 124 L508 104"
            opacity={isHighlight ? 0.85 : 0.5}
            className="templo-draw"
            style={drawStyle(5.12, 0.34)}
          />
          {/* Subtle lateral laurel / signal guide hairlines extending from cartel */}
          <path
            pathLength={1}
            d="M286 70 H218 M674 70 H742"
            strokeWidth={0.55}
            opacity={isHighlight ? 0.7 : 0.32}
            className="templo-draw"
            style={drawStyle(5.48, 0.42)}
          />
        </g>

        {/* Tablet Surface Backing & Fine Guilloché Hatch */}
        {!isHighlight && (
          <g>
            {/* Main tabula body + ansae backing */}
            <path
              d="M326 36 H634 V53 L666 43 L656 70 L666 97 L634 87 V104 H326 V87 L294 97 L304 70 L294 43 L326 53 Z"
              fill="#1E0E42"
              className="templo-fill"
              style={fillStyle(5.28, 0.48, 0.96)}
            />
            <rect
              x={333}
              y={42}
              width={294}
              height={56}
              fill="url(#templo-hatch-wall)"
              className="templo-fill"
              style={fillStyle(5.4, 0.5, 0.85)}
            />
            {/* Soft ambient violet back-glow behind IUSIA tablet */}
            <ellipse
              cx={480}
              cy={70}
              rx={165}
              ry={34}
              fill="url(#templo-cartel-aura)"
              className="templo-fill"
              style={fillStyle(5.85, 0.85, 0.78)}
            />
          </g>
        )}

        {/* Outer & Inner Tabula Ansata Moldings Expanding Symmetrically from Center */}
        <g fill="none" stroke={mainStroke}>
          {/* Outer frame left & right halves */}
          <path
            pathLength={1}
            d="M480 36 H326 V104 H480"
            strokeWidth={isHighlight ? 1.35 : 1.1}
            className="templo-draw"
            style={drawStyle(5.14, 0.46)}
          />
          <path
            pathLength={1}
            d="M480 36 H634 V104 H480"
            strokeWidth={isHighlight ? 1.35 : 1.1}
            className="templo-draw"
            style={drawStyle(5.14, 0.46)}
          />
          {/* Inner beveled engraving frame */}
          <path
            pathLength={1}
            d="M480 42 H333 V98 H480"
            strokeWidth={isHighlight ? 0.95 : 0.72}
            opacity={isHighlight ? 0.95 : 0.75}
            className="templo-draw"
            style={drawStyle(5.26, 0.44)}
          />
          <path
            pathLength={1}
            d="M480 42 H627 V98 H480"
            strokeWidth={isHighlight ? 0.95 : 0.72}
            opacity={isHighlight ? 0.95 : 0.75}
            className="templo-draw"
            style={drawStyle(5.26, 0.44)}
          />
          {/* Corner architectural notches inside the tablet */}
          <path
            pathLength={1}
            d="M333 49 L340 42 M627 49 L620 42 M333 91 L340 98 M627 91 L620 98"
            strokeWidth={0.75}
            className="templo-draw"
            style={drawStyle(5.46, 0.3)}
          />
          {/* Left Roman Ansa (Swallowtail Handle) — Classical IUS Chevron & Stud */}
          <path
            pathLength={1}
            d="M326 53 L294 43 L304 70 L294 97 L326 87"
            strokeWidth={isHighlight ? 1.25 : 1.0}
            className="templo-draw"
            style={drawStyle(5.4, 0.42)}
          />
          <path
            pathLength={1}
            d="M322 58 L302 51.5 M322 82 L302 88.5 M312 70 L317 65 L322 70 L317 75 Z"
            stroke={brightStroke}
            strokeWidth={0.72}
            className="templo-draw"
            style={drawStyle(5.6, 0.36)}
          />
          {/* Right Roman Ansa (Swallowtail Handle) — Precision AI Neural Trace & Nodes */}
          <path
            pathLength={1}
            d="M634 53 L666 43 L656 70 L666 97 L634 87"
            strokeWidth={isHighlight ? 1.25 : 1.0}
            className="templo-draw"
            style={drawStyle(5.4, 0.42)}
          />
          <path
            pathLength={1}
            d="M634 70 H646 L652 57 M646 70 L652 83 M638 61 H644 M638 79 H644"
            stroke={brightStroke}
            strokeWidth={0.72}
            className="templo-draw"
            style={drawStyle(5.6, 0.38)}
          />
          {/* Top crown diamond crest */}
          <path
            pathLength={1}
            d="M480 26 L486 33 L480 39 L474 33 Z"
            fill={surfaceFill}
            stroke={brightStroke}
            strokeWidth={0.85}
            className="templo-draw"
            style={drawStyle(5.32, 0.32)}
          />
        </g>

        {/* Luminous AI Neural Nodes in Right Ansa & Classical Rivets in Left Ansa */}
        <g className="templo-fill" style={fillStyle(5.88, 0.45, 1)}>
          <circle cx={652} cy={57} r={1.8} fill="#F5EBFF" className="templo-node-pulse" />
          <circle cx={652} cy={83} r={1.8} fill="#F5EBFF" className="templo-node-pulse" style={{ animationDelay: '-1.2s' }} />
          <circle cx={646} cy={70} r={1.5} fill="#D8B4FE" />
          <circle cx={317} cy={70} r={1.5} fill="#E9D5FF" />
        </g>

        {/* Monumental Engraved Vector Letterforms: I U S I A (builds stroke-by-stroke) */}
        <g fill="none" strokeLinecap="square" strokeLinejoin="miter">
          {IUSIA_LETTERS.map((letter) => (
            <g key={letter.id}>
              {letter.strokes.map((st, idx) => (
                <path
                  key={idx}
                  pathLength={1}
                  d={st.d}
                  stroke={
                    st.weight === 'primary'
                      ? isHighlight
                        ? '#FFFFFF'
                        : '#EFE6FF'
                      : st.weight === 'serif'
                        ? brightStroke
                        : isHighlight
                          ? '#FFFFFF'
                          : '#C4A9FF'
                  }
                  strokeWidth={
                    st.weight === 'primary'
                      ? isHighlight
                        ? 2.6
                        : 2.15
                      : st.weight === 'serif'
                        ? isHighlight
                          ? 1.5
                          : 1.2
                        : 0.65
                  }
                  opacity={st.weight === 'inline' ? (isHighlight ? 0.95 : 0.62) : 1}
                  className="templo-draw"
                  style={drawStyle(st.delay, st.duration)}
                />
              ))}
            </g>
          ))}
          {/* Subtle luminous AI reticle jewel nested inside the "A" apex */}
          <circle
            cx={566}
            cy={68}
            r={1.6}
            fill="#F5EBFF"
            className="templo-fill templo-node-pulse"
            style={fillStyle(6.62, 0.35, 0.95)}
          />
        </g>

        {/* Sovereign Micro-Seal Straddling Bottom Rim: IUS · IA */}
        <g>
          {!isHighlight && (
            <rect
              x={441}
              y={97.5}
              width={78}
              height={13}
              rx={6.5}
              fill="#190B38"
              className="templo-fill"
              style={fillStyle(6.35, 0.35, 1)}
            />
          )}
          <rect
            pathLength={1}
            x={441}
            y={97.5}
            width={78}
            height={13}
            rx={6.5}
            fill="none"
            stroke={brightStroke}
            strokeWidth={0.75}
            className="templo-draw"
            style={drawStyle(6.35, 0.38)}
          />
          <text
            x={480}
            y={106.5}
            textAnchor="middle"
            fill={isHighlight ? '#FFFFFF' : '#D8C4FF'}
            fontSize={7.2}
            letterSpacing="2.4"
            className="templo-fill font-mono"
            style={fillStyle(6.5, 0.35, 0.92)}
          >
            IUS · IA
          </text>
        </g>
      </g>

      {/* TEMPLE MONUMENT (shifted vertically by TEMPLE_OFFSET_Y=75 beneath the IUSIA Cartel) */}
      <g transform={`translate(0 ${TEMPLE_OFFSET_Y})`}>
      {/* PHASE I: Drafting Datum, Proportion Guides & Guilloché Banknote Mesh */}
      <g>
        {/* Architectural drypoint construction guides that draw brightly then settle */}
        <g fill="none" stroke={brightStroke} strokeWidth={isHighlight ? 0.8 : 0.65}>
          <path
            pathLength={1}
            d="M480 424 H136"
            className="templo-guide"
            style={drawStyle(0.1, 0.72)}
          />
          <path
            pathLength={1}
            d="M480 424 H824"
            className="templo-guide"
            style={drawStyle(0.1, 0.72)}
          />
          {/* Pediment diagonal surveying sightlines */}
          <path
            pathLength={1}
            d="M480 86 L154 250"
            className="templo-guide"
            style={drawStyle(0.24, 0.8)}
          />
          <path
            pathLength={1}
            d="M480 86 L806 250"
            className="templo-guide"
            style={drawStyle(0.24, 0.8)}
          />
          {/* Column plumb alignment ticks */}
          {COLUMNS.map((col) => (
            <path
              key={`guide-${col.x}`}
              pathLength={1}
              d={`M${col.x} 488 V474 M${col.x} 228 V215`}
              className="templo-guide"
              style={drawStyle(0.32 + col.pairIndex * 0.08, 0.55)}
            />
          ))}
          {/* Proportion compass circle behind rosette & portal */}
          <circle
            pathLength={1}
            cx={480}
            cy={278}
            r={186}
            className="templo-guide"
            style={drawStyle(0.28, 0.95)}
          />
        </g>

        {/* Guilloché wave pattern */}
        <g
          fill="none"
          stroke={fineStroke}
          strokeWidth={isHighlight ? 0.75 : 0.58}
          opacity={isHighlight ? 0.55 : 0.27}
          mask="url(#templo-guilloche-vignette)"
        >
          {GUILLOCHE_WAVES.map((w) => (
            <path
              key={w.id}
              pathLength={1}
              d={w.d}
              className="templo-draw"
              style={drawStyle(w.delay, w.duration)}
            />
          ))}
        </g>

        {/* Outer banknote medallion ellipses */}
        <g fill="none" stroke={fineStroke}>
          <path
            pathLength={1}
            d="M480 70 A353 208 0 0 1 480 486"
            strokeWidth={isHighlight ? 1.1 : 0.85}
            opacity={isHighlight ? 0.9 : 0.52}
            className="templo-draw"
            style={drawStyle(0.3, 0.95)}
          />
          <path
            pathLength={1}
            d="M480 70 A353 208 0 0 0 480 486"
            strokeWidth={isHighlight ? 1.1 : 0.85}
            opacity={isHighlight ? 0.9 : 0.52}
            className="templo-draw"
            style={drawStyle(0.3, 0.95)}
          />
          <ellipse
            cx={480}
            cy={278}
            rx={362}
            ry={216}
            strokeDasharray="1.5 5.5"
            strokeWidth={0.85}
            className="templo-fill"
            style={fillStyle(0.68, 0.7, isHighlight ? 0.8 : 0.42)}
          />
          <ellipse
            cx={480}
            cy={278}
            rx={344}
            ry={200}
            strokeDasharray="12 5 1.5 5"
            strokeWidth={0.75}
            className="templo-fill"
            style={fillStyle(0.82, 0.7, isHighlight ? 0.75 : 0.36)}
          />
        </g>
      </g>

      {/* PHASE II: Stylobate Foundation & Stepped Base */}
      <g>
        {STYLOBATE_TIERS.map((t) => (
          <g key={t.tier}>
            {!isHighlight && (
              <rect
                x={t.xL}
                y={t.yTop}
                width={t.width}
                height={7}
                fill={t.tier % 2 === 1 ? 'url(#templo-hatch-fine)' : surfaceFill}
                className="templo-fill"
                style={fillStyle(t.delay + 0.24, 0.42, 0.95)}
              />
            )}
            <path
              pathLength={1}
              d={t.leftPath}
              fill="none"
              stroke={mainStroke}
              strokeWidth={isHighlight ? 1.15 : 0.95}
              className="templo-draw"
              style={drawStyle(t.delay, t.duration)}
            />
            <path
              pathLength={1}
              d={t.rightPath}
              fill="none"
              stroke={mainStroke}
              strokeWidth={isHighlight ? 1.15 : 0.95}
              className="templo-draw"
              style={drawStyle(t.delay, t.duration)}
            />
            {/* Subtle bevel highlight line inside step */}
            <path
              pathLength={1}
              d={`M${CENTER_X} ${t.yTop + 2.2} H${t.xL + 3} M${CENTER_X} ${t.yTop + 2.2} H${t.xR - 3}`}
              fill="none"
              stroke={brightStroke}
              strokeWidth={0.45}
              opacity={isHighlight ? 0.85 : 0.35}
              className="templo-draw"
              style={drawStyle(t.delay + 0.14, t.duration * 0.85)}
            />
          </g>
        ))}
        {/* Central ceremonial entrance stair cheek walls */}
        <g fill="none" stroke={mainStroke} strokeWidth={0.9}>
          <path
            pathLength={1}
            d="M432 466 V424 M528 466 V424"
            className="templo-draw"
            style={drawStyle(1.62, 0.48)}
          />
        </g>
      </g>

      {/* PHASE III: Recessed Cella Sanctuary, Central Portal & 6 Fluted Columns */}
      <g>
        {/* Cella inner wall backing */}
        {!isHighlight && (
          <g>
            <rect
              x={248}
              y={270}
              width={464}
              height={154}
              fill="#1E0E42"
              className="templo-fill"
              style={fillStyle(2.05, 0.65, 0.96)}
            />
            <rect
              x={248}
              y={270}
              width={464}
              height={154}
              fill="url(#templo-hatch-wall)"
              className="templo-fill"
              style={fillStyle(2.25, 0.65, 0.85)}
            />
          </g>
        )}

        {/* Subtle horizontal ashlar stone courses on cella wall */}
        <g fill="none" stroke={fineStroke} strokeWidth={0.5} opacity={isHighlight ? 0.55 : 0.25}>
          {[292, 314, 336, 358, 380, 402].map((y, idx) => (
            <g key={y}>
              <path
                pathLength={1}
                d={`M480 ${y} H248`}
                className="templo-draw"
                style={drawStyle(2.05 + (5 - idx) * 0.08, 0.65)}
              />
              <path
                pathLength={1}
                d={`M480 ${y} H712`}
                className="templo-draw"
                style={drawStyle(2.05 + (5 - idx) * 0.08, 0.65)}
              />
            </g>
          ))}
        </g>

        {/* Central Arched Sanctuary Portal */}
        <g>
          {!isHighlight && (
            <path
              d="M436 424 V344 A44 44 0 0 1 524 344 V424 Z"
              fill={deepFill}
              className="templo-fill"
              style={fillStyle(2.55, 0.55, 1)}
            />
          )}

          {/* Pulsing Violet Inner Portal Light (base layer only) */}
          {!isHighlight && (
            <g className="templo-fill" style={fillStyle(3.15, 0.8, 1)}>
              <g clipPath="url(#templo-portal-templo-clip)">
                <g transform="translate(480 368)">
                  <ellipse
                    cx={0}
                    cy={0}
                    rx={42}
                    ry={58}
                    fill="url(#templo-portal-inner-glow)"
                    className="templo-portal-glow"
                  />
                  <rect
                    x={-35}
                    y={-60}
                    width={70}
                    height={116}
                    fill="url(#templo-portal-shaft)"
                    className="templo-portal-glow"
                    style={{ animationDelay: '-1.6s' }}
                  />
                </g>
              </g>
            </g>
          )}

          {/* Portal Inner Lattice Grid (weaves line by line) */}
          <g fill="none" stroke={brightStroke} strokeWidth={isHighlight ? 0.9 : 0.68} opacity={isHighlight ? 1 : 0.72}>
            {PORTAL_V_LINES.map((l) => (
              <path
                key={l.id}
                pathLength={1}
                d={`M${l.x} 424 V${l.yTop.toFixed(1)}`}
                className="templo-draw"
                style={drawStyle(l.delay, 0.45)}
              />
            ))}
            {PORTAL_H_LINES.map((l) => (
              <path
                key={l.id}
                pathLength={1}
                d={`M${l.xL.toFixed(1)} ${l.y} H${l.xR.toFixed(1)}`}
                className="templo-draw"
                style={drawStyle(l.delay, 0.42)}
              />
            ))}
          </g>

          {/* Portal Outer & Inner Archivolts climbing symmetrically to keystone */}
          <g fill="none" stroke={brightStroke} strokeWidth={isHighlight ? 1.3 : 1.05}>
            <path
              pathLength={1}
              d="M436 424 V344 A44 44 0 0 1 480 300"
              className="templo-draw"
              style={drawStyle(2.38, 0.76)}
            />
            <path
              pathLength={1}
              d="M524 424 V344 A44 44 0 0 0 480 300"
              className="templo-draw"
              style={drawStyle(2.38, 0.76)}
            />
            <path
              pathLength={1}
              d="M445 424 V344 A35 35 0 0 1 480 309"
              strokeWidth={0.85}
              className="templo-draw"
              style={drawStyle(2.5, 0.68)}
            />
            <path
              pathLength={1}
              d="M515 424 V344 A35 35 0 0 0 480 309"
              strokeWidth={0.85}
              className="templo-draw"
              style={drawStyle(2.5, 0.68)}
            />
            {/* Crown Keystone */}
            <path
              pathLength={1}
              d="M474 295 H486 L484 311 H476 Z"
              fill={surfaceFill}
              strokeWidth={0.9}
              className="templo-draw"
              style={drawStyle(3.04, 0.36)}
            />
          </g>
        </g>

        {/* 6 Fluted Ionic-Classical Columns */}
        {COLUMNS.map((col) => {
          const d = col.delay
          return (
            <g key={col.x} transform={`translate(${col.x} 0)`}>
              {/* Opaque engraved body backing so columns stand cleanly over cella wall */}
              {!isHighlight && (
                <path
                  d="M-23 270 H23 V277 H19 V285 H14 L16 410 H20 V417 H23 V424 H-23 V417 H-20 V410 H-16 L-14 285 H-19 V277 H-23 Z"
                  fill={surfaceFill}
                  className="templo-fill"
                  style={fillStyle(d + 0.38, 0.48, 0.98)}
                />
              )}

              {/* Base Plinth & Double Torus */}
              <g fill="none" stroke={mainStroke} strokeWidth={isHighlight ? 1.2 : 1}>
                <path
                  pathLength={1}
                  d="M0 424 H-23 V417 H-20 V410 H0"
                  className="templo-draw"
                  style={drawStyle(d, 0.36)}
                />
                <path
                  pathLength={1}
                  d="M0 424 H23 V417 H20 V410 H0"
                  className="templo-draw"
                  style={drawStyle(d, 0.36)}
                />
                <path
                  pathLength={1}
                  d="M-23 417 H23"
                  strokeWidth={0.75}
                  className="templo-draw"
                  style={drawStyle(d + 0.14, 0.28)}
                />
              </g>

              {/* Tapered Column Shaft Rising Upward */}
              <g fill="none" stroke={mainStroke} strokeWidth={isHighlight ? 1.25 : 1.02}>
                <path
                  pathLength={1}
                  d="M-16 410 L-14 285"
                  className="templo-draw"
                  style={drawStyle(d + 0.12, 0.68)}
                />
                <path
                  pathLength={1}
                  d="M16 410 L14 285"
                  className="templo-draw"
                  style={drawStyle(d + 0.12, 0.68)}
                />
              </g>

              {/* 9 Sequential Flutes Etching Upward */}
              <g fill="none" stroke={fineStroke}>
                {COLUMN_FLUTE_OFFSETS.map((off, fi) => {
                  const botX = off * 1.12
                  const topX = off * 0.97
                  const fluteDelay = d + 0.26 + Math.abs(fi - 4) * 0.045
                  return (
                    <path
                      key={fi}
                      pathLength={1}
                      d={`M${botX.toFixed(1)} 408 L${topX.toFixed(1)} 288`}
                      strokeWidth={fi % 2 === 0 ? (isHighlight ? 0.95 : 0.72) : 0.45}
                      opacity={isHighlight ? 0.95 : fi % 2 === 0 ? 0.85 : 0.46}
                      className="templo-draw"
                      style={drawStyle(fluteDelay, 0.56)}
                    />
                  )
                })}
              </g>

              {/* Capital: Astragal, Paired Volute Scrolls & Abacus */}
              <g fill="none" stroke={brightStroke} strokeWidth={isHighlight ? 1.15 : 0.95}>
                <path
                  pathLength={1}
                  d="M0 285 H-19 V277 H-23 V270 H0"
                  className="templo-draw"
                  style={drawStyle(d + 0.68, 0.42)}
                />
                <path
                  pathLength={1}
                  d="M0 285 H19 V277 H23 V270 H0"
                  className="templo-draw"
                  style={drawStyle(d + 0.68, 0.42)}
                />
                <path
                  pathLength={1}
                  d="M-23 277 H23"
                  strokeWidth={0.75}
                  className="templo-draw"
                  style={drawStyle(d + 0.8, 0.28)}
                />
                {/* Left & Right Ionic Volutes */}
                <path
                  pathLength={1}
                  d="M-14 277 C-22 277 -24 287 -18 288 C-14 289 -13 283 -17 283"
                  strokeWidth={0.85}
                  className="templo-draw"
                  style={drawStyle(d + 0.76, 0.42)}
                />
                <path
                  pathLength={1}
                  d="M14 277 C22 277 24 287 18 288 C14 289 13 283 17 283"
                  strokeWidth={0.85}
                  className="templo-draw"
                  style={drawStyle(d + 0.76, 0.42)}
                />
              </g>
            </g>
          )
        })}
      </g>

      {/* PHASE IV: Entablature, Architrave, Dentils & Frieze Stars */}
      <g>
        {!isHighlight && (
          <g className="templo-fill" style={fillStyle(3.38, 0.55, 0.98)}>
            <rect x={210} y={260} width={540} height={10} fill={surfaceFill} />
            <rect x={218} y={237} width={524} height={23} fill="#211044" />
            <rect x={204} y={228} width={552} height={9} fill={surfaceFill} />
          </g>
        )}

        {/* Architrave & Cornice Spanning Outward from Center */}
        <g fill="none" stroke={mainStroke} strokeWidth={isHighlight ? 1.25 : 1}>
          {/* Lower architrave */}
          <path
            pathLength={1}
            d="M480 270 H210 V260 H480"
            className="templo-draw"
            style={drawStyle(3.12, 0.62)}
          />
          <path
            pathLength={1}
            d="M480 270 H750 V260 H480"
            className="templo-draw"
            style={drawStyle(3.12, 0.62)}
          />
          {/* Frieze enclosure */}
          <path
            pathLength={1}
            d="M480 260 H218 V237 H480"
            className="templo-draw"
            style={drawStyle(3.26, 0.62)}
          />
          <path
            pathLength={1}
            d="M480 260 H742 V237 H480"
            className="templo-draw"
            style={drawStyle(3.26, 0.62)}
          />
          {/* Upper cornice */}
          <path
            pathLength={1}
            d="M480 237 H204 V228 H480"
            className="templo-draw"
            style={drawStyle(3.36, 0.65)}
          />
          <path
            pathLength={1}
            d="M480 237 H756 V228 H480"
            className="templo-draw"
            style={drawStyle(3.36, 0.65)}
          />
          {/* Fine decorative fillet hairlines */}
          <path
            pathLength={1}
            d="M480 241 H225 M480 241 H735 M480 256 H225 M480 256 H735"
            strokeWidth={0.55}
            opacity={isHighlight ? 0.85 : 0.45}
            className="templo-draw"
            style={drawStyle(3.48, 0.55)}
          />
        </g>

        {/* Engraved Dentils along Upper Cornice */}
        <g fill="none" stroke={fineStroke} strokeWidth={0.75}>
          {DENTILS.map((den) => (
            <path
              key={den.i}
              pathLength={1}
              d={`M${den.x.toFixed(1)} 230 V235`}
              className="templo-draw"
              style={drawStyle(den.delay, 0.24)}
            />
          ))}
        </g>

        {/* 9 Twinkling Celestial Frieze Stars */}
        <g>
          {FRIEZE_STARS.map((star) => (
            <g key={star.i} transform={`translate(${star.x} ${star.y})`}>
              <g className="templo-star-wrap" style={drawStyle(star.igniteDelay, 0.48)}>
                <path
                  d="M-6.5 0 Q-1 -1 0 -6.5 Q1 -1 6.5 0 Q1 1 0 6.5 Q-1 1 -6.5 0 Z"
                  fill={isHighlight ? '#FFFFFF' : '#E2D0FF'}
                  stroke={brightStroke}
                  strokeWidth={0.45}
                  className="templo-star-twinkle"
                  style={{ animationDelay: `${star.twinkleDelay.toFixed(2)}s` }}
                />
                <circle r={1.2} fill="#FFFFFF" opacity={0.9} />
              </g>
            </g>
          ))}
        </g>
      </g>

      {/* PHASE V: Pediment Cornice, Acroteria, Tympanum & Rotating Rosette */}
      <g>
        {!isHighlight && (
          <g>
            <path
              d="M198 228 L480 86 L762 228 Z"
              fill={surfaceFill}
              className="templo-fill"
              style={fillStyle(4.32, 0.65, 0.98)}
            />
            <path
              d="M244 218 L480 108 L716 218 Z"
              fill="url(#templo-hatch-fine)"
              className="templo-fill"
              style={fillStyle(4.56, 0.65, 0.9)}
            />
          </g>
        )}

        {/* Outer & Recessed Pediment Slopes Climbing Symmetrically to Apex */}
        <g fill="none" stroke={mainStroke} strokeWidth={isHighlight ? 1.3 : 1.08}>
          <path
            pathLength={1}
            d="M198 228 L480 86"
            className="templo-draw"
            style={drawStyle(4.08, 0.78)}
          />
          <path
            pathLength={1}
            d="M762 228 L480 86"
            className="templo-draw"
            style={drawStyle(4.08, 0.78)}
          />
          <path
            pathLength={1}
            d="M218 223 L480 96"
            strokeWidth={0.85}
            className="templo-draw"
            style={drawStyle(4.24, 0.7)}
          />
          <path
            pathLength={1}
            d="M742 223 L480 96"
            strokeWidth={0.85}
            className="templo-draw"
            style={drawStyle(4.24, 0.7)}
          />
          {/* Tympanum Inner Frame */}
          <path
            pathLength={1}
            d="M480 218 H244 L480 108"
            strokeWidth={0.9}
            className="templo-draw"
            style={drawStyle(4.42, 0.7)}
          />
          <path
            pathLength={1}
            d="M480 218 H716 L480 108"
            strokeWidth={0.9}
            className="templo-draw"
            style={drawStyle(4.42, 0.7)}
          />
        </g>

        {/* Classical Acroteria Finials (Apex & Eaves) */}
        <g fill="none" stroke={brightStroke} strokeWidth={0.9}>
          <path
            pathLength={1}
            d="M480 86 V70 M473 83 Q480 73 487 83 M476 76 Q480 68 484 76"
            className="templo-draw"
            style={drawStyle(4.78, 0.45)}
          />
          <path
            pathLength={1}
            d="M198 228 V217 Q204 218 206 224"
            className="templo-draw"
            style={drawStyle(4.65, 0.35)}
          />
          <path
            pathLength={1}
            d="M762 228 V217 Q756 218 754 224"
            className="templo-draw"
            style={drawStyle(4.65, 0.35)}
          />
        </g>

        {/* Central Pediment Guilloché Rosette (360deg over 40s + breathing glow) */}
        <g transform="translate(480 176)">
          {!isHighlight && (
            <>
              <circle
                cx={0}
                cy={0}
                r={36}
                fill="#221048"
                className="templo-fill"
                style={fillStyle(4.62, 0.45, 1)}
              />
              <circle
                cx={0}
                cy={0}
                r={48}
                fill="url(#templo-rosette-aura)"
                className="templo-fill templo-rosette-spin"
                style={fillStyle(4.95, 0.75, 0.85)}
              />
            </>
          )}

          {/* Outer Oculus Bezels */}
          <g fill="none" stroke={brightStroke}>
            <circle
              pathLength={1}
              cx={0}
              cy={0}
              r={36}
              strokeWidth={isHighlight ? 1.3 : 1.05}
              className="templo-draw"
              style={drawStyle(4.65, 0.68)}
            />
            <circle
              cx={0}
              cy={0}
              r={31.5}
              strokeWidth={0.85}
              strokeDasharray="1.3 2.7"
              className="templo-fill"
              style={fillStyle(4.9, 0.5, isHighlight ? 0.95 : 0.75)}
            />
            <circle
              pathLength={1}
              cx={0}
              cy={0}
              r={28.5}
              strokeWidth={0.8}
              className="templo-draw"
              style={drawStyle(4.78, 0.58)}
            />
          </g>

          {/* Rotating 24-Petal Guilloché Mandala */}
          <g className="templo-rosette-spin" fill="none" stroke={brightStroke}>
            {seq(24).map((i) => (
              <ellipse
                key={i}
                pathLength={1}
                cx={0}
                cy={-8.5}
                rx={7.6}
                ry={18.5}
                transform={`rotate(${i * 15})`}
                strokeWidth={isHighlight ? 0.75 : 0.56}
                className="templo-draw"
                style={drawStyle(4.86 + i * 0.028, 0.45)}
              />
            ))}
          </g>

          {/* Counter-Rotating Inner Geometric Filigree */}
          <g className="templo-rosette-counter" fill="none" stroke={brightStroke} opacity={0.78}>
            {seq(12).map((i) => (
              <path
                key={i}
                pathLength={1}
                d="M0 -11 L3 0 L0 11 L-3 0 Z"
                transform={`rotate(${i * 30})`}
                strokeWidth={0.5}
                className="templo-draw"
                style={drawStyle(5.12 + i * 0.032, 0.38)}
              />
            ))}
            <circle
              pathLength={1}
              cx={0}
              cy={0}
              r={6.5}
              strokeWidth={0.85}
              className="templo-draw"
              style={drawStyle(5.25, 0.4)}
            />
            <circle
              cx={0}
              cy={0}
              r={2.2}
              fill="#F5EDFF"
              className="templo-fill"
              style={fillStyle(5.4, 0.35, 1)}
            />
          </g>
        </g>
      </g>
      </g>
    </g>
  )
}

/** Las alas del palacio y la explanada (agregado de Iusia): se construyen con el templo y detrás de él. */
function AlasYExplanada({ variant }: { variant: 'base' | 'highlight' }) {
  const isHighlight = variant === 'highlight'
  const linea = isHighlight ? '#F3E8FF' : '#B598FF'
  const fina = isHighlight ? '#EDE9FE' : '#A78BFA'
  const izquierda = ESCENA.minX
  const derecha = ESCENA.minX + ESCENA.ancho

  return (
    <g transform={`translate(0 ${TEMPLE_OFFSET_Y})`}>
      {/* La explanada: líneas de piso del centro a los bordes, más tenues hacia abajo */}
      <g fill="none" stroke={fina} strokeWidth={isHighlight ? 0.8 : 0.6}>
        {EXPLANADA.map((l, k) => (
          <g key={l.y} opacity={(isHighlight ? 0.75 : 0.42) * (1 - k * 0.14)}>
            <path pathLength={1} d={`M${CENTER_X} ${l.y} H${izquierda}`} className="templo-draw" style={drawStyle(l.delay, 0.9)} />
            <path pathLength={1} d={`M${CENTER_X} ${l.y} H${derecha}`} className="templo-draw" style={drawStyle(l.delay, 0.9)} />
          </g>
        ))}
      </g>

      {ALAS.map((a) => {
        const x1 = Math.min(a.interior, a.exterior)
        const ancho = Math.abs(a.exterior - a.interior)
        const tramo = (y: number) => `M${a.interior} ${y} H${a.exterior}`
        const balaustres = seq(Math.floor(ancho / 10)).map((i) => {
          const x = a.interior + a.lado * (5 + i * 10)
          return `M${x} ${ALA.cornisa} V${ALA.balaustrada}`
        }).join(' ')
        return (
          <g key={a.lado}>
            {!isHighlight && (
              <>
                <rect x={x1} y={ALA.zocalo} width={ancho} height={ALA.suelo - ALA.zocalo} fill="url(#templo-hatch-fine)"
                  className="templo-fill" style={fillStyle(1.7, 0.45, 0.9)} />
                <rect x={x1} y={ALA.muroArriba} width={ancho} height={ALA.zocalo - ALA.muroArriba} fill="url(#templo-hatch-wall)"
                  className="templo-fill" style={fillStyle(2.2, 0.6, 0.95)} />
                <rect x={x1} y={ALA.cornisa} width={ancho} height={ALA.muroArriba - ALA.cornisa} fill="#26124B"
                  className="templo-fill" style={fillStyle(3.4, 0.45, 0.85)} />
              </>
            )}

            {/* Piso, zócalo y el extremo del ala */}
            <g fill="none" stroke={linea} strokeWidth={isHighlight ? 1.15 : 0.95}>
              <path pathLength={1} d={tramo(ALA.suelo)} className="templo-draw" style={drawStyle(1.32, 0.62)} />
              <path pathLength={1} d={tramo(ALA.zocalo)} className="templo-draw" style={drawStyle(1.48, 0.62)} />
              <path pathLength={1} d={`M${a.exterior} ${ALA.suelo} V${ALA.balaustrada}`} className="templo-draw" style={drawStyle(2.62, 0.5)} />
            </g>

            {/* Pilastras que suben, de adentro hacia afuera */}
            <g fill="none" stroke={linea} strokeWidth={isHighlight ? 1 : 0.8}>
              {a.pilastras.map((p) => (
                <path key={p.i} pathLength={1}
                  d={`M${p.x - 5} ${ALA.zocalo} V${ALA.muroArriba} M${p.x + 5} ${ALA.zocalo} V${ALA.muroArriba} M${p.x - 7} ${ALA.muroArriba + 4} H${p.x + 7}`}
                  className="templo-draw" style={drawStyle(p.delay, 0.42)} />
              ))}
            </g>

            {/* Ventanas en arco con su reja */}
            {a.ventanas.map((v) => {
              const d = `M${v.x - 12} 432 V386 A12 12 0 0 1 ${v.x + 12} 386 V432 Z`
              return (
                <g key={v.i}>
                  {!isHighlight && <path d={d} fill="#180B36" className="templo-fill" style={fillStyle(v.delay + 0.25, 0.4, 0.95)} />}
                  <path pathLength={1} d={d} fill="none" stroke={linea} strokeWidth={isHighlight ? 1 : 0.8}
                    className="templo-draw" style={drawStyle(v.delay, 0.38)} />
                  <path pathLength={1} d={`M${v.x} 376 V432 M${v.x - 12} 408 H${v.x + 12} M${v.x - 15} 436 H${v.x + 15}`}
                    fill="none" stroke={fina} strokeWidth={0.55} opacity={isHighlight ? 0.8 : 0.55}
                    className="templo-draw" style={drawStyle(v.delay + 0.2, 0.32)} />
                </g>
              )
            })}

            {/* Cornisa, friso y balaustrada, hacia los extremos */}
            <g fill="none" stroke={linea} strokeWidth={isHighlight ? 1.1 : 0.9}>
              <path pathLength={1} d={tramo(ALA.cornisa)} className="templo-draw" style={drawStyle(3.2, 0.62)} />
              <path pathLength={1} d={tramo(ALA.cornisa + 6)} className="templo-draw" style={drawStyle(3.28, 0.62)} />
              <path pathLength={1} d={tramo(ALA.friso)} className="templo-draw" style={drawStyle(3.34, 0.62)} />
              <path pathLength={1} d={tramo(ALA.balaustrada)} strokeWidth={0.7} className="templo-draw" style={drawStyle(3.55, 0.7)} />
              <path pathLength={1} d={balaustres} strokeWidth={0.55} opacity={0.6} className="templo-draw" style={drawStyle(3.6, 0.8)} />
            </g>
          </g>
        )
      })}
    </g>
  )
}

interface Brasa {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  maxLife: number
  size: number
}

interface PulsoVivo {
  filamentIdx: number
  t: number
  speed: number
}

function muestrear(pts: Array<[number, number]>, progreso: number) {
  let total = 0
  const largos: number[] = []
  for (let i = 0; i < pts.length - 1; i++) {
    const l = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1])
    largos.push(l)
    total += l
  }
  let dist = Math.max(0, Math.min(1, progreso)) * total
  for (let i = 0; i < largos.length; i++) {
    if (dist <= largos[i] || i === largos.length - 1) {
      const u = largos[i] > 0 ? dist / largos[i] : 0
      return { x: pts[i][0] + (pts[i + 1][0] - pts[i][0]) * u, y: pts[i][1] + (pts[i + 1][1] - pts[i][1]) * u }
    }
    dist -= largos[i]
  }
  return { x: pts[0][0], y: pts[0][1] }
}

/** Un destello radial (punta del lápiz, vértice del frontón, sello del cartel). */
function destello(ctx: CanvasRenderingContext2D, x: number, y: number, radio: number, alfa: number, medio = 0.32) {
  const g = ctx.createRadialGradient(x, y, 0.5, x, y, radio)
  g.addColorStop(0, `rgba(255, 250, 255, ${alfa.toFixed(3)})`)
  g.addColorStop(medio, `rgba(216, 180, 254, ${(alfa * 0.62).toFixed(3)})`)
  g.addColorStop(1, 'rgba(139, 92, 246, 0)')
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.arc(x, y, radio, 0, Math.PI * 2)
  ctx.fill()
}

export function TemploIusia({ animar, pausado = false, className }: {
  animar: boolean
  /** Con la pestaña oculta, todo se detiene. */
  pausado?: boolean
  className?: string
}) {
  const lamina = useRef<HTMLDivElement>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const focoRef = useRef<SVGCircleElement>(null)
  const bloomRef = useRef<HTMLDivElement>(null)
  const pausadoRef = useRef(pausado)
  useEffect(() => {
    pausadoRef.current = pausado
  }, [pausado])

  // La capa iluminada duplica el templo bajo una máscara con fusión: si se monta mientras se construye, el navegador
  // repinta todo dos veces por cuadro (bajaba a 2 cuadros por segundo). Se monta al terminar la obra.
  const [construido, setConstruido] = useState(!animar)
  useEffect(() => {
    if (!animar) return
    const fin = window.setTimeout(() => setConstruido(true), (TOTAL_BUILD_DURATION + 0.3) * 1000)
    return () => window.clearTimeout(fin)
  }, [animar])

  // Un solo bucle a 60 fps: inclinación, foco, la punta del lápiz con sus chispas y los filamentos de luz.
  useEffect(() => {
    const reducido = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const host = lamina.current
    if (reducido || !host || typeof requestAnimationFrame !== 'function') return
    const zona = host.parentElement ?? host

    const p = {
      hovering: false,
      targetRx: 0, targetRy: 0, currentRx: 0, currentRy: 0,
      targetX: CENTER_X, targetY: VIEW_H / 2, currentX: CENTER_X, currentY: VIEW_H / 2,
      targetPx: 0, targetPy: 0, currentPx: 0, currentPy: 0,
      spot: 0,
    }
    const mover = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      const r = host.getBoundingClientRect()
      const nx = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width))
      const ny = Math.max(0, Math.min(1, (e.clientY - r.top) / r.height))
      p.hovering = true
      p.targetRx = (0.5 - ny) * 12
      p.targetRy = (nx - 0.5) * 12
      p.targetPx = e.clientX - r.left
      p.targetPy = e.clientY - r.top
      const ctm = svgRef.current?.getScreenCTM()
      if (ctm) {
        const punto = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse())
        p.targetX = punto.x
        p.targetY = punto.y
      }
    }
    const salir = () => {
      p.hovering = false
    }
    zona.addEventListener('pointermove', mover)
    zona.addEventListener('pointerleave', salir)

    const brasas: Brasa[] = []
    const pulsos: PulsoVivo[] = [
      { filamentIdx: 0, t: 0.1, speed: 0.28 },
      { filamentIdx: 1, t: 0.1, speed: 0.28 },
      { filamentIdx: 4, t: 0.55, speed: 0.24 },
    ]
    let t = animar ? 0 : TOTAL_BUILD_DURATION + 1
    let proximo = animar ? TOTAL_BUILD_DURATION + 0.6 : t + 0.4
    let raf = 0
    let ultimo = performance.now()
    // El contexto se pide una vez (en las pruebas, jsdom no tiene canvas y devuelve null).
    const canvas = canvasRef.current
    const ctx = canvas ? canvas.getContext('2d') : null

    const tick = (ahora: number) => {
      const rawDt = Math.min(0.05, (ahora - ultimo) / 1000)
      ultimo = ahora
      const quieto = pausadoRef.current
      const dt = quieto ? 0 : rawDt

      // 1. Inclinación suave (hasta 6°) y foco que sigue al puntero
      const lerp = 1 - Math.exp(-rawDt * 9.5)
      p.currentRx += ((quieto || !p.hovering ? 0 : p.targetRx) - p.currentRx) * lerp
      p.currentRy += ((quieto || !p.hovering ? 0 : p.targetRy) - p.currentRy) * lerp
      const sigue = 1 - Math.exp(-rawDt * 16)
      p.currentX += (p.targetX - p.currentX) * sigue
      p.currentY += (p.targetY - p.currentY) * sigue
      p.currentPx += (p.targetPx - p.currentPx) * sigue
      p.currentPy += (p.targetPy - p.currentPy) * sigue
      p.spot += ((quieto || !p.hovering ? 0 : 1) - p.spot) * (1 - Math.exp(-rawDt * 10))
      host.style.transform = Math.abs(p.currentRx) > 0.01 || Math.abs(p.currentRy) > 0.01
        ? `rotateX(${p.currentRx.toFixed(3)}deg) rotateY(${p.currentRy.toFixed(3)}deg)`
        : ''
      focoRef.current?.setAttribute('cx', p.currentX.toFixed(1))
      focoRef.current?.setAttribute('cy', p.currentY.toFixed(1))
      focoRef.current?.setAttribute('opacity', p.spot.toFixed(3))
      if (bloomRef.current) {
        bloomRef.current.style.opacity = (p.spot * 0.85).toFixed(3)
        bloomRef.current.style.translate = `${p.currentPx.toFixed(1)}px ${p.currentPy.toFixed(1)}px`
      }

      // 2. El reloj de la obra
      t += dt

      // 3. El canvas, con la misma escala y el mismo recorte que el SVG (xMidYMax slice)
      if (canvas && ctx && canvas.clientWidth > 0) {
        const W = canvas.clientWidth
        const H = canvas.clientHeight
        // Hasta 1,5: el resplandor no necesita más y cada píxel del canvas se pinta en cada cuadro.
        const dpr = Math.min(window.devicePixelRatio || 1, 1.5)
        if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
          canvas.width = Math.round(W * dpr)
          canvas.height = Math.round(H * dpr)
        }
        const s = Math.max(W / ESCENA.ancho, H / VIEW_H)
        const tx = (W - ESCENA.ancho * s) / 2 - ESCENA.minX * s
        const ty = H - VIEW_H * s
        ctx.setTransform(1, 0, 0, 1, 0, 0)
        ctx.clearRect(0, 0, canvas.width, canvas.height)
        ctx.setTransform(dpr * s, 0, 0, dpr * s, dpr * tx, dpr * ty)
        ctx.globalCompositeOperation = 'lighter'

        // La punta del lápiz en cada tramo que se está trazando
        if (t < TOTAL_BUILD_DURATION + 0.5) {
          for (const tr of BUILD_TRACES) {
            if (t < tr.start || t > tr.start + tr.duration) continue
            const u = easeOutCubic((t - tr.start) / tr.duration)
            let x = tr.x0 + (tr.x1 - tr.x0) * u
            let y = tr.y0 + (tr.y1 - tr.y0) * u
            if (tr.kind === 'arc' && tr.cx !== undefined && tr.cy !== undefined && tr.rx && tr.ry) {
              const ang = (tr.a0 ?? 0) + ((tr.a1 ?? 0) - (tr.a0 ?? 0)) * u
              x = tr.cx + Math.cos(ang) * tr.rx
              y = tr.cy + Math.sin(ang) * tr.ry
            }
            const fade = u < 0.12 ? u / 0.12 : u > 0.85 ? (1 - u) / 0.15 : 1
            destello(ctx, x, y, 13, 0.95 * fade)
            ctx.fillStyle = `rgba(255, 255, 255, ${(0.95 * fade).toFixed(3)})`
            ctx.beginPath()
            ctx.arc(x, y, 1.8, 0, Math.PI * 2)
            ctx.fill()
            if (!quieto && Math.random() < 0.28 && brasas.length < 70) {
              brasas.push({
                x, y,
                vx: (Math.random() - 0.5) * 18,
                vy: -8 - Math.random() * 18,
                life: 0,
                maxLife: 0.35 + Math.random() * 0.4,
                size: 0.9 + Math.random() * 1.1,
              })
            }
          }
          // Destello cuando las pendientes del frontón se juntan en el vértice
          const vertice = Math.abs(t - 4.86)
          if (vertice < 0.35) {
            const k = 1 - vertice / 0.35
            destello(ctx, 480, 86 + TEMPLE_OFFSET_Y, 36 * k + 4, 0.85 * k, 0.4)
          }
          // Destello del sello del cartel, al final
          const sello = Math.abs(t - 6.66)
          if (sello < 0.32) {
            const k = 1 - sello / 0.32
            destello(ctx, 566, 53.5, 26 * k + 3, 0.9 * k, 0.45)
          }
        }

        // Las chispas del lápiz
        for (let i = brasas.length - 1; i >= 0; i--) {
          const e = brasas[i]
          e.life += dt
          if (e.life >= e.maxLife) {
            brasas.splice(i, 1)
            continue
          }
          e.x += e.vx * dt
          e.y += e.vy * dt
          ctx.fillStyle = `rgba(233, 213, 255, ${((1 - e.life / e.maxLife) * 0.72).toFixed(3)})`
          ctx.beginPath()
          ctx.arc(e.x, e.y, e.size, 0, Math.PI * 2)
          ctx.fill()
        }

        // Con la obra terminada, filamentos de luz que la recorren
        if (t >= TOTAL_BUILD_DURATION - 0.2) {
          const aparece = Math.min(1, (t - (TOTAL_BUILD_DURATION - 0.2)) / 1.0)
          if (!quieto && t >= proximo && pulsos.length < 4) {
            const idx = Math.floor(Math.random() * AMBIENT_FILAMENTS.length)
            pulsos.push({ filamentIdx: idx, t: 0, speed: AMBIENT_FILAMENTS[idx].speed * (0.85 + Math.random() * 0.3) })
            proximo = t + 1.1 + Math.random() * 1.4
          }
          for (let i = pulsos.length - 1; i >= 0; i--) {
            const lp = pulsos[i]
            lp.t += dt * lp.speed
            if (lp.t > 1.18) {
              pulsos.splice(i, 1)
              continue
            }
            const fil = AMBIENT_FILAMENTS[lp.filamentIdx]
            const cabeza = Math.min(1, lp.t)
            const cola = Math.max(0, lp.t - 0.16)
            if (cabeza <= cola) continue
            const alfa = aparece * Math.sin(Math.min(1, lp.t / 1.08) * Math.PI) * 0.62
            ctx.beginPath()
            for (let k = 0; k <= 10; k++) {
              const m = muestrear(fil.pts, cola + ((cabeza - cola) * k) / 10)
              if (k === 0) ctx.moveTo(m.x, m.y)
              else ctx.lineTo(m.x, m.y)
            }
            ctx.strokeStyle = `rgba(221, 214, 254, ${alfa.toFixed(3)})`
            ctx.lineWidth = 1.4
            ctx.lineCap = 'round'
            ctx.stroke()
            const punta = muestrear(fil.pts, cabeza)
            const g = ctx.createRadialGradient(punta.x, punta.y, 0.4, punta.x, punta.y, 8)
            g.addColorStop(0, `rgba(255, 255, 255, ${(alfa * 1.35).toFixed(3)})`)
            g.addColorStop(1, 'rgba(167, 139, 250, 0)')
            ctx.fillStyle = g
            ctx.beginPath()
            ctx.arc(punta.x, punta.y, 8, 0, Math.PI * 2)
            ctx.fill()
          }
        }
      }

      raf = requestAnimationFrame(tick)
    }

    raf = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(raf)
      zona.removeEventListener('pointermove', mover)
      zona.removeEventListener('pointerleave', salir)
      host.style.transform = ''
    }
  }, [animar])

  return (
    <div ref={lamina} aria-hidden="true" className={['templo-lamina', className].filter(Boolean).join(' ')}
      data-pausado={pausado || undefined} data-construido={construido || undefined}>
      <svg
        ref={svgRef}
        viewBox={`${ESCENA.minX} 0 ${ESCENA.ancho} ${VIEW_H}`}
        preserveAspectRatio="xMidYMax slice"
        focusable="false"
        className="templo"
        data-animar={animar || undefined}
      >
        <defs>
          <pattern id="templo-hatch-fine" width="5" height="5" patternUnits="userSpaceOnUse">
            <path d="M-1 5L5 -1M4 6L6 4" stroke="#a78bfa" strokeOpacity="0.32" strokeWidth="0.65" />
          </pattern>
          <pattern id="templo-hatch-wall" width="6" height="6" patternUnits="userSpaceOnUse">
            <path d="M-1 6L6 -1M5 7L7 5" stroke="#a78bfa" strokeOpacity="0.18" strokeWidth="0.6" />
          </pattern>
          <radialGradient id="templo-guilloche-fade" cx="50%" cy="50%" r="52%">
            <stop offset="0%" stopColor="white" stopOpacity="0.85" />
            <stop offset="68%" stopColor="white" stopOpacity="0.52" />
            <stop offset="100%" stopColor="white" stopOpacity="0" />
          </radialGradient>
          <mask id="templo-guilloche-vignette">
            <rect width={VIEW_W} height={VIEW_H} fill="url(#templo-guilloche-fade)" />
          </mask>
          <clipPath id="templo-portal-arch-clip">
            <path d="M445 424 V344 A35 35 0 0 1 515 344 V424 Z" />
          </clipPath>
          <radialGradient id="templo-portal-inner-glow" cx="50%" cy="54%" r="55%">
            <stop offset="0%" stopColor="#e9d5ff" stopOpacity="0.85" />
            <stop offset="42%" stopColor="#a855f7" stopOpacity="0.5" />
            <stop offset="100%" stopColor="#581c87" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="templo-portal-shaft" x1="0" y1="1" x2="0" y2="0">
            <stop offset="0%" stopColor="#c084fc" stopOpacity="0.45" />
            <stop offset="55%" stopColor="#a78bfa" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#7c3aed" stopOpacity="0" />
          </linearGradient>
          <radialGradient id="templo-rosette-aura" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#d8b4fe" stopOpacity="0.42" />
            <stop offset="55%" stopColor="#9333ea" stopOpacity="0.14" />
            <stop offset="100%" stopColor="#581c87" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="templo-cartel-aura" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#c4b5fd" stopOpacity="0.32" />
            <stop offset="55%" stopColor="#7c3aed" stopOpacity="0.12" />
            <stop offset="100%" stopColor="#3b1e78" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="templo-barrido-grad" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="black" />
            <stop offset="35%" stopColor="white" stopOpacity="0.4" />
            <stop offset="50%" stopColor="white" stopOpacity="1" />
            <stop offset="65%" stopColor="white" stopOpacity="0.4" />
            <stop offset="100%" stopColor="black" />
          </linearGradient>
          <radialGradient id="templo-foco-grad" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="white" stopOpacity="1" />
            <stop offset="45%" stopColor="white" stopOpacity="0.58" />
            <stop offset="100%" stopColor="black" stopOpacity="0" />
          </radialGradient>
          {/* La capa iluminada solo se ve bajo el barrido holográfico (cada 6 s) y bajo el foco del puntero */}
          <mask id="templo-luz">
            <rect x={ESCENA.minX} width={ESCENA.ancho} height={VIEW_H} fill="black" />
            <g className="templo-holo-mask-beam">
              <rect x={0} y={-140} width={260} height={VIEW_H + 280} fill="url(#templo-barrido-grad)" transform="skewX(-22)" />
            </g>
            <circle ref={focoRef} cx={CENTER_X} cy={VIEW_H / 2} r={148} fill="url(#templo-foco-grad)" opacity={0} />
          </mask>
        </defs>

        <AlasYExplanada variant="base" />
        <Arquitectura variant="base" />
        {construido && (
          <g mask="url(#templo-luz)" style={{ mixBlendMode: 'screen' }} opacity={0.92} pointerEvents="none" className="templo-capa-luz">
            <AlasYExplanada variant="highlight" />
            <Arquitectura variant="highlight" />
          </g>
        )}
      </svg>
      <canvas ref={canvasRef} className="templo-chispas" />
      <div className="templo-tramado" />
      <div className="templo-pulsos">
        {SCANLINE_PULSES.map((pulso) => (
          <div key={pulso.top} className="templo-pulso"
            style={{ top: pulso.top, width: pulso.width, '--dur': pulso.dur, '--delay': pulso.delay, '--min-op': pulso.minOp, '--max-op': pulso.maxOp } as CSSProperties} />
        ))}
      </div>
      <div className="templo-brillo" />
      <div ref={bloomRef} className="templo-bloom" />
    </div>
  )
}
