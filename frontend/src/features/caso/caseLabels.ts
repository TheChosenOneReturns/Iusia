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

/** Vía de acceso al suplemento del art. 125 bis, tal como la informa la API (`SuplementoSmvm.via_acceso`). */
export const accessRoutes = {
  aportes: 'requisitos cumplidos con aportes',
  computo_por_hijos: 'requisitos cumplidos solo con los años por hijos',
  moratoria: 'requisitos cumplidos solo con moratoria',
  sin_requisitos: 'requisitos no cumplidos',
} as const
