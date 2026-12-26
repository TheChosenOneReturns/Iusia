import { useEffect, useMemo, useRef, useState } from 'react'
import { formatIsoDate, formatPeriodo, formatPesos } from '../../lib/format'
import { gestosPermitidos } from '../../lib/movimiento'
import { useEntrada } from '../../lib/useEntrada'
import { PlumaDibujo } from '../../components/ui/PlumaDibujo'
import type { FechaDeCese, FechasDeCese } from './fechasDeCese'

const esCero = (valor: string) => !/[1-9]/.test(valor)
const conSigno = (monto: string) => (monto.startsWith('-') || esCero(monto) ? formatPesos(monto) : `+${formatPesos(monto)}`)
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

function leer(fecha: FechaDeCese, comparacion: string) {
  const haber = `Cobraría ${formatPesos(fecha.haber_comparable)} en ${comparacion}.`
  if (!fecha.cumple_requisitos) {
    const falta = fecha.requisitos.find(({ cumple }) => !cumple)
    return { titulo: 'Todavía no puede', detalle: falta ? `${falta.requisito}: ${falta.detalle}` : 'No cumple los requisitos.' }
  }
  if (fecha.cargada) return { titulo: formatPesos(fecha.haber_comparable), detalle: `Es la fecha cargada.${fecha.mejor ? ' Es la que más paga.' : ''}` }
  return { titulo: `${conSigno(fecha.diferencia)} por mes`, detalle: `${haber}${fecha.mejor ? ' Es la que más paga.' : ''}` }
}

/** La punta de la pluma ya mostró una vez que las fechas se pueden mover. */
let yaMostro = false

/**
 * Las doce fechas de cese como columnas que se recorren con el dedo, el mouse o las flechas (DESIGN.md §21.1br). Arriba se lee
 * lo que pasa con la elegida. La altura solo ubica la diferencia que dio la API; las rayadas no cumplen los requisitos.
 */
export function FechasDeCeseGrafico({ resultado, onElegir }: {
  resultado: FechasDeCese
  /** La fecha que se está leyendo: con ella, la pantalla muestra su cuenta. */
  onElegir?: (indice: number) => void
}) {
  const { fechas } = resultado
  const comparacion = formatPeriodo(resultado.periodo_comparacion)
  const cargada = Math.max(0, fechas.findIndex((f) => f.cargada))
  const mejor = fechas.findIndex((f) => f.mejor)
  const [elegida, setElegida] = useState(mejor >= 0 ? mejor : cargada)
  const avisar = useRef(onElegir)
  useEffect(() => { avisar.current = onElegir })
  useEffect(() => { avisar.current?.(elegida) }, [elegida])
  const campo = useRef<HTMLDivElement>(null)
  const columnas = useEntrada<HTMLDivElement>(resultado)
  const [mano, setMano] = useState(false)
  const tomado = useRef(false)
  const altos = useMemo(() => {
    const valores = fechas.map((f) => Number(f.diferencia))
    const [piso, techo] = [Math.min(0, ...valores), Math.max(0, ...valores)]
    return valores.map((v) => (techo > piso ? ((v - piso) / (techo - piso)) * 100 : 50))
  }, [fechas])

  // La primera vez, la pluma lleva la elección desde la fecha cargada hasta la que más paga.
  useEffect(() => {
    const lugar = campo.current
    if (!lugar || yaMostro || mejor < 0 || mejor === cargada || !gestosPermitidos() || typeof IntersectionObserver !== 'function') return
    let vigente = true
    let soltar: (() => void) | undefined
    const vigia = new IntersectionObserver((entradas) => {
      if (!entradas.some(({ isIntersecting }) => isIntersecting)) return
      vigia.disconnect()
      import('../../lib/pluma').then(async (p) => {
        if (!vigente || tomado.current || !p.vienePluma()) return
        yaMostro = true
        soltar = () => p.soltar(lugar)
        const barras = [...lugar.querySelectorAll('.cese-columna')]
        const camino = Array.from({ length: Math.abs(mejor - cargada) + 1 }, (_, i) => cargada + Math.sign(mejor - cargada) * i)
        const llego = await p.arrastrar(lugar, camino.map((i) => () => {
          const { left, width, top } = barras[i]!.getBoundingClientRect()
          return { x: left + width / 2, y: top + 14 }
        }), (i) => { if (vigente && !tomado.current) setElegida(camino[i]!) }, () => vigente && !tomado.current)
        if (!llego && vigente && !tomado.current) setElegida(mejor)
      }).catch(() => undefined)
    }, { threshold: 0.6 })
    vigia.observe(lugar)
    return () => {
      vigente = false
      vigia.disconnect()
      soltar?.()
    }
  }, [cargada, mejor])

  const fecha = fechas[elegida] ?? fechas[0]!
  const { titulo, detalle } = leer(fecha, comparacion)
  return (
    <div className="cese-grafico no-print">
      <div className="cese-lectura" aria-hidden="true">
        <span className="cese-fecha">Cese el {formatIsoDate(fecha.fecha_cese)}</span>
        <strong key={titulo}>{titulo}</strong>
        <span className="cese-detalle">{detalle}</span>
      </div>
      <div ref={campo} className="cese-campo">
        <div ref={columnas} className="cese-columnas" aria-hidden="true">
          {fechas.map((f, i) => (
            <i key={f.fecha_cese} className="cese-columna" data-no={!f.cumple_requisitos || undefined} data-mejor={f.mejor || undefined} data-elegida={i === elegida || undefined}
              style={{ blockSize: `calc(2.9rem + ${(altos[i]! * 0.76).toFixed(1)}%)`, animationDelay: `${i * 45}ms` }}>
              <span>{f.fecha_cese.endsWith('-28') || Number(f.fecha_cese.slice(8)) >= 29 ? MESES[Number(f.fecha_cese.slice(5, 7)) - 1] : formatIsoDate(f.fecha_cese).slice(0, 5)}</span>
            </i>
          ))}
        </div>
        <input type="range" min={0} max={fechas.length - 1} step={1} value={elegida} aria-label="Fecha de cese para mirar"
          aria-valuetext={`Cese el ${formatIsoDate(fecha.fecha_cese)}: ${titulo}. ${detalle}`}
          onPointerDown={() => { tomado.current = true; setMano(true) }}
          onPointerMove={(evento) => {
            if (evento.pointerType !== 'mouse') return
            const { left, width } = evento.currentTarget.getBoundingClientRect()
            tomado.current = true
            setMano(true)
            setElegida(Math.min(fechas.length - 1, Math.max(0, Math.floor(((evento.clientX - left) / width) * fechas.length))))
          }}
          onPointerLeave={() => setMano(false)}
          onChange={(evento) => { tomado.current = true; setElegida(Number(evento.target.value)) }} />
        {mano && gestosPermitidos() && (
          <svg className="cese-pluma" viewBox="-20 -66 40 68" width={40} height={68} aria-hidden="true" focusable="false"
            style={{ insetInlineStart: `${((elegida + 0.5) / fechas.length) * 100}%`, insetBlockEnd: `calc(2.9rem + ${(altos[elegida]! * 0.76).toFixed(1)}%)` }}><PlumaDibujo /></svg>
        )}
      </div>
      <p className="cese-clave" aria-hidden="true">Recorré las fechas.{fechas.some((f) => !f.cumple_requisitos) && ' Las rayadas todavía no cumplen los requisitos.'}</p>
    </div>
  )
}
