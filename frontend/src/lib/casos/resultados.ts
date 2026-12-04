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
    const solicitud = esObjeto(fields[SOLICITUD_HABER]) ? fields[SOLICITUD_HABER] as Objeto : {}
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
