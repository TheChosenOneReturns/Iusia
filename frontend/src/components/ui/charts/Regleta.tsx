import { formatPeriodo } from '../../../lib/format'
import { lineaSuave } from './escala'
import type { Ventana } from './useVentana'

const MINIMO = 5

/** Toda la serie en chico, con dos topes para acercarse a una parte. Son dos controles comunes: andan con el dedo y con las flechas. */
export function Regleta({ periodos, valores, ventana, entera, onIr }: {
  periodos: readonly string[]
  valores: readonly (number | null)[]
  ventana: Ventana
  entera: Ventana
  onIr: (ventana: Ventana, viajar: boolean) => void
}) {
  const ultimo = entera.b
  const numeros = valores.filter((v): v is number => v !== null)
  const [min, max] = [Math.min(...numeros), Math.max(...numeros)]
  const puntos = valores.map((v, i) => (v === null ? null : { x: (i / ultimo) * 1000, y: 34 - ((v - min) / (max - min || 1)) * 30 }))
  const completa = ventana.a <= 0 && ventana.b >= ultimo
  const atajos = [12, 24, 36].filter((n) => n < periodos.length - 2)
  const nombre = (i: number) => formatPeriodo(periodos[i]!)
  return (
    <div className="regleta no-print">
      <div className="regleta-tira" style={{ '--a': ventana.a / ultimo, '--b': ventana.b / ultimo } as React.CSSProperties}>
        <svg viewBox="0 0 1000 38" preserveAspectRatio="none" aria-hidden="true" focusable="false"><path d={lineaSuave(puntos)} /></svg>
        <i aria-hidden="true" className="regleta-ventana" />
        <input type="range" min={0} max={ultimo} step={1} value={ventana.a} aria-label="Desde qué mes mirar" aria-valuetext={nombre(ventana.a)}
          onChange={({ target }) => onIr({ a: Math.min(Number(target.value), ventana.b - MINIMO), b: ventana.b }, false)} />
        <input type="range" min={0} max={ultimo} step={1} value={ventana.b} aria-label="Hasta qué mes mirar" aria-valuetext={nombre(ventana.b)}
          onChange={({ target }) => onIr({ a: ventana.a, b: Math.max(Number(target.value), ventana.a + MINIMO) }, false)} />
      </div>
      <div className="regleta-atajos" role="group" aria-label="Acercar el gráfico">
        <button type="button" aria-pressed={completa} onClick={() => onIr(entera, true)}>Todo</button>
        {atajos.map((n) => (
          <button key={n} type="button" aria-pressed={ventana.b === ultimo && ventana.a === ultimo - n + 1} onClick={() => onIr({ a: ultimo - n + 1, b: ultimo }, true)}>
            Últimos {n}
          </button>
        ))}
      </div>
    </div>
  )
}
