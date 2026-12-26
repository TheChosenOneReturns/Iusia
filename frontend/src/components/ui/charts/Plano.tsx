import type { ChartMarker } from './InteractiveLineChart'
import { TONE_COLORS } from './chartUtils'
import { rotulosDeEscala, type MarcaDeMes } from './escala'

/** Los renglones de la lámina, con su escala. En un teléfono el número va sobre el renglón, para no perder ancho. */
export function Renglones({ marcas, y, x1, x2, angosto, formato }: {
  marcas: readonly number[]; y: (valor: number) => number; x1: number; x2: number; angosto: boolean; formato: (raw: string) => string
}) {
  const rotulos = rotulosDeEscala(marcas, formato)
  return (
    <g className="lamina-renglones">
      {marcas.map((valor, i) => {
        const alto = Math.round(y(valor)) + 0.5
        return (
          <g key={valor} data-cero={valor === 0 || undefined}>
            <line x1={x1} y1={alto} x2={x2} y2={alto} />
            {/* Sobre el renglón, el cero taparía el arranque de la línea. El piso ya se ve más marcado. */}
            {!(angosto && valor === 0) && (
              <text x={angosto ? x1 : x1 - 12} y={angosto ? alto - 5 : alto + 4} textAnchor={angosto ? 'start' : 'end'}>{rotulos[i]}</text>
            )}
          </g>
        )
      })}
    </g>
  )
}

export function EjeDeMeses({ marcas, x, y }: { marcas: readonly MarcaDeMes[]; x: (indice: number) => number; y: number }) {
  return (
    <g className="lamina-meses">
      {marcas.map(({ indice, texto, anio }) => (
        <text key={indice} x={x(indice)} y={y} textAnchor="middle">
          {texto}{anio && <tspan className="lamina-anio" x={x(indice)} dy="1.25em">{anio}</tspan>}
        </text>
      ))}
    </g>
  )
}

/** Un cambio de fórmula o el inicio de lo que se puede reclamar: una línea con su nombre, sin que dos nombres se pisen. */
export function Hitos({ hitos, x, arriba, abajo, izquierda, derecha }: {
  hitos: readonly ChartMarker[]; x: (indice: number) => number; arriba: number; abajo: number; izquierda: number; derecha: number
}) {
  const renglones = [-Infinity, -Infinity, -Infinity]
  const puestos = [...hitos].sort((a, b) => a.index - b.index).flatMap(({ index, label, tone }) => {
    const lugar = Math.round(x(index)) + 0.5
    if (lugar < izquierda - 1 || lugar > derecha + 1) return []
    const ancho = label.length * 6.6 + 14
    const alReves = lugar + ancho > derecha
    const inicio = alReves ? lugar - ancho : lugar
    const renglon = renglones.findIndex((fin) => inicio >= fin)
    if (renglon >= 0) renglones[renglon] = inicio + ancho
    return [{ clave: `${index}-${label}`, label, lugar, alReves, renglon, color: TONE_COLORS[tone ?? 'primary'] }]
  })
  // Primero todas las líneas y después los nombres: un nombre del segundo renglón tapa la línea que cruza, y no al revés.
  return (
    <g className="iusia-chart-marker">
      {puestos.map(({ clave, lugar, color }) => (
        <line key={clave} x1={lugar} y1={arriba - 6} x2={lugar} y2={abajo} style={{ stroke: color }} />
      ))}
      {puestos.map(({ clave, label, lugar, alReves, renglon }) => renglon >= 0 && (
        <text key={clave} x={alReves ? lugar - 7 : lugar + 7} y={arriba - 8 + renglon * 15} textAnchor={alReves ? 'end' : 'start'} className="iusia-chart-marker-label">{label}</text>
      ))}
    </g>
  )
}
