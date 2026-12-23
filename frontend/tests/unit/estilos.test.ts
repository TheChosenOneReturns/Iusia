import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * Las hojas de `src/styles/` (ver `src/index.css`). Las del arranque se cargan siempre; las demás viajan con los
 * componentes que las importan. Acá se controla que ninguna pantalla nombre una clase sin traer su hoja: a simple vista
 * no se nota, porque la hoja puede haber llegado antes con otra pantalla.
 */
const src = resolve('src')
const estilos = join(src, 'styles')
const leer = (ruta: string) => readFileSync(ruta, 'utf8')
const sinComentarios = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '')

const archivos = (carpeta: string): string[] => readdirSync(carpeta, { withFileTypes: true })
  .flatMap((e) => (e.isDirectory() ? archivos(join(carpeta, e.name)) : [join(carpeta, e.name)]))

interface Modulo { fijas: string[]; diferidas: string[]; palabras: Set<string> }

function resolver(desde: string, a: string) {
  const base = resolve(dirname(desde), a.replace(/\?.*$/, ''))
  return ['', '.ts', '.tsx'].map((fin) => base + fin).find((ruta) => existsSync(ruta) && statSync(ruta).isFile())
}

function leerModulo(ruta: string): Modulo {
  const codigo = leer(ruta)
  const rutas = (expresion: RegExp) => [...codigo.matchAll(expresion)].map((m) => resolver(ruta, m[1])).filter((r) => r !== undefined)
  // Una clase va siempre adentro de un texto. Con un punto o un numeral adelante es un selector que la busca (la guía), no quien la usa.
  const textos = codigo.match(/'[^'\n]*'|"[^"\n]*"|`[^`]*`/g) ?? []
  return {
    fijas: rutas(/^(?:import|export)(?! type)(?:[^'"]*? from)? ?['"](\.[^'"]+)['"]/gm),
    diferidas: rutas(/import\(['"](\.[^'"]+)['"]\)/g),
    palabras: new Set(textos.flatMap((t) => t.match(/(?<![.#\w-])[a-z][\w-]*/g) ?? [])),
  }
}

const modulos = new Map(archivos(src).filter((r) => /\.tsx?$/.test(r) && !r.endsWith('.d.ts')).map((r) => [r, leerModulo(r)]))

/** Lo que llega junto con un módulo: él y todo lo que importa de forma fija. */
function conLoQueTrae(inicio: string) {
  const visto = new Set<string>()
  const pila = [inicio]
  for (let ruta = pila.pop(); ruta; ruta = pila.pop()) {
    if (visto.has(ruta)) continue
    visto.add(ruta)
    pila.push(...(modulos.get(ruta)?.fijas ?? []))
  }
  return visto
}

const delArranque = [...leer(join(src, 'index.css')).matchAll(/@import "\.\/styles\/([\w-]+)\.css";/g)].map((m) => m[1])
const todas = readdirSync(estilos).map((archivo) => basename(archivo, '.css'))
const diferidas = todas.filter((hoja) => !delArranque.includes(hoja))
/** Las clases que pide cada selector de una hoja. Solo con guion: las de una palabra («tarea») también están en los textos. */
const selectoresDe = (hoja: string) => [...sinComentarios(leer(join(estilos, `${hoja}.css`))).matchAll(/([^{};]+)\{/g)]
  .filter(([, selector]) => !selector.trim().startsWith('@'))
  .flatMap(([, selector]) => selector.replace(/:not\((?:[^()]|\([^()]*\))*\)/g, '').split(/,(?![^(]*\))/))
  .map((selector) => [...selector.matchAll(/\.([a-z]\w*-[\w-]+)/g)].map((m) => m[1]))
  .filter((clases) => clases.some((clase) => !clase.startsWith('is-')))

describe('Las hojas de estilo', () => {
  it('cada una se carga: en el arranque o con un componente', () => {
    expect(delArranque.filter((hoja) => !todas.includes(hoja))).toEqual([])
    const importadas = new Set([...modulos.values()].flatMap((m) => m.fijas).filter((r) => r.startsWith(estilos)).map((r) => basename(r, '.css')))
    expect(diferidas.filter((hoja) => !importadas.has(hoja))).toEqual([])
    expect(delArranque.filter((hoja) => importadas.has(hoja))).toEqual([])
  })

  it('el marco no trae hojas de pantalla: la que hace falta siempre va en index.css', () => {
    expect([...conLoQueTrae(join(src, 'main.tsx'))].filter((ruta) => ruta.startsWith(estilos))).toEqual([])
  })

  it('cada pantalla trae las hojas de las clases que nombra', () => {
    const hojas = diferidas.map((hoja) => ({ hoja, ruta: join(estilos, `${hoja}.css`), selectores: selectoresDe(hoja) }))
    const delMarco = conLoQueTrae(join(src, 'main.tsx'))
    const pantallas = new Set([...modulos.values()].flatMap((m) => m.diferidas))
    const faltan = new Set<string>()
    for (const pantalla of [join(src, 'main.tsx'), ...pantallas]) {
      const trae = conLoQueTrae(pantalla)
      const nombra = (clase: string, donde: Set<string>) => [...donde].some((ruta) => modulos.get(ruta)?.palabras.has(clase))
      for (const { hoja, ruta, selectores } of hojas) {
        if (trae.has(ruta)) continue
        for (const clases of selectores) {
          if (clases.some((c) => nombra(c, trae)) && clases.every((c) => nombra(c, trae) || nombra(c, delMarco))) {
            faltan.add(`${basename(pantalla)} usa «${clases.join(' ')}» sin importar styles/${hoja}.css`)
          }
        }
      }
    }
    expect([...faltan]).toEqual([])
  })
})
