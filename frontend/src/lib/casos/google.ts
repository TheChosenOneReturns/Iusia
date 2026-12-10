/**
 * Ingreso con Google (contrato T-88). El navegador va a Google y vuelve por redirecciones; acá van las piezas que
 * comparten el acceso, el reingreso y la ventana aparte.
 */

/** La ruta del frontend a la que vuelve la ventana aparte del reingreso: avisa a la pestaña y se cierra. */
export const RUTA_VENTANA_GOOGLE = '/ingreso-google'

/** El canal por el que la ventana aparte avisa. `window.opener` no sirve: la pantalla de Google lo corta (COOP). */
export const CANAL_GOOGLE = 'iusia-ingreso-google'

export type AvisoGoogle = { ok: true } | { ok: false; codigo: string }

/** Los códigos de `ErrorIngresoGoogle` que el servidor deja en `/ingresar#error=…`, con lo que se le dice a la persona. */
const mensajes: Record<string, string> = {
  GOOGLE_CANCELADO: 'Cancelaste el ingreso con Google. Podés volver a intentarlo o ingresar con tu correo.',
  GOOGLE_ESTADO_INVALIDO: 'El ingreso con Google venció o empezó en otra pestaña. Volvé a intentarlo desde acá.',
  GOOGLE_CORREO_SIN_VERIFICAR: 'Google no confirma que ese correo sea tuyo. Verificalo en tu cuenta de Google o ingresá con tu correo y contraseña.',
  GOOGLE_FALLO: 'No pudimos completar el ingreso con Google. Volvé a intentarlo en unos minutos.',
  DEMASIADOS_INTENTOS: 'Demasiados intentos seguidos. Esperá unos minutos y volvé a probar.',
}

export function mensajeErrorGoogle(codigo: string) {
  return mensajes[codigo] ?? mensajes.GOOGLE_FALLO
}

/** El código del fragmento `#error=…`, si vino. */
export function errorDelFragmento(hash: string) {
  return new URLSearchParams(hash.replace(/^#/, '')).get('error')
}

/** La ventana aparte avisa a la pestaña que la abrió. Sin `BroadcastChannel` (navegadores viejos), no avisa. */
export function avisarALaPestana(aviso: AvisoGoogle) {
  if (typeof BroadcastChannel !== 'function') return
  const canal = new BroadcastChannel(CANAL_GOOGLE)
  canal.postMessage(aviso)
  canal.close()
}

/** Espera el aviso de la ventana aparte. Se corta con `cancelar`. */
export function esperarAviso(cancelar?: AbortSignal): Promise<AvisoGoogle> {
  return new Promise((resolve, reject) => {
    if (typeof BroadcastChannel !== 'function') {
      reject(new Error('Este navegador no puede esperar la ventana de Google.'))
      return
    }
    const canal = new BroadcastChannel(CANAL_GOOGLE)
    const terminar = () => canal.close()
    canal.onmessage = (event: MessageEvent<AvisoGoogle>) => {
      terminar()
      resolve(event.data)
    }
    cancelar?.addEventListener('abort', () => {
      terminar()
      reject(new DOMException('Cancelado', 'AbortError'))
    }, { once: true })
  })
}
