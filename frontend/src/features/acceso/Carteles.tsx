import { useState, type ReactNode } from 'react'
import { sonar } from '../../lib/sonido'

interface Cartel {
  id: string
  titulo: string
  texto: string
  lamina: ReactNode
}

/** Lo que hace Iusia, en tres fojas. Cada una lleva un dibujo que se completa cuando pasa al frente. Sin importes. */
const CARTELES: readonly Cartel[] = [
  {
    id: 'haber',
    titulo: 'Haber inicial',
    texto: 'Ley 24.241, regímenes especiales y criterio judicial',
    lamina: (
      <span className="cartel-partes">
        <i style={{ inlineSize: '34%' }} /><i style={{ inlineSize: '22%' }} /><i style={{ inlineSize: '44%' }} />
        <small>PBU</small><small>PC</small><small>PAP</small>
      </span>
    ),
  },
  {
    id: 'movilidad',
    titulo: 'Movilidad y sentencias',
    texto: 'Mes a mes, con diferencias e intereses',
    lamina: (
      <svg viewBox="0 0 160 80" className="cartel-escalera">
        <path className="cartel-sombra" d="M4 70H28V60H52V52H76V38H100V30H124V16H156V76H4Z" />
        <path pathLength={1} className="cartel-trazo" d="M4 70H28V60H52V52H76V38H100V30H124V16H156" />
      </svg>
    ),
  },
  {
    id: 'trazabilidad',
    titulo: 'Trazabilidad',
    texto: 'Cada importe, con su fórmula, su norma y su fuente',
    lamina: (
      <span className="cartel-foja">
        <s /><s /><s />
        <svg viewBox="0 0 60 60" className="cartel-sello">
          <circle cx="30" cy="30" r="26" /><circle cx="30" cy="30" r="20" />
          <path pathLength={1} className="cartel-trazo" d="m20 31 7 7 14-16" />
        </svg>
      </span>
    ),
  },
]

/** Cuántas veces pasan las tres antes de quedar quietas: es una bienvenida, no un cartel que gira para siempre. */
const VUELTAS = 3

/**
 * Los carteles del acceso (DESIGN.md §11.1): tres fojas apiladas. La de arriba se lee unos segundos, pasa atrás como
 * una hoja del expediente y deja ver la que sigue. Con el puntero encima se detiene, y al tocarla pasa. Dan tres vueltas y
 * quedan quietas. Con movimiento reducido no pasan solas.
 */
export function Carteles({ pasan }: { pasan: boolean }) {
  // `frente` crece sin volver a cero: así cada paso reinicia el tiempo de la foja que queda adelante.
  const [frente, setFrente] = useState(0)
  const total = CARTELES.length
  const pasar = () => setFrente((n) => n + 1)
  const solas = pasan && frente < total * VUELTAS
  return (
    <div className="carteles" data-pasan={solas || undefined}>
      <div className="carteles-pila" onClick={() => { sonar('foja'); pasar() }}>
        {CARTELES.map(({ id, titulo, texto, lamina }, i) => {
          const lugar = (i - (frente % total) + total) % total
          return (
            <div key={id} className="cartel" data-cartel={id} data-lugar={lugar} data-paso={frente > 0 && lugar === total - 1 ? '' : undefined}>
              <span className="cartel-texto"><strong>{titulo}</strong><span>{texto}</span></span>
              <span className="cartel-lamina">{lamina}</span>
            </div>
          )
        })}
      </div>
      <span className="carteles-marcas">
        {CARTELES.map(({ id }, i) => {
          const activa = i === frente % total
          return <i key={activa ? `${id}-${frente}` : id} data-activa={activa || undefined} onAnimationEnd={activa ? pasar : undefined} />
        })}
      </span>
    </div>
  )
}
