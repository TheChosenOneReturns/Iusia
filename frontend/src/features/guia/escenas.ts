import type { Acto } from './escena'

/** Lo que hace la pluma en cada escena chica (`Escenita.tsx`): qué pieza lleva, dónde la suelta o cuál toca. */
export const escenas = {
  papelera: [{ toma: 'caso', hasta: 'papelera', fase: 'adentro' }, { toca: 'restaurar', fase: 'vuelve', espera: 1100 }],
  cliente: [{ toma: 'uno', hasta: 'persona', fase: 'uno' }, { toma: 'dos', hasta: 'persona', fase: 'juntos', espera: 250 }],
  agenda: [{ toca: 'marca', fase: 'hecha', espera: 900 }],
  acceso: [{ toca: 'candado', fase: 'reservado', espera: 900 }],
  constancia: [{ toca: 'hoja', fase: 'sellado', espera: 900 }],
  privado: [{ toca: 'ojo', fase: 'privado', espera: 900 }],
} satisfies Record<string, readonly Acto[]>

export type NombreDeEscenita = keyof typeof escenas
