import type { components } from '../../api/schema'
import { importeDePlanilla } from '../../lib/readCsvRows'
import { initialRegimeDraft, normalizeRegimeDraft, positiveMoney, usesLimit, type RegimeDraft, type SpecialRegime } from '../caso/specialRegime'

type Schemas = components['schemas']
export type Caso = Schemas['HaberInicialSolicitud']
export type EncuadreSolicitud = Schemas['EncuadreSolicitud']
export type EncuadreResultado = Schemas['EncuadreResultado']
export type Via = Schemas['ViaEncuadre']
export type CodigoDeVia = Schemas['CodigoDeVia']
type DatosDelRegimen = Schemas['RegimenEspecialSolicitud']

/** Lo que la pantalla pregunta de cada régimen: la base de su haber y, en investigadores, los últimos 5 años en el país. */
export interface DatosCargados { base: string; pais: '' | 'si' | 'no' }
export type EncuadreBorrador = Partial<Record<SpecialRegime, DatosCargados>>
export const sinDatos: DatosCargados = { base: '', pais: '' }

const ORDEN: SpecialRegime[] = ['docente', 'docente_universitario', 'investigador', 'magistrado', 'servicio_exterior']

/** El régimen que ya se cargó completo en su paso: sus datos viajan como están y no se preguntan de nuevo. */
export const regimenDeLaCarga = ({ regimen }: Caso) => regimen && regimen !== 'general' ? regimen : undefined

/** Los regímenes especiales con algún servicio marcado o elegidos en la carga. */
export function regimenesDelCaso(caso: Caso): SpecialRegime[] {
  const presentes = new Set([regimenDeLaCarga(caso), ...caso.servicios.map(({ regimen_especial }) => regimen_especial)])
  return ORDEN.filter((regimen) => presentes.has(regimen))
}

/** Servicios en la universidad y en otro régimen especial, con la base de los dos: solo elige el ejemplo de la demostración. */
export function dosRegimenesConLaUniversidad({ servicios, regimenes }: EncuadreSolicitud) {
  const marcados = new Set(servicios.flatMap(({ regimen_especial }) => regimen_especial ?? []))
  return marcados.has('docente_universitario') && marcados.size > 1 && (regimenes?.length ?? 0) > 1
}

export const nombreDeLaBase = (regimen: SpecialRegime) =>
  usesLimit(regimen) ? 'Promedio de las últimas 120 remuneraciones' : 'Remuneración del cargo al cese'

/** La solicitud de `POST /v1/encuadre`: el caso sin la prestación ni el régimen, y lo cargado de cada régimen especial. */
export function armarEncuadre(caso: Caso, borrador: EncuadreBorrador): { solicitud?: EncuadreSolicitud; errores: Record<string, string> } {
  const comun: Partial<Caso> = { ...caso }
  for (const campo of ['prestacion', 'regimen', 'regimen_especial', 'detalle_promedio'] as const) delete comun[campo]
  const errores: Record<string, string> = {}
  const regimenes = regimenesDelCaso(caso).flatMap((regimen) => {
    if (regimen === regimenDeLaCarga(caso) && caso.regimen_especial) return [{ regimen, datos: caso.regimen_especial }]
    const { base, pais } = borrador[regimen] ?? sinDatos
    const datos: DatosDelRegimen = {}
    if (base.trim()) {
      // Como en las planillas, con o sin separador de miles: «1.600.000,00» o «1600000».
      const leido = positiveMoney.safeParse(importeDePlanilla(base))
      if (!leido.success) errores[`base.${regimen}`] = leido.error.issues[0].message
      else datos[usesLimit(regimen) ? 'promedio_remuneraciones' : 'remuneracion_cargo'] = leido.data
    }
    if (regimen === 'investigador' && pais) datos.ultimos_cinco_anios_en_el_pais = pais === 'si'
    return Object.keys(datos).length ? [{ regimen, datos }] : []
  })
  if (Object.keys(errores).length) return { errores }
  return { solicitud: { ...comun as EncuadreSolicitud, ...(regimenes.length ? { regimenes } : {}) }, errores }
}

const siONo = (valor?: boolean) => valor === undefined ? '' : valor ? 'si' : 'no'

/**
 * El régimen de la carga después de elegir una vía: así volver a la carga muestra lo que se calculó. Se conserva lo que
 * ya estaba cargado de ese régimen, como los cargos o un título de ejecución.
 */
export function regimenDeLaVia(actual: Partial<RegimeDraft> | undefined, { regimen, solicitud }: Via): RegimeDraft {
  const datos = solicitud?.regimen_especial
  if (!regimen || regimen === 'general' || !datos) return { ...normalizeRegimeDraft(actual ?? {}), regimen: 'general' }
  const previo = actual?.regimen === regimen ? normalizeRegimeDraft(actual) : initialRegimeDraft
  const numero = (valor?: number) => valor === undefined ? '' : String(valor)
  return {
    ...previo,
    regimen,
    remuneracion_cargo: datos.remuneracion_cargo ?? previo.remuneracion_cargo,
    promedio_remuneraciones: datos.promedio_remuneraciones ?? previo.promedio_remuneraciones,
    anios_servicios_regimen: numero(datos.anios_servicios_regimen),
    anios_frente_a_alumnos: numero(datos.anios_frente_a_alumnos),
    anios_escuelas_desfavorables: numero(datos.anios_escuelas_desfavorables),
    anios_continuos_regimen: numero(datos.anios_continuos_regimen),
    ultimo_cese_en_regimen: siONo(datos.ultimo_cese_en_regimen),
    ultimos_cinco_anios_en_el_pais: siONo(datos.ultimos_cinco_anios_en_el_pais),
  }
}

/** El nombre de cada vía, como en el resultado del haber. */
export const nombresDeVia: Record<CodigoDeVia, string> = {
  general: 'Jubilación ordinaria del régimen general',
  docente: 'Régimen docente',
  docente_universitario: 'Régimen docente universitario',
  investigador: 'Régimen de investigadores',
  magistrado: 'Régimen de magistrados y Ministerio Público',
  servicio_exterior: 'Régimen del Servicio Exterior',
  jubilacion_ley_27675: 'Jubilación especial de la Ley 27.675',
  edad_avanzada: 'Prestación por edad avanzada',
  puam: 'Pensión Universal para el Adulto Mayor',
}

/** Lo que muestra la pastilla. Un requisito del que falta el dato no se lee como «no cumple». */
export function estadoDeVia(via: Via): 'cumple' | 'a_confirmar' | 'falta_dato' | 'no_cumple' {
  if (via.disponible) return via.a_confirmar.length ? 'a_confirmar' : 'cumple'
  const pendiente = via.faltan.some(({ campo }) => campo === 'ultimos_cinco_anios_en_el_pais')
  return pendiente && via.requisitos.every(({ cumple, requisito }) => cumple || requisito === 'Últimos 5 años en el país') ? 'falta_dato' : 'no_cumple'
}
