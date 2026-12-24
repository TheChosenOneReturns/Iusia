// Revisa el sitio construido (dist) para los buscadores, sin dependencias: cada página indexable tiene un solo
// h1, título, descripción de hasta 160 caracteres, dirección canónica, lang="es-AR" y datos estructurados que se
// pueden leer; robots.txt apunta al sitemap y el sitemap lista cada página; ningún enlace interno queda roto y cada
// imagen tiene su texto. Sale con 1 si algo falla.
// Uso: npm run build && npm run revisar
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const DIST = fileURLToPath(new URL('../dist', import.meta.url))
const fallas = []
const falla = (pagina, mensaje) => fallas.push(`${pagina}: ${mensaje}`)

if (!existsSync(DIST)) {
  console.error('No existe dist: corré antes npm run build.')
  process.exit(1)
}

function paginas(dir) {
  return readdirSync(dir).flatMap((nombre) => {
    const ruta = join(dir, nombre)
    if (statSync(ruta).isDirectory()) return paginas(ruta)
    return nombre.endsWith('.html') ? [ruta] : []
  })
}

/** La dirección de una página construida: dist/funciones/movilidad/index.html es /funciones/movilidad/. */
function direccion(archivo) {
  const ruta = relative(DIST, archivo).split(sep).join('/')
  if (ruta === '404.html') return '/404/'
  return `/${ruta.replace(/index\.html$/, '')}`
}

const atributo = (etiqueta, nombre) => etiqueta.match(new RegExp(`${nombre}="([^"]*)"`))?.[1]
const direcciones = []
const enlaces = []
const anclas = new Map()

for (const archivo of paginas(DIST)) {
  const html = readFileSync(archivo, 'utf8')
  const ruta = direccion(archivo)
  const noindex = /<meta name="robots" content="noindex"/.test(html)
  if (!noindex) direcciones.push(ruta)
  anclas.set(ruta, new Set([...html.matchAll(/\sid="([^"]+)"/g)].map(([, id]) => id)))
  for (const [, href] of html.matchAll(/<a\s[^>]*href="([^"]+)"/g)) if (/^[/#]/.test(href)) enlaces.push([ruta, href])
  for (const [imagen] of html.matchAll(/<img\s[^>]*>/g)) if (!/\salt(=|\s|>)/.test(imagen)) falla(ruta, `una imagen no tiene alt: ${imagen.slice(0, 90)}`)

  if (!/<html lang="es-AR"/.test(html)) falla(ruta, 'falta lang="es-AR"')
  const h1 = html.match(/<h1[\s>]/g)?.length ?? 0
  if (h1 !== 1) falla(ruta, `tiene ${h1} h1`)
  const titulo = html.match(/<title>([^<]*)<\/title>/)?.[1]
  if (!titulo) falla(ruta, 'falta el título')

  const descripcion = atributo(html.match(/<meta name="description"[^>]*>/)?.[0] ?? '', 'content')
  if (!descripcion) falla(ruta, 'falta la descripción')
  else if (descripcion.length > 160) falla(ruta, `la descripción tiene ${descripcion.length} caracteres`)

  if (!noindex) {
    const canonica = atributo(html.match(/<link rel="canonical"[^>]*>/)?.[0] ?? '', 'href')
    if (!canonica) falla(ruta, 'falta la dirección canónica')
    else if (new URL(canonica).pathname !== ruta) falla(ruta, `la canónica apunta a ${canonica}`)
  }

  const datos = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(([, json]) => json)
  if (datos.length === 0) falla(ruta, 'no tiene datos estructurados')
  for (const json of datos) {
    try {
      const dato = JSON.parse(json)
      if (dato['@context'] !== 'https://schema.org') falla(ruta, `datos estructurados sin @context: ${json.slice(0, 60)}`)
      if ('offers' in dato || 'aggregateRating' in dato) falla(ruta, 'los datos estructurados no pueden tener precios ni calificaciones')
    } catch {
      falla(ruta, `datos estructurados que no se leen: ${json.slice(0, 60)}`)
    }
  }

  // Los identificadores de la página no se repiten.
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map(([, id]) => id)
  const repetidos = [...new Set(ids.filter((id, indice) => ids.indexOf(id) !== indice))]
  if (repetidos.length > 0) falla(ruta, `ids repetidos: ${repetidos.join(', ')}`)
}

for (const [pagina, href] of new Set(enlaces)) {
  const [ruta, ancla] = href.split('#')
  const destino = ruta || pagina
  if (!anclas.has(destino)) falla(pagina, `el enlace ${href} no lleva a ninguna página`)
  else if (ancla && !anclas.get(destino).has(ancla)) falla(pagina, `el enlace ${href} no encuentra su lugar`)
}

const robots = existsSync(join(DIST, 'robots.txt')) ? readFileSync(join(DIST, 'robots.txt'), 'utf8') : ''
if (!/^Sitemap: https?:\/\/\S+\/sitemap-index\.xml$/m.test(robots)) falla('/robots.txt', 'no apunta al sitemap')
if (/Disallow: \/\s*$/m.test(robots)) falla('/robots.txt', 'no deja indexar el sitio')

const mapas = readdirSync(DIST).filter((nombre) => /^sitemap-\d+\.xml$/.test(nombre))
const sitemap = mapas.map((nombre) => readFileSync(join(DIST, nombre), 'utf8')).join('\n')
if (!existsSync(join(DIST, 'sitemap-index.xml'))) falla('/sitemap-index.xml', 'no existe')
for (const ruta of direcciones) {
  if (!sitemap.includes(`${ruta}</loc>`)) falla('/sitemap', `no lista ${ruta}`)
}
if (sitemap.includes('/404/')) falla('/sitemap', 'lista la página 404')

if (fallas.length > 0) {
  console.error(`El sitio tiene ${fallas.length} ${fallas.length === 1 ? 'problema' : 'problemas'}:\n- ${fallas.join('\n- ')}`)
  process.exit(1)
}
console.log(`Sitio revisado: ${direcciones.length} páginas indexables, robots.txt y sitemap en orden.`)
