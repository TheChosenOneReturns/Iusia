/**
 * Las direcciones que el sitio público no sirve, fijadas al construirlo (`frontend/sitio/astro.config.mjs`):
 * la plataforma, en `PUBLIC_URL_APP`, y la API, en `PUBLIC_URL_API` (el sitio solo le pide `/v1/salud`).
 * Sin valor (las pruebas unitarias), quedan como rutas relativas y la franja de los datos no se pide.
 */
const sinBarraFinal = (url: unknown) => String(url ?? '').replace(/\/+$/, '')

const APP = sinBarraFinal(import.meta.env.PUBLIC_URL_APP)

/** La API pública de Iusia, o vacío si el sitio se construyó sin ella. */
export const URL_API = sinBarraFinal(import.meta.env.PUBLIC_URL_API)

/** Una pantalla de la plataforma: `urlApp('/crear-cuenta')`. */
export function urlApp(ruta: string) {
  return `${APP}${ruta}`
}

/** Ingresar y volver a una pantalla de la plataforma: el acceso lleva ahí con la sesión abierta. */
export function urlIngresar(volver?: string) {
  return volver ? urlApp(`/ingresar?volver=${encodeURIComponent(volver)}`) : urlApp('/ingresar')
}
