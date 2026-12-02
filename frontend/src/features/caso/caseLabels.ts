/** Etiquetas del caso. Sin dependencias: las usan el marco, el inicio y la exportación. */
export const serviceTypes = {
  dependencia: 'Relación de dependencia',
  autonomo: 'Autónomo',
} as const

export const benefits = {
  jubilacion_ordinaria: 'Jubilación ordinaria',
  edad_avanzada: 'Prestación por edad avanzada',
} as const

export const criteria = {
  oficial: 'Coeficientes oficiales',
  judicial_isbic: 'Criterio judicial ISBIC',
} as const
