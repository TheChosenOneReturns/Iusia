import { z, type ZodIssue, type ZodType } from 'zod'
import type { components } from '../../api/schema'
import { contractDate } from '../../lib/contractFields'
import {
  baseLabel, cargoSchema, crossIssues, deductionScales, hasDeduction, initialRegimeDraft, optionalPositiveMoney,
  positiveMoney, regimeDetails, titleFor, usesCargo, usesLimit, type RegimeDetail, type RegimeDraft, type SpecialRegime,
} from '../caso/specialRegime'
import { erroresPorCampo } from '../../lib/erroresPorCampo'

type ContingencyRequest = components['schemas']['RegimenEspecialContingencia']
type PensionRegime = components['schemas']['RegimenEspecialPensionResultado']
type RetirementRegime = components['schemas']['RegimenEspecialResultado']

/**
 * El régimen especial en el retiro por invalidez y en la pensión (contrato T-136). Pide menos que la jubilación
 * ordinaria: no se exigen edad ni años, pero sí que la persona estuviera en funciones. En la pensión de un jubilado,
 * en cambio, alcanza con el haber y el suplemento que cobraba.
 */
export type Contingency = 'retiro' | 'en_actividad' | 'jubilado'

export const initialContingencyDraft = {
  regimen: initialRegimeDraft.regimen,
  en_funciones: '' as '' | 'si' | 'no',
  base: 'manual' as 'manual' | 'cargos',
  remuneracion_cargo: '',
  promedio_remuneraciones: '',
  cargos: initialRegimeDraft.cargos,
  fecha_cese: '',
  suplemento: '',
  titulo: false,
  titulo_ejecucion: initialRegimeDraft.titulo_ejecucion,
}
export type ContingencyDraft = typeof initialContingencyDraft
export type ContingencyChange = <K extends keyof ContingencyDraft>(field: K, value: ContingencyDraft[K], clear?: string[]) => void

/** Lo que suma a la solicitud: nada en el régimen general, así viaja igual que antes. */
export type ContingencyFields = { regimen?: ContingencyDraft['regimen']; regimen_especial?: ContingencyRequest }

/** La regla con que la API toma la base de los cargos, distinta de la ordinaria (contrato, `RegimenEspecialContingencia`). */
export const contingencyCargoRules: Record<SpecialRegime, string> = {
  docente: 'Se suman los cargos y las horas que tenía al cese.',
  docente_universitario: 'Se suman los cargos que tenía al cese, sin exigir 60 meses en ellos (Res. SSS 33/2009 anexo art. 1 inc. f).',
  investigador: 'Cuenta el cargo con 24 meses consecutivos o, si ninguno los tiene, el último.',
  magistrado: 'Se promedian los últimos 120 meses con cargo o, si son menos, los que haya.',
  servicio_exterior: 'Se promedian los últimos 120 meses con cargo o, si son menos, los que haya.',
}

/** Docente e investigador en funciones cuentan como aportantes regulares: la condición que se elija no cambia el 70 %. */
export const regularityNorm: Partial<Record<SpecialRegime, string>> = {
  docente: 'Res. SSS 33/2005 art. 6',
  investigador: 'Res. SSS 41/2005 art. 4',
}

/** El suplemento del jubilado es obligatorio donde va aparte del haber (si falta, 422). */
export const needsSupplement = usesCargo
/** Magistrado y servicio exterior no tienen deducción, y esta pensión no lleva haber máximo: no hay qué excluir. */
export const allowsTitle = (regimen: SpecialRegime, contingency: Contingency) =>
  contingency !== 'jubilado' || hasDeduction(regimen)

const inService = z.enum(['si', 'no'], { message: 'Indicá si estaba en funciones.' }).transform((value) => value === 'si')
const optionalDate = z.literal('').transform(() => undefined).or(contractDate)
const supplement = z.string().trim().min(1, 'Ingresá el suplemento que cobraba, aparte del haber.').pipe(positiveMoney)

/** Los campos de la solicitud según quién pide: lo que no está acá no viaja. */
function shapeFor(draft: ContingencyDraft, regimen: SpecialRegime, contingency: Contingency) {
  const shape: Record<string, ZodType> = {}
  if (contingency === 'jubilado') {
    shape.suplemento = needsSupplement(regimen) ? supplement : optionalPositiveMoney
  } else {
    shape.en_funciones = inService
    // Fuera de funciones el cálculo es el general: la base no se pide ni viaja.
    if (draft.en_funciones === 'no') return shape
    if (draft.base === 'cargos') shape.cargos = z.array(cargoSchema)
    else shape[usesCargo(regimen) ? 'remuneracion_cargo' : 'promedio_remuneraciones'] = positiveMoney
    if (draft.base === 'cargos' && contingency === 'retiro') shape.fecha_cese = optionalDate
  }
  if (draft.titulo && allowsTitle(regimen, contingency)) shape.titulo_ejecucion = titleFor(regimen, contingency === 'jubilado')
  return shape
}

/**
 * Valida el borrador y arma `regimen` y `regimen_especial`, solo con los campos que corresponden. `fecha` es la de la
 * invalidez o la del fallecimiento: los cargos tienen que llegar a ella o, en el retiro, a la fecha de cese.
 */
export function parseContingency(draft: ContingencyDraft, contingency: Contingency, fecha: string):
  { success: true; data: ContingencyFields } | { success: false; issues: ZodIssue[] } {
  const { regimen } = draft
  if (regimen === 'general') return { success: true, data: {} }
  const parsed = z.object(shapeFor(draft, regimen, contingency)).safeParse(draft)
  if (!parsed.success) return { success: false, issues: parsed.error.issues }
  const special = Object.fromEntries(Object.entries(parsed.data).filter(([, value]) => value !== undefined)) as ContingencyRequest

  const contingencyDate = contractDate.safeParse(fecha).data
  if (special.fecha_cese && contingencyDate && special.fecha_cese < contingencyDate) {
    return { success: false, issues: [{ code: 'custom', path: ['fecha_cese'], message: 'El cese no puede ser anterior a la invalidez.' }] }
  }
  const moment = contingency === 'en_actividad' ? 'del fallecimiento' : special.fecha_cese ? 'del cese' : 'de la invalidez'
  const issues = crossIssues(special, special.fecha_cese ?? contingencyDate, moment)
  if (issues.length > 0) return { success: false, issues }
  return { success: true, data: { regimen, ...(Object.keys(special).length > 0 ? { regimen_especial: special } : {}) } }
}

/** Las claves de error del régimen llevan la ruta del contrato: `regimen_especial.cargos.0.hasta`. */
export const REGIME_FIELD = 'regimen_especial'
export const regimeIssues = (issues: readonly ZodIssue[]) =>
  erroresPorCampo(issues, (path) => [REGIME_FIELD, ...path].join('.'))
export const regimeErrors = (errors: Record<string, string>) => Object.fromEntries(Object.entries(errors)
  .filter(([key]) => key.startsWith(REGIME_FIELD + '.')).map(([key, message]) => [key.slice(REGIME_FIELD.length + 1), message]))

/** Borra los errores de esos campos del régimen y sus subclaves: `cargos` borra también `cargos.0.hasta`. */
export const withoutRegimeErrors = (errors: Record<string, string>, fields: readonly string[]) =>
  Object.fromEntries(Object.entries(errors).filter(([key]) => !fields.some((field) =>
    key === `${REGIME_FIELD}.${field}` || key.startsWith(`${REGIME_FIELD}.${field}.`))))

/** Otro régimen empieza de cero, como en la carga del caso: los importes del anterior no le sirven. */
export function changeContingency<K extends keyof ContingencyDraft>(draft: ContingencyDraft, field: K, value: ContingencyDraft[K]): ContingencyDraft {
  return field === 'regimen'
    ? { ...initialContingencyDraft, en_funciones: draft.en_funciones, regimen: value as RegimeDraft['regimen'] }
    : { ...initialContingencyDraft, ...draft, [field]: value }
}
export const contingencyFields = Object.keys(initialContingencyDraft)

/** Ejemplo del contrato que Prism devuelve con un régimen especial: uno por forma de cálculo. */
export function contingencyExample({ regimen, regimen_especial: special }: ContingencyFields) {
  if (!regimen || regimen === 'general' || special?.en_funciones === false) return undefined
  return usesLimit(regimen) ? 'regimen_magistrado' : 'regimen_docente'
}

/** El bloque del régimen en el resultado del retiro. */
export const retirementRegimeDetails = (result: RetirementRegime) => regimeDetails(result, true)

/** El bloque del régimen en el resultado de la pensión: es del grupo, no de cada beneficiario. */
export function pensionRegimeDetails(result: PensionRegime): RegimeDetail[] {
  const active = result.porcentaje !== undefined
  return [
    ...(result.porcentaje !== undefined ? [['Porcentaje del régimen', result.porcentaje, 'percent'] as const] : []),
    ...(result.base !== undefined ? [[baseLabel(result.regimen, true), result.base, 'money'] as const] : []),
    [active ? 'Haber del régimen del causante' : result.suplemento !== undefined ? 'Haber del causante, con el suplemento' : 'Haber del causante',
      result.haber_regimen, 'money'],
    ['Porcentaje del grupo', result.porcentaje_grupo, 'percent'],
    ['Pensión del régimen especial', result.pension_regimen, 'money'],
    ...(result.pension_general !== undefined
      ? [[active ? 'Pensión general del grupo' : 'Parte del haber sin el suplemento', result.pension_general, 'money'] as const] : []),
    ...(result.suplemento !== undefined ? [['Suplemento del régimen especial', result.suplemento, 'money'] as const] : []),
    ...(result.deduccion !== undefined ? [['Deducción del art. 9 ap. 2 (Ley 24.463)', result.deduccion, 'money'] as const] : []),
    ...(result.escala_deduccion ? [['Escala de la deducción', deductionScales[result.escala_deduccion], 'text'] as const] : []),
  ]
}
