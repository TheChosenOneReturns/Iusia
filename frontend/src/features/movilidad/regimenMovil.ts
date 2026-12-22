import { useCallback } from 'react'
import { z } from 'zod'
import type { components } from '../../api/schema'
import { useCaseField, useCaseStore } from '../../lib/caso/caseStore'
import { contractMoney, contractMonth } from '../../lib/contractFields'
import { formatPeriodo } from '../../lib/format'
import { importeDePlanilla, periodoDePlanilla, readCsvRows } from '../../lib/readCsvRows'
import { hasDeduction, usesLimit, type SpecialRegime } from '../caso/specialRegime'
import type { InitialCalculation } from '../haber-inicial/initialCalculation'

/**
 * Movilidad propia de los regímenes especiales (contrato T-124). El haber sigue la remuneración del cargo en
 * actividad, que no tiene una tabla oficial: la carga el usuario. Movilidad, Liquidación y el comparativo comparten
 * este borrador, sus reglas y la serie del cargo, que es una sola por caso.
 */

export type RegimenMovil = components['schemas']['MovilidadRegimenEspecial']
export type RemuneracionCargo = components['schemas']['RemuneracionCargo']
export type MesRegimenEspecial = components['schemas']['MesRegimenEspecial']

/** Un mes en que cambió la remuneración del cargo, como se carga en la pantalla. */
export type FilaDelCargo = { id: number; periodo: string; monto: string }

/** Vacío en `regimen` es la movilidad general: los demás campos quedan, pero no viajan. */
export type RegimenMovilDraft = {
  regimen: SpecialRegime | ''
  haber_general_inicial: string
  haber_regimen_inicial: string
  /** Un título de ejecución excluye la deducción del art. 9 ap. 2 de la Ley 24.463. */
  sin_deduccion: boolean
}

export const regimenMovilVacio: RegimenMovilDraft = {
  regimen: '', haber_general_inicial: '', haber_regimen_inicial: '', sin_deduccion: false,
}

/** Cómo sale el haber del régimen de cada mes (descripción de `MovilidadRegimenEspecial` en el contrato). */
export const reglaDelRegimen: Record<SpecialRegime, string> = {
  docente: 'El 82 % de la remuneración del cargo de cada mes (Ley 24.016 art. 4; CSJN, Gemelli).',
  docente_universitario: 'El 82 % de la remuneración del cargo de cada mes (Ley 26.508 art. 1 inc. c).',
  investigador: 'El 85 % de la remuneración del cargo de cada mes (Ley 22.929 art. 7).',
  magistrado: 'El haber del alta, movido con la variación porcentual del cargo (Ley 24.018 art. 27; Ley 27.546 art. 17).',
  servicio_exterior: 'El haber del alta, movido con la variación porcentual del cargo (Ley 22.731 art. 6; Ley 27.546 art. 17).',
}

/** El primer mes base que admite cada régimen: antes, la API responde 422. */
const PRIMER_MES: Record<SpecialRegime, string> = {
  docente: '2005-05',
  docente_universitario: '2009-10',
  investigador: '2005-06',
  magistrado: '2020-04',
  servicio_exterior: '2020-04',
}

/** Por qué no se puede calcular la movilidad del régimen con ese mes base, o nada si se puede. */
export function mesBaseSinRegla(regimen: SpecialRegime, base: string) {
  return esMes(base) && base < PRIMER_MES[regimen]
    ? `La movilidad de este régimen se calcula con altas desde ${formatPeriodo(PRIMER_MES[regimen])}.`
    : undefined
}

/** Por qué lo que cobró el titular no sale de la movilidad general, con lo que informan las advertencias de la API. */
export function avisoDePago(regimen: SpecialRegime | 'general' | '' | undefined) {
  switch (regimen) {
    case 'docente': return 'ANSES mueve el haber docente con el RIPDOC, un índice promedio del sector'
    case 'docente_universitario': return 'ANSES mueve el haber universitario con el aumento salarial acordado, un promedio del sector'
    case '': case 'general': case undefined: return undefined
    default: return 'ANSES puede mover este haber con la remuneración del cargo'
  }
}

const positivo = (mensaje: string) => contractMoney.pipe(z.string().refine((value) => /[1-9]/.test(value) && !value.startsWith('-'), mensaje))
const importe = positivo('Ingresá un importe mayor que cero.')
const filaSchema = z.object({ periodo: contractMonth, monto: positivo('La remuneración del cargo debe ser mayor que cero.') })
const esMes = (value: string) => contractMonth.safeParse(value).success

/** Errores por campo, con la ruta del contrato: `regimen_especial.remuneraciones_cargo.0.periodo`. */
export type Errores = Record<string, string>
type Leido<T> = { data: T; errors?: never } | { data?: never; errors: Errores }

/**
 * Valida la serie y la deja como la pide la API: en orden, sin meses repetidos, con el valor vigente en el mes base y
 * sin los meses posteriores al último del cálculo, que no cambian nada y darían 422. No calcula ni completa importes.
 */
export function leerSerie(
  filas: readonly FilaDelCargo[],
  { base, hasta, ruta = 'remuneraciones_cargo' }: { base?: string; hasta?: string; ruta?: string } = {},
): Leido<RemuneracionCargo[]> {
  if (filas.length === 0) return { errors: { [ruta]: 'Cargá la remuneración del cargo: un importe por cada mes en que cambió.' } }
  const errors: Errores = {}
  const vistos = new Set<string>()
  const leidas = filas.flatMap((fila, index) => {
    const leida = filaSchema.safeParse(fila)
    if (!leida.success) {
      for (const { path, message } of leida.error.issues) errors[`${ruta}.${index}.${path.join('.')}`] ??= message
      return []
    }
    if (vistos.has(leida.data.periodo)) errors[`${ruta}.${index}.periodo`] = 'Ese mes ya está cargado.'
    vistos.add(leida.data.periodo)
    return [{ ...leida.data, index }]
  })
  if (Object.keys(errors).length > 0) return { errors }

  const ordenadas = leidas.sort((a, b) => a.periodo.localeCompare(b.periodo))
  if (base && esMes(base) && ordenadas[0].periodo > base) {
    return {
      errors: {
        [`${ruta}.${ordenadas[0].index}.periodo`]:
          `Falta la remuneración vigente en ${formatPeriodo(base)}: la primera tiene que ser de ese mes o de uno anterior.`,
      },
    }
  }
  return {
    data: ordenadas
      .filter(({ periodo }) => !hasta || !esMes(hasta) || periodo <= hasta)
      .map(({ periodo, monto }) => ({ periodo, monto })),
  }
}

/** Cuántos meses de la serie no usa este cálculo, porque son posteriores a su último mes. */
export function mesesPosteriores(filas: readonly FilaDelCargo[], hasta: string | undefined) {
  if (!hasta || !esMes(hasta)) return 0
  return filas.filter(({ periodo }) => esMes(periodo) && periodo > hasta).length
}

const CAMPO = 'regimen_especial'

/**
 * `regimen_especial` de la solicitud, o `undefined` con la movilidad general. Marca antes de enviar lo que la API
 * rechazaría con 422: los tramos de sentencia, un mes base anterior al régimen y la serie incompleta.
 */
export function leerRegimenMovil(
  draft: RegimenMovilDraft | undefined,
  serie: readonly FilaDelCargo[],
  { base, hasta, conTramos }: { base: string; hasta?: string; conTramos: boolean },
): Leido<RegimenMovil | undefined> {
  if (!draft?.regimen) return { data: undefined }
  const { regimen } = draft
  const errors: Errores = {}
  const proporcional = usesLimit(regimen)
  const sinRegla = conTramos
    ? 'La movilidad del régimen no va con tramos de sentencia: quitá los tramos o elegí la movilidad general.'
    : mesBaseSinRegla(regimen, base)
  if (sinRegla) errors[`${CAMPO}.regimen`] = sinRegla
  const general = importe.safeParse(draft.haber_general_inicial)
  if (!general.success) errors[`${CAMPO}.haber_general_inicial`] = general.error.issues[0].message
  const propio = proporcional ? importe.safeParse(draft.haber_regimen_inicial) : undefined
  if (propio && !propio.success) errors[`${CAMPO}.haber_regimen_inicial`] = propio.error.issues[0].message
  const remuneraciones = leerSerie(serie, { base, hasta, ruta: `${CAMPO}.remuneraciones_cargo` })
  Object.assign(errors, remuneraciones.errors)

  if (Object.keys(errors).length > 0 || !general.success || !remuneraciones.data) return { errors }
  return {
    data: {
      regimen,
      haber_general_inicial: general.data,
      ...(propio?.success ? { haber_regimen_inicial: propio.data } : {}),
      remuneraciones_cargo: remuneraciones.data,
      ...(hasDeduction(regimen) && draft.sin_deduccion ? { deduccion: false } : {}),
    },
  }
}

/** Lee la planilla de la serie: `periodo` y `monto`, un mes por fila. */
export function importarSerie(text: string): Omit<FilaDelCargo, 'id'>[] {
  return readCsvRows(text, ['periodo', 'monto']).map((fila, index) => {
    const leida = filaSchema.safeParse({ periodo: periodoDePlanilla(fila.periodo), monto: importeDePlanilla(fila.monto) })
    if (!leida.success) throw new Error(`Fila ${index + 1}: ${leida.error.issues[0].message}`)
    return leida.data
  })
}

/** El haber inicial y el retiro por invalidez informan el régimen con el mismo esquema. */
type HaberEspecial = { regimen_especial?: components['schemas']['RegimenEspecialResultado'] }

/**
 * Lo que la movilidad del régimen toma del haber inicial o del retiro, tal como llegó. Sin valor en el régimen general y
 * con la simultaneidad de la Ley 26.508, que no tiene una regla leída para moverse con el cargo.
 */
export function regimenDelResultado(resultado: HaberEspecial | undefined): RegimenMovilDraft | undefined {
  const especial = resultado?.regimen_especial
  // Con la prorrata tempore del magistrado, el régimen general tiene más años (menos de 15 en el cargo y 30 o más en
  // total): rige su movilidad (Res. SSS 10/2020 anexo I pt. 4 g), así que no se mueve con el cargo.
  if (!especial || especial.regimen === 'general' || especial.metodo === 'simultaneidad' || especial.metodo === 'prorrata_tempore') return undefined
  return {
    regimen: especial.regimen,
    haber_general_inicial: especial.haber_general_otorgado ?? especial.haber_general,
    haber_regimen_inicial: usesLimit(especial.regimen) ? especial.haber_regimen : '',
    sin_deduccion: especial.titulo_ejecucion?.includes('sin_deduccion') ?? false,
  }
}

/**
 * El régimen para liquidar un escenario del comparativo: sale del haber calculado que dio el mismo haber inicial. Si el
 * caso no tiene ese cálculo a mano, va solo el régimen y Liquidación pide los importes que faltan.
 */
export function regimenDelEscenario(
  calculo: InitialCalculation | undefined,
  regimen: SpecialRegime,
  haberInicial: string | undefined,
): RegimenMovilDraft {
  const igual = [calculo?.result, calculo?.comparison?.result].find((resultado) => resultado && resultado.haber_inicial === haberInicial)
  return regimenDelResultado(igual) ?? { ...regimenMovilVacio, regimen }
}

/**
 * La remuneración del cargo que el caso ya tiene: la del cese, con la que se calculó el haber. Rige desde ese mes, así
 * que sirve como la primera de la serie. Un promedio de cargos no es la remuneración de un mes y no se propone.
 */
export function cargoDelCese(calculo: InitialCalculation | undefined): RemuneracionCargo | undefined {
  const request = calculo?.request
  const especial = calculo?.result?.regimen_especial
  if (!request?.fecha_cese || !especial || especial.metodo === 'simultaneidad') return undefined
  const monto = request.regimen_especial?.remuneracion_cargo ?? (especial.regimen === 'docente' ? especial.base : undefined)
  if (!monto) return undefined
  const cese = request.fecha_cese.slice(0, 7)
  return { periodo: cese < request.periodo_alta ? cese : request.periodo_alta, monto }
}

export const SERIE_DEL_CARGO = 'cargo.serie'

/** Los resultados que usan la serie: el campo con la solicitud, si la usó, y el del resultado. */
const DEPENDEN_DE_LA_SERIE = [
  { solicitud: 'movilidad.solicitud', resultado: 'movilidad.resultado', campo: CAMPO },
  { solicitud: 'liquidacion.solicitud', resultado: 'liquidacion.resultado', campo: CAMPO },
  { solicitud: 'comparativo.solicitud', resultado: 'comparativo.resultado', campo: 'remuneraciones_cargo' },
] as const

const SIN_FILAS: FilaDelCargo[] = []

/**
 * La serie del cargo del caso: se carga una vez y la usan las tres pantallas. Cambiarla saca los resultados que
 * salieron de la anterior, como cuando se edita cualquier otro dato del cálculo.
 */
export function useSerieDelCargo(): [FilaDelCargo[], (filas: FilaDelCargo[]) => void] {
  const store = useCaseStore()
  const [filas, setFilas] = useCaseField<FilaDelCargo[]>(SERIE_DEL_CARGO, SIN_FILAS)
  const cambiar = useCallback((siguientes: FilaDelCargo[]) => {
    setFilas(siguientes)
    for (const { solicitud, resultado, campo } of DEPENDEN_DE_LA_SERIE) {
      if (store?.get<Record<string, unknown> | undefined>(solicitud)?.[campo]) store.set(resultado, undefined)
    }
  }, [store, setFilas])
  return [filas, cambiar]
}

/** Agrega filas con un id nuevo, después de los que ya hay. */
export function sumarFilas(filas: readonly FilaDelCargo[], nuevas: readonly Omit<FilaDelCargo, 'id'>[]): FilaDelCargo[] {
  let id = Math.max(-1, ...filas.map((fila) => fila.id))
  return [...filas, ...nuevas.map((fila) => ({ ...fila, id: ++id }))]
}

/** El detalle del mes para la hoja de una fila: cada importe, tal como lo manda la API. */
export function detalleDelRegimen(mes: MesRegimenEspecial | undefined): [label: string, amount: string][] {
  if (!mes) return []
  return [
    ['Remuneración del cargo', mes.remuneracion_cargo],
    ['Haber del régimen', mes.haber_regimen],
    ['Haber general', mes.haber_general],
    ['Suplemento del régimen', mes.suplemento],
    ...(mes.deduccion !== undefined ? [['Deducción del art. 9 ap. 2', mes.deduccion] as [string, string]] : []),
  ]
}
