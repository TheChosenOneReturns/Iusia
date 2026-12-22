import type { ClienteResumen } from '../../lib/casos/types'

/** `20000000001` → `20-00000000-1`. */
export function formatCuil(cuil: string) {
  return `${cuil.slice(0, 2)}-${cuil.slice(2, 10)}-${cuil.slice(10)}`
}

/** Los números de lo que se escribió: se acepta con guiones, puntos o espacios. */
export const soloNumeros = (texto: string) => texto.replace(/[\s.-]/g, '')

/** Qué tiene mal un CUIL escrito, o nada. Es la misma cuenta que hace el servidor con el último número. */
export function problemaDelCuil(texto: string) {
  const cuil = soloNumeros(texto)
  if (!/^\d{11}$/.test(cuil)) return 'El CUIL tiene 11 números.'
  const suma = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2].reduce((total, peso, i) => total + peso * Number(cuil[i]), 0)
  return (11 - (suma % 11)) % 11 === Number(cuil[10]) ? undefined : 'El CUIL no es válido: revisá los números.'
}

const normal = (texto: string) => texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim().replace(/\s+/g, ' ')

/** Los otros clientes que se llaman igual. No quiere decir que sean la misma persona. */
export function homonimos(clientes: ClienteResumen[], nombre: string, propio?: string) {
  const buscado = normal(nombre)
  return buscado ? clientes.filter((cliente) => cliente.id !== propio && normal(cliente.nombre) === buscado) : []
}

/** Busca en el nombre, sin acentos, o en el CUIL si se escribieron números. */
export function buscarClientes(clientes: ClienteResumen[], texto: string) {
  const nombre = normal(texto)
  const numeros = soloNumeros(texto)
  return clientes.filter((cliente) => normal(cliente.nombre).includes(nombre) || (/^\d{3,}$/.test(numeros) && cliente.cuil?.includes(numeros)))
}

export const contiene = (texto: string, parte: string) => normal(texto).includes(normal(parte))
