/** Pasa a minúsculas y sin acentos, para buscar «petroleo» y encontrar «Petróleo». */
export const normalizar = (texto: string) => texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/** Si el texto tiene todas las palabras de la consulta, en cualquier orden. Una consulta vacía coincide con todo. */
export function coincide(texto: string, consulta: string) {
  const pajar = normalizar(texto)
  return normalizar(consulta).split(/\s+/).filter(Boolean).every((palabra) => pajar.includes(palabra))
}
