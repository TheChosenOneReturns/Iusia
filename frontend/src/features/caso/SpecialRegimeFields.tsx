import { Scale } from 'lucide-react'
import { CaseInput, CaseSelect, secondaryButton } from './CaseFields'
import {
  asksLastCessation, baseModes, cargoRules, emptyCargo, isTeaching, lastCessationLabels, regimeLabels, scopeOptions,
  usesCargo, usesContinuousYears, usesLimit, type BaseMode, type RegimeDraft, type SpecialRegime,
} from './specialRegime'

const yesNoOptions = { si: 'Sí', no: 'No' }
const fieldGrid = 'grid min-w-0 gap-4 sm:grid-cols-2'
const rowBox = 'grid min-w-0 gap-3 rounded-lg border border-slate-200 bg-slate-50/45 p-3 sm:p-4'
const nextId = (rows: readonly { id: number }[]) => Math.max(-1, ...rows.map(({ id }) => id)) + 1

/** `clear`: las claves de error que el cambio deja sin efecto, con sus subclaves (por defecto, la del campo). */
type Change = <K extends keyof RegimeDraft>(field: K, value: RegimeDraft[K], clear?: string[]) => void
type Errors = Record<string, string>

/** Los cargos del régimen. `rule`: cómo toma la base la API, que cambia en el retiro y la pensión. */
export function CargoRows({ rule, rows, errors, onChange }: {
  rule: string
  rows: RegimeDraft['cargos']
  errors: Errors
  onChange: (field: 'cargos', value: RegimeDraft['cargos'], clear?: string[]) => void
}) {
  const change = (index: number, field: 'cargo' | 'desde' | 'hasta' | 'remuneracion', value: string) =>
    onChange('cargos', rows.map((row, i) => i === index ? { ...row, [field]: value } : row),
      ['cargos.' + index + '.' + field, ...(field === 'desde' ? [] : ['cargos.' + index + '.desde'])])
  return (
    <fieldset className="grid min-w-0 gap-3">
      <legend className="mb-1 text-sm font-bold text-slate-700">Cargos del régimen</legend>
      <p className="m-0 text-sm text-slate-700">
        {rule} Cargá cada cargo con su remuneración al valor vigente al cese, sin aguinaldo. Un mismo cargo en
        distintos períodos va en filas con el mismo nombre.
      </p>
      {rows.map((row, index) => (
        <fieldset key={row.id} className={rowBox}>
          <legend className="px-1 text-sm font-bold text-slate-700">Cargo {index + 1}</legend>
          <div className={fieldGrid}>
            <CaseInput id={'cargo-nombre-' + row.id} label="Nombre del cargo" required hint="Por ejemplo, «Horas cátedra (12 horas semanales)»."
              value={row.cargo} error={errors['cargos.' + index + '.cargo']} onChange={(value) => change(index, 'cargo', value)} />
            <CaseInput id={'cargo-remuneracion-' + row.id} label="Remuneración al valor del cese" inputMode="decimal" required
              value={row.remuneracion} error={errors['cargos.' + index + '.remuneracion']} onChange={(value) => change(index, 'remuneracion', value)} />
            <CaseInput id={'cargo-desde-' + row.id} label="Cargo desde" type="date" required
              value={row.desde} error={errors['cargos.' + index + '.desde']} onChange={(value) => change(index, 'desde', value)} />
            <CaseInput id={'cargo-hasta-' + row.id} label="Cargo hasta" type="date" required
              value={row.hasta} error={errors['cargos.' + index + '.hasta']} onChange={(value) => change(index, 'hasta', value)} />
          </div>
          {rows.length > 1 && (
            <button type="button" className={secondaryButton + ' justify-self-start'}
              onClick={() => onChange('cargos', rows.filter(({ id }) => id !== row.id), ['cargos'])}>
              Quitar cargo {index + 1}
            </button>
          )}
        </fieldset>
      ))}
      <button type="button" className={secondaryButton + ' justify-self-start'}
        onClick={() => onChange('cargos', [...rows, emptyCargo(nextId(rows))], [])}>
        Agregar cargo
      </button>
    </fieldset>
  )
}

function SimultaneityFields({ draft, errors, onChange }: {
  draft: RegimeDraft['simultaneidad']
  errors: Errors
  onChange: Change
}) {
  const change = (field: Exclude<keyof RegimeDraft['simultaneidad'], 'periodos'>, value: string) =>
    onChange('simultaneidad', { ...draft, [field]: value }, ['simultaneidad.' + field])
  const changePeriod = (index: number, field: 'desde' | 'hasta', value: string) => onChange('simultaneidad', {
    ...draft, periodos: draft.periodos.map((period, i) => i === index ? { ...period, [field]: value } : period),
  }, ['simultaneidad.periodos.' + index + '.' + field, 'simultaneidad.periodos.' + index + '.hasta'])
  return (
    <fieldset className="grid min-w-0 gap-3">
      <legend className="mb-1 text-sm font-bold text-slate-700">Simultaneidad universitaria</legend>
      <p className="m-0 text-sm text-slate-700">
        Para cargos de hasta 20 horas semanales con servicios simultáneos (Res. SSS 33/2009 anexo art. 1 inc. b). En lugar
        del suplemento se suma un adicional por cada año simultáneo sobre la remuneración del mejor cargo. Las
        remuneraciones del haber general van sin el cargo simultáneo.
      </p>
      <div className={fieldGrid}>
        <CaseInput id="simultaneidad-cargo" label="Mejor cargo" required hint="El de la carrera universitaria, desempeñado 60 meses continuos."
          value={draft.cargo} error={errors['simultaneidad.cargo']} onChange={(value) => change('cargo', value)} />
        <CaseInput id="simultaneidad-remuneracion" label="Remuneración actual del mejor cargo" inputMode="decimal" required
          value={draft.remuneracion} error={errors['simultaneidad.remuneracion']} onChange={(value) => change('remuneracion', value)} />
        <CaseInput id="simultaneidad-desde" label="Mejor cargo desde" type="date" required
          value={draft.desde} error={errors['simultaneidad.desde']} onChange={(value) => change('desde', value)} />
        <CaseInput id="simultaneidad-hasta" label="Mejor cargo hasta" type="date" required
          value={draft.hasta} error={errors['simultaneidad.hasta']} onChange={(value) => change('hasta', value)} />
        <CaseInput id="simultaneidad-horas" label="Horas semanales del cargo simultáneo" inputMode="numeric" required
          hint="Con más de 20, el requisito no se cumple."
          value={draft.horas_semanales} error={errors['simultaneidad.horas_semanales']} onChange={(value) => change('horas_semanales', value)} />
      </div>
      {draft.periodos.map((period, index) => (
        <fieldset key={period.id} className={rowBox}>
          <legend className="px-1 text-sm font-bold text-slate-700">Período simultáneo {index + 1}</legend>
          <div className={fieldGrid}>
            <CaseInput id={'simultaneo-desde-' + period.id} label="Período simultáneo desde" type="date" required
              value={period.desde} error={errors['simultaneidad.periodos.' + index + '.desde']} onChange={(value) => changePeriod(index, 'desde', value)} />
            <CaseInput id={'simultaneo-hasta-' + period.id} label="Período simultáneo hasta" type="date" required
              value={period.hasta} error={errors['simultaneidad.periodos.' + index + '.hasta']} onChange={(value) => changePeriod(index, 'hasta', value)} />
          </div>
          {draft.periodos.length > 1 && (
            <button type="button" className={secondaryButton + ' justify-self-start'}
              onClick={() => onChange('simultaneidad', { ...draft, periodos: draft.periodos.filter(({ id }) => id !== period.id) }, ['simultaneidad.periodos'])}>
              Quitar período {index + 1}
            </button>
          )}
        </fieldset>
      ))}
      <button type="button" className={secondaryButton + ' justify-self-start'}
        onClick={() => onChange('simultaneidad', { ...draft, periodos: [...draft.periodos, { id: nextId(draft.periodos), desde: '', hasta: '' }] }, [])}>
        Agregar período simultáneo
      </button>
    </fieldset>
  )
}

/** `sinMaximo`: la pensión de un jubilado del régimen, que no lleva haber máximo. */
export function TitleFields({ regimen, draft, errors, onChange, sinMaximo = false }: {
  regimen: SpecialRegime
  draft: RegimeDraft['titulo_ejecucion']
  errors: Errors
  onChange: (field: 'titulo_ejecucion', value: RegimeDraft['titulo_ejecucion'], clear?: string[]) => void
  sinMaximo?: boolean
}) {
  const change = <K extends keyof RegimeDraft['titulo_ejecucion']>(field: K, value: RegimeDraft['titulo_ejecucion'][K]) =>
    onChange('titulo_ejecucion', { ...draft, [field]: value },
      ['titulo_ejecucion.' + field, ...(field === 'fecha_sentencia' ? ['titulo_ejecucion.fecha_firmeza'] : [])])
  const error = (field: keyof RegimeDraft['titulo_ejecucion']) => errors['titulo_ejecucion.' + field]
  return (
    <fieldset className={rowBox + ' fieldset-judicial'}>
      <legend className="px-1 text-sm font-bold text-slate-700">
        <span className="inline-flex items-center gap-1.5"><Scale aria-hidden="true" size={16} /> Título de ejecución</span>
      </legend>
      <p className="m-0 text-sm text-slate-700">
        Se aplica solo lo que excluye la sentencia firme; el resto del cálculo sigue la ley. La trazabilidad empieza con estos datos.
      </p>
      <div className={fieldGrid}>
        <CaseInput id="titulo-tribunal" label="Tribunal" required value={draft.tribunal} error={error('tribunal')}
          onChange={(value) => change('tribunal', value)} />
        <CaseInput id="titulo-autos" label="Autos" required hint="Carátula y número de expediente." value={draft.autos} error={error('autos')}
          onChange={(value) => change('autos', value)} />
        <CaseInput id="titulo-fecha-sentencia" label="Fecha de la sentencia" type="date" required value={draft.fecha_sentencia}
          error={error('fecha_sentencia')} onChange={(value) => change('fecha_sentencia', value)} />
        <CaseInput id="titulo-fecha-firmeza" label="Fecha en que quedó firme" type="date" required value={draft.fecha_firmeza}
          error={error('fecha_firmeza')} onChange={(value) => change('fecha_firmeza', value)} />
        <CaseSelect id="titulo-alcance" label="Alcance de la sentencia" required emptyLabel="Elegí qué excluye"
          options={scopeOptions(regimen, sinMaximo)} value={draft.alcance} error={error('alcance')} onChange={(value) => change('alcance', value)}
          hint={!usesCargo(regimen) ? 'Este régimen no tiene la deducción del art. 9 ap. 2.'
            : sinMaximo ? 'Esta pensión no lleva haber máximo.' : undefined} />
        <CaseInput id="titulo-fuente" label="Dónde lo dispone la sentencia" required hint="Considerando o punto resolutivo."
          value={draft.fuente} error={error('fuente')} onChange={(value) => change('fuente', value)} />
      </div>
    </fieldset>
  )
}

/**
 * El régimen especial (contrato T-50): la base sale de un importe, de los cargos o, en el docente universitario, de la
 * simultaneidad. Cada régimen pide sus datos de requisitos; el título de ejecución es opcional.
 */
/**
 * El régimen de jubilación. `selector`: solo la elección del régimen, en los datos del caso. `detalle`: la base y los
 * datos propios, en su paso (DESIGN.md §11.5). Sin `part`, todo junto.
 */
export function SpecialRegimeFields({ draft, errors, onChange, part }: {
  draft: RegimeDraft
  errors: Errors
  onChange: Change
  part?: 'selector' | 'detalle'
}) {
  const { regimen } = draft
  const selector = (
    <CaseSelect id="regimen" label="Régimen" options={regimeLabels} required
      hint={part === 'selector' && regimen !== 'general' ? 'Los datos del régimen se cargan en el paso siguiente.' : undefined}
      value={regimen} onChange={(value) => onChange('regimen', value)} />
  )
  const base = regimen !== 'general' && (
    <CaseSelect<BaseMode> id="base_regimen" label="Base del haber del régimen" required options={baseModes(regimen)}
      value={draft.base} onChange={(value) => onChange('base', value,
        ['remuneracion_cargo', 'promedio_remuneraciones', 'cargos', 'simultaneidad', 'ultimo_cese_en_regimen'])} />
  )

  if (part === 'selector') return <div className={fieldGrid}>{selector}</div>
  if (part === 'detalle') {
    if (regimen === 'general') return null
    return (
      <fieldset className="min-w-0">
        <legend className="mb-3 text-sm font-bold text-slate-700">Datos del régimen · {regimeLabels[regimen]}</legend>
        <div className="grid min-w-0 gap-4">
          <div className={fieldGrid}>{base}</div>
          <RegimeData regimen={regimen} draft={draft} errors={errors} onChange={onChange} />
        </div>
      </fieldset>
    )
  }
  return (
    <fieldset className="min-w-0">
      <legend className="mb-3 text-sm font-bold text-slate-700">Régimen de jubilación</legend>
      <div className="grid min-w-0 gap-4">
        <div className={fieldGrid}>
          {selector}
          {base}
        </div>
        {regimen !== 'general' && <RegimeData regimen={regimen} draft={draft} errors={errors} onChange={onChange} />}
      </div>
    </fieldset>
  )
}

function RegimeData({ regimen, draft, errors, onChange }: {
  regimen: SpecialRegime
  draft: RegimeDraft
  errors: Errors
  onChange: Change
}) {
  const teaching = isTeaching(regimen)
  const { base } = draft
  const cessationRequired = regimen === 'docente_universitario'
  return (
    <>
      <div className={fieldGrid}>
        {base === 'manual' && (usesCargo(regimen) ? (
          <CaseInput id="remuneracion_cargo" label="Remuneración del cargo al cese" inputMode="decimal" required
            hint={regimen === 'docente'
              ? 'Importe sujeto a aportes, sin aguinaldo ni separador de miles. Si tiene menos de 12 meses en el cargo, cargalo por cargos: ANSES puede tomar el anterior.'
              : 'Importe sujeto a aportes, sin aguinaldo ni separador de miles.'}
            value={draft.remuneracion_cargo} error={errors.remuneracion_cargo}
            onChange={(value) => onChange('remuneracion_cargo', value)} />
        ) : (
          <>
            <CaseInput id="promedio_remuneraciones" label="Promedio de las últimas 120 remuneraciones" inputMode="decimal" required
              hint="Ingresá el promedio ya actualizado al cese, sin separador de miles."
              value={draft.promedio_remuneraciones} error={errors.promedio_remuneraciones}
              onChange={(value) => onChange('promedio_remuneraciones', value)} />
            <CaseInput id="remuneracion_cargo" label="Remuneración del cargo al cese (opcional)" inputMode="decimal"
              hint="Fija el límite del haber. Sin ella, el límite no se aplica y el resultado lo avisa."
              value={draft.remuneracion_cargo} error={errors.remuneracion_cargo}
              onChange={(value) => onChange('remuneracion_cargo', value)} />
          </>
        ))}
        <CaseInput id="anios_servicios_regimen"
          label={teaching ? 'Años de servicios en el régimen' : 'Años de servicios en el régimen (opcional)'}
          inputMode="numeric" required={teaching}
          hint={regimen === 'docente' ? 'Solo los docentes. Si no alcanzan, se prorratean con los demás servicios que cargues o los compensa la edad: 1 año por cada 2 sobre los 60 o 57.' : undefined}
          value={draft.anios_servicios_regimen} error={errors.anios_servicios_regimen}
          onChange={(value) => onChange('anios_servicios_regimen', value)} />
        {teaching && (
          <CaseInput id="anios_frente_a_alumnos" label="Años frente a alumnos" inputMode="numeric" required
            value={draft.anios_frente_a_alumnos} error={errors.anios_frente_a_alumnos}
            onChange={(value) => onChange('anios_frente_a_alumnos', value)} />
        )}
        {regimen === 'docente' && (
          <CaseInput id="anios_escuelas_desfavorables" label="Años en escuelas muy desfavorables o de educación especial (opcional)"
            inputMode="numeric" hint="Van dentro de los años del régimen, sin bonificar: en los requisitos cuentan 4 por cada 3."
            value={draft.anios_escuelas_desfavorables} error={errors.anios_escuelas_desfavorables}
            onChange={(value) => onChange('anios_escuelas_desfavorables', value)} />
        )}
        {usesContinuousYears(regimen) && (
          <CaseInput id="anios_continuos_regimen" label="Años continuos en el régimen (opcional)" inputMode="numeric"
            hint={regimen === 'magistrado'
              ? 'El tramo continuo más largo: decide entre 10 años continuos o 15 discontinuos. Con menos, el suplemento va en proporción a los años en el cargo (Ley 24.018 art. 10 bis).'
              : 'El tramo continuo más largo: decide entre 15 años continuos o 20 discontinuos.'}
            value={draft.anios_continuos_regimen} error={errors.anios_continuos_regimen}
            onChange={(value) => onChange('anios_continuos_regimen', value)} />
        )}
        {asksLastCessation(regimen) && base !== 'simultaneidad' && (
          <CaseSelect id="ultimo_cese_en_regimen"
            label={lastCessationLabels[regimen] + (cessationRequired ? '' : ' (opcional)')} required={cessationRequired}
            options={yesNoOptions} emptyLabel={cessationRequired ? 'Seleccioná una opción' : 'Sin el dato'}
            hint={cessationRequired ? undefined : 'Sin el dato, el requisito queda sin cumplir.'}
            value={draft.ultimo_cese_en_regimen} error={errors.ultimo_cese_en_regimen}
            onChange={(value) => onChange('ultimo_cese_en_regimen', value)} />
        )}
        {regimen === 'investigador' && (
          <CaseSelect id="ultimos_cinco_anios_en_el_pais" label="¿Los cinco años previos al cese fueron en el país? (opcional)"
            options={yesNoOptions} emptyLabel="Sin el dato" hint="Ley 22.929 art. 3. Sin el dato, el requisito queda sin cumplir."
            value={draft.ultimos_cinco_anios_en_el_pais} error={errors.ultimos_cinco_anios_en_el_pais}
            onChange={(value) => onChange('ultimos_cinco_anios_en_el_pais', value)} />
        )}
      </div>
      {base === 'cargos' && <CargoRows rule={cargoRules[regimen]} rows={draft.cargos} errors={errors} onChange={onChange} />}
      {base === 'simultaneidad' && <SimultaneityFields draft={draft.simultaneidad} errors={errors} onChange={onChange} />}
      {usesLimit(regimen) && base === 'cargos' && (
        <p className="m-0 text-sm text-slate-700">El límite del haber sale de la suma de los cargos al cese.</p>
      )}
      <label className="flex min-h-12 items-center gap-3 text-sm font-medium">
        <input type="checkbox" name="titulo" checked={draft.titulo} className="size-5 shrink-0 accent-accent"
          onChange={(event) => onChange('titulo', event.target.checked, ['titulo_ejecucion'])} />
        Hay una sentencia firme que fija el haber (título de ejecución)
      </label>
      {draft.titulo && <TitleFields regimen={regimen} draft={draft.titulo_ejecucion} errors={errors} onChange={onChange} />}
    </>
  )
}
