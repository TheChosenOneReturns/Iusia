import type { ServiceInput } from './caseDraft'
import { CaseInput, CaseSelect } from './CaseFields'
import { fundChange, fundOptions, type Fund } from './serviceFund'

const hints: Partial<Record<Fund, string>> = {
  provincial: 'Si la provincia le transfirió su caja a la Nación, elegí ANSES.',
  profesional: 'La de abogados, médicos, ingenieros u otra matrícula.',
}

/** La caja de un servicio y, si no es ANSES, su nombre (T-174). */
export function ServiceFundField({ id, service, errors, path, onChange }: {
  id: string
  service: ServiceInput
  errors: Record<string, string>
  /** La ruta del servicio en los errores: `servicios.0`. */
  path: string
  onChange: (change: Partial<ServiceInput>) => void
}) {
  const caja = service.caja ?? 'anses'
  return (
    <>
      <CaseSelect<Fund> id={id} label="Caja" options={fundOptions} value={caja} error={errors[path + '.caja']} hint={hints[caja]}
        onChange={(value) => onChange(fundChange(value))} />
      {caja !== 'anses' && (
        <CaseInput id={id + '-nombre'} label="Nombre de la caja (opcional)" value={service.caja_nombre ?? ''} error={errors[path + '.caja_nombre']}
          hint="Distingue dos cajas del mismo tipo." onChange={(value) => onChange({ caja_nombre: value || undefined })} />
      )}
    </>
  )
}
