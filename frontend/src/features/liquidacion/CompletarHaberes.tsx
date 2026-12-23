import { useMutation } from '@tanstack/react-query'
import { TrendingUp } from 'lucide-react'
import { useState } from 'react'
import { apiClient } from '../../api/client'
import { useCaseField } from '../../lib/caso/caseStore'
import { contractMoney } from '../../lib/contractFields'
import { formatPeriodo, formatPesos } from '../../lib/format'
import { importeDePlanilla } from '../../lib/readCsvRows'
import { CaseInput, secondaryButton } from '../caso/CaseFields'
import {
  mesesSinHaber, recibosCargados, type FuenteDeCobros, type HaberesCobradosResultado, type HaberesCobradosSolicitud,
} from './completarCobrado'
import type { PaymentRow } from './liquidationDraft'

type HaberCalculado = {
  criterion?: 'oficial' | 'judicial_isbic'
  result?: { haber_inicial?: string }
  comparison?: { criterion?: 'oficial' | 'judicial_isbic'; result?: { haber_inicial?: string } }
} | undefined

/** Los textos de la API traen «$ 770,66»: el signo no se separa del importe al cortar el renglón. */
const conImportes = (texto = '') => texto.replaceAll('$ ', '$\u00a0')

const enPeriodo = (desde: string, hasta: string) =>
  desde === hasta ? `En ${formatPeriodo(desde)}` : `De ${formatPeriodo(desde)} a ${formatPeriodo(hasta)}`

/**
 * Completar los haberes percibidos sin cargar mes por mes (T-242). La API arma cada mes con la movilidad legal y el
 * haber mínimo, desde lo que la persona ya cargó (para atrás y para adelante) o desde el haber que otorgó ANSES al
 * alta. Los importes entran tal como llegan, y lo que no se puede saber queda sin cargar y dicho.
 */
export function CompletarHaberes({ periodoAlta, fechaLiquidacion, cobrado, conSuplemento, disabled, aviso, onCompletar }: {
  periodoAlta: string
  fechaLiquidacion: string
  cobrado: readonly PaymentRow[]
  /** Si el caso registra el suplemento del 82 %, se pide y entra en su columna. */
  conSuplemento?: boolean
  disabled?: boolean
  /** En un régimen especial, por qué lo cobrado no sale de la movilidad general (T-126). */
  aviso?: string
  /** Suma los meses al borrador y devuelve los que agregó. */
  onCompletar: (resultado: HaberesCobradosResultado, fuente: FuenteDeCobros) => readonly { periodo: string }[]
}) {
  const [calculado] = useCaseField<HaberCalculado>('haber.calculo', undefined)
  // Si el haber principal se calculó con ISBIC y existe la comparación oficial, lo que pagó ANSES es el oficial.
  const sugerido = (
    calculado?.criterion === 'judicial_isbic' && calculado.comparison?.criterion === 'oficial'
      ? calculado.comparison.result?.haber_inicial
      : calculado?.result?.haber_inicial
  ) ?? ''
  const recibos = recibosCargados(cobrado)
  const [haber, setHaber] = useState(sugerido)
  const [elegida, setElegida] = useState<FuenteDeCobros>('cargados')
  const [minimo, setMinimo] = useState(true)
  const [error, setError] = useState('')
  const [errorHaber, setErrorHaber] = useState('')
  const [estado, setEstado] = useState('')
  const [resultado, setResultado] = useState<HaberesCobradosResultado>()
  const fuente = recibos.length > 0 ? elegida : 'alta'
  const hasta = fechaLiquidacion.slice(0, 7)
  const listo = /^\d{4}-\d{2}$/.test(periodoAlta) && /^\d{4}-\d{2}$/.test(hasta)

  const armar = useMutation({
    mutationFn: ({ body }: { body: HaberesCobradosSolicitud; fuente: FuenteDeCobros }) => apiClient.POST('/v1/haberes-cobrados', { body }),
    onSuccess: ({ data, error: apiError }, pedido) => {
      if (!data) {
        setError(apiError?.mensaje ?? 'No pudimos calcular lo cobrado. Verificá la conexión y volvé a intentar.')
        return
      }
      const agregados = onCompletar(data, pedido.fuente)
      setResultado(data)
      setEstado(agregados.length === 0
        ? 'No había meses para agregar.'
        : `Se ${agregados.length === 1 ? 'agregó 1 haber' : `agregaron ${agregados.length} haberes`}, de ${formatPeriodo(agregados[0].periodo)} a ${formatPeriodo(agregados[agregados.length - 1].periodo)}. Son una estimación: suponen que solo cambió con la movilidad legal.`)
    },
    onError: () => setError('No pudimos calcular lo cobrado. Verificá la conexión y volvé a intentar.'),
  })

  function limpiar() {
    setError('')
    setErrorHaber('')
    setEstado('')
    setResultado(undefined)
  }

  function completar() {
    limpiar()
    let desde = recibos
    if (fuente === 'alta') {
      const monto = contractMoney.safeParse(importeDePlanilla(haber))
      if (!monto.success) {
        setErrorHaber('Ingresá el haber que otorgó ANSES, en pesos y con hasta dos decimales.')
        return
      }
      desde = [{ periodo: periodoAlta, haber: monto.data }]
    }
    armar.mutate({
      fuente,
      body: {
        recibos: desde, desde: periodoAlta, hasta, minimo_garantizado: minimo,
        ...(conSuplemento ? { treinta_anios_efectivos: true } : {}),
      } as HaberesCobradosSolicitud,
    })
  }

  const distintos = resultado?.controles.filter(({ coincide }) => !coincide) ?? []
  const sinHaber = mesesSinHaber(resultado?.meses ?? [])
  const cuantos = recibos.length === 1 ? '1 mes cargado' : `${recibos.length} meses cargados`

  return (
    <section aria-labelledby="completar-haberes-titulo" className="atajo-carga completar-haberes">
      <span className="atajo-carga-icono" aria-hidden="true"><TrendingUp size={18} strokeWidth={1.75} /></span>
      <div className="grid min-w-0 gap-0.5">
        <h3 id="completar-haberes-titulo" className="m-0 text-sm font-semibold text-slate-900">Completar con lo que pagó ANSES</h3>
        <p className="m-0 text-sm text-slate-700">
          {listo
            ? `${enPeriodo(periodoAlta, hasta)}, con la movilidad legal y el haber mínimo de cada mes.`
            : 'Completá el período de alta y la fecha de liquidación en el paso Sentencia.'}
        </p>
        {aviso && (
          <p className="m-0 text-sm font-medium text-slate-900">
            {aviso}: cargá lo que dicen los recibos. Completá así solo si le pagaron la movilidad general.
          </p>
        )}
      </div>
      {listo && (
        <div className="completar-haberes-campos">
          {recibos.length > 0 ? (
            <fieldset className="m-0 grid min-w-0 gap-2 border-0 p-0">
              <legend className="sr-only">Desde dónde completar</legend>
              <label className="comparativo-opcion">
                <input type="radio" name="completar-haberes" className="size-4 accent-accent" checked={fuente === 'cargados'}
                  onChange={() => { setElegida('cargados'); limpiar() }} />
                <span className="grid gap-0.5">
                  <span className="text-sm font-medium text-slate-900">Desde lo que ya cargaste</span>
                  <span className="text-xs text-slate-600">
                    {cuantos}. Completa para atrás y para adelante{recibos.length > 1 ? ' y controla que coincidan entre sí' : ''}.
                  </span>
                </span>
              </label>
              <label className="comparativo-opcion">
                <input type="radio" name="completar-haberes" className="size-4 accent-accent" checked={fuente === 'alta'}
                  onChange={() => { setElegida('alta'); limpiar() }} />
                <span className="grid gap-0.5">
                  <span className="text-sm font-medium text-slate-900">Desde el haber del alta</span>
                  <span className="text-xs text-slate-600">Lo que cargaste no se cambia.</span>
                </span>
              </label>
            </fieldset>
          ) : (
            <p className="m-0 text-sm text-slate-700">
              ¿Tenés un recibo? Cargalo primero: desde ahí se completa para atrás y para adelante.
            </p>
          )}
          {fuente === 'alta' && (
            <CaseInput id="liquidacion-haber-anses" label="Haber que otorgó ANSES al alta" inputMode="decimal"
              hint={sugerido && haber === sugerido
                ? `Es el haber inicial que calculó Iusia en este caso (${formatPesos(sugerido)}). Cambialo si ANSES otorgó otro.`
                : 'El haber administrativo, sin el reajuste de la sentencia.'}
              error={errorHaber || undefined} value={haber} onChange={(value) => { setHaber(value); limpiar() }} />
          )}
          <label className="flex min-h-9 items-start gap-3 text-sm">
            <input type="checkbox" checked={minimo} className="mt-0.5 size-5 shrink-0 accent-accent" aria-describedby="completar-minimo-ayuda"
              onChange={(event) => { setMinimo(event.target.checked); limpiar() }} />
            <span className="grid gap-0.5">
              <span className="font-medium text-slate-900">Le garantizan el haber mínimo</span>
              <span id="completar-minimo-ayuda" className="text-xs text-slate-600">Desmarcalo si cobra menos, como con la PUAM.</span>
            </span>
          </label>
          {error && <p role="alert" className="callout-banner is-danger m-0 text-sm">{error}</p>}
          <button type="button" className={secondaryButton + ' justify-self-start'} aria-disabled={disabled || armar.isPending}
            onClick={() => { if (!disabled && !armar.isPending) completar() }}>
            {armar.isPending ? 'Calculando…' : 'Completar los haberes'}
          </button>
        </div>
      )}
      <div role="status" className="completar-haberes-estado text-sm text-slate-700">
        {estado && <p className="m-0">{estado}</p>}
        {distintos.length > 0 && (
          <div className="callout-banner is-warning m-0 grid gap-1">
            <strong>Hay recibos que no coinciden con la movilidad legal</strong>
            {distintos.map(({ desde, hasta: fin, detalle }) => <span key={desde + fin}>{conImportes(detalle)}</span>)}
            <span>Pudo haber un reajuste. Con otro recibo del medio se encuentra desde cuándo.</span>
          </div>
        )}
        {sinHaber.length > 0 && (
          <div className="callout-banner is-warning m-0 grid gap-1">
            <strong>Meses sin cargar: no se sabe cuánto cobró</strong>
            {sinHaber.map(({ desde, hasta: fin, motivo, detalle, menor_posible, mayor_posible }) => (
              <span key={desde}>
                {enPeriodo(desde, fin)}{motivo === 'recibos_no_coinciden' ? ', entre esos recibos.' : `: ${conImportes(detalle)}`}
                {motivo !== 'recibos_no_coinciden' && menor_posible && mayor_posible && ` Está entre ${formatPesos(menor_posible)} y ${formatPesos(mayor_posible)}.`}
              </span>
            ))}
          </div>
        )}
      </div>
    </section>
  )
}
