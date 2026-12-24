import { useState, type ReactNode } from 'react'
import { formatPesos } from '../../lib/format'
import { useEntrada } from '../../lib/useEntrada'
import { MoneyDisplay } from '../../components/ui/TraceabilityPrimitives'

/** Milisegundos entre un escalón y el siguiente: el paso de la pluma. */
const RITMO = 230

export interface Escalon { clave: string; importe: string; contenido: ReactNode }

/**
 * La escalera que va del haber que otorgó ANSES al que calcula Iusia, causa por causa. Las cuentas de acá solo ubican los
 * escalones en la pantalla: los importes escritos son los de la API. La escala no empieza en cero, y se dice.
 */
export function Cascada({ desde, hasta, escalones }: { desde?: string; hasta?: string; escalones: readonly Escalon[] }) {
  const [mirado, setMirado] = useState<string>()
  const inicio = Number(desde)
  const fin = Number(hasta)
  const conEscalera = desde !== undefined && hasta !== undefined && escalones.length > 0
  const niveles = escalones.reduce<number[]>((lista, { importe }) => [...lista, lista.at(-1)! + Number(importe)], [inicio])
  const techo = Math.max(...niveles, fin)
  const piso = Math.min(...niveles, fin)
  const paso = 10 ** Math.max(0, Math.floor(Math.log10(Math.max(1, techo - piso))))
  const base = Math.max(0, Math.floor((piso - (techo - piso) * 0.35) / paso) * paso)
  const alto = (valor: number) => (techo > base ? ((valor - base) / (techo - base)) * 100 : 0)
  // El redondeo, de centavos, no hace un escalón.
  const seVe = (importe: string) => techo > base && Math.abs(Number(importe)) / (techo - base) > 0.005

  // La primera vez, la pluma sube la escalera mientras los escalones crecen.
  const escalera = useEntrada<HTMLDivElement>(desde, (campo, mostrar) => {
    let soltar: (() => void) | undefined
    let vigente = true
    import('../../lib/pluma').then((p) => {
      if (!vigente) return
      if (!p.vienePluma()) return mostrar()
      soltar = () => p.soltar(campo)
      const visibles = [niveles[0]!, ...escalones.flatMap(({ importe }, i) => (seVe(importe) ? [niveles[i + 1]!] : [])), fin]
      return p.acompanar(campo, () => {
        const { left, bottom, width, height } = campo.getBoundingClientRect()
        return visibles.map((nivel, i) => ({ x: left + (width / visibles.length) * (i + 0.5), y: bottom - (alto(nivel) / 100) * height }))
      }, RITMO * visibles.length, 'linear', mostrar)
    }).catch(mostrar)
    return () => { vigente = false; soltar?.() }
  })

  return (
    <div className="cascada-cuadro" data-escalera={conEscalera || undefined}>
      <div className="cascada-lista">
        {desde !== undefined && <p className="cascada-punta"><span>Otorgó ANSES</span><MoneyDisplay amount={desde} /></p>}
        <ol className="conciliacion-causas">
          {escalones.map(({ clave, importe, contenido }) => (
            <li key={clave} className="conciliacion-causa" data-negativo={importe.startsWith('-') || undefined} data-mirado={clave === mirado || undefined}
              onPointerEnter={() => seVe(importe) && setMirado(clave)} onPointerLeave={() => setMirado(undefined)}>
              {contenido}
            </li>
          ))}
        </ol>
        {hasta !== undefined && <p className="cascada-punta is-iusia"><span>Calcula Iusia</span><MoneyDisplay amount={hasta} /></p>}
      </div>
      {conEscalera && (
        <div className="cascada no-print" aria-hidden="true" data-mirando={mirado ? '' : undefined}>
          <div ref={escalera} className="cascada-campo">
            <i className="cascada-poste" style={{ blockSize: `${alto(inicio)}%` }} />
            {escalones.map(({ clave, importe }, i) => {
              const [a, b] = [niveles[i]!, niveles[i + 1]!]
              if (!seVe(importe)) return null
              return (
                <i key={clave} className="cascada-escalon" data-baja={importe.startsWith('-') || undefined} data-mirado={clave === mirado || undefined}
                  onPointerEnter={() => setMirado(clave)} onPointerLeave={() => setMirado(undefined)}>
                  <b style={{ insetBlockEnd: `${alto(Math.min(a, b))}%`, blockSize: `${Math.abs(alto(b) - alto(a))}%`, animationDelay: `${(i + 1) * RITMO}ms` }} />
                </i>
              )
            })}
            <i className="cascada-poste is-iusia" style={{ blockSize: `${alto(fin)}%`, animationDelay: `${(escalones.length + 1) * RITMO}ms` }} />
          </div>
          {base > 0 && <small>La escala empieza en {formatPesos(String(base)).replace(/,00$/, '')}, para que se vean los pasos.</small>}
        </div>
      )}
    </div>
  )
}
