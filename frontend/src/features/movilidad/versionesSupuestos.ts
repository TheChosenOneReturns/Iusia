export const MAX_VERSIONES_SUPUESTOS = 5

export interface VersionSupuestos<T> {
  id: number
  clave: string
  fecha: string
  autor: string
  resumenCambio: string
  datos: T
}

function jsonEstable(valor: unknown): string {
  return JSON.stringify(valor, (_clave, v: unknown) => (
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)))
      : v
  )) ?? 'null'
}

function clonar<T>(valor: T): T {
  return JSON.parse(JSON.stringify(valor)) as T
}

/** Tolera borradores viejos sin historial o valores malformados. */
export function normalizarHistorial<T>(valor: unknown): VersionSupuestos<T>[] {
  if (!Array.isArray(valor)) return []
  return valor
    .filter((item): item is VersionSupuestos<T> => (
      typeof item === 'object'
      && item !== null
      && typeof (item as VersionSupuestos<T>).id === 'number'
      && typeof (item as VersionSupuestos<T>).clave === 'string'
      && typeof (item as VersionSupuestos<T>).fecha === 'string'
      && typeof (item as VersionSupuestos<T>).autor === 'string'
      && typeof (item as VersionSupuestos<T>).resumenCambio === 'string'
      && 'datos' in item
    ))
    .slice(0, MAX_VERSIONES_SUPUESTOS)
}

/**
 * Conserva la versión previa de los supuestos al cambiar una excepción o parámetro.
 * No duplica entradas en ráfagas de edición sobre la misma clave (`!nuevaRonda`).
 */
export function registrarCambioSupuesto<T>(
  historialActual: readonly VersionSupuestos<T>[] | undefined,
  opciones: {
    clave: string
    resumenCambio: string
    anterior: T
    actual: T
    autor: string
    fecha?: string
    nuevaRonda?: boolean
  },
): VersionSupuestos<T>[] {
  const historial = normalizarHistorial<T>(historialActual)
  const firmaAnterior = jsonEstable(opciones.anterior)
  const firmaActual = jsonEstable(opciones.actual)
  if (firmaAnterior === firmaActual) return historial

  const fecha = opciones.fecha ?? new Date().toISOString()
  if (!opciones.nuevaRonda && historial[0]?.clave === opciones.clave) {
    if (jsonEstable(historial[0].datos) === firmaActual) {
      return historial.slice(1)
    }
    const [primera, ...resto] = historial
    return [{ ...primera, fecha, autor: opciones.autor, resumenCambio: opciones.resumenCambio }, ...resto]
  }

  const nextId = Math.max(0, ...historial.map((item) => item.id)) + 1
  const entrada: VersionSupuestos<T> = {
    id: nextId,
    clave: opciones.clave,
    fecha,
    autor: opciones.autor,
    resumenCambio: opciones.resumenCambio,
    datos: clonar(opciones.anterior),
  }
  return [entrada, ...historial].slice(0, MAX_VERSIONES_SUPUESTOS)
}

/**
 * Restaura una versión previa y guarda el estado actual como nueva versión previa para que sea reversible.
 */
export function restaurarVersionSupuesto<T>(
  historialActual: readonly VersionSupuestos<T>[] | undefined,
  id: number,
  opciones: { actual: T; autor: string; fecha?: string },
): { datos: T; historial: VersionSupuestos<T>[] } | undefined {
  const historial = normalizarHistorial<T>(historialActual)
  const encontrada = historial.find((item) => item.id === id)
  if (!encontrada) return undefined

  const datos = clonar(encontrada.datos)
  const siguienteHistorial = registrarCambioSupuesto(historial, {
    clave: 'restauracion',
    resumenCambio: `Supuestos antes de restaurar: ${encontrada.resumenCambio}`,
    anterior: opciones.actual,
    actual: datos,
    autor: opciones.autor,
    fecha: opciones.fecha,
    nuevaRonda: true,
  })
  return { datos, historial: siguienteHistorial }
}

export function ultimoCambioPorClave<T>(
  historialActual: readonly VersionSupuestos<T>[] | undefined,
  clave: string,
): { autor: string; fecha: string } | undefined {
  const item = normalizarHistorial<T>(historialActual).find((entry) => entry.clave === clave)
  return item ? { autor: item.autor, fecha: item.fecha } : undefined
}
