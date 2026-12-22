import type { AyudaDeCampo } from './caseFieldInfo'

/**
 * Qué cambia con cada dato y un ejemplo (E1-07, observación B12). Solo los campos que mueven el resultado, y solo lo
 * que el motor hace: la norma completa está en la trazabilidad. Los importes de los ejemplos salen del contrato.
 */
export const ayudas = {
  prestacion: {
    efecto: 'Define qué requisitos se controlan y cómo se calcula el haber. En edad avanzada, la PBU es el 70 %.',
    ejemplo: '65 años y 30 de aportes: jubilación ordinaria. 70 años y 10 de aportes: edad avanzada.',
  },
  criterio: {
    efecto: 'Con qué índice se actualizan los sueldos. El judicial cambia solo los meses hasta febrero de 2009: con todos los sueldos posteriores, los dos dan lo mismo.',
    ejemplo: '120 sueldos de $ 2.000 y cese en agosto de 2015: $ 7.106,29 con el oficial y $ 7.854,64 con el ISBIC.',
  },
  periodoAlta: {
    efecto: 'El mes desde el que cobra. Fija la PBU, el haber mínimo y el máximo que se aplican.',
    ejemplo: 'Cesó el 31/10/2026 y cobra desde el mes siguiente: 11/2026.',
  },
  fechaCese: {
    efecto: 'El último día trabajado. Ese día se miden la edad y los servicios, hasta ahí se actualizan los sueldos y desde ahí se cuentan hacia atrás los meses del promedio.',
    ejemplo: 'Un cese un mes después puede alcanzar la edad que hoy falta.',
  },
  sexo: {
    efecto: 'En el régimen general define la edad exigida, 60 años para la mujer y 65 para el varón, y permite sumar años por hijos a la mujer.',
  },
  promedio: {
    efecto: 'El promedio de los sueldos ya actualizado al cese. La PC y la PAP son el 1,5 % de este importe por cada año.',
    ejemplo: 'Con $ 2.000.000,00 y 35 años: $ 1.050.000,00 entre las dos.',
  },
  promedioAutonomo: {
    efecto: 'El promedio de las rentas de las categorías, a valores del cese. Se usa solo para el tiempo como autónomo. Si algún mes trabajó de las dos formas, los dos promedios van sin lo que la suma pasa de la base imponible máxima.',
    ejemplo: 'Con 20 años en dependencia, 10 como autónomo y promedios de $ 2.000.000,00 y $ 1.000.000,00: $ 600.000,00 y $ 150.000,00.',
  },
  haberMovilidad: {
    efecto: 'El haber del período base, sin bonos ni suplementos: no se arrastran de un mes al otro.',
  },
  periodoBase: {
    efecto: 'El mes de ese haber. El primer aumento que se suma es el del mes siguiente.',
    ejemplo: 'Haber de 10/2026: el primer aumento es el de 11/2026.',
  },
  haberJudicial: {
    efecto: 'El haber que ordena la sentencia al alta. Desde ahí se calcula la movilidad y, contra lo cobrado, la diferencia de cada mes.',
  },
  fechaReclamo: {
    efecto: 'Fija la prescripción: entran los dos años anteriores a esta fecha. Los meses de antes quedan afuera.',
    ejemplo: 'Reclamo del 31/03/2026: entra desde 03/2024.',
  },
  fechaInvalidez: {
    efecto: 'Los 60 meses del ingreso base terminan en este mes, y hasta ahí se actualizan los sueldos.',
    ejemplo: 'Invalidez del 30/09/2026: se promedia de 10/2021 a 09/2026.',
  },
  condicionAportante: {
    efecto: 'Define el porcentaje del ingreso base: 70 % si es regular, 50 % si es irregular con derecho.',
  },
  fechaFallecimiento: {
    efecto: 'Ese día se mira qué hijos tienen derecho por edad. Si el causante estaba en actividad, también fija los meses del ingreso base.',
    ejemplo: 'Un hijo que cumple 18 años ese mismo día ya no tiene derecho, salvo incapacidad.',
  },
} as const satisfies Record<string, AyudaDeCampo>
