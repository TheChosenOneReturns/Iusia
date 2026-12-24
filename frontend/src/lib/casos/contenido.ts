import { borradorParaAutoguardar, separar } from './resultados'
import type { CaseSnapshot } from './types'

/**
 * Qué cambió de un caso (E1-06): su contenido por campo, para saber si hay algo que guardar y si otra sesión tocó
 * algo que acá es distinto. No entra lo que solo dice dónde está parada la persona ni lo que se deduce de la carga.
 */

/** Dónde quedó la persona en cada pantalla: cambia al mirar un caso, sin que cambie el caso. */
export const POSICION: ReadonlySet<string> = new Set(['carga.paso', 'derecho.paso', 'retiro.paso', 'liquidacion.paso', 'calculadoras.vista'])
/** Se arma con la carga al revisarla: si la carga es la misma, no es otro cambio. */
const DERIVADOS = new Set(['carga.solicitud', 'carga.importacion'])

/** Cada campo del borrador y cada resultado (`resultado:etapa`), con su firma. */
export type Contenido = ReadonlyMap<string, string>

/** JSON con las claves ordenadas: el servidor puede devolverlas en otro orden. */
export function firmaEstable(valor: unknown): string {
  return JSON.stringify(valor, (_clave, v: unknown) => (
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)))
      : v
  )) ?? 'null'
}

export const claveDeResultado = (etapa: string) => `resultado:${etapa}`

export function contenidoDe(snapshot: CaseSnapshot): Contenido {
  const contenido = new Map<string, string>()
  for (const [clave, valor] of Object.entries(borradorParaAutoguardar(snapshot, new Set()).fields)) {
    if (valor !== undefined && !POSICION.has(clave) && !DERIVADOS.has(clave)) contenido.set(clave, firmaEstable(valor))
  }
  for (const [etapa, resultado] of Object.entries(separar(snapshot).resultados)) {
    contenido.set(claveDeResultado(etapa), firmaEstable(resultado))
  }
  return contenido
}

/**
 * Firma del borrador para el autoguardado: si no cambia, no hay nada que mandar. Sin los resultados, que se guardan
 * con «Guardar», ni los valores iniciales que nadie tocó. Cuenta las etapas que no salen de un resultado.
 */
export function firmaDelBorrador(snapshot: CaseSnapshot, iniciales: ReadonlySet<string> = new Set()) {
  const { fields, stages } = borradorParaAutoguardar(snapshot, new Set())
  const propios = Object.entries(fields).filter(([clave, valor]) => valor !== undefined && !POSICION.has(clave) && !iniciales.has(clave))
  return firmaEstable([Object.fromEntries(propios), Object.keys(stages).sort()])
}

/**
 * Lo que otra sesión cambió y acá es distinto: guardar encima lo borraría. Vacío si solo cambió el registro (el
 * nombre, el archivo), si los dos hicieron lo mismo o si lo guardado es un envío propio que se cortó (`enviado`).
 */
export function pisadas({ base, vigente, local, enviado }: { base: Contenido; vigente: Contenido; local: Contenido; enviado?: Contenido }) {
  return [...new Set([...base.keys(), ...vigente.keys()])].filter((clave) => {
    const guardado = vigente.get(clave)
    return guardado !== base.get(clave) && guardado !== local.get(clave) && (!enviado || guardado !== enviado.get(clave))
  })
}
