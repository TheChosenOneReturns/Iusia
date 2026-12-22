import { tasasInteres } from '../intereses/tasasInteres'
import { averageModes, benefits, criteria, moratoriumRegimes, serviceTypes, zonasAustrales } from '../caso/caseLabels'
import { regimeLabels } from '../caso/specialRegime'
import { formatValor, nombreDeRuta } from '../casos/diferencias'
import { beneficiaryLabels, situationLabels } from '../prestaciones/pensionDraft'
import { contributorLabels } from '../prestaciones/incomeBase'
import { formulaNames } from '../../lib/courtIntervals'

/** Los datos con que se pidió un cálculo, para leer en el expediente técnico (E3-07). No calcula ni completa nada. */
export interface Parametros {
  datos: { nombre: string; valor: string }[]
  tablas: { nombre: string; columnas: string[]; filas: string[][] }[]
}

const VALORES: Record<string, string> = {
  ...benefits,
  ...criteria,
  ...averageModes,
  ...serviceTypes,
  ...moratoriumRegimes,
  ...zonasAustrales,
  ...regimeLabels,
  ...formulaNames,
  ...situationLabels,
  ...beneficiaryLabels,
  ...contributorLabels,
  ...Object.fromEntries(Object.entries(tasasInteres).map(([clave, { label }]) => [clave, label])),
  mujer: 'Mujer',
  varon: 'Varón',
  anses: 'ANSES',
  provincial: 'Caja provincial',
  profesional: 'Caja profesional',
  aplicar: 'Se aplica',
  sin_tope: 'No se aplica',
}

/** «general» es el régimen en casi todos los datos, pero no en el aporte. */
const PROPIOS: Record<string, Record<string, string>> = { aporte_inssjp: { general: 'General', ex_autonomo: 'Ex autónomo' } }

/** Un expediente pasa por muchas manos: la fecha de un diagnóstico no se imprime (DESIGN.md §17). */
const DE_SALUD = new Set(['fecha_diagnostico'])

type Objeto = Record<string, unknown>
const esObjeto = (valor: unknown): valor is Objeto => typeof valor === 'object' && valor !== null && !Array.isArray(valor)
const vacio = (valor: unknown) => valor === undefined || valor === null || valor === ''

export function textoDe(valor: unknown, clave: string): string {
  if (DE_SALUD.has(clave)) return 'Informado; no se imprime por ser un dato de salud'
  if (typeof valor === 'string') return PROPIOS[clave]?.[valor] ?? VALORES[valor] ?? formatValor(valor, clave)
  if (Array.isArray(valor)) return valor.length ? valor.map((item) => textoDe(item, clave)).join('; ') : 'Ninguno'
  if (esObjeto(valor)) {
    return Object.entries(valor).filter(([, interno]) => !vacio(interno))
      .map(([interna, interno]) => `${nombreDeRuta(interna)}: ${textoDe(interno, interna)}`).join(', ')
  }
  return formatValor(valor, clave)
}

function tablaDe(nombre: string, filas: Objeto[]) {
  const claves = [...new Set(filas.flatMap((fila) => Object.keys(fila).filter((clave) => !vacio(fila[clave]))))]
  return {
    nombre,
    columnas: claves.map(nombreDeRuta),
    filas: filas.map((fila) => claves.map((clave) => (vacio(fila[clave]) ? '' : textoDe(fila[clave], clave)))),
  }
}

/** `omitir`: lo que ya está mes por mes en otra tabla, o no le dice nada a quien lee. */
export function parametrosDe(solicitud: unknown, omitir: readonly string[] = []): Parametros {
  const salida: Parametros = { datos: [], tablas: [] }
  const recorrer = (objeto: Objeto, prefijo: string) => {
    for (const [clave, valor] of Object.entries(objeto)) {
      if (vacio(valor) || (!prefijo && omitir.includes(clave))) continue
      const ruta = prefijo + clave
      if (Array.isArray(valor) && valor.length > 0 && valor.every(esObjeto)) salida.tablas.push(tablaDe(nombreDeRuta(ruta), valor))
      else if (esObjeto(valor)) recorrer(valor, ruta + '.')
      else salida.datos.push({ nombre: nombreDeRuta(ruta), valor: textoDe(valor, clave) })
    }
  }
  if (esObjeto(solicitud)) recorrer(solicitud, '')
  return salida
}
