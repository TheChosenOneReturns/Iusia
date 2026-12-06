import type { CSSProperties } from 'react'
import {
  CENTER_X,
  COLUMN_FLUTE_OFFSETS,
  COLUMNS,
  DENTILS,
  FRIEZE_STARS,
  GUILLOCHE_WAVES,
  IUSIA_LETTERS,
  PORTAL_H_LINES,
  PORTAL_V_LINES,
  seq,
  STYLOBATE_TIERS,
  TEMPLE_OFFSET_Y,
  VIEW_H,
  VIEW_W,
} from './geometria'

/*
 * El templo que se construye en el pórtico de Inicio (DESIGN.md §11.2), adaptado de la animación «Temple Engraving
 * Animation» de Figma Make.
 *
 * - Una sola pasada del SVG, sin el canvas a 60 fps, la inclinación 3D, el foco que seguía al puntero ni la segunda
 *   capa iluminada. Toda la construcción es CSS (trazos que se dibujan y superficies que aparecen), de una vez.
 * - Sin los aros que lo rodeaban: las rosetas de registro de las esquinas, el círculo de proporción y las elipses del
 *   medallón.
 * - Sin bucles: el titileo de las estrellas, el giro del rosetón y el pulso del portal quedan quietos al terminar.
 * - Con `animar` en falso (vueltas a Inicio en la misma sesión) o con movimiento reducido, aparece terminado.
 */

/** La construcción de Figma dura 6,85 s; en Inicio va un poco más ágil. */
const RITMO = 0.78

function drawStyle(delay: number, duration: number): CSSProperties {
  return {
    animationDelay: `${(delay * RITMO).toFixed(3)}s`,
    animationDuration: `${(duration * RITMO).toFixed(3)}s`,
  }
}

function fillStyle(delay: number, duration: number, targetOpacity = 1): CSSProperties {
  return {
    animationDelay: `${(delay * RITMO).toFixed(3)}s`,
    animationDuration: `${(duration * RITMO).toFixed(3)}s`,
    ['--templo-opacidad' as string]: targetOpacity,
  }
}

/** El templo, pieza por pieza, en el orden en que se construye: trazado, basamento, columnata, entablamento, frontón y cartel. */
function Arquitectura() {
  const mainStroke = '#B598FF'
  const fineStroke = '#A78BFA'
  const brightStroke = '#D8C4FF'
  const surfaceFill = '#26124B'
  const deepFill = '#180B36'

  return (
    <g>

      {/* Full-Height Central Plumb Axis tying IUSIA Cartel to Temple Foundation */}
      <g fill="none" stroke={brightStroke} strokeWidth={0.65}>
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
        <g fill="none" stroke={fineStroke} strokeWidth={0.8}>
          <path
            pathLength={1}
            d="M480 145 V110"
            className="templo-draw"
            style={drawStyle(5.04, 0.28)}
          />
          <path
            pathLength={1}
            d="M480 124 L452 104 M480 124 L508 104"
            opacity={0.5}
            className="templo-draw"
            style={drawStyle(5.12, 0.34)}
          />
          {/* Subtle lateral laurel / signal guide hairlines extending from cartel */}
          <path
            pathLength={1}
            d="M286 70 H218 M674 70 H742"
            strokeWidth={0.55}
            opacity={0.32}
            className="templo-draw"
            style={drawStyle(5.48, 0.42)}
          />
        </g>

        {/* Tablet Surface Backing & Fine Guilloché Hatch */}
        {(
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
            strokeWidth={1.1}
            className="templo-draw"
            style={drawStyle(5.14, 0.46)}
          />
          <path
            pathLength={1}
            d="M480 36 H634 V104 H480"
            strokeWidth={1.1}
            className="templo-draw"
            style={drawStyle(5.14, 0.46)}
          />
          {/* Inner beveled engraving frame */}
          <path
            pathLength={1}
            d="M480 42 H333 V98 H480"
            strokeWidth={0.72}
            opacity={0.75}
            className="templo-draw"
            style={drawStyle(5.26, 0.44)}
          />
          <path
            pathLength={1}
            d="M480 42 H627 V98 H480"
            strokeWidth={0.72}
            opacity={0.75}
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
            strokeWidth={1.0}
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
            strokeWidth={1.0}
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
          <circle cx={652} cy={83} r={1.8} fill="#F5EBFF" className="templo-node-pulse" />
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
                      ? '#EFE6FF'
                      : st.weight === 'serif'
                        ? brightStroke
                        : '#C4A9FF'
                  }
                  strokeWidth={
                    st.weight === 'primary'
                      ? 2.15
                      : st.weight === 'serif'
                        ? 1.2
                        : 0.65
                  }
                  opacity={st.weight === 'inline' ? (0.62) : 1}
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
          {(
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
            fill={'#D8C4FF'}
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
        <g fill="none" stroke={brightStroke} strokeWidth={0.65}>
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
        </g>

        {/* Guilloché wave pattern */}
        <g
          fill="none"
          stroke={fineStroke}
          strokeWidth={0.58}
          opacity={0.27}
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

      </g>

      {/* PHASE II: Stylobate Foundation & Stepped Base */}
      <g>
        {STYLOBATE_TIERS.map((t) => (
          <g key={t.tier}>
            {(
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
              strokeWidth={0.95}
              className="templo-draw"
              style={drawStyle(t.delay, t.duration)}
            />
            <path
              pathLength={1}
              d={t.rightPath}
              fill="none"
              stroke={mainStroke}
              strokeWidth={0.95}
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
              opacity={0.35}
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
        {(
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
        <g fill="none" stroke={fineStroke} strokeWidth={0.5} opacity={0.25}>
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
          {(
            <path
              d="M436 424 V344 A44 44 0 0 1 524 344 V424 Z"
              fill={deepFill}
              className="templo-fill"
              style={fillStyle(2.55, 0.55, 1)}
            />
          )}

          {/* Pulsing Violet Inner Portal Light (base layer only) */}
          {(
            <g className="templo-fill" style={fillStyle(3.15, 0.8, 1)}>
              <g clipPath="url(#portal-templo-clip)">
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
                  />
                </g>
              </g>
            </g>
          )}

          {/* Portal Inner Lattice Grid (weaves line by line) */}
          <g fill="none" stroke={brightStroke} strokeWidth={0.68} opacity={0.72}>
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
          <g fill="none" stroke={brightStroke} strokeWidth={1.05}>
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
              {(
                <path
                  d="M-23 270 H23 V277 H19 V285 H14 L16 410 H20 V417 H23 V424 H-23 V417 H-20 V410 H-16 L-14 285 H-19 V277 H-23 Z"
                  fill={surfaceFill}
                  className="templo-fill"
                  style={fillStyle(d + 0.38, 0.48, 0.98)}
                />
              )}

              {/* Base Plinth & Double Torus */}
              <g fill="none" stroke={mainStroke} strokeWidth={1}>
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
              <g fill="none" stroke={mainStroke} strokeWidth={1.02}>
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
                      strokeWidth={fi % 2 === 0 ? (0.72) : 0.45}
                      opacity={fi % 2 === 0 ? 0.85 : 0.46}
                      className="templo-draw"
                      style={drawStyle(fluteDelay, 0.56)}
                    />
                  )
                })}
              </g>

              {/* Capital: Astragal, Paired Volute Scrolls & Abacus */}
              <g fill="none" stroke={brightStroke} strokeWidth={0.95}>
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
        {(
          <g className="templo-fill" style={fillStyle(3.38, 0.55, 0.98)}>
            <rect x={210} y={260} width={540} height={10} fill={surfaceFill} />
            <rect x={218} y={237} width={524} height={23} fill="#211044" />
            <rect x={204} y={228} width={552} height={9} fill={surfaceFill} />
          </g>
        )}

        {/* Architrave & Cornice Spanning Outward from Center */}
        <g fill="none" stroke={mainStroke} strokeWidth={1}>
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
            opacity={0.45}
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
                  fill={'#E2D0FF'}
                  stroke={brightStroke}
                  strokeWidth={0.45}
                />
                <circle r={1.2} fill="#FFFFFF" opacity={0.9} />
              </g>
            </g>
          ))}
        </g>
      </g>

      {/* PHASE V: Pediment Cornice, Acroteria, Tympanum & Rotating Rosette */}
      <g>
        {(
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
        <g fill="none" stroke={mainStroke} strokeWidth={1.08}>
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
          {(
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
              strokeWidth={1.05}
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
              style={fillStyle(4.9, 0.5, 0.75)}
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
                strokeWidth={0.56}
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

/** `alineacion`: dónde se apoya el dibujo dentro de su caja (por defecto, a la derecha y centrado en alto). */
export function TemploIusia({ animar, className, alineacion = 'xMaxYMid meet' }: {
  animar: boolean
  className?: string
  alineacion?: string
}) {
  return (
    <svg
      viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
      preserveAspectRatio={alineacion}
      aria-hidden="true"
      focusable="false"
      className={['templo', className].filter(Boolean).join(' ')}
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
      </defs>
      <Arquitectura />
    </svg>
  )
}
