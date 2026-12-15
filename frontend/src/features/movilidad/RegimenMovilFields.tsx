import { BriefcaseBusiness, Plus } from 'lucide-react'
import { MonthlyLedger, type LedgerText } from '../../components/ui/MonthlyLedger'
import { formatPeriodo, formatPesos } from '../../lib/format'
import { CaseInput, CaseSelect, FoldedField, PlanillaInput, secondaryButton } from '../caso/CaseFields'
import { hasDeduction, regimeLabels, usesLimit, type SpecialRegime } from '../caso/specialRegime'
import {
  importarSerie, mesesPosteriores, reglaDelRegimen, sumarFilas,
  type Errores, type FilaDelCargo, type RegimenMovilDraft, type RemuneracionCargo,
} from './regimenMovil'

const regimenes = Object.fromEntries(Object.entries(regimeLabels).filter(([regimen]) => regimen !== 'general')) as Record<SpecialRegime, string>

const textoDeLaSerie: LedgerText = {
  group: 'Remuneración del cargo',
  period: 'Desde el mes',
  amount: 'Remuneración del cargo',
  remove: 'Quitar remuneración del cargo',
  count: (n) => `${n} ${n === 1 ? 'mes' : 'meses'}`,
  rest: (n) => `Mostrar los ${n} meses restantes`,
  first: 'Mostrar solo los primeros 12',
  clear: 'Quitar todos',
  confirm: (n) => `¿Quitar los ${n}?`,
}

/**
 * La remuneración del cargo en actividad, mes a mes (T-126): se escribe, se pega desde una planilla o se empieza con
 * la del cese, que el caso ya tiene. Es la misma serie en Movilidad, Liquidación y el comparativo.
 */
export function SerieDelCargo({ id, filas, errors, errorPath, disabled, base, hasta, delCese, onChange, onBusy }: {
  id: string
  filas: FilaDelCargo[]
  errors: Errores
  /** La ruta de la serie en los errores: cambia entre el comparativo y las otras pantallas. */
  errorPath: string
  disabled: boolean
  /** El mes base del cálculo, si ya se sabe. */
  base?: string
  /** El último mes del cálculo, si ya se sabe: los posteriores no se usan. */
  hasta?: string
  delCese?: RemuneracionCargo
  onChange: (filas: FilaDelCargo[]) => void
  onBusy?: (busy: boolean) => void
}) {
  const error = errors[errorPath]
  const sinUsar = mesesPosteriores(filas, hasta)
  const agregar = (nuevas: Omit<FilaDelCargo, 'id'>[]) => {
    onChange(sumarFilas(filas, nuevas))
    return nuevas.length
  }
  return (
    <fieldset disabled={disabled} className="serie-cargo grid min-w-0 gap-3" aria-describedby={`${id}-ayuda${error ? ` ${id}-error` : ''}`}>
      <legend className="mb-1 text-sm font-semibold text-slate-900">Remuneración del cargo en actividad</legend>
      <p id={`${id}-ayuda`} className="m-0 text-sm text-slate-700">
        Un importe por cada mes en que cambió: rige hasta el siguiente. Si eran varios cargos, va la suma.
        {base ? ` El primero tiene que ser de ${formatPeriodo(base)} o de un mes anterior.` : ''} No hay una tabla oficial por
        cargo: sale de la grilla salarial, de los recibos de alguien en actividad o de un informe del empleador.
      </p>
      {error && <p id={`${id}-error`} className="m-0 text-sm font-medium text-rose-900">{error}</p>}
      {filas.length === 0 && delCese && (
        <div className="atajo-carga">
          <span className="atajo-carga-icono" aria-hidden="true"><BriefcaseBusiness size={18} strokeWidth={1.75} /></span>
          <p className="m-0 text-sm text-slate-700">
            El caso ya tiene la del cese: <strong className="tabular-amount">{formatPesos(delCese.monto)}</strong> en{' '}
            <span className="tabular-amount">{formatPeriodo(delCese.periodo)}</span>.
          </p>
          <button type="button" className={secondaryButton} onClick={() => agregar([delCese])}>Empezar con esa</button>
        </div>
      )}
      <MonthlyLedger rows={filas} errors={errors} errorPath={errorPath} idPrefix={id} text={textoDeLaSerie}
        hint="Importes en pesos, sin separador de miles."
        onEdit={(fila, change) => onChange(filas.map((actual) => actual.id === fila ? { ...actual, ...change } as FilaDelCargo : actual))}
        onRemove={(fila) => onChange(filas.filter((actual) => actual.id !== fila))}
        onRemoveAll={() => onChange([])} />
      {sinUsar > 0 && (
        <p className="m-0 text-sm text-slate-700">
          {sinUsar === 1 ? 'Un mes es posterior' : `${sinUsar} meses son posteriores`} a {formatPeriodo(hasta!)}, el último de este cálculo: no{' '}
          {sinUsar === 1 ? 'se usa' : 'se usan'} acá.
        </p>
      )}
      <button type="button" className={secondaryButton + ' inline-flex items-center gap-2 justify-self-start'}
        onClick={() => agregar([{ periodo: '', monto: '' }])}
      >
        <Plus aria-hidden="true" size={16} /> Agregar un mes
      </button>
      <PlanillaInput id={`${id}-csv`} title="La remuneración del cargo, desde una planilla" label="Elegir un archivo CSV del cargo" columns="Columnas: período y monto."
        example={'05/2026\t3.300.000,00'} onBusy={onBusy ?? (() => undefined)} onImport={(text) => agregar(importarSerie(text))} />
    </fieldset>
  )
}

/**
 * Movilidad propia de un régimen especial (contrato T-124), en Movilidad y en Liquidación. Va plegada: con «Movilidad
 * general» no viaja nada. Si el haber viene de un régimen especial, llega abierta y con lo que dio el haber inicial.
 */
export function RegimenMovilFields({ id, value, filas, errors, disabled, mesBase, base, hasta, delCese, tramos, onQuitarTramos, onChange, onSerie, onBusy }: {
  id: string
  value: RegimenMovilDraft
  filas: FilaDelCargo[]
  errors: Errores
  disabled: boolean
  /** Cómo se llama el mes base en la pantalla: «el mes base» o «el alta». */
  mesBase: string
  base?: string
  hasta?: string
  delCese?: RemuneracionCargo
  /** Cuántos tramos de sentencia tiene el caso: no van con la movilidad del régimen. */
  tramos: number
  onQuitarTramos: () => void
  onChange: (value: RegimenMovilDraft) => void
  onSerie: (filas: FilaDelCargo[]) => void
  onBusy?: (busy: boolean) => void
}) {
  const { regimen } = value
  const edit = (change: Partial<RegimenMovilDraft>) => onChange({ ...value, ...change })
  const conError = Object.keys(errors).some((campo) => campo.startsWith('regimen_especial'))
  return (
    <FoldedField title="Movilidad de un régimen especial" open={Boolean(regimen) || conError}
      value={regimen ? `${regimeLabels[regimen]}: el haber sigue la remuneración del cargo` : 'No: el haber sigue la movilidad general'}
    >
      <fieldset disabled={disabled} className="grid min-w-0 gap-4 sm:grid-cols-2">
        <CaseSelect<SpecialRegime | ''> id={`${id}-regimen`} label="Régimen del haber" options={regimenes} emptyLabel="Movilidad general"
          hint={regimen ? reglaDelRegimen[regimen] : 'Docentes, investigadores, magistrados y Servicio Exterior tienen una movilidad propia.'}
          error={errors['regimen_especial.regimen']} value={regimen} onChange={(siguiente) => edit({ regimen: siguiente })} />
        {regimen && (
          <CaseInput id={`${id}-haber-general`} label={`Haber general en ${mesBase}`} inputMode="decimal" required
            hint="El del régimen general (PBU, PC y PAP), con sus topes y sin el suplemento." value={value.haber_general_inicial}
            error={errors['regimen_especial.haber_general_inicial']}
            onChange={(haber_general_inicial) => edit({ haber_general_inicial })} />
        )}
        {regimen && usesLimit(regimen) && (
          <CaseInput id={`${id}-haber-regimen`} label={`Haber del régimen en ${mesBase}`} inputMode="decimal" required
            hint="El 82 % del promedio, con el límite del cargo. Es el que se mueve." value={value.haber_regimen_inicial}
            error={errors['regimen_especial.haber_regimen_inicial']}
            onChange={(haber_regimen_inicial) => edit({ haber_regimen_inicial })} />
        )}
      </fieldset>
      {regimen && tramos > 0 && (
        <div className="callout-banner is-warning m-0 flex flex-wrap items-center justify-between gap-3">
          <p className="m-0">
            El caso tiene {tramos === 1 ? 'un tramo' : `${tramos} tramos`} de sentencia. No {tramos === 1 ? 'va' : 'van'} con la movilidad del
            régimen: el haber sigue el cargo, no la movilidad que reemplaza la sentencia.
          </p>
          <button type="button" className={secondaryButton} disabled={disabled} onClick={onQuitarTramos}>
            {tramos === 1 ? 'Quitar el tramo' : 'Quitar los tramos'}
          </button>
        </div>
      )}
      {regimen && hasDeduction(regimen) && (
        <label className="flex min-h-11 items-start gap-3 text-sm">
          <input type="checkbox" checked={value.sin_deduccion} disabled={disabled} aria-describedby={`${id}-deduccion-ayuda`}
            className="mt-0.5 size-5 shrink-0 accent-accent" onChange={(event) => edit({ sin_deduccion: event.target.checked })} />
          <span className="grid gap-0.5">
            <span className="font-medium text-slate-900">Una sentencia excluye la deducción del art. 9 ap. 2 de la Ley 24.463</span>
            <span id={`${id}-deduccion-ayuda`} className="text-xs text-slate-600">
              Sin marcar, en cada mes se descuenta el 15 % de lo que supera el haber máximo (antes de marzo de 2009, la escala de la Ley 25.239).
            </span>
          </span>
        </label>
      )}
      {regimen && (
        <SerieDelCargo id={`${id}-cargo`} filas={filas} errors={errors} errorPath="regimen_especial.remuneraciones_cargo"
          disabled={disabled} base={base} hasta={hasta} delCese={delCese} onChange={onSerie} onBusy={onBusy} />
      )}
    </FoldedField>
  )
}
