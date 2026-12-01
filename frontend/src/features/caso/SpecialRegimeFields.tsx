import { CaseInput, CaseSelect } from './CaseFields'
import { regimeLabels, usesCargo, type RegimeDraft } from './specialRegime'

const cessationOptions = { si: 'Sí', no: 'No' }

export function SpecialRegimeFields({ draft, errors, onChange }: {
  draft: RegimeDraft
  errors: Record<string, string>
  onChange: <K extends keyof RegimeDraft>(field: K, value: RegimeDraft[K]) => void
}) {
  const { regimen } = draft
  const teacher = regimen === 'docente' || regimen === 'docente_universitario'

  return (
    <fieldset className="min-w-0">
      <legend className="mb-3 text-sm font-bold text-slate-700">Régimen de jubilación</legend>
      <div className="grid min-w-0 gap-4 sm:grid-cols-2">
        <CaseSelect id="regimen" label="Régimen" options={regimeLabels} required
          value={regimen} onChange={(value) => onChange('regimen', value)} />
        {regimen !== 'general' && (
          <>
            {usesCargo(regimen) ? (
              <CaseInput id="remuneracion_cargo" label="Remuneración del cargo al cese" inputMode="decimal" required
                hint="Importe sujeto a aportes, sin aguinaldo ni separador de miles."
                value={draft.remuneracion_cargo} error={errors.remuneracion_cargo}
                onChange={(value) => onChange('remuneracion_cargo', value)} />
            ) : (
              <CaseInput id="promedio_remuneraciones" label="Promedio de las últimas 120 remuneraciones" inputMode="decimal" required
                hint="Ingresá el promedio ya actualizado al cese, sin separador de miles."
                value={draft.promedio_remuneraciones} error={errors.promedio_remuneraciones}
                onChange={(value) => onChange('promedio_remuneraciones', value)} />
            )}
            <CaseInput id="anios_servicios_regimen"
              label={teacher ? 'Años de servicios en el régimen' : 'Años de servicios en el régimen (opcional)'}
              inputMode="numeric" required={teacher} value={draft.anios_servicios_regimen} error={errors.anios_servicios_regimen}
              onChange={(value) => onChange('anios_servicios_regimen', value)} />
            {teacher && (
              <CaseInput id="anios_frente_a_alumnos" label="Años frente a alumnos" inputMode="numeric" required
                value={draft.anios_frente_a_alumnos} error={errors.anios_frente_a_alumnos}
                onChange={(value) => onChange('anios_frente_a_alumnos', value)} />
            )}
            {regimen === 'docente_universitario' && (
              <CaseSelect id="ultimo_cese_en_regimen" label="¿El último cese fue en la universidad?" required
                options={cessationOptions} emptyLabel="Seleccioná una opción"
                value={draft.ultimo_cese_en_regimen} error={errors.ultimo_cese_en_regimen}
                onChange={(value) => onChange('ultimo_cese_en_regimen', value)} />
            )}
          </>
        )}
      </div>
    </fieldset>
  )
}
