// Escribe la Content-Security-Policy del frontend para el Caddyfile.
//   node despliegue/csp.mjs frontend/dist/index.html > csp.caddy
//
// El único script escrito dentro de la página aplica el tema antes de pintar. Se autoriza por su huella, calculada
// sobre la página construida: si alguien lo cambia, la política cambia con él.
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'

// El navegador calcula la huella con saltos de línea simples, aunque el archivo tenga los de Windows.
const pagina = readFileSync(process.argv[2], 'utf8').replace(/\r\n?/g, '\n')
const huellas = [...pagina.matchAll(/<script>([\s\S]*?)<\/script>/g)]
  .map(([, codigo]) => `'sha256-${createHash('sha256').update(codigo).digest('base64')}'`)
if (huellas.length === 0) throw new Error('La página no tiene el script del tema: revisá la política.')

const politica = {
  'default-src': ["'none'"],
  // wasm-unsafe-eval: el lector de fotos (Tesseract) es WebAssembly. No habilita eval.
  'script-src': ["'self'", "'wasm-unsafe-eval'", ...huellas],
  'worker-src': ["'self'", 'blob:'],
  // React y el lector de PDF ponen estilos en los elementos.
  'style-src': ["'self'", "'unsafe-inline'"],
  'img-src': ["'self'", 'data:', 'blob:'],
  'font-src': ["'self'", 'data:'],
  'connect-src': ["'self'"],
  'form-action': ["'self'"],
  'base-uri': ["'none'"],
  'frame-ancestors': ["'none'"],
}
const texto = Object.entries(politica).map(([regla, valores]) => `${regla} ${valores.join(' ')}`).join('; ')
console.log(`header Content-Security-Policy "${texto}"`)
