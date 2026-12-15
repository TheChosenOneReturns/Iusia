import type { components } from '../../api/schema'

type Alternativa = components['schemas']['AlternativaPrestacion']
type Criterio = components['schemas']['CriterioJudicialHaber']

/** Nombre de cada vía de acceso (T-82), en la pantalla y en el Excel. */
export const routeLabels: Record<Alternativa['prestacion'], { titulo: string; subtitulo: string }> = {
  jubilacion_ordinaria: { titulo: 'Jubilación ordinaria', subtitulo: 'PBU completa, PC y PAP · Ley 24.241 art. 19' },
  edad_avanzada: { titulo: 'Prestación por edad avanzada', subtitulo: '70 % de la PBU, PC y PAP · Ley 24.241 art. 34 bis' },
  puam: { titulo: 'Pensión Universal para el Adulto Mayor', subtitulo: 'PUAM · 80 % del haber mínimo · Ley 27.260' },
}

/** Nombre de cada reclamo: el tope que se quita (T-82) o los años diferenciales que se cuentan como más (T-127). */
export const criterionLabels: Record<Criterio['criterio'], string> = {
  sin_tope_anios_pc: 'Sin el tope de 35 años de la PC',
  sin_tope_pc: 'Sin el tope de la PC del art. 26',
  sin_tope_maximo: 'Sin el haber máximo',
  equivalencia_diferencial: 'Todos los años diferenciales',
  equivalencia_diferencial_excedente: 'Solo los años por encima del mínimo',
}

/** Quién sostiene el reclamo, si no es la Corte Suprema (T-127). */
export const supportLabels: Record<NonNullable<Criterio['respaldo']>, string> = {
  camara_federal: 'Fallos de cámara',
  voto_en_disidencia: 'Voto en disidencia',
}

/** La equivalencia de los años diferenciales en la PC y la PAP: dos lecturas de una regla, aparte de los topes. */
export const isEquivalence = ({ criterio }: Criterio) =>
  criterio === 'equivalencia_diferencial' || criterio === 'equivalencia_diferencial_excedente'

/** Los años para la PC y la PAP que informa el reclamo, en el paso que los cuenta. */
export const equivalentYears = (criterio: Criterio) => criterio.trazabilidad?.find(({ unidad }) => unidad === 'anios')?.valor

/** «62,66 %»: el porcentaje que informa la API, con coma. */
export const percentText = (value: string) => value.replace('.', ',') + ' %'
