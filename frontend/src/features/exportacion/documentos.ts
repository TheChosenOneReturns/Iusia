import type { CaseStore } from '../../lib/caso/caseStore'
import { selloVigente, separar, type Etapa, type SellosDelCaso } from '../../lib/casos/resultados'
import { sectionTitles, type SectionKey } from './secciones'

export const documentos = { resumen: 'Resumen para el cliente', expediente: 'Expediente técnico', ambos: 'Los dos' } as const
/** `resultado` es una sección suelta: sin portada ni índice. */
export type Documento = keyof typeof documentos | 'resultado'

/** Las etapas guardadas que respaldan cada hoja del expediente. */
const etapasDeSeccion: Record<SectionKey, Etapa[]> = {
  haber: ['haber_inicial', 'comparacion'],
  retiro: ['retiro_invalidez'],
  pension: ['pension'],
  // Comparar escenarios no se sella: cada uno se liquida, y esa liquidación es la que lleva constancia.
  comparativo: [],
  movilidad: ['movilidad'],
  liquidacion: ['liquidacion'],
}

/** Las constancias de una sección. Un código va solo si el resultado es el que se selló al guardar. */
export function constanciasDeSeccion(store: CaseStore | null, sellos: SellosDelCaso | undefined) {
  const actuales = store ? separar(store.snapshot()).resultados : {}
  return (key: SectionKey) => etapasDeSeccion[key].flatMap((etapa) => selloVigente(sellos, etapa, actuales[etapa])?.constancias ?? [])
}

export function tituloDe(documento: Documento, secciones: SectionKey[]) {
  if (documento === 'ambos') return 'Resumen y expediente técnico'
  if (documento !== 'resultado') return documentos[documento]
  return secciones.length === 1 ? sectionTitles[secciones[0]] : 'Resultados del cálculo'
}
