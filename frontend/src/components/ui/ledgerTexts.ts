import type { LedgerText } from './MonthlyLedger'

/** Textos del libro de remuneraciones (wizard, retiro y pensión). */
export const remunerationText: LedgerText = {
  group: 'Remuneración',
  period: 'Período devengado',
  amount: 'Importe en pesos',
  type: 'Tipo de remuneración',
  remove: 'Quitar remuneración',
  count: (n) => `${n} ${n === 1 ? 'remuneración' : 'remuneraciones'}`,
  rest: (n) => `Mostrar las ${n} remuneraciones restantes`,
  first: 'Mostrar solo las primeras 12',
  clear: 'Quitar todas',
  confirm: (n) => `¿Quitar las ${n}?`,
}
