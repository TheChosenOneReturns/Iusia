import type { components } from '../../api/schema'

type Alternativa = components['schemas']['AlternativaPrestacion']
type Criterio = components['schemas']['CriterioJudicialHaber']

/** Nombre de cada vía de acceso (T-82), en la pantalla y en el Excel. */
export const routeLabels: Record<Alternativa['prestacion'], { titulo: string; subtitulo: string }> = {
  jubilacion_ordinaria: { titulo: 'Jubilación ordinaria', subtitulo: 'PBU completa, PC y PAP · Ley 24.241 art. 19' },
  edad_avanzada: { titulo: 'Prestación por edad avanzada', subtitulo: '70 % de la PBU, PC y PAP · Ley 24.241 art. 34 bis' },
  puam: { titulo: 'Pensión Universal para el Adulto Mayor', subtitulo: 'PUAM · 80 % del haber mínimo · Ley 27.260' },
}

/** Sin los requisitos de un régimen especial, la vía va por el régimen general (T-163) y el nombre lo dice. */
export function viaLabel({ prestacion, regimen }: Pick<Alternativa, 'prestacion' | 'regimen'>) {
  const label = routeLabels[prestacion]
  return regimen === 'general' && prestacion === 'jubilacion_ordinaria'
    ? { titulo: 'Jubilación ordinaria del régimen general', subtitulo: 'Todos los servicios como comunes, sin el suplemento · Ley 24.241 art. 19' }
    : label
}

/** La jubilación ordinaria del régimen general, si no se cumple el especial que se pidió y esta sí. */
export const viaDelRegimenGeneral = (vias?: Alternativa[]) =>
  vias?.find((via) => via.regimen === 'general' && via.prestacion === 'jubilacion_ordinaria' && via.disponible)

/** Nombre de cada reclamo: el tope que se quita (T-82) o los años diferenciales que se cuentan como más (T-127). */
export const criterionLabels: Record<Criterio['criterio'], string> = {
  sin_tope_anios_pc: 'Sin el tope de 35 años de la PC',
  sin_tope_pc: 'Sin el tope de la PC del art. 26',
  sin_tope_maximo: 'Sin el haber máximo',
  sin_tope_remuneracion_actualizada: 'Sin el tope a la remuneración actualizada',
  sin_tope_servicios_simultaneos: 'Sin el tope a la suma de trabajos simultáneos',
  equivalencia_diferencial: 'Todos los años diferenciales',
  equivalencia_diferencial_excedente: 'Solo los años por encima del mínimo',
}

/** Sobre qué se mide la quita: los topes propios de la PC, o el haber entero. */
export const lossLabel = ({ criterio }: Criterio) =>
  criterio === 'sin_tope_anios_pc' || criterio === 'sin_tope_pc' ? 'Quita sobre la PC' : 'Quita sobre el haber'

/** Quién sostiene el reclamo, si no es la Corte Suprema (T-127 y T-151). */
export const supportLabels: Record<NonNullable<Criterio['respaldo']>, string> = {
  camara_federal: 'Fallos de cámara',
  voto_en_disidencia: 'Voto en disidencia',
}

/** La equivalencia de los años diferenciales en la PC y la PAP: dos lecturas de una regla, aparte de los topes. */
export const isEquivalence = ({ criterio }: Criterio) =>
  criterio === 'equivalencia_diferencial' || criterio === 'equivalencia_diferencial_excedente'

/** «Llega» al 15 % de Rapisarda o «supera» el 15 % de Torre: cada fallo lo pide distinto, y lo evalúa la API. */
export const thresholdText = ({ criterio, alcanza_umbral }: Criterio) => {
  const verbo = criterio === 'sin_tope_remuneracion_actualizada' ? ['Supera', 'No supera'] : ['Llega al', 'No llega al']
  return `${verbo[alcanza_umbral ? 0 : 1]}${criterio === 'sin_tope_remuneracion_actualizada' ? ' el' : ''} 15 %`
}

/** Los años para la PC y la PAP que informa el reclamo, en el paso que los cuenta. */
export const equivalentYears = (criterio: Criterio) => criterio.trazabilidad?.find(({ unidad }) => unidad === 'anios')?.valor

/** «62,66 %»: el porcentaje que informa la API, con coma. */
export const percentText = (value: string) => value.replace('.', ',') + ' %'

/** Si el haber quedó en el mínimo o en el máximo. */
export const topeAplicado = {
  ninguno: 'Sin ajuste por mínimo o máximo',
  minimo: 'Se aplicó el haber mínimo',
  maximo: 'Se aplicó el haber máximo',
}
