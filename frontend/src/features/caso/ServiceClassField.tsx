import type { ServiceInput } from './caseDraft'
import { CaseSelect } from './CaseFields'
import { serviceClassChange, serviceClassGroups, serviceClassOf, serviceClassOptions, type ServiceClass } from './serviceClass'

/** El régimen de un servicio y, si es docente, si fue frente a alumnos o en una escuela muy desfavorable (T-171). */
export function ServiceClassField({ id, service, errors, path, onChange }: {
  id: string
  service: ServiceInput
  errors: Record<string, string>
  /** La ruta del servicio en los errores: `servicios.0`. */
  path: string
  onChange: (change: Partial<ServiceInput>) => void
}) {
  // Una caja profesional no tiene servicios de un régimen de ANSES.
  if (service.caja === 'profesional') return null
  const teaching = service.regimen_especial === 'docente' || service.regimen_especial === 'docente_universitario'
  return (
    <div className="grid min-w-0 content-start gap-1">
      <CaseSelect<ServiceClass> id={id} label="Régimen del servicio" options={serviceClassOptions} groups={serviceClassGroups}
        value={serviceClassOf(service)} error={errors[path + '.regimen_especial'] ?? errors[path + '.regimen_diferencial']}
        onChange={(value) => onChange(serviceClassChange(value))} />
      {teaching && (
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input type="checkbox" className="size-5 accent-accent" checked={service.frente_a_alumnos ?? false}
            onChange={(event) => onChange({ frente_a_alumnos: event.target.checked || undefined })} />
          Frente a alumnos
        </label>
      )}
      {service.regimen_especial === 'docente' && (
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input type="checkbox" className="size-5 accent-accent" checked={service.escuela_desfavorable ?? false}
            onChange={(event) => onChange({ escuela_desfavorable: event.target.checked || undefined })} />
          Escuela muy desfavorable o de educación especial
        </label>
      )}
    </div>
  )
}
