import { Coins } from 'lucide-react'
import { enLaMonedaDeSuMes, sinDecirSuMoneda, type FilaConMoneda } from '../../lib/monedas'
import { secondaryButton } from './CaseFields'

/**
 * Las remuneraciones anteriores a 1992 que no dicen su moneda, de un borrador anterior o de una planilla (T-239). La
 * API las toma en pesos: si están como en el recibo, un botón les pone la moneda de su mes; si ya se convirtieron, el
 * otro lo deja dicho.
 */
export function MonedaDeLasAnteriores<T extends FilaConMoneda>({ filas, onChange, disabled }: {
  filas: readonly T[]
  onChange: (filas: T[]) => void
  disabled?: boolean
}) {
  const cuantas = filas.filter(sinDecirSuMoneda).length
  if (cuantas === 0) return null
  const [hay, estan] = cuantas === 1
    ? ['Hay 1 remuneración anterior a 1992 y va en pesos', '¿Está']
    : [`Hay ${cuantas} remuneraciones anteriores a 1992 y van en pesos`, '¿Están']
  return (
    <div className="atajo-carga moneda-anterior">
      <span className="atajo-carga-icono" aria-hidden="true"><Coins size={18} strokeWidth={1.75} /></span>
      <p className="m-0 min-w-0 text-sm text-slate-700">
        <strong className="font-semibold text-slate-900">{hay}.</strong> A 10.000 son $ 1. {estan} como en el recibo, en la moneda de su época?
      </p>
      <div className="moneda-anterior-acciones">
        <button type="button" className={secondaryButton} disabled={disabled} onClick={() => onChange(enLaMonedaDeSuMes(filas))}>
          Usar la moneda de cada mes
        </button>
        <button type="button" className="payment-ledger-ghost" disabled={disabled}
          onClick={() => onChange(filas.map((fila) => sinDecirSuMoneda(fila) ? { ...fila, moneda: 'pesos' } : fila))}>
          No, ya {cuantas === 1 ? 'está' : 'están'} en pesos
        </button>
      </div>
    </div>
  )
}
