import { z, type ZodIssue } from 'zod'
import type { components } from '../../api/schema'
import { contractDate, contractMoney } from '../../lib/contractFields'
import { formatDecimal } from '../../lib/format'

type Regime = components['schemas']['Regimen']
type SpecialRequest = components['schemas']['RegimenEspecialSolicitud']
type SpecialResult = components['schemas']['RegimenEspecialResultado']
export type SpecialRegime = Exclude<Regime, 'general'>
export type Scope = components['schemas']['TituloEjecucionEspecial']['alcance'][number]

export const regimeLabels = {
  general: 'Régimen general',
  docente: 'Docente',
  docente_universitario: 'Docente universitario',
  investigador: 'Investigador',
  magistrado: 'Magistratura y Ministerio Público',
  servicio_exterior: 'Servicio Exterior',
} as const satisfies Record<Regime, string>

/** De dónde sale la base del régimen (contrato T-50): un importe, los cargos o la simultaneidad universitaria. */
export type BaseMode = 'manual' | 'cargos' | 'simultaneidad'

export const scopeLabels = {
  sin_deduccion: 'Sin la deducción del art. 9 ap. 2 de la Ley 24.463',
  sin_tope_maximo: 'Sin el haber máximo',
} as const satisfies Record<Scope, string>
const scopeChoices = {
  sin_deduccion: 'Excluye la deducción del art. 9 ap. 2',
  sin_tope_maximo: 'Excluye el haber máximo',
  ambos: 'Excluye la deducción y el haber máximo',
} as const
type ScopeChoice = keyof typeof scopeChoices

export const deductionScales = {
  res_sss_6_2009: 'Res. SSS 6/2009 (altas desde marzo 2009)',
  ley_25239: 'Ley 25.239 art. 25 (altas anteriores a marzo 2009)',
} as const satisfies Record<NonNullable<SpecialResult['escala_deduccion']>, string>

export type CargoDraft = { id: number; cargo: string; desde: string; hasta: string; remuneracion: string }
export type PeriodDraft = { id: number; desde: string; hasta: string }

export const emptyCargo = (id: number): CargoDraft => ({ id, cargo: '', desde: '', hasta: '', remuneracion: '' })

/**
 * Borrador del régimen especial. Guarda los campos de todas las modalidades, así volver a una no borra lo cargado;
 * `parseRegime` arma la solicitud solo con los de la elegida (otro campo daría 422).
 */
export const initialRegimeDraft = {
  regimen: 'general' as Regime,
  base: 'manual' as BaseMode,
  remuneracion_cargo: '',
  promedio_remuneraciones: '',
  anios_servicios_regimen: '',
  anios_frente_a_alumnos: '',
  anios_escuelas_desfavorables: '',
  anios_continuos_regimen: '',
  ultimo_cese_en_regimen: '',
  ultimos_cinco_anios_en_el_pais: '',
  cargos: [emptyCargo(0)] as CargoDraft[],
  simultaneidad: {
    cargo: '', desde: '', hasta: '', remuneracion: '', horas_semanales: '',
    periodos: [{ id: 0, desde: '', hasta: '' }] as PeriodDraft[],
  },
  titulo: false,
  titulo_ejecucion: { tribunal: '', autos: '', fecha_sentencia: '', fecha_firmeza: '', alcance: '' as ScopeChoice | '', fuente: '' },
}

export type RegimeDraft = typeof initialRegimeDraft
export type ValidatedRegime = { regimen: 'general' } | ({ regimen: SpecialRegime } & SpecialRequest)

/** Un borrador guardado antes de T-56 no tiene los campos nuevos. */
export const normalizeRegimeDraft = (draft: Partial<RegimeDraft>): RegimeDraft => ({ ...initialRegimeDraft, ...draft })

export const usesCargo = (regimen: Regime) =>
  regimen === 'docente' || regimen === 'docente_universitario' || regimen === 'investigador'
export const isTeaching = (regimen: Regime) => regimen === 'docente' || regimen === 'docente_universitario'
/** Magistrado y servicio exterior (Ley 27.546): promedio de 120 remuneraciones y límite del cargo. */
export const usesLimit = (regimen: Regime) => regimen === 'magistrado' || regimen === 'servicio_exterior'
export const usesContinuousYears = (regimen: Regime) => regimen === 'investigador' || usesLimit(regimen)
export const asksLastCessation = (regimen: Regime) =>
  regimen === 'docente_universitario' || regimen === 'investigador' || regimen === 'magistrado'
/** La deducción del art. 9 ap. 2 existe en docente, universitario e investigador. */
export const hasDeduction = usesCargo

export function baseModes(regimen: SpecialRegime) {
  return {
    manual: usesCargo(regimen) ? 'Remuneración del cargo al cese' : 'Promedio de las últimas 120 remuneraciones',
    cargos: 'Cargos con sus períodos',
    ...(regimen === 'docente_universitario' ? { simultaneidad: 'Simultaneidad: mejor cargo y servicios simultáneos' } : {}),
  } as Partial<Record<BaseMode, string>>
}

export const scopeOptions = (regimen: SpecialRegime, sinMaximo = false): Partial<Record<ScopeChoice, string>> =>
  !hasDeduction(regimen) ? { sin_tope_maximo: scopeChoices.sin_tope_maximo }
    : sinMaximo ? { sin_deduccion: scopeChoices.sin_deduccion } : scopeChoices

export const lastCessationLabels: Partial<Record<Regime, string>> = {
  docente_universitario: '¿El último cese fue en la universidad?',
  investigador: '¿El último cese fue en la investigación?',
  magistrado: '¿El último cese fue en un cargo del Anexo I de la Ley 24.018?',
}

/** La regla con que la API toma la base de los cargos (descripción de `cargos` en el contrato). */
export const cargoRules: Record<SpecialRegime, string> = {
  docente: 'Se suman los cargos y las horas que terminan en el mes del cese (Res. SSS 33/2005 art. 7). Si alguno tiene menos de 12 meses, cargá también el anterior: el resultado avisa qué base tomaría ANSES (circular PREV-11-51).',
  docente_universitario: 'Se suman los cargos al cese con 60 meses; si ninguno llega, se promedian los últimos 60 meses con cargo (Res. SSS 33/2009).',
  investigador: 'Cuenta el cargo al cese con 24 meses consecutivos o, si no llega, el anterior más reciente que los tenga (Ley 22.929 art. 5).',
  magistrado: 'Se promedian los últimos 120 meses con cargo, cada uno al salario vigente al cese (Ley 27.546 art. 17 inc. b).',
  servicio_exterior: 'Se promedian los últimos 120 meses con cargo, cada uno al salario vigente al cese (Ley 27.546 art. 17 inc. b).',
}

export const positiveMoney = contractMoney.pipe(z.string().refine((value) => Number(value) > 0, 'Ingresá un importe mayor que cero.'))
export const optionalPositiveMoney = z.literal('').transform(() => undefined).or(positiveMoney)
const years = z.string().trim().regex(/^\d+$/, 'Ingresá años completos, mayores o iguales a cero.')
  .transform(Number).pipe(z.number().int())
/** Sin `.or()`: en una unión, zod cambia el mensaje propio por «Invalid input». */
const optionalYears = z.string().trim().regex(/^\d*$/, 'Ingresá años completos, mayores o iguales a cero.')
  .transform((value) => value === '' ? undefined : Number(value))
const required = (message: string) => z.string().trim().min(1, message)
const yesNo = z.enum(['si', 'no'], { message: 'Indicá dónde ocurrió el último cese.' }).transform((value) => value === 'si')
const optionalYesNo = z.enum(['si', 'no', '']).transform((value) => value === '' ? undefined : value === 'si')

export const cargoSchema = z.object({
  cargo: required('Ingresá el nombre del cargo o de las horas.'),
  desde: contractDate,
  hasta: contractDate,
  remuneracion: positiveMoney,
}).transform(({ cargo, desde, hasta, remuneracion }) => ({ cargo, desde, hasta, remuneracion }))
const periodSchema = z.object({ desde: contractDate, hasta: contractDate })
  .transform(({ desde, hasta }) => ({ desde, hasta }))
const simultaneitySchema = z.object({
  cargo: required('Ingresá el nombre del mejor cargo.'),
  desde: contractDate,
  hasta: contractDate,
  remuneracion: positiveMoney,
  horas_semanales: z.string().trim().regex(/^\d+$/, 'Ingresá las horas semanales, en números enteros.').transform(Number)
    .pipe(z.number().int().min(1, 'Ingresá al menos una hora semanal.')),
  periodos: z.array(periodSchema),
}).transform(({ cargo, desde, hasta, remuneracion, horas_semanales, periodos }) => ({
  mejor_cargo: { cargo, desde, hasta, remuneracion }, horas_semanales, periodos,
}))
const titleSchema = z.object({
  tribunal: required('Ingresá el tribunal que dictó la sentencia.'),
  autos: required('Ingresá la carátula y el número de expediente.'),
  fecha_sentencia: contractDate,
  fecha_firmeza: contractDate,
  alcance: z.enum(['sin_deduccion', 'sin_tope_maximo', 'ambos'], { message: 'Elegí qué excluye la sentencia.' })
    .transform((value): Scope[] => value === 'ambos' ? ['sin_deduccion', 'sin_tope_maximo'] : [value]),
  fuente: required('Indicá dónde lo dispone la sentencia.'),
})
const titleWithOnly = (scope: Scope) => titleSchema.extend({
  alcance: z.enum([scope], { message: 'Elegí qué excluye la sentencia.' }).transform((): Scope[] => [scope]),
})
/**
 * Lo que puede excluir la sentencia (si no, 422): magistrado y servicio exterior no tienen deducción, y la pensión de
 * un jubilado del régimen no lleva haber máximo.
 */
export const titleFor = (regimen: SpecialRegime, sinMaximo = false) =>
  !hasDeduction(regimen) ? titleWithOnly('sin_tope_maximo') : sinMaximo ? titleWithOnly('sin_deduccion') : titleSchema

/** Los campos de la solicitud según el régimen y la modalidad: lo que no está acá no viaja. */
function shapeFor({ regimen, base }: { regimen: SpecialRegime; base: BaseMode }) {
  const teaching = isTeaching(regimen)
  return {
    ...(base === 'manual' && usesCargo(regimen) ? { remuneracion_cargo: positiveMoney } : {}),
    ...(base === 'manual' && usesLimit(regimen)
      ? { promedio_remuneraciones: positiveMoney, remuneracion_cargo: optionalPositiveMoney }
      : {}),
    ...(base === 'cargos' ? { cargos: z.array(cargoSchema) } : {}),
    ...(base === 'simultaneidad' ? { simultaneidad: simultaneitySchema } : {}),
    anios_servicios_regimen: teaching ? years : optionalYears,
    ...(teaching ? { anios_frente_a_alumnos: years } : {}),
    // La bonificación de 4 por 3 es de la Ley 24.016: en el universitario, la API responde 422.
    ...(regimen === 'docente' ? { anios_escuelas_desfavorables: optionalYears } : {}),
    ...(usesContinuousYears(regimen) ? { anios_continuos_regimen: optionalYears } : {}),
    // Con simultaneidad, la API no evalúa el último cese: no se pide ni viaja.
    ...(regimen === 'docente_universitario' && base !== 'simultaneidad' ? { ultimo_cese_en_regimen: yesNo } : {}),
    ...(regimen === 'investigador' || regimen === 'magistrado' ? { ultimo_cese_en_regimen: optionalYesNo } : {}),
    ...(regimen === 'investigador' ? { ultimos_cinco_anios_en_el_pais: optionalYesNo } : {}),
  }
}

const month = (date: string) => date.slice(0, 7)
const issue = (path: (string | number)[], message: string): ZodIssue => ({ code: 'custom', path, message })

/**
 * Las reglas entre campos que la API controla con 422 (`_validar` y `validar_cargos` del backend). `momento` nombra la
 * fecha a la que tienen que llegar los cargos: en el retiro y la pensión no es un cese.
 */
export function crossIssues(special: SpecialRequest, fechaCese: string | undefined, momento = 'del cese'): ZodIssue[] {
  const issues: ZodIssue[] = []
  const {
    anios_servicios_regimen: inRegime, anios_frente_a_alumnos: teaching, anios_continuos_regimen: continuous,
    anios_escuelas_desfavorables: hardship,
  } = special
  if (inRegime !== undefined && teaching !== undefined && teaching > inRegime) {
    issues.push(issue(['anios_frente_a_alumnos'], 'Los años frente a alumnos no pueden superar los del régimen.'))
  }
  if (inRegime !== undefined && hardship !== undefined && hardship > inRegime) {
    issues.push(issue(['anios_escuelas_desfavorables'], 'Los años en esas escuelas no pueden superar los del régimen.'))
  }
  if (inRegime !== undefined && continuous !== undefined && continuous > inRegime) {
    issues.push(issue(['anios_continuos_regimen'], 'Los años continuos no pueden superar los del régimen.'))
  }
  const afterCessation = (date: string) => fechaCese !== undefined && date > fechaCese
  special.cargos?.forEach(({ cargo, desde, hasta }, index) => {
    if (hasta < desde) issues.push(issue(['cargos', index, 'hasta'], 'El cargo tiene que terminar después de empezar.'))
    else if (afterCessation(hasta)) issues.push(issue(['cargos', index, 'hasta'], `El cargo no puede terminar después ${momento}.`))
    const overlaps = special.cargos!.some((other, otherIndex) => otherIndex < index && other.cargo === cargo
      && month(desde) <= month(other.hasta) && month(other.desde) <= month(hasta))
    if (overlaps) issues.push(issue(['cargos', index, 'desde'], 'Otra fila del mismo cargo comparte meses con esta.'))
  })
  if (special.cargos && fechaCese && issues.length === 0 && !special.cargos.some(({ hasta }) => month(hasta) === month(fechaCese))) {
    const latest = special.cargos.reduce((best, row, index) => row.hasta > special.cargos![best].hasta ? index : best, 0)
    issues.push(issue(['cargos', latest, 'hasta'], `Ningún cargo llega al mes ${momento}: al menos uno tiene que terminar ese mes.`))
  }
  const simultaneity = special.simultaneidad
  if (simultaneity) {
    const { desde, hasta } = simultaneity.mejor_cargo
    if (hasta < desde) issues.push(issue(['simultaneidad', 'hasta'], 'El cargo tiene que terminar después de empezar.'))
    else if (afterCessation(hasta)) issues.push(issue(['simultaneidad', 'hasta'], 'El cargo no puede terminar después del cese.'))
    simultaneity.periodos.forEach((period, index) => {
      if (period.hasta < period.desde) issues.push(issue(['simultaneidad', 'periodos', index, 'hasta'], 'El período tiene que terminar después de empezar.'))
      else if (afterCessation(period.hasta)) issues.push(issue(['simultaneidad', 'periodos', index, 'hasta'], 'El período no puede terminar después del cese.'))
    })
  }
  const title = special.titulo_ejecucion
  if (title && title.fecha_firmeza < title.fecha_sentencia) {
    issues.push(issue(['titulo_ejecucion', 'fecha_firmeza'], 'La sentencia no puede quedar firme antes de dictarse.'))
  }
  return issues
}

/**
 * Valida el borrador y arma `regimen` y `regimen_especial` de la solicitud, solo con los campos de la modalidad
 * elegida. `fechaCese` (ya validada) permite controlar los cargos contra el cese, como la API.
 */
export function parseRegime(draft: RegimeDraft, fechaCese?: string):
  { success: true; data: ValidatedRegime } | { success: false; issues: ZodIssue[] } {
  const { regimen } = draft
  if (regimen === 'general') return { success: true, data: { regimen } }
  const base = draft.base in baseModes(regimen) ? draft.base : 'manual'
  const schema = z.object({
    ...shapeFor({ regimen, base }),
    ...(draft.titulo ? { titulo_ejecucion: titleFor(regimen) } : {}),
  })
  const parsed = schema.safeParse(draft)
  if (!parsed.success) return { success: false, issues: parsed.error.issues }
  const special = Object.fromEntries(Object.entries(parsed.data).filter(([, value]) => value !== undefined)) as SpecialRequest
  const issues = crossIssues(special, fechaCese)
  return issues.length > 0 ? { success: false, issues } : { success: true, data: { regimen, ...special } }
}

export type RegimeDetail = readonly [label: string, value: string | number, kind: 'money' | 'percent' | 'number' | 'text']

export function regimeText(value: RegimeDetail[1], kind: RegimeDetail[2]) {
  return kind === 'percent' ? String(value).replace('.', ',') + ' %' : String(value)
}

/** «sin la deducción … y sin el haber máximo», para el aviso del título de ejecución. */
export function scopeText(scopes: readonly Scope[]) {
  const text = scopes.map((scope) => scopeLabels[scope]).join(' y ')
  return text[0].toLowerCase() + text.slice(1)
}

/** Cómo se llama la base del régimen. Por invalidez o muerte se promedian las remuneraciones que haya, hasta 120. */
export const baseLabel = (regimen: Regime, enContingencia = false) =>
  usesCargo(regimen) ? 'Remuneración del cargo al cese'
    : enContingencia ? 'Promedio de las remuneraciones (hasta 120)' : 'Promedio de las últimas 120 remuneraciones'

/**
 * Lo que informa la API del régimen especial, en orden, para el resultado y el Excel. El frontend no calcula: cada
 * importe es un campo de `RegimenEspecialResultado`. Con `enRetiro`, el del retiro por invalidez.
 */
export function regimeDetails(result: SpecialResult, enRetiro = false): RegimeDetail[] {
  const simultaneity = result.metodo === 'simultaneidad' ? result.simultaneidad : undefined
  // Magistrado sin los años en el cargo: el suplemento va en proporción (Ley 24.018 art. 10 bis, T-181).
  const prorrata = result.metodo === 'prorrata_tempore' ? result.prorrata_tempore : undefined
  return [
    ...(simultaneity ? [
      ['Años de servicios simultáneos', simultaneity.anios, 'number'],
      ['Porcentaje del adicional', simultaneity.porcentaje, 'percent'],
      ['Remuneración del mejor cargo', simultaneity.remuneracion_mejor_cargo, 'money'],
    ] as const : [
      ['Porcentaje del régimen', result.porcentaje, 'percent'],
      [baseLabel(result.regimen, enRetiro), result.base, 'money'],
    ] as const),
    ['Haber del régimen general', result.haber_general, 'money'],
    ...(result.haber_general_otorgado ? [['Haber general otorgado, con el mínimo y el máximo', result.haber_general_otorgado, 'money'] as const] : []),
    ...(simultaneity ? [['Adicional por simultaneidad', simultaneity.adicional, 'money'] as const] : [
      ['Haber del régimen especial', result.haber_regimen, 'money'],
      ...(result.limite ? [['Límite del cargo (remuneración al cese menos el 18 % de aporte)', result.limite, 'money'] as const] : []),
      ...(prorrata ? [
        ['Años en cargos del régimen', formatDecimal(prorrata.anios_regimen), 'text'],
        ['Años en el régimen general', formatDecimal(prorrata.anios_general), 'text'],
        ['Parte del tiempo en cargos del régimen', prorrata.porcentaje, 'percent'],
        ['Edad exigida, promedio de los dos regímenes', `${formatDecimal(prorrata.edad_exigida)} años`, 'text'],
        ['Suplemento sin la prorrata', prorrata.suplemento_pleno, 'money'],
        ['Suplemento a prorrata tempore (Ley 24.018 art. 10 bis)', result.suplemento, 'money'],
      ] as const : [['Suplemento del régimen especial', result.suplemento, 'money'] as const]),
    ] as const),
    ...(result.deduccion !== undefined ? [['Deducción del art. 9 ap. 2 (Ley 24.463)', result.deduccion, 'money'] as const] : []),
    ...(result.escala_deduccion ? [['Escala de la deducción', deductionScales[result.escala_deduccion], 'text'] as const] : []),
  ]
}
