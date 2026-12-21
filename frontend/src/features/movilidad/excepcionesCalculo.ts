import { formulaNames, type CourtIntervalRow } from '../../lib/courtIntervals'
import { formatIsoDate } from '../../lib/format'
import { zonasAustrales, type ZonaAustral } from '../caso/caseLabels'
import { regimeLabels, type SpecialRegime } from '../caso/specialRegime'
import type { AdicionalDraft } from '../intereses/adicionalTitulo'
import { TASA_POR_DEFECTO, tasasInteres, type TasaInteres } from '../intereses/tasasInteres'
import { construirLineaTemporalTramos } from './tramosTimeline'
import { ultimoCambioPorClave, type VersionSupuestos } from './versionesSupuestos'

export interface AjusteResumen {
  clave: string
  titulo: string
  valor: string
  efecto: string
  tono: 'judicial' | 'warning' | 'official' | 'prescribed'
  referencia?: string
  nota?: string
  cambio?: { autor: string; fecha: string }
}

export interface ResumenDeExcepciones {
  activos: AjusteResumen[]
  restantes: AjusteResumen[]
}

function resumenTramos(intervals: readonly CourtIntervalRow[]): { valor: string; nota?: string } {
  const formulas = [...new Set(intervals.map((i) => i.formula).filter(Boolean))]
    .map((f) => formulaNames[f as keyof typeof formulaNames] ?? f)
  const timeline = construirLineaTemporalTramos(intervals)
  const alertas: string[] = []
  if (timeline.solapamientos.length > 0) alertas.push(`${timeline.solapamientos.length} solapamiento(s)`)
  if (timeline.repeticiones.length > 0) {
    alertas.push(`se repite ${timeline.repeticiones.map((r) => r.etiqueta).join(', ')}`)
  }
  const cantidad = `${intervals.length} ${intervals.length === 1 ? 'tramo' : 'tramos'}`
  return {
    valor: formulas.length > 0 ? `${cantidad} (${formulas.join(', ')})` : cantidad,
    nota: alertas.length > 0 ? alertas.join(' · ') : undefined,
  }
}

export function resumenExcepcionesMovilidad(
  draft: {
    tramos_sentencia: readonly CourtIntervalRow[]
    treinta_anios_efectivos: boolean
    minimo_garantizado?: boolean
    zona_austral?: string
    especial?: { regimen?: SpecialRegime | '' }
  },
  opciones: { serieCargoCount?: number; versiones?: readonly VersionSupuestos<unknown>[] } = {},
): ResumenDeExcepciones {
  const activos: AjusteResumen[] = []
  const restantes: AjusteResumen[] = []
  const cambio = (clave: string) => ultimoCambioPorClave(opciones.versiones, clave)

  const agregar = (activo: boolean, item: Omit<AjusteResumen, 'cambio'>) => {
    if (activo) activos.push({ ...item, cambio: cambio(item.clave) })
    else restantes.push(item)
  }

  const tramos = resumenTramos(draft.tramos_sentencia)
  agregar(draft.tramos_sentencia.length > 0, {
    clave: 'tramos_sentencia',
    titulo: 'Tramos de sentencia',
    valor: draft.tramos_sentencia.length > 0 ? tramos.valor : 'Sin tramos (movilidad legal)',
    efecto: 'Reemplaza la fórmula legal en los meses indicados por el fallo.',
    tono: 'judicial',
    nota: tramos.nota,
  })

  const regimen = draft.especial?.regimen || ''
  agregar(Boolean(regimen), {
    clave: 'especial',
    titulo: 'Movilidad de régimen especial',
    valor: regimen
      ? `${regimeLabels[regimen]}${opciones.serieCargoCount ? ` · ${opciones.serieCargoCount} mes(es) del cargo` : ''}`
      : 'No aplica (régimen general)',
    efecto: 'Proyecta el haber con la remuneración del cargo del régimen especial.',
    tono: 'official',
  })

  agregar(draft.treinta_anios_efectivos, {
    clave: 'treinta_anios_efectivos',
    titulo: 'Suplemento 82 % SMVM',
    valor: draft.treinta_anios_efectivos ? '30+ años efectivos' : 'Sin activar',
    efecto: 'Informa mensualmente el suplemento hasta el 82 % del SMVM (Ley 24.241 art. 125 bis).',
    tono: 'official',
  })

  agregar(Boolean(draft.minimo_garantizado), {
    clave: 'minimo_garantizado',
    titulo: 'Haber mínimo garantizado',
    valor: draft.minimo_garantizado ? 'Activo' : 'Sin activar',
    efecto: 'Eleva el pago mensual al haber mínimo oficial si queda por debajo (Ley 24.241 art. 125).',
    tono: 'official',
  })

  const zona = (draft.zona_austral || '') as ZonaAustral | ''
  agregar(Boolean(zona), {
    clave: 'zona_austral',
    titulo: 'Zona austral',
    valor: zona ? zonasAustrales[zona] : 'No reside en zona austral',
    efecto: 'Suma la bonificación de la Ley 19.485 según el coeficiente del mes.',
    tono: 'official',
  })

  return { activos, restantes }
}

export function resumenExcepcionesLiquidacion(
  draft: {
    incluir_aguinaldo?: boolean
    tope_declarado_inconstitucional?: boolean
    minimo_garantizado?: boolean
    tramos_sentencia: readonly CourtIntervalRow[]
    registrar?: { suplemento?: boolean; subsidios?: boolean }
    fallo_abarca_subsidios?: boolean
    pagos_reconocidos?: readonly { periodo: string }[]
    pagos_a_cuenta?: readonly { fecha: string }[]
    aporte_inssjp?: '' | 'general' | 'ex_autonomo'
    tasa?: TasaInteres
    adicional?: AdicionalDraft
    zona_austral?: string
    especial?: { regimen?: SpecialRegime | '' }
  },
  opciones: { serieCargoCount?: number; versiones?: readonly VersionSupuestos<unknown>[] } = {},
): ResumenDeExcepciones {
  const activos: AjusteResumen[] = []
  const restantes: AjusteResumen[] = []
  const cambio = (clave: string) => ultimoCambioPorClave(opciones.versiones, clave)

  const agregar = (activo: boolean, item: Omit<AjusteResumen, 'cambio'>) => {
    if (activo) activos.push({ ...item, cambio: cambio(item.clave) })
    else restantes.push(item)
  }

  const tramos = resumenTramos(draft.tramos_sentencia)
  agregar(draft.tramos_sentencia.length > 0, {
    clave: 'tramos_sentencia',
    titulo: 'Tramos de sentencia',
    valor: draft.tramos_sentencia.length > 0 ? tramos.valor : 'Sin tramos (movilidad legal)',
    efecto: 'Reemplaza la movilidad legal en los meses indicados por la sentencia.',
    tono: 'judicial',
    nota: tramos.nota,
  })

  const regimen = draft.especial?.regimen || ''
  agregar(Boolean(regimen), {
    clave: 'especial',
    titulo: 'Movilidad de régimen especial',
    valor: regimen
      ? `${regimeLabels[regimen]}${opciones.serieCargoCount ? ` · ${opciones.serieCargoCount} mes(es) del cargo` : ''}`
      : 'No aplica (régimen general)',
    efecto: 'Reajusta según la remuneración del cargo del régimen especial.',
    tono: 'official',
  })

  const sinTopeActivo = Boolean(draft.tope_declarado_inconstitucional && !regimen)
  agregar(sinTopeActivo, {
    clave: 'tope_declarado_inconstitucional',
    titulo: 'Tope del haber máximo',
    valor: sinTopeActivo ? 'Inconstitucional (sin tope)' : 'Tope vigente aplicado',
    efecto: sinTopeActivo
      ? 'Omite el recorte por haber máximo en la liquidación general.'
      : 'Se recorta al haber máximo oficial cuando corresponde.',
    tono: 'warning',
  })

  agregar(Boolean(draft.minimo_garantizado), {
    clave: 'minimo_garantizado',
    titulo: 'Haber mínimo garantizado',
    valor: draft.minimo_garantizado ? 'Activo' : 'Sin activar',
    efecto: 'Lleva el haber de la sentencia al mínimo oficial cuando queda debajo (art. 125).',
    tono: 'official',
  })

  const incluyeSac = draft.incluir_aguinaldo ?? true
  agregar(!incluyeSac, {
    clave: 'incluir_aguinaldo',
    titulo: 'Aguinaldo (SAC)',
    valor: incluyeSac ? 'Incluido (por defecto)' : 'Excluido',
    efecto: incluyeSac
      ? 'Incluye el 50 % proporcional de las diferencias de junio y diciembre.'
      : 'No liquida diferencias de sueldo anual complementario.',
    tono: 'warning',
  })

  const supActivo = Boolean(draft.registrar?.suplemento)
  agregar(supActivo, {
    clave: 'registrar.suplemento',
    titulo: 'Suplemento art. 125 bis',
    valor: supActivo ? 'Se registra columna aparte' : 'No registrado aparte',
    efecto: 'Se descuenta de la diferencia mensual, sin reducir el aguinaldo.',
    tono: 'official',
  })

  const subActivo = Boolean(draft.registrar?.subsidios)
  const descuentaSub = Boolean(subActivo && draft.fallo_abarca_subsidios)
  agregar(subActivo, {
    clave: 'registrar.subsidios',
    titulo: 'Subsidios y bonos',
    valor: subActivo ? (descuentaSub ? 'Se descuentan como pago a cuenta' : 'Solo informativos') : 'No registrados aparte',
    efecto: descuentaSub
      ? 'Descuenta subsidios/bonos de los meses de la sentencia sin pasar de cero.'
      : 'Se muestran para control sin restarlos de la diferencia.',
    tono: descuentaSub ? 'warning' : 'prescribed',
  })

  const recCount = draft.pagos_reconocidos?.length ?? 0
  agregar(recCount > 0, {
    clave: 'pagos_reconocidos',
    titulo: 'Pagos ya reconocidos',
    valor: recCount > 0 ? `${recCount} ${recCount === 1 ? 'pago' : 'pagos'}` : 'Ninguno',
    efecto: 'Se descuentan una sola vez en su mes sin recalcular intereses previos.',
    tono: 'official',
  })

  const ctaCount = draft.pagos_a_cuenta?.length ?? 0
  agregar(ctaCount > 0, {
    clave: 'pagos_a_cuenta',
    titulo: 'Pagos a cuenta',
    valor: ctaCount > 0 ? `${ctaCount} ${ctaCount === 1 ? 'pago' : 'pagos'}` : 'Ninguno',
    efecto: 'Se imputan primero a intereses devengados a la fecha del pago y luego a capital.',
    tono: 'official',
  })

  const inssjp = draft.aporte_inssjp ?? ''
  agregar(Boolean(inssjp), {
    clave: 'aporte_inssjp',
    titulo: 'Aporte al INSSJP (PAMI)',
    valor: inssjp === 'general' ? 'General (3 % / 6 %)' : inssjp === 'ex_autonomo' ? 'Ex autónomo (6 %)' : 'No descontar',
    efecto: 'Retiene sobre diferencias de haber y aguinaldo, nunca sobre intereses.',
    tono: 'official',
  })

  const tasa = draft.tasa ?? TASA_POR_DEFECTO
  agregar(tasa !== TASA_POR_DEFECTO, {
    clave: 'tasa',
    titulo: 'Tasa de interés',
    valor: tasasInteres[tasa].label,
    efecto: tasa === TASA_POR_DEFECTO
      ? 'Tasa pasiva del BCRA fijada por la Corte (Spitale).'
      : `Reemplaza la tasa pasiva por ${tasasInteres[tasa].label.toLowerCase()}.`,
    tono: 'warning',
    referencia: tasasInteres[tasa].norma,
  })

  const adicionalActivo = Boolean(tasa === TASA_POR_DEFECTO && draft.adicional?.activo)
  agregar(adicionalActivo, {
    clave: 'adicional',
    titulo: 'Adicional de la sentencia (tasa pasiva)',
    valor: adicionalActivo
      ? `+${(draft.adicional?.porcentaje || '').replace('.', ',')} % mensual simple`
      : 'Sin adicional',
    efecto: adicionalActivo
      ? 'Suma un porcentaje mensual simple sobre la tasa pasiva, sin capitalizar.'
      : 'Solo se aplica si el título firme lo ordena expresamente.',
    tono: 'judicial',
    referencia: adicionalActivo
      ? [
          draft.adicional?.sentencia?.trim(),
          draft.adicional?.desde ? `desde ${formatIsoDate(draft.adicional.desde)}` : '',
        ].filter(Boolean).join(' · ') || undefined
      : undefined,
    nota: adicionalActivo
      ? 'No tiene fuente legal propia ni se afirma igualdad de redondeo con otras herramientas.'
      : undefined,
  })

  const zona = (draft.zona_austral || '') as ZonaAustral | ''
  agregar(Boolean(zona), {
    clave: 'zona_austral',
    titulo: 'Zona austral',
    valor: zona ? zonasAustrales[zona] : 'No reside en zona austral',
    efecto: 'Suma la bonificación de la Ley 19.485 a la diferencia de cada mes y del aguinaldo.',
    tono: 'official',
  })

  return { activos, restantes }
}

export function resumenExcepcionesComparativo(
  borrador: {
    modoEscenarios?: 'automatico' | 'personalizado'
    escenarios?: readonly { nombre: string }[]
    cobrado: 'estimado' | 'liquidacion'
    fecha_reclamo: string
    fecha_liquidacion: string
  },
  opciones: {
    serieCargoCount?: number
    haberesCount?: number
    versiones?: readonly VersionSupuestos<unknown>[]
  } = {},
): ResumenDeExcepciones {
  const activos: AjusteResumen[] = []
  const restantes: AjusteResumen[] = []
  const cambio = (clave: string) => ultimoCambioPorClave(opciones.versiones, clave)

  const agregar = (activo: boolean, item: Omit<AjusteResumen, 'cambio'>) => {
    if (activo) activos.push({ ...item, cambio: cambio(item.clave) })
    else restantes.push(item)
  }

  const personalizado = borrador.modoEscenarios === 'personalizado' && (borrador.escenarios?.length ?? 0) > 0
  agregar(personalizado, {
    clave: 'escenarios',
    titulo: 'Escenarios personalizados',
    valor: personalizado
      ? `${borrador.escenarios!.length} ${borrador.escenarios!.length === 1 ? 'escenario' : 'escenarios'} · base «${borrador.escenarios![0].nombre}»`
      : 'Propuesta automática del motor',
    efecto: personalizado
      ? 'Reemplaza la selección automática de alternativas.'
      : 'Compara automáticamente las alternativas aplicables al caso.',
    tono: 'judicial',
  })

  agregar(borrador.cobrado === 'liquidacion', {
    clave: 'cobrado',
    titulo: 'Origen de lo cobrado',
    valor: borrador.cobrado === 'liquidacion'
      ? `Haberes de Liquidación${opciones.haberesCount ? ` (${opciones.haberesCount})` : ''}`
      : 'Estimado por el motor',
    efecto: borrador.cobrado === 'liquidacion'
      ? 'Compara cada escenario contra los haberes cargados en Liquidación.'
      : 'Estima lo cobrado con el primer escenario.',
    tono: 'official',
  })

  agregar(Boolean(borrador.fecha_reclamo), {
    clave: 'fecha_reclamo',
    titulo: 'Fecha del reclamo administrativo',
    valor: borrador.fecha_reclamo ? formatIsoDate(borrador.fecha_reclamo) : 'Hoy (por defecto)',
    efecto: 'Define el corte de prescripción de los 2 años anteriores.',
    tono: 'official',
  })

  agregar(Boolean(borrador.fecha_liquidacion), {
    clave: 'fecha_liquidacion',
    titulo: 'Fecha de liquidación',
    valor: borrador.fecha_liquidacion ? formatIsoDate(borrador.fecha_liquidacion) : 'Última tasa disponible',
    efecto: 'Fija el día hasta el que corren los intereses.',
    tono: 'official',
  })

  const cargoCount = opciones.serieCargoCount ?? 0
  agregar(cargoCount > 0, {
    clave: 'remuneraciones_cargo',
    titulo: 'Remuneración del cargo',
    valor: cargoCount > 0 ? `${cargoCount} ${cargoCount === 1 ? 'mes' : 'meses'} cargados` : 'Sin serie del cargo',
    efecto: cargoCount > 0
      ? 'Suma el escenario con movilidad del régimen especial usando la serie del cargo.'
      : 'Se compara solo con la movilidad general.',
    tono: 'official',
  })

  return { activos, restantes }
}
