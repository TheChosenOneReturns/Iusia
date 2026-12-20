import type { components } from '../../api/schema'
import type { ServiceInput } from './caseDraft'

export type Fund = components['schemas']['Caja']

/** Dónde se hicieron los aportes de un servicio (contrato T-172). */
export const fundOptions: Record<Fund, string> = {
  anses: 'ANSES',
  provincial: 'Provincial o municipal',
  profesional: 'De una profesión',
}

/** Qué cambia en el servicio al elegir su caja. Lo que la API no admite en esa caja se borra. */
export function fundChange(value: Fund): Partial<ServiceInput> {
  if (value === 'anses') return { caja: undefined, caja_nombre: undefined }
  return {
    caja: value,
    moratoria: undefined,
    regimen_moratoria: undefined,
    ...(value === 'profesional' ? {
      tipo: 'autonomo', regimen_diferencial: undefined, regimen_especial: undefined, frente_a_alumnos: undefined, escuela_desfavorable: undefined,
    } : {}),
  }
}

/** «ANSES», «Caja provincial o municipal · Nombre» o «Caja de una profesión». */
export function fundName(caja: Fund, nombre?: string) {
  if (caja === 'anses') return 'ANSES'
  return `Caja ${fundOptions[caja].toLowerCase()}${nombre ? ` · ${nombre}` : ''}`
}
