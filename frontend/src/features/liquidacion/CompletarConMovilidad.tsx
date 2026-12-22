import { useMutation } from '@tanstack/react-query'
import { TrendingUp } from 'lucide-react'
import { useState } from 'react'
import { apiClient } from '../../api/client'
import { useCaseField } from '../../lib/caso/caseStore'
import { contractMoney } from '../../lib/contractFields'
import { formatPeriodo, formatPesos } from '../../lib/format'
import { CaseInput, secondaryButton } from '../caso/CaseFields'
import { importeDePlanilla } from '../../lib/readCsvRows'
import type { PaymentInput } from './liquidationDraft'

type HaberCalculado = {
  criterion?: 'oficial' | 'judicial_isbic'
  result?: { haber_inicial?: string }
  comparison?: { criterion?: 'oficial' | 'judicial_isbic'; result?: { haber_inicial?: string } }
} | undefined

/**
 * Completar los haberes percibidos con la movilidad legal (T-66): con el haber que otorgó ANSES al alta, la API
 * calcula cada mes hasta la liquidación y los importes entran tal como llegan. Reemplaza armar una planilla de
 * cientos de meses, que es el caso habitual: lo cobrado es el haber administrativo con la movilidad de cada período.
 */
export function CompletarConMovilidad({ periodoAlta, fechaLiquidacion, existentes, disabled, aviso, onAgregar }: {
  periodoAlta: string
  fechaLiquidacion: string
  /** Los períodos que ya están cargados: no se repiten. */
  existentes: ReadonlySet<string>
  disabled?: boolean
  /** En un régimen especial, por qué lo cobrado no sale de la movilidad general (T-126). */
  aviso?: string
  onAgregar: (rows: PaymentInput[], versionDatos: string) => number
}) {
  const [calculado] = useCaseField<HaberCalculado>('haber.calculo', undefined)
  // Si el haber principal se calculó con ISBIC y existe la comparación oficial, lo que pagó ANSES es el oficial.
  const sugerido = (
    calculado?.criterion === 'judicial_isbic' && calculado.comparison?.criterion === 'oficial'
      ? calculado.comparison.result?.haber_inicial
      : calculado?.result?.haber_inicial
  ) ?? ''
  const [haber, setHaber] = useState(sugerido)
  const [error, setError] = useState('')
  const [estado, setEstado] = useState('')
  const hasta = fechaLiquidacion.slice(0, 7)
  const listo = /^\d{4}-\d{2}$/.test(periodoAlta) && /^\d{4}-\d{2}$/.test(hasta)

  const movilidad = useMutation({
    mutationFn: (body: { haber: string; periodo_base: string; periodo_hasta: string }) => apiClient.POST('/v1/movilidad', { body }),
    onSuccess: ({ data, error: apiError }) => {
      if (!data) {
        setError(apiError?.mensaje ?? 'No pudimos calcular la movilidad. Verificá la conexión y volvé a intentar.')
        return
      }
      const meses = [{ periodo: data.periodo_base, monto: data.haber_base }, ...data.meses.map(({ periodo, haber: monto }) => ({ periodo, monto }))]
      const nuevos = meses.filter(({ periodo }) => !existentes.has(periodo))
      const agregados = nuevos.length > 0 ? onAgregar(nuevos, data.version_datos) : 0
      setEstado(agregados === 0
        ? 'Los meses de ese período ya estaban cargados: no se agregó nada.'
        : `Se agregaron ${agregados} ${agregados === 1 ? 'haber' : 'haberes'}, de ${formatPeriodo(nuevos[0].periodo)} a ${formatPeriodo(nuevos[nuevos.length - 1].periodo)}, con la movilidad legal que informó la API. Revisalos si algún mes se cobró distinto.`)
    },
    onError: () => setError('No pudimos calcular la movilidad. Verificá la conexión y volvé a intentar.'),
  })

  function completar() {
    setError('')
    setEstado('')
    const monto = contractMoney.safeParse(importeDePlanilla(haber))
    if (!monto.success) {
      setError('Ingresá el haber que otorgó ANSES, en pesos y con hasta dos decimales.')
      return
    }
    movilidad.mutate({ haber: monto.data, periodo_base: periodoAlta, periodo_hasta: hasta })
  }

  return (
    <section aria-labelledby="completar-movilidad-titulo" className="atajo-carga completar-movilidad">
      <span className="atajo-carga-icono" aria-hidden="true"><TrendingUp size={18} strokeWidth={1.75} /></span>
      <div className="grid min-w-0 gap-0.5">
        <h3 id="completar-movilidad-titulo" className="m-0 text-sm font-semibold text-slate-900">Completar con lo que pagó ANSES</h3>
        <p className="m-0 text-sm text-slate-700">
          {listo
            ? `Con el haber del alta, la API calcula la movilidad legal de cada mes, de ${formatPeriodo(periodoAlta)} a ${formatPeriodo(hasta)}.`
            : 'Completá el período de alta y la fecha de liquidación en el paso Sentencia.'}
        </p>
        {aviso && (
          <p className="m-0 text-sm font-medium text-slate-900">
            {aviso}: cargá lo que dicen los recibos. Completá así solo si le pagaron la movilidad general.
          </p>
        )}
      </div>
      {listo && (
        <div className="completar-movilidad-campos">
          <CaseInput id="liquidacion-haber-anses" label="Haber que otorgó ANSES al alta" inputMode="decimal"
            hint={sugerido && haber === sugerido
              ? `Es el haber inicial que calculó Iusia en este caso (${formatPesos(sugerido)}). Cambialo si ANSES otorgó otro.`
              : 'El haber administrativo, sin el reajuste de la sentencia.'}
            error={error || undefined} value={haber} onChange={(value) => { setHaber(value); setError('') }} />
          <button type="button" className={secondaryButton + ' self-end'} aria-disabled={disabled || movilidad.isPending}
            onClick={() => { if (!disabled && !movilidad.isPending) completar() }}>
            {movilidad.isPending ? 'Calculando…' : 'Completar los haberes'}
          </button>
        </div>
      )}
      <p role="status" className="planilla-estado completar-movilidad-estado m-0 text-sm text-slate-700">{estado}</p>
    </section>
  )
}
