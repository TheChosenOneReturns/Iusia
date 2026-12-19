import type { CaseStage, CaseStages } from '../caso/caseStore'
import type { CaseSnapshot } from './types'

/**
 * Cómo se reparte el caso en memoria entre el `borrador` y los resultados por etapa del contrato
 * (`PUT /v1/casos/{id}/resultados/{etapa}`). Las respuestas de los cálculos no van en el borrador: van con su
 * solicitud, tal como se enviaron y llegaron. En el borrador queda una marca que dice dónde volver a ponerlas.
 * Así no se guardan dos veces y el backend informa el estado del caso con sus `version_datos`.
 */

export type Etapa = 'haber_inicial' | 'comparacion' | 'retiro_invalidez' | 'pension' | 'movilidad' | 'liquidacion'

export interface ResultadoEntrada {
  solicitud: Record<string, unknown>
  resultado: Record<string, unknown>
  version_datos: string
}

/** Marca en el borrador del lugar de un resultado guardado aparte. */
const MARCA = '$resultado'

type Objeto = Record<string, unknown>

const esObjeto = (valor: unknown): valor is Objeto => typeof valor === 'object' && valor !== null && !Array.isArray(valor)
const version = (valor: unknown) => esObjeto(valor) && typeof valor.version_datos === 'string' ? valor.version_datos : undefined

/** Resultados que van solos: el campo con la respuesta y el campo con la solicitud que la produjo. */
const SIMPLES: { etapa: Etapa; campo: string; solicitud: string; version: (resultado: Objeto) => string | undefined }[] = [
  { etapa: 'retiro_invalidez', campo: 'retiro.resultado', solicitud: 'retiro.solicitud', version },
  { etapa: 'pension', campo: 'pension.resultado', solicitud: 'pension.solicitud', version },
  // La movilidad guarda los dos escenarios juntos; la versión es la del cálculo legal, o la de la sentencia si el
  // legal no tiene datos (antes de abril 1995, T-46).
  { etapa: 'movilidad', campo: 'movilidad.resultado', solicitud: 'movilidad.solicitud', version: (r) => version(r.legal) ?? version(r.judicial) },
  { etapa: 'liquidacion', campo: 'liquidacion.resultado', solicitud: 'liquidacion.solicitud', version },
]

const HABER = 'haber.calculo'
const SOLICITUD_HABER = 'carga.solicitud'

/** Etapa del hilo (§3.5) que muestra cada resultado guardado, para la lista de la API. */
export const etapaDelHilo: Record<Etapa, { stage: CaseStage; path: string }> = {
  haber_inicial: { stage: 'haber', path: '/haber-inicial' },
  comparacion: { stage: 'comparacion', path: '/haber-inicial' },
  retiro_invalidez: { stage: 'haber', path: '/retiro-invalidez' },
  pension: { stage: 'haber', path: '/pension' },
  movilidad: { stage: 'movilidad', path: '/movilidad' },
  liquidacion: { stage: 'liquidacion', path: '/liquidacion' },
}

/** Separa el caso en memoria en el borrador y los resultados de cada etapa. */
export function separar(snapshot: CaseSnapshot): { borrador: CaseSnapshot; resultados: Partial<Record<Etapa, ResultadoEntrada>> } {
  const fields: Objeto = { ...snapshot.fields }
  const resultados: Partial<Record<Etapa, ResultadoEntrada>> = {}

  const haber = fields[HABER]
  if (esObjeto(haber) && esObjeto(haber.result) && version(haber.result)) {
    // La solicitud que produjo el resultado; la de la carga, si el cálculo es anterior a que viaje con él.
    const solicitud = esObjeto(haber.request) ? haber.request : esObjeto(fields[SOLICITUD_HABER]) ? fields[SOLICITUD_HABER] as Objeto : {}
    resultados.haber_inicial = { solicitud, resultado: haber.result, version_datos: version(haber.result)! }
    const marca: Objeto = { [MARCA]: 'haber_inicial', criterion: haber.criterion }
    const comparison = haber.comparison
    if (esObjeto(comparison)) {
      resultados.comparacion = {
        solicitud: { ...solicitud, criterio_actualizacion: comparison.criterion },
        resultado: comparison,
        version_datos: version(comparison.result) ?? version(haber.result)!,
      }
      marca.comparacion = true
    }
    fields[HABER] = marca
  }

  for (const { etapa, campo, solicitud, version: versionDe } of SIMPLES) {
    const resultado = fields[campo]
    if (!esObjeto(resultado)) continue
    const versionDatos = versionDe(resultado)
    if (!versionDatos) continue
    resultados[etapa] = {
      solicitud: esObjeto(fields[solicitud]) ? fields[solicitud] as Objeto : {},
      resultado,
      version_datos: versionDatos,
    }
    fields[campo] = { [MARCA]: etapa }
    delete fields[solicitud]
  }

  return { borrador: { fields, stages: snapshot.stages }, resultados }
}

/**
 * El borrador que guarda el autoguardado: sin resultados, que se sellan solo al tocar «Guardar» (cada sello es una
 * constancia para siempre). Saca también la marca de un resultado que el servidor no tiene, porque reabrir el caso
 * con la marca y sin el resultado lo dejaría roto; un resultado ya guardado conserva su marca y queda el guardado.
 */
export function borradorParaAutoguardar(snapshot: CaseSnapshot, guardadas: ReadonlySet<Etapa>): CaseSnapshot {
  const { borrador } = separar(snapshot)
  for (const [clave, valor] of Object.entries(borrador.fields)) {
    if (esObjeto(valor) && typeof valor[MARCA] === 'string' && !guardadas.has(valor[MARCA] as Etapa)) delete borrador.fields[clave]
  }
  const stages: CaseStages = { ...borrador.stages }
  if (!guardadas.has('haber_inicial') && !guardadas.has('retiro_invalidez') && !guardadas.has('pension')) delete stages.haber
  if (!guardadas.has('comparacion')) delete stages.comparacion
  if (!guardadas.has('movilidad')) delete stages.movilidad
  if (!guardadas.has('liquidacion')) delete stages.liquidacion
  return { fields: borrador.fields, stages }
}

/** Arma el caso en memoria con el borrador y los resultados guardados. */
export function unir(borrador: unknown, resultados: Partial<Record<Etapa, { solicitud: unknown; resultado: unknown }>>): CaseSnapshot {
  const base = esObjeto(borrador) ? borrador : {}
  const fields: Objeto = esObjeto(base.fields) ? { ...base.fields } : {}
  const stages: CaseStages = esObjeto(base.stages) ? { ...(base.stages as CaseStages) } : {}

  const haber = resultados.haber_inicial
  if (haber && esObjeto(haber.resultado)) {
    const marca = esObjeto(fields[HABER]) ? fields[HABER] : {}
    const comparison = resultados.comparacion?.resultado
    fields[HABER] = {
      result: haber.resultado,
      ...(marca.criterion !== undefined ? { criterion: marca.criterion } : {}),
      ...(esObjeto(comparison) ? { comparison } : {}),
      ...(esObjeto(haber.solicitud) && Object.keys(haber.solicitud).length ? { request: haber.solicitud } : {}),
    }
  } else if (esObjeto(fields[HABER]) && MARCA in fields[HABER]) {
    delete fields[HABER]
  }

  for (const { etapa, campo, solicitud } of SIMPLES) {
    const guardado = resultados[etapa]
    if (guardado && esObjeto(guardado.resultado)) {
      fields[campo] = guardado.resultado
      if (esObjeto(guardado.solicitud)) fields[solicitud] = guardado.solicitud
    } else if (esObjeto(fields[campo]) && MARCA in fields[campo]) {
      delete fields[campo]
    }
  }

  // Un caso guardado sin borrador (desde otro cliente) muestra igual las etapas de sus resultados.
  if (!esObjeto(base.stages)) Object.assign(stages, etapasDe(Object.keys(resultados) as Etapa[], new Date().toISOString(), resultados))
  return { fields, stages }
}

/** Etapas del hilo a partir de las etapas con resultado, para la lista de casos de la API. */
export function etapasDe(etapas: Etapa[], at: string, resultados?: Partial<Record<Etapa, { resultado: unknown }>>): CaseStages {
  const stages: CaseStages = {}
  for (const etapa of etapas) {
    const destino = etapaDelHilo[etapa]
    if (!destino) continue
    const resultado = resultados?.[etapa]?.resultado
    stages[destino.stage] = { at, path: destino.path, versionDatos: version(resultado) }
  }
  return stages
}

/** Firma de un resultado, para no volver a enviar lo que el servidor ya tiene. */
export function firma(entrada: ResultadoEntrada | { solicitud: unknown; resultado: unknown; version_datos: string }) {
  return JSON.stringify([entrada.version_datos, entrada.solicitud, entrada.resultado])
}

/** Los cálculos que el servidor sabe sellar (contrato T-58, `CalculoSellable`). */
export type Calculo = 'haber_inicial' | 'retiro_invalidez' | 'pension' | 'movilidad' | 'liquidacion' | 'moratoria'

/**
 * Una corrida del motor que respalda una etapa: el cálculo, la solicitud tal como la hizo la pantalla y dónde va
 * su respuesta dentro del resultado de la etapa (`null`: es el resultado entero).
 */
export interface Corrida {
  calculo: Calculo
  solicitud: Objeto
  camino: 'result' | 'legal' | 'judicial' | null
}

/**
 * Las corridas de cada etapa, como las hizo cada pantalla. La comparación es el haber con el otro criterio; la
 * movilidad, el escenario legal (sin tramos ni régimen) y, si los hay, el de la sentencia o el del régimen especial
 * (`compareMovement`): la API no deja combinarlos.
 */
export function corridas(etapa: Etapa, { solicitud, resultado }: ResultadoEntrada): Corrida[] {
  switch (etapa) {
    case 'haber_inicial':
      return [{ calculo: 'haber_inicial', solicitud, camino: null }]
    case 'comparacion':
      return esObjeto(resultado.result) ? [{ calculo: 'haber_inicial', solicitud, camino: 'result' }] : []
    case 'retiro_invalidez':
    case 'pension':
    case 'liquidacion':
      return [{ calculo: etapa, solicitud, camino: null }]
    case 'movilidad': {
      const { tramos_sentencia: tramos, treinta_anios_efectivos: treinta, minimo_garantizado: minimo, regimen_especial: especial, ...campos } = solicitud
      const base: Objeto = {
        ...campos,
        ...(treinta === true ? { treinta_anios_efectivos: true } : {}),
        ...(minimo === true ? { minimo_garantizado: true } : {}),
      }
      const lista: Corrida[] = []
      if (esObjeto(resultado.legal)) lista.push({ calculo: 'movilidad', solicitud: base, camino: 'legal' })
      if (esObjeto(resultado.judicial) && esObjeto(especial)) {
        lista.push({ calculo: 'movilidad', solicitud: { ...base, regimen_especial: especial }, camino: 'judicial' })
      } else if (esObjeto(resultado.judicial) && Array.isArray(tramos) && tramos.length > 0) {
        lista.push({ calculo: 'movilidad', solicitud: { ...base, tramos_sentencia: tramos }, camino: 'judicial' })
      }
      return lista
    }
  }
}

/** La etapa con la respuesta sellada en su lugar. La versión de datos sigue la regla de `separar`. */
export function conRespuesta(etapa: Etapa, entrada: ResultadoEntrada, camino: Corrida['camino'], respuesta: Objeto): ResultadoEntrada {
  const resultado = camino === null ? respuesta : { ...entrada.resultado, [camino]: respuesta }
  const versionDatos = etapa === 'movilidad'
    ? version(resultado.legal) ?? version(resultado.judicial)
    : etapa === 'comparacion' ? version(resultado.result) : version(resultado)
  return { ...entrada, resultado, version_datos: versionDatos ?? entrada.version_datos }
}

/** Constancia citada por un resultado guardado (contrato T-58, `ConstanciaCitada`). */
export interface ConstanciaCitada {
  id: string
  codigo_verificacion: string
  verificacion_url: string
  calculo: Calculo
  creada: string
}

/**
 * Las constancias de una etapa guardada y la firma del resultado que respaldan. El expediente imprime los códigos
 * solo si el resultado en memoria sigue siendo ese: un cálculo nuevo sin guardar no lleva el código del anterior.
 */
export interface SelloDeEtapa {
  firma: string
  constancias: ConstanciaCitada[]
}

export type SellosDelCaso = Partial<Record<Etapa, SelloDeEtapa>>

/** ¿El resultado en memoria de la etapa es el que respaldan sus constancias guardadas? */
export function selloVigente(sellos: SellosDelCaso | undefined, etapa: Etapa, actual: ResultadoEntrada | undefined) {
  const sello = sellos?.[etapa]
  return sello && actual && sello.firma === firma(actual) ? sello : undefined
}
