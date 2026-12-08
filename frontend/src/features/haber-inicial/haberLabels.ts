import type { components } from '../../api/schema'

type Alternativa = components['schemas']['AlternativaPrestacion']
type Criterio = components['schemas']['CriterioJudicialHaber']

/** Nombre de cada vía de acceso (T-82), en la pantalla y en el Excel. */
export const routeLabels: Record<Alternativa['prestacion'], { titulo: string; subtitulo: string }> = {
  jubilacion_ordinaria: { titulo: 'Jubilación ordinaria', subtitulo: 'PBU completa, PC y PAP · Ley 24.241 art. 19' },
  edad_avanzada: { titulo: 'Prestación por edad avanzada', subtitulo: '70 % de la PBU, PC y PAP · Ley 24.241 art. 34 bis' },
  puam: { titulo: 'Pensión Universal para el Adulto Mayor', subtitulo: 'PUAM · 80 % del haber mínimo · Ley 27.260' },
}

/** Nombre de cada reclamo (T-82): el tope que se quita. */
export const criterionLabels: Record<Criterio['criterio'], string> = {
  sin_tope_anios_pc: 'Sin el tope de 35 años de la PC',
  sin_tope_pc: 'Sin el tope de la PC del art. 26',
  sin_tope_maximo: 'Sin el haber máximo',
}

/** «62,66 %»: el porcentaje que informa la API, con coma. */
export const percentText = (value: string) => value.replace('.', ',') + ' %'
