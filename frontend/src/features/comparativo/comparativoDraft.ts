import type { components } from '../../api/schema'
import { courtIntervalSchema, type CourtInterval, type CourtIntervalRow, type TitleAdjustment } from '../../lib/courtIntervals'
import type { SpecialRegime } from '../caso/specialRegime'
import type { InitialCalculation } from '../haber-inicial/initialCalculation'
import type { LiquidationDraft } from '../liquidacion/liquidationDraft'
import { regimenDelEscenario, type RegimenMovilDraft, type RemuneracionCargo } from '../movilidad/regimenMovil'

export type ComparativoSolicitud = components['schemas']['ComparativoSolicitud']
export type ComparativoResultado = components['schemas']['ComparativoResultado']
export type EscenarioComparado = components['schemas']['EscenarioComparado']
export type EscenarioSolicitud = components['schemas']['EscenarioSolicitud']
export type CriterioEscenario = NonNullable<EscenarioSolicitud['criterio_actualizacion']>
export type HaberInicialSolicitud = components['schemas']['HaberInicialSolicitud']
export type ModoEscenarios = 'automatico' | 'personalizado'

export const MAX_ESCENARIOS = 8
export const MAX_NOMBRE_ESCENARIO = 80

export type EscenarioBorrador = {
  id: number
  nombre: string
  criterio_actualizacion: CriterioEscenario
  tope_haber_maximo: boolean
  tramos_sentencia: CourtIntervalRow[]
  movilidad_regimen_especial?: boolean
}

export type TipoCambioBase = 'ninguno' | 'reemplazada' | 'contenido_editado'

export type BaseReferencia = {
  id: number
  nombre: string
  criterio_actualizacion: CriterioEscenario
  tope_haber_maximo: boolean
  tramos_sentencia: CourtInterval[]
  movilidad_regimen_especial?: boolean
}

export type EstadoBaseEstimada = {
  activa: boolean
  nombreBase: string
  cambioDeBase: boolean
  tipoCambio: TipoCambioBase
  aviso?: string
  nota?: string
}

/** Lo que pagó ANSES: estimado por la API con el primer escenario, o los haberes cargados en Liquidación. */
export type FuenteCobrado = 'estimado' | 'liquidacion'

export type ComparativoBorrador = {
  fecha_reclamo: string
  fecha_liquidacion: string
  cobrado: FuenteCobrado
  /** La persona ya eligió algo acá: desde ese momento no se completa con lo de Liquidación. */
  propio?: boolean
  /** En `'automatico'` (o ausente, casos previos), la API propone los escenarios. */
  modoEscenarios?: ModoEscenarios
  /** Alternativas editables enviadas en `escenarios` cuando `modoEscenarios === 'personalizado'`. */
  escenarios?: EscenarioBorrador[]
  /** Referencia estable de la base original (por `id` no reutilizable y contenido funcional). */
  base_referencia?: BaseReferencia
  /** Contador monótono para no reutilizar `id` de escenarios eliminados. */
  siguiente_id?: number
  /** Campo legado de solo lectura para borradores anteriores a `base_referencia`. */
  base_inicial?: string
}

export const borradorVacio: ComparativoBorrador = { fecha_reclamo: '', fecha_liquidacion: '', cobrado: 'estimado' }

const FECHA = /^\d{4}-\d{2}-\d{2}$/

export function normalizarNombreEscenario(nombre: string): string {
  return nombre.trim().toLocaleLowerCase('es-AR')
}

export function siguienteIdEscenario(
  items: readonly { id?: number }[],
  ultimoId = 0,
  baseId = 0,
): number {
  return Math.max(ultimoId, baseId, ...items.map(({ id }) => id ?? 0)) + 1
}

function clonarTramoSinId(tramo: CourtInterval | CourtIntervalRow | components['schemas']['TramoMovilidad']): CourtInterval {
  const ajustes = tramo.ajustes?.map(({ periodo, porcentaje }) => ({
    periodo,
    porcentaje: porcentaje.trim().replace(',', '.'),
  }))
  return {
    desde: tramo.desde,
    hasta: tramo.hasta,
    formula: tramo.formula,
    ...(tramo.indice_badaro ? { indice_badaro: tramo.indice_badaro } : {}),
    ...(tramo.norma !== undefined ? { norma: tramo.norma } : {}),
    ...(tramo.fuente !== undefined ? { fuente: tramo.fuente } : {}),
    ...(ajustes ? { ajustes } : {}),
  }
}

export function crearBaseReferencia(escenario: EscenarioBorrador): BaseReferencia {
  return {
    id: escenario.id,
    nombre: escenario.nombre.trim() || 'Escenario 1',
    criterio_actualizacion: escenario.criterio_actualizacion,
    tope_haber_maximo: escenario.tope_haber_maximo,
    tramos_sentencia: escenario.tramos_sentencia.map(clonarTramoSinId),
    ...(escenario.movilidad_regimen_especial ? { movilidad_regimen_especial: true } : {}),
  }
}

function clonarTramo(tramo: CourtInterval | CourtIntervalRow, id: number): CourtIntervalRow {
  const ajustes: TitleAdjustment[] | undefined = tramo.ajustes?.map((ajuste, index) => ({
    id: index + 1,
    periodo: ajuste.periodo,
    porcentaje: ajuste.porcentaje,
  }))
  return {
    id,
    desde: tramo.desde,
    hasta: tramo.hasta,
    formula: tramo.formula,
    ...(tramo.indice_badaro ? { indice_badaro: tramo.indice_badaro } : {}),
    ...(tramo.norma !== undefined ? { norma: tramo.norma } : {}),
    ...(tramo.fuente !== undefined ? { fuente: tramo.fuente } : {}),
    ...(ajustes ? { ajustes } : {}),
  }
}

/** Convierte los escenarios propuestos por la API en un borrador editable respetando su orden. */
export function escenariosDesdeResultado(resultado: ComparativoResultado, idInicial = 1): EscenarioBorrador[] {
  return resultado.escenarios.slice(0, MAX_ESCENARIOS).map((escenario, index) => ({
    id: idInicial + index,
    nombre: escenario.nombre,
    criterio_actualizacion: escenario.criterio_actualizacion,
    tope_haber_maximo: escenario.tope_haber_maximo,
    tramos_sentencia: (escenario.tramos_sentencia ?? []).map((tramo, tramoIndex) =>
      clonarTramo(tramo as CourtInterval, tramoIndex + 1),
    ),
    ...(escenario.movilidad_regimen_especial ? { movilidad_regimen_especial: true } : {}),
  }))
}

/** Escenario inicial cuando se personaliza antes de ejecutar la propuesta automática. */
export function escenariosIniciales(idInicial = 1): EscenarioBorrador[] {
  return [
    {
      id: idInicial,
      nombre: 'Cálculo legal',
      criterio_actualizacion: 'oficial',
      tope_haber_maximo: true,
      tramos_sentencia: [],
    },
  ]
}

/** Genera un nombre único respetando el límite de 80 caracteres del contrato. */
export function sugerirNombreUnico(
  base: string,
  existentes: readonly Pick<EscenarioBorrador, 'nombre'>[],
  sufijo = 'copia',
): string {
  const usados = new Set(existentes.map((item) => normalizarNombreEscenario(item.nombre)))
  const limpio = base.trim() || 'Escenario'
  for (let n = 1; n <= 99; n += 1) {
    const etiqueta = n === 1 ? ` (${sufijo})` : ` (${sufijo} ${n})`
    const recorte = Math.max(1, MAX_NOMBRE_ESCENARIO - etiqueta.length)
    const candidato = `${limpio.slice(0, recorte).trimEnd()}${etiqueta}`
    if (!usados.has(normalizarNombreEscenario(candidato))) return candidato
  }
  return limpio.slice(0, MAX_NOMBRE_ESCENARIO)
}

/** Duplica un escenario justo debajo del original sin desplazar la base ni superar 8. */
export function duplicarEscenario(
  lista: readonly EscenarioBorrador[],
  id: number,
  nuevoId?: number,
): EscenarioBorrador[] {
  if (lista.length >= MAX_ESCENARIOS) return [...lista]
  const indice = lista.findIndex((item) => item.id === id)
  if (indice === -1) return [...lista]
  const origen = lista[indice]
  const copia: EscenarioBorrador = {
    id: nuevoId ?? siguienteIdEscenario(lista),
    nombre: sugerirNombreUnico(origen.nombre, lista),
    criterio_actualizacion: origen.criterio_actualizacion,
    tope_haber_maximo: origen.tope_haber_maximo,
    tramos_sentencia: origen.tramos_sentencia.map((tramo, tramoIndex) => clonarTramo(tramo, tramoIndex + 1)),
    ...(origen.movilidad_regimen_especial ? { movilidad_regimen_especial: true } : {}),
  }
  return [...lista.slice(0, indice + 1), copia, ...lista.slice(indice + 1)]
}

/** Agrega una nueva alternativa al final, sin superar 8. */
export function agregarEscenario(
  lista: readonly EscenarioBorrador[],
  nuevoId?: number,
): EscenarioBorrador[] {
  if (lista.length >= MAX_ESCENARIOS) return [...lista]
  const usados = new Set(lista.map((item) => normalizarNombreEscenario(item.nombre)))
  let numero = lista.length + 1
  let nombre = `Alternativa ${numero}`
  while (usados.has(normalizarNombreEscenario(nombre))) {
    numero += 1
    nombre = `Alternativa ${numero}`
  }
  return [
    ...lista,
    {
      id: nuevoId ?? siguienteIdEscenario(lista),
      nombre,
      criterio_actualizacion: 'oficial',
      tope_haber_maximo: true,
      tramos_sentencia: [],
    },
  ]
}

export function moverEscenario(
  lista: readonly EscenarioBorrador[],
  desde: number,
  hasta: number,
): EscenarioBorrador[] {
  if (desde < 0 || hasta < 0 || desde >= lista.length || hasta >= lista.length || desde === hasta) {
    return [...lista]
  }
  const copia = [...lista]
  const [movido] = copia.splice(desde, 1)
  copia.splice(hasta, 0, movido)
  return copia
}

export function fijarComoBase(lista: readonly EscenarioBorrador[], id: number): EscenarioBorrador[] {
  const indice = lista.findIndex((item) => item.id === id)
  return indice <= 0 ? [...lista] : moverEscenario(lista, indice, 0)
}

export function quitarEscenario(lista: readonly EscenarioBorrador[], id: number): EscenarioBorrador[] {
  if (lista.length <= 1) return [...lista]
  return lista.filter((item) => item.id !== id)
}

function mismoContenidoEscenario(
  actual: Pick<EscenarioBorrador, 'criterio_actualizacion' | 'tope_haber_maximo' | 'tramos_sentencia' | 'movilidad_regimen_especial'>,
  referencia: Pick<BaseReferencia, 'criterio_actualizacion' | 'tope_haber_maximo' | 'tramos_sentencia' | 'movilidad_regimen_especial'>,
): boolean {
  if (actual.criterio_actualizacion !== referencia.criterio_actualizacion) return false
  if (actual.tope_haber_maximo !== referencia.tope_haber_maximo) return false
  if (Boolean(actual.movilidad_regimen_especial) !== Boolean(referencia.movilidad_regimen_especial)) return false
  return JSON.stringify(actual.tramos_sentencia.map(normalizarTramoComparacion))
    === JSON.stringify(referencia.tramos_sentencia.map(normalizarTramoComparacion))
}

/** Informa qué escenario define la referencia estimada, distinguiendo renombre, reemplazo y edición de contenido. */
export function estadoBaseEstimada(borrador: ComparativoBorrador): EstadoBaseEstimada {
  if (borrador.modoEscenarios !== 'personalizado' || !borrador.escenarios?.length) {
    return { activa: false, nombreBase: 'Cálculo legal', cambioDeBase: false, tipoCambio: 'ninguno' }
  }
  const primero = borrador.escenarios[0]
  const nombreBase = primero.nombre.trim() || 'Escenario 1'

  if (borrador.cobrado === 'liquidacion') {
    return {
      activa: false,
      nombreBase,
      cambioDeBase: false,
      tipoCambio: 'ninguno',
      nota: 'Con haberes cargados en Liquidación, todos los escenarios se comparan contra esos recibos; el orden solo define cómo aparecen en la tabla y el gráfico.',
    }
  }

  const ref = borrador.base_referencia
  const usaIsbic = primero.criterio_actualizacion === 'judicial_isbic'
  const tieneAjustesJudiciales = !primero.tope_haber_maximo
    || primero.tramos_sentencia.length > 0
    || Boolean(primero.movilidad_regimen_especial)

  if (ref) {
    const reemplazada = primero.id !== ref.id
    if (reemplazada) {
      const mismoNombre = normalizarNombreEscenario(nombreBase) === normalizarNombreEscenario(ref.nombre)
      const partes = [
        mismoNombre
          ? `Reemplazaste el escenario base original por otra alternativa (aunque conserve el nombre «${nombreBase}»): todas las diferencias y retroactivos se recalcularán contra este nuevo 1.º escenario.`
          : `Reemplazaste la base estimada: ahora «${nombreBase}» (en lugar de «${ref.nombre}») define lo que se estima que pagó ANSES. Todas las diferencias y retroactivos se recalcularán contra este nuevo 1.º escenario.`,
      ]
      if (usaIsbic) {
        partes.push('Al usar el criterio judicial ISBIC en la base, el haber estimado como pagado por ANSES sube.')
      }
      if (tieneAjustesJudiciales) {
        partes.push(
          'Para estimar lo cobrado, el motor toma solo el haber inicial con topes del 1.º escenario movido con la movilidad legal (sin sus tramos de sentencia ni quitar el tope).',
        )
      }
      return {
        activa: true,
        nombreBase,
        cambioDeBase: true,
        tipoCambio: 'reemplazada',
        aviso: partes.join(' '),
      }
    }

    if (!mismoContenidoEscenario(primero, ref)) {
      const partes = [
        `Se editó el contenido del escenario base («${nombreBase}»), que estima lo que pagó ANSES: todas las diferencias y retroactivos se recalcularán contra este ajuste.`,
      ]
      if (primero.criterio_actualizacion !== ref.criterio_actualizacion) {
        partes.push(
          usaIsbic
            ? 'Al cambiar a criterio judicial ISBIC en la base, el haber estimado como pagado por ANSES sube.'
            : 'Al volver a coeficientes oficiales en la base, el haber estimado como pagado por ANSES baja.',
        )
      }
      if (
        primero.tope_haber_maximo !== ref.tope_haber_maximo
        || Boolean(primero.movilidad_regimen_especial) !== Boolean(ref.movilidad_regimen_especial)
        || JSON.stringify(primero.tramos_sentencia.map(normalizarTramoComparacion))
          !== JSON.stringify(ref.tramos_sentencia.map(normalizarTramoComparacion))
      ) {
        partes.push(
          'Para estimar lo cobrado, el motor toma solo el haber inicial con topes del 1.º escenario movido con la movilidad legal (sin sus tramos de sentencia ni quitar el tope).',
        )
      }
      return {
        activa: true,
        nombreBase,
        cambioDeBase: true,
        tipoCambio: 'contenido_editado',
        aviso: partes.join(' '),
      }
    }

    return {
      activa: true,
      nombreBase,
      cambioDeBase: false,
      tipoCambio: 'ninguno',
      nota: `Sin haberes cargados, el 1.º escenario («${nombreBase}») estima lo que pagó ANSES (haber inicial con topes y movilidad legal). Si movés otro escenario al primer lugar, cambiará la referencia.`,
    }
  }

  // Compatibilidad con borradores legados guardados sin `base_referencia`.
  const nombreOriginal = borrador.base_inicial?.trim() || 'Cálculo legal'
  const reemplazadaLegada = normalizarNombreEscenario(nombreBase) !== normalizarNombreEscenario(nombreOriginal)
  if (reemplazadaLegada || usaIsbic || tieneAjustesJudiciales) {
    const partes = [
      reemplazadaLegada
        ? `La base estimada pasó de «${nombreOriginal}» a «${nombreBase}»: todas las diferencias y retroactivos se recalcularán contra ese 1.º escenario.`
        : `Se editó el contenido del escenario base («${nombreBase}»), que estima lo que pagó ANSES: todas las diferencias y retroactivos se recalcularán contra este ajuste.`,
    ]
    if (usaIsbic) {
      partes.push('Al usar el criterio judicial ISBIC en la base, el haber estimado como pagado por ANSES sube.')
    }
    if (tieneAjustesJudiciales) {
      partes.push(
        'Para estimar lo cobrado, el motor toma solo el haber inicial con topes del 1.º escenario movido con la movilidad legal (sin sus tramos de sentencia ni quitar el tope).',
      )
    }
    return {
      activa: true,
      nombreBase,
      cambioDeBase: true,
      tipoCambio: reemplazadaLegada ? 'reemplazada' : 'contenido_editado',
      aviso: partes.join(' '),
    }
  }

  return {
    activa: true,
    nombreBase,
    cambioDeBase: false,
    tipoCambio: 'ninguno',
    nota: `Sin haberes cargados, el 1.º escenario («${nombreBase}») estima lo que pagó ANSES (haber inicial con topes y movilidad legal). Si movés otro escenario al primer lugar, cambiará la referencia.`,
  }
}

/**
 * Lo que se ve en el formulario: mientras nadie eligió nada acá, las fechas y lo cobrado que el caso ya tiene en
 * Liquidación (E1-09). Estimar lo cobrado con los recibos cargados al lado daba otro retroactivo para el mismo caso.
 */
export function borradorConLiquidacion(
  borrador: ComparativoBorrador,
  liquidacion: Pick<LiquidationDraft, 'fecha_reclamo' | 'fecha_liquidacion'> | undefined,
  haberes: { validos: unknown[]; invalidos: number },
): ComparativoBorrador {
  if (
    borrador.propio
    || borrador.fecha_reclamo
    || borrador.fecha_liquidacion
    || borrador.cobrado === 'liquidacion'
    || borrador.modoEscenarios === 'personalizado'
    || (borrador.escenarios?.length ?? 0) > 0
  ) return borrador
  return {
    fecha_reclamo: liquidacion?.fecha_reclamo ?? '',
    fecha_liquidacion: liquidacion?.fecha_liquidacion ?? '',
    cobrado: haberes.validos.length > 0 && haberes.invalidos === 0 ? 'liquidacion' : 'estimado',
  }
}

export type OpcionesValidacion = {
  permiteRegimenEspecial?: boolean
  tieneSerieCargo?: boolean
}

export function validarBorrador(
  borrador: ComparativoBorrador,
  opciones: OpcionesValidacion = {},
): Record<string, string> {
  const errores: Record<string, string> = {}
  if (borrador.fecha_reclamo && !FECHA.test(borrador.fecha_reclamo)) errores.fecha_reclamo = 'Ingresá una fecha válida o dejala vacía.'
  if (borrador.fecha_liquidacion && !FECHA.test(borrador.fecha_liquidacion)) errores.fecha_liquidacion = 'Ingresá una fecha válida o dejala vacía.'
  if (!errores.fecha_reclamo && !errores.fecha_liquidacion && borrador.fecha_reclamo && borrador.fecha_liquidacion
    && borrador.fecha_reclamo > borrador.fecha_liquidacion) {
    errores.fecha_reclamo = 'El reclamo no puede ser posterior a la liquidación.'
  }

  if (borrador.modoEscenarios !== 'personalizado') return errores

  const lista = borrador.escenarios ?? []
  if (lista.length === 0) {
    errores.escenarios = 'Cargá al menos un escenario para comparar o volvé a la propuesta automática.'
    return errores
  }
  if (lista.length > MAX_ESCENARIOS) {
    errores.escenarios = `Podés comparar hasta ${MAX_ESCENARIOS} escenarios a la vez. Quitá al menos uno para continuar.`
  }

  const conteoNombres = new Map<string, number>()
  for (const escenario of lista) {
    const clave = normalizarNombreEscenario(escenario.nombre)
    if (clave) conteoNombres.set(clave, (conteoNombres.get(clave) ?? 0) + 1)
  }

  lista.forEach((escenario, i) => {
    const nombreLimpio = escenario.nombre.trim()
    const clave = normalizarNombreEscenario(escenario.nombre)
    if (!nombreLimpio) {
      errores[`escenarios.${i}.nombre`] = 'Ingresá un nombre para este escenario.'
    } else if (nombreLimpio.length > MAX_NOMBRE_ESCENARIO) {
      errores[`escenarios.${i}.nombre`] = `El nombre puede tener hasta ${MAX_NOMBRE_ESCENARIO} caracteres.`
    } else if ((conteoNombres.get(clave) ?? 0) > 1) {
      errores[`escenarios.${i}.nombre`] = `Ya existe otro escenario con el nombre «${nombreLimpio}». Usá nombres distintos.`
    }

    if (escenario.movilidad_regimen_especial) {
      if (!opciones.permiteRegimenEspecial) {
        errores[`escenarios.${i}.movilidad_regimen_especial`] =
          'La movilidad del régimen especial solo aplica a casos de un régimen especial compatible.'
      } else if (!opciones.tieneSerieCargo) {
        errores[`escenarios.${i}.movilidad_regimen_especial`] =
          'Cargá la remuneración del cargo para usar la movilidad del régimen especial.'
      }
      if (escenario.tramos_sentencia.length > 0) {
        errores[`escenarios.${i}.tramos_sentencia`] =
          'No se puede combinar la movilidad del régimen especial con tramos de sentencia.'
      }
      if (!escenario.tope_haber_maximo) {
        errores[`escenarios.${i}.tope_haber_maximo`] =
          'La movilidad del régimen especial no lleva el tope del haber máximo; dejá el tope activado en esta opción.'
      }
    }

    escenario.tramos_sentencia.forEach((tramo, t) => {
      const resultado = courtIntervalSchema.safeParse(tramo)
      if (!resultado.success) {
        for (const issue of resultado.error.issues) {
          const ruta = ['escenarios', i, 'tramos_sentencia', t, ...issue.path].join('.')
          if (!errores[ruta]) errores[ruta] = issue.message
        }
      }
    })
  })

  return errores
}

function normalizarTramoComparacion(tramo: CourtInterval | CourtIntervalRow | components['schemas']['TramoMovilidad']) {
  const ajustes = tramo.ajustes?.map(({ periodo, porcentaje }) => ({
    periodo,
    porcentaje: porcentaje.trim().replace(',', '.'),
  }))
  return {
    desde: tramo.desde,
    hasta: tramo.hasta,
    formula: tramo.formula,
    ...(tramo.formula === 'badaro' && tramo.indice_badaro === 'indec' ? { indice_badaro: 'indec' as const } : {}),
    ...(tramo.formula === 'titulo' && tramo.norma ? { norma: tramo.norma.trim() } : {}),
    ...(tramo.formula === 'titulo' && tramo.fuente ? { fuente: tramo.fuente.trim() } : {}),
    ...(tramo.formula === 'titulo' && ajustes && ajustes.length > 0 ? { ajustes } : {}),
  }
}

/** Serializa escenarios al esquema estricto `EscenarioSolicitud` del contrato (sin `id` internos). */
export function serializarEscenarios(escenarios: readonly EscenarioBorrador[]): EscenarioSolicitud[] {
  return escenarios.map((escenario) => {
    const tramos = escenario.tramos_sentencia.map((tramo) => {
      const parsed = courtIntervalSchema.safeParse(tramo)
      if (parsed.success) return parsed.data
      return {
        desde: tramo.desde,
        hasta: tramo.hasta,
        formula: tramo.formula as components['schemas']['FormulaMovilidad'],
      }
    })
    return {
      nombre: escenario.nombre.trim(),
      criterio_actualizacion: escenario.criterio_actualizacion,
      tope_haber_maximo: escenario.tope_haber_maximo,
      tramos_sentencia: tramos,
      ...(escenario.movilidad_regimen_especial ? { movilidad_regimen_especial: true } : {}),
    }
  })
}

/** Compara el modo y la lista de escenarios del borrador contra la última solicitud enviada. */
export function escenariosDesactualizados(
  borrador: ComparativoBorrador,
  solicitudGuardada?: ComparativoSolicitud,
): boolean {
  if (!solicitudGuardada) return false
  const enviados = solicitudGuardada.escenarios ?? []
  if (borrador.modoEscenarios !== 'personalizado') return enviados.length > 0
  const actuales = borrador.escenarios ?? []
  if (enviados.length === 0 || actuales.length !== enviados.length) return true
  const normalizarActual = (e: EscenarioBorrador) => ({
    nombre: e.nombre.trim(),
    criterio_actualizacion: e.criterio_actualizacion,
    tope_haber_maximo: e.tope_haber_maximo,
    movilidad_regimen_especial: Boolean(e.movilidad_regimen_especial),
    tramos_sentencia: e.tramos_sentencia.map(normalizarTramoComparacion),
  })
  const normalizarEnviado = (e: EscenarioSolicitud) => ({
    nombre: e.nombre.trim(),
    criterio_actualizacion: e.criterio_actualizacion ?? 'oficial',
    tope_haber_maximo: e.tope_haber_maximo ?? true,
    movilidad_regimen_especial: Boolean(e.movilidad_regimen_especial),
    tramos_sentencia: (e.tramos_sentencia ?? []).map(normalizarTramoComparacion),
  })
  return JSON.stringify(actuales.map(normalizarActual)) !== JSON.stringify(enviados.map(normalizarEnviado))
}

const PERIODO_CARGO = /^\d{4}-(0[1-9]|1[0-2])$/
const MONTO_CARGO = /^\d+(?:[.,]\d{1,2})?$/

function normalizarMontoCargo(valor?: string): string {
  const limpio = (valor ?? '').trim()
  if (!MONTO_CARGO.test(limpio)) return limpio
  const [entero, decimales = ''] = limpio.split(/[.,]/)
  return `${entero}.${decimales.padEnd(2, '0')}`
}

/** Detecta si la serie del cargo cambió respecto de la última solicitud del comparativo. */
export function serieCargoDesactualizada(
  serieActual: readonly { periodo: string; monto: string }[],
  solicitudGuardada?: ComparativoSolicitud,
): boolean {
  if (!solicitudGuardada) return false
  const actuales = serieActual
    .filter((fila) => fila.periodo.trim() !== '' || fila.monto.trim() !== '')
    .map((fila) => ({
      periodo: fila.periodo.trim(),
      monto: PERIODO_CARGO.test(fila.periodo.trim()) ? normalizarMontoCargo(fila.monto) : fila.monto.trim(),
    }))
  const enviados = (solicitudGuardada.remuneraciones_cargo ?? []).map((fila) => ({
    periodo: fila.periodo.trim(),
    monto: normalizarMontoCargo(fila.monto),
  }))
  return JSON.stringify(actuales) !== JSON.stringify(enviados)
}

export type EstadoPropuestaInput = {
  resultado?: ComparativoResultado
  solicitudGuardada?: ComparativoSolicitud
  desactualizado: boolean
}

export type MotivoSinPropuesta = 'personalizada' | 'desactualizada'

export function motivoSinPropuestaVigente({
  resultado,
  solicitudGuardada,
  desactualizado,
}: EstadoPropuestaInput): MotivoSinPropuesta | undefined {
  if (!resultado) return undefined
  if (solicitudGuardada?.escenarios?.length) return 'personalizada'
  if (desactualizado) return 'desactualizada'
  return undefined
}

export function tienePropuestaAutomaticaVigente(input: EstadoPropuestaInput): boolean {
  if (!input.resultado) return false
  return motivoSinPropuestaVigente(input) === undefined
}

/**
 * La solicitud del comparativo: el caso tal como se calculó el haber, las fechas que se cargaron y, si se eligió,
 * lo cobrado de Liquidación. Sin escenarios personalizados: la API propone los que aplican al caso (T-70).
 * Con la serie del cargo de un régimen especial, suma el de su movilidad propia (T-124).
 */
export function armarSolicitud(
  caso: HaberInicialSolicitud,
  borrador: ComparativoBorrador,
  cobrado: { periodo: string; monto: string }[] = [],
  remuneraciones_cargo: RemuneracionCargo[] = [],
): ComparativoSolicitud {
  const escenarios = borrador.modoEscenarios === 'personalizado' && borrador.escenarios?.length
    ? serializarEscenarios(borrador.escenarios)
    : undefined
  return {
    haber_inicial: caso,
    ...(borrador.fecha_reclamo ? { fecha_reclamo: borrador.fecha_reclamo } : {}),
    ...(borrador.fecha_liquidacion ? { fecha_liquidacion: borrador.fecha_liquidacion } : {}),
    ...(borrador.cobrado === 'liquidacion' && cobrado.length > 0
      ? { cobrado: cobrado.map(({ periodo, monto }) => ({ periodo, monto })) }
      : {}),
    ...(remuneraciones_cargo.length > 0 ? { remuneraciones_cargo } : {}),
    ...(escenarios ? { escenarios } : {}),
  }
}

/**
 * El régimen especial del caso que se puede mover con el cargo: la simultaneidad de la Ley 26.508 no tiene regla, y con
 * la prorrata tempore del magistrado (T-181) rige la movilidad general. La prorrata la dice el haber ya calculado.
 */
export function regimenDelCaso(caso: HaberInicialSolicitud | undefined, resultado?: Pick<components['schemas']['HaberInicialResultado'], 'regimen_especial'>): {
  regimen?: SpecialRegime; simultaneidad: boolean; prorrata: boolean
} {
  const simultaneidad = Boolean(caso?.regimen_especial?.simultaneidad)
  const prorrata = resultado?.regimen_especial?.metodo === 'prorrata_tempore'
  const seMueve = !simultaneidad && !prorrata
  return { regimen: caso?.regimen && caso.regimen !== 'general' && seMueve ? caso.regimen : undefined, simultaneidad, prorrata }
}

/** Lo que Liquidación recibe del escenario elegido (DESIGN.md §3.6): la API ya calculó cada valor. */
export type PaseALiquidacion = {
  haber_inicial_judicial: string
  periodo_alta: string
  tramos_sentencia: CourtInterval[]
  tope_declarado_inconstitucional: boolean
  fecha_reclamo: string
  fecha_liquidacion: string
  /** Solo en el escenario con la movilidad del régimen especial (T-126). */
  regimen_especial?: RegimenMovilDraft
}

/**
 * En la demostración, el ejemplo del contrato que se parece a lo cargado: la movilidad del régimen (T-124), con dos
 * trabajos en un mes, los topes de cada alternativa (T-195) y, con lo cobrado de seis meses o menos en una simulación,
 * el bono de cada parte (T-221).
 */
export function ejemploDelComparativo({ haber_inicial, remuneraciones_cargo, cobrado }: ComparativoSolicitud): string | undefined {
  if (remuneraciones_cargo) return 'docente'
  const meses = haber_inicial.remuneraciones?.map(({ periodo }) => periodo) ?? []
  if (new Set(meses).size < meses.length) return 'con_tope'
  return haber_inicial.promedio_actualizado && cobrado?.length && cobrado.length <= 6 ? 'con_bono' : undefined
}

export function paseALiquidacion(
  resultado: ComparativoResultado,
  escenario: EscenarioComparado,
  { regimen, calculo }: { regimen?: SpecialRegime; calculo?: InitialCalculation } = {},
): PaseALiquidacion | undefined {
  if (!escenario.disponible || !escenario.haber_inicial) return undefined
  return {
    haber_inicial_judicial: escenario.haber_inicial,
    periodo_alta: resultado.periodo_alta,
    tramos_sentencia: escenario.tramos_sentencia as CourtInterval[],
    tope_declarado_inconstitucional: !escenario.tope_haber_maximo,
    fecha_reclamo: resultado.fecha_reclamo,
    fecha_liquidacion: resultado.fecha_liquidacion,
    ...(escenario.movilidad_regimen_especial && regimen
      ? { regimen_especial: regimenDelEscenario(calculo, regimen, escenario.haber_inicial) }
      : {}),
  }
}
