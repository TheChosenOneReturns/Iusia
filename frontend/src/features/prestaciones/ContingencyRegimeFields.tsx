import { CaseInput, CaseSelect } from '../caso/CaseFields'
import { CargoRows, TitleFields } from '../caso/SpecialRegimeFields'
import { regimeLabels, usesCargo, type SpecialRegime } from '../caso/specialRegime'
import {
  allowsTitle, contingencyCargoRules, needsSupplement, type Contingency, type ContingencyChange, type ContingencyDraft,
} from './contingencyRegime'

const fieldGrid = 'grid min-w-0 gap-4 sm:grid-cols-2'
const yesNoOptions = { si: 'Sí', no: 'No' }

/** La elección del régimen: del cargo que ejercía o, en la pensión, el del causante. */
export function ContingencyRegimeSelect({ contingency, value, onChange }: {
  contingency: Contingency
  value: ContingencyDraft['regimen']
  onChange: ContingencyChange
}) {
  return (
    <CaseSelect id="regimen" label={contingency === 'retiro' ? 'Régimen del cargo' : 'Régimen del causante'} required
      options={regimeLabels} value={value} onChange={(regimen) => onChange('regimen', regimen)}
      hint={contingency === 'retiro'
        ? 'El del cargo que ejercía al incapacitarse. Sus datos van en el paso siguiente.'
        : contingency === 'jubilado' ? 'El de la jubilación que cobraba.' : 'El del cargo que ejercía al fallecer.'} />
  )
}

/** Los datos del régimen: la base si estaba en funciones o, con un causante jubilado, el suplemento que cobraba. */
export function ContingencyRegimeFields({ contingency, draft, errors, onChange }: {
  contingency: Contingency
  draft: ContingencyDraft
  errors: Record<string, string>
  onChange: ContingencyChange
}) {
  const { regimen } = draft
  if (regimen === 'general') return null
  return (
    <fieldset className="min-w-0">
      <legend className="mb-3 text-sm font-bold text-slate-700">Datos del régimen · {regimeLabels[regimen]}</legend>
      <div className="grid min-w-0 gap-4">
        {contingency === 'jubilado'
          ? <SupplementField regimen={regimen} draft={draft} errors={errors} onChange={onChange} />
          : <InServiceFields regimen={regimen} contingency={contingency} draft={draft} errors={errors} onChange={onChange} />}
        {allowsTitle(regimen, contingency) && !(contingency !== 'jubilado' && draft.en_funciones === 'no') && (
          <>
            <label className="flex min-h-12 items-center gap-3 text-sm font-medium">
              <input type="checkbox" name="titulo" checked={draft.titulo} className="size-5 shrink-0 accent-accent"
                onChange={(event) => onChange('titulo', event.target.checked, ['titulo_ejecucion'])} />
              Hay una sentencia firme que fija el haber (título de ejecución)
            </label>
            {draft.titulo && <TitleFields regimen={regimen} draft={draft.titulo_ejecucion} errors={errors} onChange={onChange}
              sinMaximo={contingency === 'jubilado'} />}
          </>
        )}
      </div>
    </fieldset>
  )
}

type PartProps = {
  regimen: SpecialRegime
  draft: ContingencyDraft
  errors: Record<string, string>
  onChange: ContingencyChange
}

function SupplementField({ regimen, draft, errors, onChange }: PartProps) {
  const needed = needsSupplement(regimen)
  return (
    <div className={fieldGrid}>
      <CaseInput id="suplemento_regimen" label={'Suplemento del régimen' + (needed ? '' : ' (opcional)')} inputMode="decimal" required={needed}
        hint={needed
          ? 'El que cobraba al fallecer, antes de la deducción del art. 9. En el recibo va aparte del haber.'
          : 'Solo si en el recibo va aparte. Vacío, el haber ya trae todo junto.'}
        value={draft.suplemento} error={errors.suplemento} onChange={(value) => onChange('suplemento', value)} />
    </div>
  )
}

function InServiceFields({ regimen, contingency, draft, errors, onChange }: PartProps & { contingency: Contingency }) {
  const retirement = contingency === 'retiro'
  const moment = retirement ? 'al cese' : 'al fallecimiento'
  return (
    <>
      <div className={fieldGrid}>
        <CaseSelect id="en_funciones" label={retirement ? '¿Se incapacitó en funciones?' : '¿Falleció en funciones?'} required
          options={yesNoOptions} emptyLabel="Seleccioná una opción"
          hint="Mientras ejercía el cargo del régimen. Iusia no lo verifica."
          value={draft.en_funciones} error={errors.en_funciones}
          onChange={(value) => onChange('en_funciones', value)} />
        {draft.en_funciones !== 'no' && (
          <CaseSelect id="base_regimen" label="Base del haber del régimen" required value={draft.base}
            options={{
              manual: usesCargo(regimen) ? `Remuneración del cargo ${moment}` : 'Promedio de las remuneraciones',
              cargos: 'Cargos con sus períodos',
            }}
            onChange={(value) => onChange('base', value, ['remuneracion_cargo', 'promedio_remuneraciones', 'cargos', 'fecha_cese'])} />
        )}
        {draft.en_funciones !== 'no' && draft.base === 'manual' && (usesCargo(regimen) ? (
          <CaseInput id="remuneracion_cargo" label={`Remuneración del cargo ${moment}`} inputMode="decimal" required
            hint="Un cargo, o la suma de cargos y horas. Sujeta a aportes, sin aguinaldo ni separador de miles."
            value={draft.remuneracion_cargo} error={errors.remuneracion_cargo}
            onChange={(value) => onChange('remuneracion_cargo', value)} />
        ) : (
          <CaseInput id="promedio_remuneraciones" label="Promedio de las últimas 120 remuneraciones" inputMode="decimal" required
            hint={`O de las que haya, si son menos. Ya actualizado ${moment}, sin separador de miles.`}
            value={draft.promedio_remuneraciones} error={errors.promedio_remuneraciones}
            onChange={(value) => onChange('promedio_remuneraciones', value)} />
        ))}
        {draft.en_funciones !== 'no' && draft.base === 'cargos' && retirement && (
          <CaseInput id="fecha_cese" label="Último día en que cobró el sueldo (opcional)" type="date"
            hint="Solo si siguió cobrando después de la invalidez, por ejemplo con una licencia paga. Vacío, la fecha de la invalidez."
            value={draft.fecha_cese} error={errors.fecha_cese} onChange={(value) => onChange('fecha_cese', value, ['fecha_cese', 'cargos'])} />
        )}
      </div>
      {draft.en_funciones === 'no' && (
        <p className="callout-banner m-0">
          Fuera de funciones no corresponde el haber del régimen: el cálculo va a ser el general.
        </p>
      )}
      {draft.en_funciones !== 'no' && draft.base === 'cargos' && (
        <CargoRows rule={contingencyCargoRules[regimen]} rows={draft.cargos} errors={errors} onChange={onChange} />
      )}
    </>
  )
}
