// Escribe la Content-Security-Policy de la aplicación o de la presentación para el Caddyfile.
//   node despliegue/csp.mjs frontend/dist/index.html > csp.caddy
//   node despliegue/csp.mjs sitio/dist > csp-sitio.caddy
//
// Lo escrito dentro de una página (el tema antes de pintar, los guiones cortos de la presentación) se autoriza por su
// huella, calculada sobre lo construido: si alguien lo cambia, la política cambia con él.
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

const origen = process.argv[2]
const esPresentacion = statSync(origen).isDirectory()
const paginas = esPresentacion
  ? readdirSync(origen, { recursive: true }).map(String).filter((ruta) => ruta.endsWith('.html')).map((ruta) => join(origen, ruta))
  : [origen]

const huellas = new Set()
for (const ruta of paginas) {
  // El navegador calcula la huella con saltos de línea simples, aunque el archivo tenga los de Windows.
  const pagina = readFileSync(ruta, 'utf8').replace(/\r\n?/g, '\n')
  // Los datos para buscadores (`application/ld+json`) no se ejecutan: no llevan huella.
  for (const [, codigo] of pagina.matchAll(/<script(?: type="module")?>([\s\S]*?)<\/script>/g)) {
    huellas.add(`'sha256-${createHash('sha256').update(codigo).digest('base64')}'`)
  }
}
if (huellas.size === 0) throw new Error(`No hay código escrito en ${origen}: revisá la política.`)

const politica = {
  'default-src': ["'none'"],
  // wasm-unsafe-eval: el lector de fotos (Tesseract) es WebAssembly. No habilita eval. La presentación no lo usa.
  'script-src': ["'self'", ...(esPresentacion ? [] : ["'wasm-unsafe-eval'"]), ...[...huellas].sort()],
  ...(esPresentacion ? {} : { 'worker-src': ["'self'"] }),
  // React, el lector de PDF y la presentación ponen estilos en los elementos.
  'style-src': ["'self'", "'unsafe-inline'"],
  'img-src': ["'self'", 'data:', ...(esPresentacion ? [] : ['blob:'])],
  'font-src': ["'self'"],
  'connect-src': ["'self'"],
  'form-action': ["'self'"],
  'base-uri': ["'none'"],
  'frame-ancestors': ["'none'"],
}
const texto = Object.entries(politica).map(([regla, valores]) => `${regla} ${valores.join(' ')}`).join('; ')
console.log(`header Content-Security-Policy "${texto}"`)
