/**
 * Arma la presentación comercial de Iusia en PDF, con las capturas de `capturar.mjs` y `papeles.py`.
 *   node docs/presentacion/armar.mjs <carpeta de capturas> <salida.pdf>
 * El contacto se pasa con CONTACTO="…"; si falta, el cierre va sin él.
 */
import { createRequire } from 'node:module'
import { readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { paginas } from './paginas.mjs'

const aca = fileURLToPath(new URL('.', import.meta.url))
const frontend = resolve(aca, '../../frontend')
const require = createRequire(join(frontend, 'package.json'))
const { chromium } = require('@playwright/test')
const [, , capturas, salida] = process.argv

/**
 * Un grabado de la casa, adentro de la página: en el PDF queda en líneas, no en puntos. Las cuatro láminas son solo de acá.
 * La tapa lleva el palacio del sitio, con el templo al medio; el de la aplicación lo tiene a la izquierda, para el acceso.
 */
const rutaDe = (nombre) => {
  if (nombre.startsWith('laminas/')) return join(aca, `${nombre}.svg`)
  if (nombre === 'palacio') return join(aca, '..', '..', 'sitio', 'src', 'grabados', 'palacio.svg')
  return join(frontend, `src/assets/grabados/${nombre}.svg`)
}
const grabado = (nombre, clase = '', encaje = 'xMidYMid meet') => readFileSync(rutaDe(nombre), 'utf8')
  .replace('<svg ', `<svg class="grabado ${clase}" preserveAspectRatio="${encaje}" aria-hidden="true" `).replace('stroke="#000"', 'stroke="currentColor"')
/** Una captura de la aplicación. `corte` saca de cada borde ese porcentaje: arriba, derecha, abajo, izquierda. */
const foto = (nombre, texto, { clase = '', corte } = {}) => `<img class="foto ${clase}" src="${pathToFileURL(join(capturas, `${nombre}.jpg`))}" alt="${texto}"${corte ? ` style="object-view-box:inset(${corte.map((n) => `${n}%`).join(' ')})"` : ''}>`
const fuente = (paquete, archivo) => pathToFileURL(join(frontend, 'node_modules', paquete, 'files', archivo))
const letras = [
  ['Newsreader', fuente('@fontsource-variable/newsreader', 'newsreader-latin-wght-normal.woff2'), '200 800'],
  ['Plex', fuente('@fontsource/ibm-plex-sans', 'ibm-plex-sans-latin-400-normal.woff2'), '400'],
  ['Plex', fuente('@fontsource/ibm-plex-sans', 'ibm-plex-sans-latin-500-normal.woff2'), '500'],
  ['Plex', fuente('@fontsource/ibm-plex-sans', 'ibm-plex-sans-latin-600-normal.woff2'), '600'],
].map(([familia, url, peso]) => `@font-face{font-family:${familia};src:url("${url}") format("woff2");font-weight:${peso}}`).join('\n')

const html = `<!doctype html><html lang="es-AR"><head><meta charset="utf-8"><title>Iusia: cálculo previsional que se defiende número por número</title>
<style>${letras}\n${readFileSync(join(aca, 'presentacion.css'), 'utf8')}</style></head><body>${paginas({ grabado, foto, contacto: process.env.CONTACTO })}</body></html>`
const pagina = salida.replace(/\.pdf$/, '.html')
writeFileSync(pagina, html)

const navegador = await chromium.launch({ channel: 'chrome' })
const hoja = await navegador.newPage()
await hoja.goto(String(pathToFileURL(resolve(pagina))))
await hoja.evaluate(() => document.fonts.ready)
/** Nada se sale de su hoja ni queda sin cargar. */
const fallas = await hoja.evaluate(() => [
  ...[...document.images].filter((i) => !i.naturalWidth).map((i) => `sin imagen: ${i.alt}`),
  ...[...document.querySelectorAll('.hoja')].flatMap((h, n) => {
    const limite = h.getBoundingClientRect()
    const textos = [...h.querySelectorAll('h1,h2,h3,p,li')].filter((e) => !e.querySelector('h3,p')).map((e) => {
      const rango = document.createRange()
      rango.selectNodeContents(e)
      return { texto: e.textContent.trim().slice(0, 45), cajas: [...rango.getClientRects()], tapado: e.closest('.pasos, .aparte') }
    })
    const salidas = [...textos, ...[...h.querySelectorAll('.foto:not(.puede-salir)')].map((e) => ({ texto: e.alt.slice(0, 45), cajas: [e.getBoundingClientRect()] }))]
      .filter(({ cajas }) => cajas.some((r) => r.bottom > limite.bottom - 20 || r.right > limite.right - 8 || r.left < limite.left + 8))
      .map(({ texto }) => `hoja ${n + 1}: se sale «${texto}»`)
    // El trazo pasa por los márgenes o por detrás de las fotos, nunca por arriba de un texto.
    const camino = h.querySelector('.trazo path')
    const cruces = new Set()
    for (let i = 0; i <= 600; i += 1) {
      const p = camino.getPointAtLength(camino.getTotalLength() * i / 600)
      const [x, y] = [p.x + limite.left, p.y + limite.top]
      for (const { texto, cajas, tapado } of textos) if (!tapado && cajas.some((r) => x > r.left - 3 && x < r.right + 3 && y > r.top + 4 && y < r.bottom - 4)) cruces.add(`hoja ${n + 1}: el trazo cruza «${texto}»`)
    }
    return [...salidas, ...cruces]
  }),
])
if (fallas.length) console.log(fallas.join('\n'))
await hoja.pdf({ path: salida, preferCSSPageSize: true, printBackground: true, tagged: true, outline: true })
await navegador.close()
