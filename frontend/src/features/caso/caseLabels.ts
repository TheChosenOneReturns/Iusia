/** Etiquetas del caso. Sin dependencias: las usan el marco, el inicio y la exportación. */
export const serviceTypes = {
  dependencia: 'Relación de dependencia',
  autonomo: 'Autónomo o monotributo',
} as const

/** Régimen de un servicio por moratoria (contrato T-39): con régimen, los meses cuentan solo para el requisito. */
export const moratoriumRegimes = {
  ley_24476: 'Ley 24.476',
  ley_27705: 'Ley 27.705 (UCAP o Unidad de Pago)',
} as const

export const benefits = {
  jubilacion_ordinaria: 'Jubilación ordinaria',
  edad_avanzada: 'Prestación por edad avanzada',
  jubilacion_ley_27675: 'Jubilación especial (Ley 27.675)',
} as const

export const criteria = {
  oficial: 'Coeficientes oficiales',
  judicial_isbic: 'Criterio judicial ISBIC',
} as const

export const averageModes = {
  ultimas_120_remuneraciones: 'Últimas 120 remuneraciones efectivas (Decreto 679/95)',
  ultimos_10_anios_calendario: 'Últimos 10 años calendario previos al cese (120 meses)',
} as const

/** Vía de acceso al suplemento del art. 125 bis, tal como la informa la API (`SuplementoSmvm.via_acceso`). */
/** Zonas con bonificación por zona austral (Ley 19.485 art. 1, contrato T-67). */
export const zonasAustrales = {
  rio_negro: 'Río Negro',
  neuquen: 'Neuquén',
  chubut: 'Chubut',
  santa_cruz: 'Santa Cruz',
  la_pampa: 'La Pampa',
  tierra_del_fuego: 'Tierra del Fuego',
  carmen_de_patagones: 'Carmen de Patagones (Buenos Aires)',
} as const

export type ZonaAustral = keyof typeof zonasAustrales

export const accessRoutes = {
  aportes: 'requisitos cumplidos con aportes',
  computo_por_hijos: 'requisitos cumplidos solo con los años por hijos',
  moratoria: 'requisitos cumplidos solo con moratoria',
  sin_requisitos: 'requisitos no cumplidos',
} as const
