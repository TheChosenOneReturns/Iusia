import { useMemo, type RefObject } from 'react'
import { parsePlotNumber } from './charts/chartUtils'
import type { LedgerRow } from './MonthlyLedger'

const MES = /^\d{4}-(0[1-9]|1[0-2])$/
const numeroDeMes = (periodo: string) => Number(periodo.slice(0, 4)) * 12 + Number(periodo.slice(5, 7)) - 1

/**
 * Los meses cargados, en una tira: el alto es el importe y los huecos son los que faltan (§21.1bw). Es un dibujo para ubicarse:
 * lo mismo está en las filas. Al tocar un mes se va a su importe.
 */
export function TiraDeMeses({ filas, lista, onAbrir }: { filas: readonly LedgerRow[]; lista: RefObject<HTMLOListElement | null>; onAbrir: () => void }) {
  const meses = useMemo(() => {
    const cargadas = new Map(filas.filter(({ periodo }) => MES.test(periodo)).map((fila) => [numeroDeMes(fila.periodo), fila]))
    const numeros = [...cargadas.keys()]
    const [desde, hasta] = [Math.min(...numeros), Math.max(...numeros)]
    if (cargadas.size < 3 || hasta - desde > 239) return []
    const importes = [...cargadas.values()].map(({ monto }) => parsePlotNumber(monto?.replace(',', '.')) ?? 0)
    const mayor = Math.max(...importes, 0)
    return Array.from({ length: hasta - desde + 1 }, (_, i) => {
      const fila = cargadas.get(desde + i)
      const alto = fila && mayor > 0 ? (parsePlotNumber(fila.monto?.replace(',', '.')) ?? 0) / mayor : 0
      return { numero: desde + i, id: fila?.id, alto, enero: (desde + i) % 12 === 0 }
    })
  }, [filas])
  if (meses.length === 0) return null

  const ir = (id: number) => {
    onAbrir()
    // Las filas de más se despliegan primero.
    requestAnimationFrame(() => {
      const campo = lista.current?.querySelector<HTMLInputElement>(`[data-fila="${id}"] input[inputmode="decimal"]`)
      campo?.scrollIntoView?.({ block: 'nearest' })
      campo?.focus({ preventScroll: true })
    })
  }
  return (
    <div className="tira-meses" aria-hidden="true">
      {meses.map(({ numero, id, alto, enero }) => (
        <i key={numero} data-falta={id === undefined || undefined} data-anio={enero ? Math.floor(numero / 12) : undefined}
          onClick={id === undefined ? undefined : () => ir(id)}>
          <b style={{ blockSize: `${Math.max(8, alto * 100).toFixed(0)}%` }} />
        </i>
      ))}
    </div>
  )
}
