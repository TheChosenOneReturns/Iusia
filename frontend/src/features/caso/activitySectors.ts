import { activityLabels, type ActivityDetail, type DifferentialActivity } from './differentialRegime'

/** Los rubros del selector de tareas penosas, en el orden en que se muestran. */
const sectors = [
  'Antártida y Atlántico Sur', 'Aviación', 'Comunicaciones', 'Ferrocarril', 'Industria', 'Lugares insalubres',
  'Minería, petróleo y energía', 'Navegación y puertos', 'Salud', 'Transporte automotor',
] as const
type Sector = typeof sectors[number]

/**
 * El rubro de cada actividad de tareas penosas y cómo la nombra la gente, para que el buscador la encuentre. Es una
 * ayuda de la pantalla: la actividad, sus requisitos y su norma son los del catálogo.
 */
const activitySectors: Partial<Record<DifferentialActivity, readonly [sector: Sector, aliases?: string]>> = {
  decreto_4257_art1_a: ['Salud', 'enfermera enfermero hospital neuropsiquiátrico'],
  decreto_4257_art1_b: ['Lugares insalubres', 'frigorífico frío'],
  decreto_4257_art1_c: ['Ferrocarril', 'tren locomotora'],
  decreto_4257_art1_d: ['Transporte automotor', 'chofer colectivero ómnibus micro'],
  decreto_4257_art1_e: ['Minería, petróleo y energía', 'minero cantera'],
  decreto_4257_art1_f: ['Lugares insalubres', 'insalubridad'],
  decreto_4257_art2_a: ['Industria', 'metalúrgico siderurgia horno'],
  decreto_4257_art2_b: ['Minería, petróleo y energía', 'minero socavón'],
  decreto_4257_art3: ['Aviación', 'piloto azafata comisario avión helicóptero vuelo aerolínea'],
  decreto_4257_art4: ['Antártida y Atlántico Sur', 'base polar Orcadas'],
  decreto_937_74: ['Minería, petróleo y energía', 'electricista electricidad'],
  decreto_3176_71: ['Industria', 'vidriero cristal'],
  decreto_3555_72: ['Industria', 'frigorífico matadero'],
  decreto_8746_72: ['Industria', 'fiambre embutidos'],
  decreto_4645_72: ['Comunicaciones', 'teléfono'],
  decreto_710_73: ['Ferrocarril', 'tren Salta'],
  decreto_1851_73: ['Ferrocarril', 'tren señales'],
  decreto_2371_73: ['Comunicaciones', 'telégrafo correo'],
  decreto_1967_73: ['Navegación y puertos', 'astillero'],
  decreto_6730_68: ['Navegación y puertos', 'marinero marítimo barco buque'],
  decreto_182_74: ['Industria', 'metalúrgico herrero'],
  decreto_2135_74: ['Navegación y puertos', 'barco puerto'],
  decreto_2136_74: ['Minería, petróleo y energía', 'gas perforación yacimiento'],
  decreto_2137_74: ['Ferrocarril', 'tren vías'],
  decreto_992_75: ['Navegación y puertos', 'barco ferry'],
  decreto_1852_75: ['Navegación y puertos', 'draga barco'],
  ley_20740_dependencia: ['Transporte automotor', 'chofer fletero camión'],
  ley_20740_autonomo: ['Transporte automotor', 'chofer fletero camión'],
  decreto_14_87: ['Salud', 'adicciones hospital'],
}

/** Las actividades agrupadas por rubro, en el orden del catálogo dentro de cada uno. Un rubro sin actividades no está. */
export function bySector(activities: readonly ActivityDetail[]) {
  return sectors
    .map((sector) => ({ sector, activities: activities.filter(({ codigo }) => activitySectors[codigo]?.[0] === sector) }))
    .filter((group) => group.activities.length > 0)
}

/** Lo que mira el buscador: la descripción y la norma del catálogo, el nombre corto, el rubro y cómo le dice la gente. */
export const searchText = ({ codigo, actividad, norma }: ActivityDetail) =>
  [actividad, norma, activityLabels[codigo], ...activitySectors[codigo] ?? []].join(' ')
