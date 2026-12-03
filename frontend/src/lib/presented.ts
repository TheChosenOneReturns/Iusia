/**
 * Resultados que ya se presentaron en pantalla. El momento de autor (veredicto, sello, festejo del elenco)
 * corre solo con un cálculo nuevo, nunca al volver a la pantalla (DESIGN.md §9.3).
 */
export const presented = new WeakSet<object>()
