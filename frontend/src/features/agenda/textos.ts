import type { OrigenFecha, SituacionTarea, Tarea } from '../../lib/casos/types'

/** De dónde sale la fecha, según quien la puso. El orden es el del formulario. */
export const origenes: Record<OrigenFecha, string> = {
  notificacion: 'Una notificación o cédula',
  expediente: 'El expediente',
  turno: 'Un turno o una audiencia',
  estudio: 'La eligió el estudio',
}

export type Grupo = Exclude<SituacionTarea, 'hecha'>
export const grupos: Record<Grupo, string> = {
  vencida: 'Vencidas',
  hoy: 'Para hoy',
  proxima: 'En los próximos 7 días',
  mas_adelante: 'Más adelante',
  sin_fecha: 'Sin fecha',
}

const enUtc = (iso: string) => Date.parse(`${iso}T00:00:00Z`)
const relativo = new Intl.RelativeTimeFormat('es-AR', { numeric: 'auto' })
const conDia = new Intl.DateTimeFormat('es-AR', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })

/** «lun, 21 dic 2026»: con el día de la semana, para notar un vencimiento en fin de semana. */
export const fechaConDia = (iso: string) => conDia.format(enUtc(iso))

/** «Venció ayer», «Vence hoy», «Vence en 5 días». Las dos fechas son de la API: `hoy` es el día en Argentina. */
export function cuandoVence(fecha: string, hoy: string) {
  const dias = Math.round((enUtc(fecha) - enUtc(hoy)) / 86_400_000)
  return `${dias < 0 ? 'Venció' : 'Vence'} ${relativo.format(dias, 'day')}`
}

/** El orden de la API para lo pendiente: por fecha, y al final lo que no la tiene. */
export function porVencimiento(a: Tarea, b: Tarea) {
  const [x, y] = [a.vencimiento?.fecha ?? '9999', b.vencimiento?.fecha ?? '9999']
  return x.localeCompare(y) || a.creada.localeCompare(b.creada) || a.id.localeCompare(b.id)
}

export const cuantas = (cantidad: number, una: string, varias: string) => `${cantidad} ${cantidad === 1 ? una : varias}`
