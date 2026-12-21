import { contractMonth } from '../../lib/contractFields'
import { badaroIndexes, formulaNames, type BadaroIndex, type CourtIntervalRow } from '../../lib/courtIntervals'
import { formatPeriodo } from '../../lib/format'

export type VentanaTemporal = { desde?: string; hasta?: string }

export interface VigenciaLegal {
  desde: string
  hasta: string
  formula: string
  etiqueta: string
  fuente: string
  recalculable: boolean
  fuenteRecalculada?: string
}

/** Espeja exactamente `REGIMENES` y `RECALCULABLES` de `backend/motor/movilidad.py`. */
export const VIGENCIAS_LEGALES: readonly VigenciaLegal[] = [
  {
    desde: '1995-04',
    hasta: '2008-12',
    formula: 'ley_24463',
    etiqueta: 'Ley 24.463',
    fuente: 'Boletín Oficial · sin ajuste hasta 08/2004, luego decretos y leyes',
    recalculable: false,
  },
  {
    desde: '2009-01',
    hasta: '2017-12',
    formula: 'ley_26417',
    etiqueta: 'Ley 26.417',
    fuente: 'Boletín Oficial · movilidad semestral',
    recalculable: false,
  },
  {
    desde: '2018-01',
    hasta: '2019-12',
    formula: 'ley_27426',
    etiqueta: 'Ley 27.426',
    fuente: 'Boletín Oficial · 70 % IPC + 30 % RIPTE trimestral',
    recalculable: true,
    fuenteRecalculada: 'IPC (INDEC) y RIPTE (SSS), vía datos.gob.ar',
  },
  {
    desde: '2020-01',
    hasta: '2020-12',
    formula: 'decretos_2020',
    etiqueta: 'Decretos de 2020 (Ley 27.541 art. 55)',
    fuente: 'Boletín Oficial',
    recalculable: false,
  },
  {
    desde: '2021-01',
    hasta: '2024-03',
    formula: 'ley_27609',
    etiqueta: 'Ley 27.609',
    fuente: 'Boletín Oficial · movilidad trimestral',
    recalculable: false,
  },
  {
    desde: '2024-04',
    hasta: '9999-12',
    formula: 'dnu_274_2024',
    etiqueta: 'DNU 274/2024',
    fuente: 'Boletín Oficial · transición 04–06/2024 y mensual IPC t-2 desde 07/2024',
    recalculable: true,
    fuenteRecalculada: 'IPC (INDEC), mes t-2',
  },
]

const INICIO_TABLA_LEGAL = '1995-04'
const RANGO_BADARO = { desde: '2002-01', hasta: '2006-12' }

export interface SegmentoTimeline {
  desde: string
  hasta: string
  meses: number
  tipo: 'sentencia' | 'legal_automatico' | 'sin_tabla' | 'solapado'
  formula?: string
  etiquetaFormula: string
  origen: string
  fuente: string
  recalculado: boolean
  repetida: boolean
  fueraDeVigenciaNoRecalculable: boolean
  indiceTramo?: number
}

export interface SolapamientoTramos {
  tramoA: number
  tramoB: number
  desde: string
  hasta: string
  descripcion: string
}

export interface RepeticionFormula {
  formula: string
  etiqueta: string
  apariciones: number
}

export interface ResumenTimeline {
  ventana?: { desde: string; hasta: string; meses: number }
  segmentos: SegmentoTimeline[]
  solapamientos: SolapamientoTramos[]
  repeticiones: RepeticionFormula[]
  huecosAutomaticos: number
  huecosSinTabla: string[]
  fueraDeVigenciaNoRecalculables: string[]
  badaroFueraDeRango: number[]
  tramosFueraDeVentana: number[]
  tramosIncompletos: number
  tieneTramosSentencia: boolean
}

type TramoValido = {
  indice: number
  row: CourtIntervalRow
  desdeIdx: number
  hastaIdx: number
}

const esMesValido = (valor?: string): valor is string => Boolean(valor && contractMonth.safeParse(valor).success)

function aIndiceMes(periodo: string): number {
  const [anio, mes] = periodo.split('-').map(Number)
  return anio * 12 + (mes - 1)
}

function desdeIndiceMes(indice: number): string {
  const anio = Math.floor(indice / 12)
  const mes = (indice % 12) + 1
  return `${String(anio).padStart(4, '0')}-${String(mes).padStart(2, '0')}`
}

export function siguienteMes(periodo: string): string {
  if (!esMesValido(periodo)) return ''
  return desdeIndiceMes(aIndiceMes(periodo) + 1)
}

function vigenciaDeFormula(formula: string): VigenciaLegal | undefined {
  return VIGENCIAS_LEGALES.find((item) => item.formula === formula)
}

function vigenciaDelMes(periodo: string): VigenciaLegal | undefined {
  return VIGENCIAS_LEGALES.find((item) => periodo >= item.desde && periodo <= item.hasta)
}

function etiquetaDeFormula(formula: string): string {
  return formulaNames[formula as keyof typeof formulaNames] ?? formula
}

function rangoLegible(desde: string, hasta: string): string {
  return desde === hasta ? formatPeriodo(desde) : `${formatPeriodo(desde)} a ${formatPeriodo(hasta)}`
}

/**
 * Construye una línea temporal exacta por sweep de intervalos (O(N log N)), detectando vigencias,
 * intervalos automáticos de movilidad legal, repeticiones de una misma fórmula, huecos sin tabla (< 04/1995),
 * tramos fuera de ventana, fórmulas no recalculables fuera de vigencia y solapamientos.
 */
export function construirLineaTemporalTramos(
  intervals: readonly CourtIntervalRow[],
  ventana?: VentanaTemporal,
): ResumenTimeline {
  const validos: TramoValido[] = []
  let tramosIncompletos = 0

  intervals.forEach((row, index) => {
    if (!esMesValido(row.desde) || !esMesValido(row.hasta) || !row.formula || row.desde > row.hasta) {
      tramosIncompletos += 1
      return
    }
    validos.push({
      indice: index + 1,
      row,
      desdeIdx: aIndiceMes(row.desde),
      hastaIdx: aIndiceMes(row.hasta),
    })
  })

  // Detecta todos los pares solapados antes de recortar a la ventana.
  const solapamientos: SolapamientoTramos[] = []
  for (let i = 0; i < validos.length; i += 1) {
    for (let j = i + 1; j < validos.length; j += 1) {
      const a = validos[i]
      const b = validos[j]
      if (a.desdeIdx <= b.hastaIdx && b.desdeIdx <= a.hastaIdx) {
        const desde = desdeIndiceMes(Math.max(a.desdeIdx, b.desdeIdx))
        const hasta = desdeIndiceMes(Math.min(a.hastaIdx, b.hastaIdx))
        solapamientos.push({
          tramoA: a.indice,
          tramoB: b.indice,
          desde,
          hasta,
          descripcion: `Tramo ${a.indice} y Tramo ${b.indice} se superponen en ${rangoLegible(desde, hasta)}.`,
        })
      }
    }
  }

  // Valida vigencias propias por tramo (independiente de si se muestra en la ventana).
  const badaroFueraDeRango: number[] = []
  const fueraDeVigenciaNoRecalculables: string[] = []
  for (const tramo of validos) {
    const formula = tramo.row.formula
    if (formula === 'badaro') {
      if (tramo.row.desde < RANGO_BADARO.desde || tramo.row.hasta > RANGO_BADARO.hasta) {
        badaroFueraDeRango.push(tramo.indice)
      }
      continue
    }
    const vigencia = vigenciaDeFormula(formula)
    if (vigencia && !vigencia.recalculable) {
      if (tramo.row.desde < vigencia.desde || tramo.row.hasta > vigencia.hasta) {
        fueraDeVigenciaNoRecalculables.push(
          `Tramo ${tramo.indice} (${vigencia.etiqueta}): solo rige entre ${rangoLegible(vigencia.desde, vigencia.hasta)} y no se puede recalcular fuera de ese período.`,
        )
      }
    }
  }

  // Ventana efectiva: usa la pedida si es válida; si no, abarca todos los tramos válidos.
  let inicioVentana: number | undefined
  let finVentana: number | undefined
  if (ventana && esMesValido(ventana.desde) && esMesValido(ventana.hasta) && ventana.desde <= ventana.hasta) {
    inicioVentana = aIndiceMes(ventana.desde)
    finVentana = aIndiceMes(ventana.hasta)
  } else if (validos.length > 0) {
    inicioVentana = Math.min(...validos.map((t) => t.desdeIdx))
    finVentana = Math.max(...validos.map((t) => t.hastaIdx))
  }

  if (inicioVentana === undefined || finVentana === undefined) {
    return {
      segmentos: [],
      solapamientos,
      repeticiones: [],
      huecosAutomaticos: 0,
      huecosSinTabla: [],
      fueraDeVigenciaNoRecalculables,
      badaroFueraDeRango,
      tramosFueraDeVentana: [],
      tramosIncompletos,
      tieneTramosSentencia: validos.length > 0,
    }
  }

  const tramosFueraDeVentana = validos
    .filter((t) => t.hastaIdx < inicioVentana || t.desdeIdx > finVentana)
    .map((t) => t.indice)

  // Puntos de cambio (intervalo semiabierto [punto, siguiente)).
  const fronteras = new Set<number>([inicioVentana, finVentana + 1])
  const inicioTablaIdx = aIndiceMes(INICIO_TABLA_LEGAL)
  if (inicioTablaIdx > inicioVentana && inicioTablaIdx <= finVentana) fronteras.add(inicioTablaIdx)

  for (const vigencia of VIGENCIAS_LEGALES) {
    const vDesde = aIndiceMes(vigencia.desde)
    if (vDesde > inicioVentana && vDesde <= finVentana) fronteras.add(vDesde)
    if (vigencia.hasta !== '9999-12') {
      const vFinMasUno = aIndiceMes(vigencia.hasta) + 1
      if (vFinMasUno > inicioVentana && vFinMasUno <= finVentana) fronteras.add(vFinMasUno)
    }
  }

  for (const tramo of validos) {
    const start = Math.max(tramo.desdeIdx, inicioVentana)
    const endExcl = Math.min(tramo.hastaIdx, finVentana) + 1
    if (start < endExcl) {
      fronteras.add(start)
      fronteras.add(endExcl)
    }
  }

  const puntos = [...fronteras].sort((a, b) => a - b)
  const crudos: SegmentoTimeline[] = []

  for (let i = 0; i < puntos.length - 1; i += 1) {
    const startIdx = puntos[i]
    const endIdx = puntos[i + 1] - 1
    if (endIdx < startIdx) continue

    const desde = desdeIndiceMes(startIdx)
    const hasta = desdeIndiceMes(endIdx)
    const meses = endIdx - startIdx + 1
    const activos = validos.filter((t) => t.desdeIdx <= startIdx && t.hastaIdx >= endIdx)

    if (activos.length >= 2) {
      crudos.push({
        desde,
        hasta,
        meses,
        tipo: 'solapado',
        etiquetaFormula: `Solapamiento (${activos.map((t) => `Tramo ${t.indice}`).join(', ')})`,
        origen: 'Conflicto entre tramos de sentencia',
        fuente: 'Corregí las fechas antes de calcular',
        recalculado: false,
        repetida: false,
        fueraDeVigenciaNoRecalculable: false,
      })
      continue
    }

    if (activos.length === 1) {
      const { indice, row } = activos[0]
      const formula = row.formula
      const vigencia = vigenciaDeFormula(formula)
      const dentroDeVigencia = vigencia ? desde >= vigencia.desde && hasta <= vigencia.hasta : true
      const recalculado = Boolean(vigencia?.recalculable && !dentroDeVigencia)
      const fueraDeVigenciaNoRecalculable = formula === 'badaro'
        ? desde < RANGO_BADARO.desde || hasta > RANGO_BADARO.hasta
        : Boolean(vigencia && !vigencia.recalculable && !dentroDeVigencia)

      let etiquetaFormula = etiquetaDeFormula(formula)
      let fuente = vigencia?.fuente ?? 'Sentencia'
      if (formula === 'titulo') {
        etiquetaFormula = row.norma?.trim() ? `Regla del título · ${row.norma.trim()}` : 'Regla del título'
        fuente = row.fuente?.trim() || 'Sentencia (completar fuente)'
      } else if (formula === 'badaro') {
        const perfil: BadaroIndex = row.indice_badaro ?? 'pauta_anses'
        etiquetaFormula = `Badaro (${perfil === 'indec' ? 'INDEC exacto' : 'pauta ANSES'})`
        fuente = badaroIndexes[perfil]
      } else if (recalculado && vigencia?.fuenteRecalculada) {
        fuente = `Recalculada fuera de vigencia · ${vigencia.fuenteRecalculada}`
      } else if (fueraDeVigenciaNoRecalculable && vigencia) {
        fuente = `Fuera de vigencia oficial (${rangoLegible(vigencia.desde, vigencia.hasta)})`
      }

      crudos.push({
        desde,
        hasta,
        meses,
        tipo: 'sentencia',
        formula,
        etiquetaFormula,
        origen: `Tramo ${indice} de sentencia`,
        fuente,
        recalculado,
        repetida: false,
        fueraDeVigenciaNoRecalculable,
        indiceTramo: indice,
      })
      continue
    }

    // Sin tramo de sentencia en este intervalo.
    if (desde < INICIO_TABLA_LEGAL) {
      crudos.push({
        desde,
        hasta,
        meses,
        tipo: 'sin_tabla',
        etiquetaFormula: 'Sin tabla oficial (< 04/1995)',
        origen: 'Hueco sin movilidad cargada',
        fuente: 'Agregá un tramo «Regla del título» si el fallo cubre estos meses',
        recalculado: false,
        repetida: false,
        fueraDeVigenciaNoRecalculable: false,
      })
      continue
    }

    const legal = vigenciaDelMes(desde)
    crudos.push({
      desde,
      hasta,
      meses,
      tipo: 'legal_automatico',
      formula: legal?.formula,
      etiquetaFormula: legal?.etiqueta ?? 'Fórmula legal',
      origen: 'Movilidad legal automática',
      fuente: legal?.fuente ?? 'Boletín Oficial',
      recalculado: false,
      repetida: false,
      fueraDeVigenciaNoRecalculable: false,
    })
  }

  // Fusiona segmentos contiguos idénticos.
  const segmentos: SegmentoTimeline[] = []
  for (const seg of crudos) {
    const prev = segmentos.at(-1)
    if (
      prev
      && prev.tipo === seg.tipo
      && prev.formula === seg.formula
      && prev.indiceTramo === seg.indiceTramo
      && prev.recalculado === seg.recalculado
      && prev.fueraDeVigenciaNoRecalculable === seg.fueraDeVigenciaNoRecalculable
      && aIndiceMes(prev.hasta) + 1 === aIndiceMes(seg.desde)
    ) {
      prev.hasta = seg.hasta
      prev.meses += seg.meses
    } else {
      segmentos.push({ ...seg })
    }
  }

  // Cuenta repeticiones de fórmulas no contiguas (B24).
  const aparicionesPorFormula = new Map<string, number>()
  for (const seg of segmentos) {
    if (!seg.formula || seg.tipo === 'sin_tabla' || seg.tipo === 'solapado') continue
    aparicionesPorFormula.set(seg.formula, (aparicionesPorFormula.get(seg.formula) ?? 0) + 1)
  }
  const repeticiones: RepeticionFormula[] = []
  for (const [formula, apariciones] of aparicionesPorFormula.entries()) {
    if (apariciones >= 2) {
      repeticiones.push({ formula, etiqueta: etiquetaDeFormula(formula), apariciones })
    }
  }
  const formulasRepetidas = new Set(repeticiones.map((r) => r.formula))
  for (const seg of segmentos) {
    if (seg.formula && formulasRepetidas.has(seg.formula)) seg.repetida = true
  }

  const huecosAutomaticos = segmentos.filter((seg) => seg.tipo === 'legal_automatico').length
  const huecosSinTabla = segmentos
    .filter((seg) => seg.tipo === 'sin_tabla')
    .map((seg) => rangoLegible(seg.desde, seg.hasta))

  return {
    ventana: {
      desde: desdeIndiceMes(inicioVentana),
      hasta: desdeIndiceMes(finVentana),
      meses: finVentana - inicioVentana + 1,
    },
    segmentos,
    solapamientos,
    repeticiones,
    huecosAutomaticos,
    huecosSinTabla,
    fueraDeVigenciaNoRecalculables,
    badaroFueraDeRango,
    tramosFueraDeVentana,
    tramosIncompletos,
    tieneTramosSentencia: validos.length > 0,
  }
}
