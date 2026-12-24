/** Comprueba una firma Ed25519 en el navegador, con la clave pública y sin pedirle nada a nadie. */
const deBase64 = (texto: string) => Uint8Array.from(atob(texto.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(texto.length / 4) * 4, '=')), (c) => c.charCodeAt(0))
const deHex = (hex: string) => Uint8Array.from(hex.match(/../g) ?? [], (par) => parseInt(par, 16))

/** `null` si el navegador no sabe comprobar Ed25519. */
export async function firmaValida({ huella, firma, clave }: { huella: string; firma: string; clave: string }): Promise<boolean | null> {
  try {
    const publica = await crypto.subtle.importKey('raw', deBase64(clave), { name: 'Ed25519' }, false, ['verify'])
    return await crypto.subtle.verify({ name: 'Ed25519' }, publica, deBase64(firma), deHex(huella))
  } catch {
    return null
  }
}
