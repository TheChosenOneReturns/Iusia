import { claveDeResultado, contenidoDe, type Contenido } from '../../lib/casos/contenido'
import { borradorParaAutoguardar, separar } from '../../lib/casos/resultados'
import type { CaseSnapshot } from '../../lib/casos/types'
import { benefits, criteria, moratoriumRegimes, serviceTypes, zonasAustrales } from '../caso/caseLabels'
import { claveDe, formatValor, nombreDeRuta } from './diferencias'

/**
 * Lo que cambió entre lo guardado por otra sesión y lo que hay en pantalla, por sección y para leer (E1-06). Solo
 * pone los valores uno al lado del otro: no calcula ni elige cuál vale.
 */

/** Quién se apartó de la última versión en común: la otra sesión, esta, o las dos. */
export type Lado = 'alla' | 'aca' | 'ambas'

export interface FilaDeCambio {
  nombre: string
  aca: string
  guardado: string
  lado: Lado
}

export interface SeccionDeCambios {
  titulo: string
  lado: Lado
  filas: FilaDeCambio[]
  /** Cambios que no entran en la lista. */
  mas: number
}

const FILAS_VISIBLES = 5

/** Las secciones, en el orden del recorrido. Un campo va a la primera que lo reconoce. */
const SECCIONES: { titulo: string; es: (clave: string) => boolean }[] = [
  { titulo: 'Servicios', es: (c) => c === 'carga.servicios' },
  { titulo: 'Remuneraciones', es: (c) => c === 'carga.remuneraciones' },
  { titulo: 'Carga del caso', es: (c) => c.startsWith('carga.') },
  { titulo: 'Derecho', es: (c) => c.startsWith('derecho.') },
  { titulo: 'Haber inicial', es: (c) => c.startsWith('haber.') || c === claveDeResultado('haber_inicial') },
  { titulo: 'Comparación de criterios', es: (c) => c === claveDeResultado('comparacion') },
  { titulo: 'Retiro por invalidez', es: (c) => c.startsWith('retiro.') || c === claveDeResultado('retiro_invalidez') },
  { titulo: 'Pensión', es: (c) => c.startsWith('pension.') || c === claveDeResultado('pension') },
  { titulo: 'Movilidad', es: (c) => c.startsWith('movilidad.') || c === claveDeResultado('movilidad') },
  { titulo: 'Liquidación', es: (c) => c.startsWith('liquidacion.') || c === claveDeResultado('liquidacion') },
  { titulo: 'Comparativo de escenarios', es: (c) => c.startsWith('comparativo.') },
  { titulo: 'Entrega', es: (c) => c.startsWith('entrega.') },
  { titulo: 'Calculadoras', es: (c) => c.startsWith('calculadoras.') },
  { titulo: 'Otros datos', es: () => true },
]

/** Los campos del formulario que no tienen el nombre de un dato de la API. */
const CAMPOS: Record<string, string> = {
  'derecho.fecha': 'Fecha de evaluación',
  'derecho.prestacion': 'Prestación consultada',
  'carga.nombre': 'Nombre elegido al importar',
  'carga.cliente': 'Cliente',
  'carga.modo': 'Forma de cargar la base',
  'carga.modo_promedio': 'Meses del promedio',
  'carga.promedio': 'Promedio actualizado',
  'carga.promedio_autonomo': 'Promedio de autónomo',
  'carga.fechaSolicitud': 'Fecha de la solicitud',
  'carga.comparar': 'Comparar criterios',
  'retiro.ingreso': 'Ingreso base',
  'pension.ingreso': 'Ingreso base',
  'entrega.recomendacion': 'Recomendación para el cliente',
}

const VALORES: Record<string, string> = {
  ...benefits,
  ...criteria,
  ...serviceTypes,
  ...moratoriumRegimes,
  ...zonasAustrales,
  mujer: 'Mujer',
  varon: 'Varón',
  simulacion: 'Promedio informado',
  mensual: 'Mes a mes',
  ultimas_120_remuneraciones: 'Últimas 120 remuneraciones',
  ultimos_10_anios_calendario: 'Últimos 10 años calendario',
}

/** Datos internos de la pantalla: cambian sin que cambie nada que la persona haya cargado. */
const INTERNOS = new Set(['id', 'marca', 'ruta', 'etiqueta', 'propio', 'siguiente_id', 'base_referencia'])

const esObjeto = (valor: unknown): valor is Record<string, unknown> => typeof valor === 'object' && valor !== null && !Array.isArray(valor)

/** Cada dato simple con su ruta. Una lista suma además cuántas filas tiene. */
function hojas(valor: unknown, ruta: string, salida = new Map<string, unknown>()) {
  if (Array.isArray(valor)) valor.forEach((item, i) => hojas(item, `${ruta}[${i}]`, salida))
  else if (esObjeto(valor)) {
    for (const [clave, interno] of Object.entries(valor)) if (!INTERNOS.has(clave)) hojas(interno, ruta ? `${ruta}.${clave}` : clave, salida)
  } else if (valor !== undefined && valor !== '') salida.set(ruta, valor)
  return salida
}

/** De quién es el cambio de un dato, comparando las dos versiones con la última en común. */
function ladoDe(base: unknown, aca: unknown, guardado: unknown): Lado {
  return aca === base ? 'alla' : guardado === base ? 'aca' : 'ambas'
}

const texto = (valor: unknown, clave: string) => (typeof valor === 'string' && VALORES[valor]) || formatValor(valor, clave)

/** El importe que resume cada resultado, con la versión de datos con que se calculó. */
function resumenDeResultado(entrada: { resultado: Record<string, unknown>; version_datos: string } | undefined, clave: string) {
  if (!entrada) return 'Sin calcular'
  const r = entrada.resultado
  const dentro = (valor: unknown, campo: string) => (esObjeto(valor) ? valor[campo] : undefined)
  const importe = r.haber_inicial ?? r.total_pensiones ?? dentro(r.totales, 'total') ?? dentro(r.result, 'haber_inicial')
    ?? dentro(r.judicial, 'haber_final') ?? dentro(r.legal, 'haber_final')
  return `${importe === undefined ? 'Calculado' : formatValor(importe, clave)} · datos de ${formatValor(entrada.version_datos)}`
}

function filasDe(clave: string, b: unknown, a: unknown, g: unknown, lado: Lado): FilaDeCambio[] {
  if (/\.(resultado|solicitud)$/.test(clave)) {
    if (clave.endsWith('.solicitud')) return []
    const decir = (valor: unknown) => (valor === undefined ? 'Sin calcular' : 'Calculado')
    return [{ nombre: 'Resultado', aca: decir(a), guardado: a !== undefined && g !== undefined ? 'Otro cálculo' : decir(g), lado }]
  }
  const raiz = CAMPOS[clave] ? '' : clave.slice(clave.indexOf('.') + 1)
  const listas = Array.isArray(a) || Array.isArray(g)
  // Los formularios guardan sus datos juntos (`datos`, `borrador`): esa palabra no le dice nada a quien lee.
  const base = listas || ['datos', 'borrador'].includes(raiz) ? '' : raiz
  const [hb, ha, hg] = [hojas(b, base), hojas(a, base), hojas(g, base)]
  const filas = [...new Set([...ha.keys(), ...hg.keys()])].flatMap((ruta): FilaDeCambio[] => {
    if (ha.get(ruta) === hg.get(ruta)) return []
    const dato = claveDe(ruta)
    return [{
      nombre: CAMPOS[clave] ?? nombreDeRuta(ruta), aca: texto(ha.get(ruta), dato), guardado: texto(hg.get(ruta), dato),
      lado: ladoDe(hb.get(ruta), ha.get(ruta), hg.get(ruta)),
    }]
  })
  if (!listas) return filas
  const cuantas = (valor: unknown) => (Array.isArray(valor) ? valor.length : 0)
  if (cuantas(a) === cuantas(g)) return filas
  return [{ nombre: 'Filas cargadas', aca: String(cuantas(a)), guardado: String(cuantas(g)), lado: ladoDe(cuantas(b), cuantas(a), cuantas(g)) }, ...filas]
}

export function compararCaso(base: Contenido, local: CaseSnapshot, vigente: CaseSnapshot): SeccionDeCambios[] {
  const [aca, guardado] = [contenidoDe(local), contenidoDe(vigente)]
  const [campos, camposGuardados] = [local, vigente].map((s) => borradorParaAutoguardar(s, new Set()).fields)
  const [resultados, resultadosGuardados] = [local, vigente].map((s) => separar(s).resultados)
  const distintas = [...new Set([...aca.keys(), ...guardado.keys()])].filter((clave) => aca.get(clave) !== guardado.get(clave))

  return SECCIONES.flatMap(({ titulo, es }, indice) => {
    const claves = distintas.filter((clave) => es(clave) && !SECCIONES.slice(0, indice).some((anterior) => anterior.es(clave)))
    if (claves.length === 0) return []
    const filas = claves.flatMap((clave) => {
      const ladoDelCampo = ladoDe(base.get(clave), aca.get(clave), guardado.get(clave))
      if (!clave.startsWith('resultado:')) {
        const anterior: unknown = base.has(clave) ? JSON.parse(base.get(clave)!) : undefined
        return filasDe(clave, anterior, campos[clave], camposGuardados[clave], ladoDelCampo)
      }
      const etapa = clave.slice('resultado:'.length) as keyof typeof resultados
      return [{
        nombre: 'Resultado',
        aca: resumenDeResultado(resultados[etapa], etapa),
        guardado: resumenDeResultado(resultadosGuardados[etapa], etapa),
        lado: ladoDelCampo,
      }]
    })
    if (filas.length === 0) return []
    const lado = filas.every((fila) => fila.lado === filas[0].lado) ? filas[0].lado : 'ambas'
    return [{ titulo, lado, filas: filas.slice(0, FILAS_VISIBLES), mas: Math.max(0, filas.length - FILAS_VISIBLES) }]
  })
}
