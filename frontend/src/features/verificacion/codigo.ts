import type { components } from '../../api/schema'

type Verificacion = components['schemas']['VerificacionConstancia']
type ClavePublica = components['schemas']['ClavePublica']

/** Lo que se escribe a mano: mayúsculas, sin espacios, y el guion antes de los 8 caracteres de control. */
export function normalizarCodigo(texto: string) {
  const limpio = texto.toUpperCase().replace(/[^A-Z0-9]/g, '')
  return limpio.length > 8 ? `${limpio.slice(0, -8)}-${limpio.slice(-8)}` : limpio
}

const bytesDeBase64 = (texto: string) => Uint8Array.from(atob(texto.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(texto.length / 4) * 4, '=')), (c) => c.charCodeAt(0))
const bytesDeHex = (hex: string) => Uint8Array.from(hex.match(/../g) ?? [], (par) => parseInt(par, 16))

/**
 * Comprueba la firma Ed25519 en el navegador, sin confiar en el servidor: la firma es de los 32 bytes de
 * `huella_registro`, con la clave pública de `/v1/constancias/clave-publica`. `null` si el navegador no sabe Ed25519.
 */
export async function firmaEnElNavegador(verificacion: Pick<Verificacion, 'huella_registro' | 'firma'>, clave: Pick<ClavePublica, 'clave'>) {
  try {
    const subtle = globalThis.crypto?.subtle
    if (!subtle) return null
    const publica = await subtle.importKey('raw', bytesDeBase64(clave.clave), { name: 'Ed25519' }, false, ['verify'])
    return await subtle.verify({ name: 'Ed25519' }, publica, bytesDeBase64(verificacion.firma.replace(/^ed25519:/, '')), bytesDeHex(verificacion.huella_registro.replace(/^sha256:/, '')))
  } catch {
    return null
  }
}
