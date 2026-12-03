/**
 * Token de los enlaces de los correos (`/verificar#token=…`, `/recuperar#token=…` e `/invitacion#token=…`). Va en
 * el fragmento para que no llegue a ningún servidor; se lee una vez, queda solo en esta memoria y la pantalla lo
 * saca de la barra. Así sobrevive a ingresar y volver (la invitación de alguien que ya tiene cuenta) sin pasar por
 * la URL.
 */

export type RutaDeEnlace = 'verificar' | 'recuperar' | 'invitacion'

const pendientes = new Map<RutaDeEnlace, string>()

/** El token del fragmento (`location.hash`), si vino; si no, el que quedó en memoria. */
export function tokenDelEnlace(ruta: RutaDeEnlace, hash: string): string | null {
  const token = new URLSearchParams(hash.replace(/^#/, '')).get('token')
  if (token) pendientes.set(ruta, token)
  return pendientes.get(ruta) ?? null
}

/** El token ya se usó: no queda en memoria. */
export function olvidarToken(ruta: RutaDeEnlace) {
  pendientes.delete(ruta)
}
