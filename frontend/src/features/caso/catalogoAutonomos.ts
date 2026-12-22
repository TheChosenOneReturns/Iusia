/**
 * Catálogo histórico reutilizable de categorías autónomas y monotributo (E2-06 · T11).
 *
 * Alcance estricto: normaliza códigos/etiquetas de revista y controla vigencias normativas.
 * Iusia NO incluye todavía la tabla monetaria oficial de rentas de referencia al cese ni las
 * equivalencias cuantitativas de la Res. SSS 27/2007; nunca se infiere un monto sin fuente.
 */

export type EsquemaAutonomoId = 'autonomo_historico' | 'autonomo_2007' | 'monotributo'

export interface EsquemaAutonomo {
  id: EsquemaAutonomoId
  nombre: string
  /** Mes inicial de vigencia en formato AAAA-MM. */
  desde: string
  /** Mes final de vigencia en formato AAAA-MM, o null si sigue vigente. */
  hasta: string | null
  categorias: string
  norma: string
  fuenteUrl: string
  coberturaRenta: string
}

export interface CategoriaCatalogada {
  /** Clave canónica corta para guardar en procedencia (sin PII). */
  clave: string
  etiqueta: string
  esquema: EsquemaAutonomoId
  vigenciaDesde: string
  vigenciaHasta: string | null
  norma: string
  /** Categorías «I» / «I'» existen tanto en el esquema histórico (letra) como desde 03/2007 (romano). */
  ambiguaCon2007?: boolean
}

export interface AlertaVigencia {
  nivel: 'advertencia' | 'info'
  codigo: 'sin_categoria' | 'desconocida' | 'cruza_2007' | 'fuera_vigencia'
  mensaje: string
}

export const CORTE_REFORMA_AUTONOMOS = '2007-03'
export const FIN_ESQUEMA_HISTORICO = '2007-02'
export const INICIO_MONOTRIBUTO = '1998-11'

export const ESQUEMAS_AUTONOMOS: readonly EsquemaAutonomo[] = [
  {
    id: 'autonomo_historico',
    nombre: 'Autónomos · Esquema histórico (letras A–J)',
    desde: '1969-01',
    hasta: FIN_ESQUEMA_HISTORICO,
    categorias: "A, B, C, D, E, F, G, H, I, J y diferenciales A' a J' (primas)",
    norma: 'Ley 24.241 art. 8 (texto original) · Decretos 433/94 y 1262/94 · Equivalencias: Res. SSS 27/2007',
    fuenteUrl: 'https://www.argentina.gob.ar/normativa/nacional/decreto-1866-2006-123117',
    coberturaRenta: 'Sin tabla monetaria al cese cargada en Iusia. Requiere carga manual desde fuente verificada.',
  },
  {
    id: 'autonomo_2007',
    nombre: 'Autónomos · Esquema reformado (romanos I–V)',
    desde: CORTE_REFORMA_AUTONOMOS,
    hasta: null,
    categorias: "I, II, III, IV, V y diferenciales I' a V' (según tabla de actividad)",
    norma: 'Decreto 1866/2006 · RG AFIP 2217/2007 · Ley 24.241 art. 8',
    fuenteUrl: 'https://servicios.infoleg.gob.ar/infolegInternet/verNorma.do?id=123117',
    coberturaRenta: 'Sin tabla monetaria al cese cargada en Iusia. Requiere carga manual desde fuente verificada.',
  },
  {
    id: 'monotributo',
    nombre: 'Monotributo (Régimen Simplificado)',
    desde: INICIO_MONOTRIBUTO,
    hasta: null,
    categorias: 'Códigos SICAM 10 a 19 (ej. 10 = trabajador activo desde 04/2000) y categorías MT-A a MT-K',
    norma: 'Ley 24.977 · Ley 25.865 · Ley 26.565 · Códigos de actividad SICAM ARCA',
    fuenteUrl: 'https://www.argentina.gob.ar/normativa/nacional/ley-26565-161763',
    coberturaRenta: 'Sin renta de referencia cargada en Iusia. Confirmar cómputo previsional y valor vigente al cese.',
  },
]

export const RESUMEN_COBERTURA_AUTONOMOS =
  'El catálogo cubre categorías, alias SICAM y vigencias normativas para controlar la Situación de Revista. '
  + 'Iusia todavía no carga valores monetarios históricos de rentas de referencia vigentes al cese ni las '
  + 'equivalencias cuantitativas de la Res. SSS 27/2007: ningún importe se infiere automáticamente.'

const LETRAS_HISTORICAS = new Set(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'])
const ROMANOS_2007 = new Set(['I', 'II', 'III', 'IV', 'V'])
const LETRAS_MONOTRIBUTO = new Set(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K'])

const CODIGOS_MONOTRIBUTO: Record<string, string> = {
  '10': 'MT cod. 10 (activo)',
  '11': 'MT cod. 11',
  '12': 'MT cod. 12',
  '13': 'MT cod. 13',
  '14': 'MT cod. 14',
  '15': 'MT cod. 15',
  '16': 'MT cod. 16',
  '17': 'MT cod. 17',
  '18': 'MT cod. 18',
  '19': 'MT cod. 19',
}

function esquemaPorId(id: EsquemaAutonomoId): EsquemaAutonomo {
  return ESQUEMAS_AUTONOMOS.find((item) => item.id === id)!
}

function construirCategoria(
  clave: string,
  etiqueta: string,
  esquema: EsquemaAutonomoId,
  ambiguaCon2007 = false,
): CategoriaCatalogada {
  const info = esquemaPorId(esquema)
  return {
    clave,
    etiqueta,
    esquema,
    vigenciaDesde: info.desde,
    vigenciaHasta: info.hasta,
    norma: info.norma,
    ...(ambiguaCon2007 ? { ambiguaCon2007: true } : {}),
  }
}

function limpiarEtiqueta(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toUpperCase()
    .replace(/[’´`′]/g, "'")
    .replace(/\bPRIMA\b/g, "'")
    .replace(/\s*'/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
}

const PERIODO_MES = /^(?:19|20)\d{2}-(0[1-9]|1[0-2])$/

const formatoMes = (periodo: string) => PERIODO_MES.test(periodo)
  ? `${periodo.slice(5, 7)}/${periodo.slice(0, 4)}`
  : periodo

/**
 * Normaliza una categoría o código de actividad de SICAM al catálogo histórico.
 * Para «I» / «I'» (presentes antes y después de 03/2007), usa `periodoReferencia` (AAAA-MM)
 * para desambiguar entre letra histórica y categoría romana del Decreto 1866/2006.
 */
export function normalizarCategoriaSicam(raw: string, periodoReferencia?: string): CategoriaCatalogada | null {
  const limpio = limpiarEtiqueta(raw)
  if (!limpio) return null

  // Monotributo por código SICAM 10..19 (ej. "COD 10", "10", "MT-10", "MONOTRIBUTO 10")
  const matchCodMt = limpio.match(/^(?:MONOTRIBUTO[\s/-]+|MT[\s/-]+|COD(?:IGO)?\.?\s*)?(1[0-9])(?:\b|$)/)
  if (matchCodMt) {
    const codigo = matchCodMt[1]
    return construirCategoria(`MT-${codigo}`, CODIGOS_MONOTRIBUTO[codigo] ?? `MT cod. ${codigo}`, 'monotributo')
  }

  // Monotributo explícito por palabra o categoría (ej. "MONOTRIBUTO", "MT", "MT-A", "MONO CAT B")
  const matchMt = limpio.match(/^(?:MONOTRIBUTO|MONO|MT)(?:[\s/-]+(?:CAT(?:EGORIA)?\.?\s*)?([A-K]))?$/)
  if (matchMt) {
    const letra = matchMt[1]
    if (!letra || !LETRAS_MONOTRIBUTO.has(letra)) {
      return construirCategoria('MT', 'Monotributo', 'monotributo')
    }
    return construirCategoria(`MT-${letra}`, `Monotributo cat. ${letra}`, 'monotributo')
  }

  // Quitar prefijos habituales de tablas SICAM: "T1 I", "TABLA II CAT III", "CAT. B'", "CATEGORIA IV"
  const sinPrefijo = limpio
    .replace(/^(?:TABLA|T)\s*(?:[1-3]|I{1,3})\s*[-–/:]?\s*/, '')
    .replace(/^(?:CAT(?:EGORIA)?\.?\s*)/, '')
    .trim()

  if (!sinPrefijo) return null

  // Caso ambiguo I / I'
  if (sinPrefijo === 'I' || sinPrefijo === "I'") {
    const esPostReforma = Boolean(periodoReferencia && PERIODO_MES.test(periodoReferencia) && periodoReferencia >= CORTE_REFORMA_AUTONOMOS)
    if (esPostReforma) {
      return construirCategoria(sinPrefijo, `Autónomo cat. ${sinPrefijo} (2007+)`, 'autonomo_2007', true)
    }
    return construirCategoria(sinPrefijo, `Autónomo cat. ${sinPrefijo} (hist.)`, 'autonomo_historico', true)
  }

  // Esquema 2007+ (II..V y primas)
  const baseRomana = sinPrefijo.endsWith("'") ? sinPrefijo.slice(0, -1) : sinPrefijo
  if (ROMANOS_2007.has(baseRomana) && (sinPrefijo === baseRomana || sinPrefijo === `${baseRomana}'`)) {
    return construirCategoria(sinPrefijo, `Autónomo cat. ${sinPrefijo} (2007+)`, 'autonomo_2007')
  }

  // Esquema histórico (A..J y primas)
  const baseLetra = sinPrefijo.endsWith("'") ? sinPrefijo.slice(0, -1) : sinPrefijo
  if (LETRAS_HISTORICAS.has(baseLetra) && (sinPrefijo === baseLetra || sinPrefijo === `${baseLetra}'`)) {
    return construirCategoria(sinPrefijo, `Autónomo cat. ${sinPrefijo} (hist.)`, 'autonomo_historico')
  }

  return null
}

/**
 * Controla si una categoría (o su ausencia) es coherente con la vigencia normativa del tramo.
 */
export function validarVigenciaCategoria(
  cat: CategoriaCatalogada | null,
  desdeMes: string,
  hastaMes: string,
): AlertaVigencia[] {
  const alertas: AlertaVigencia[] = []
  if (!PERIODO_MES.test(desdeMes) || !PERIODO_MES.test(hastaMes) || desdeMes > hastaMes) {
    return alertas
  }
  if (!cat) {
    alertas.push({
      nivel: 'advertencia',
      codigo: 'sin_categoria',
      mensaje: 'Falta confirmar la categoría o el código de actividad en el original de SICAM.',
    })
    return alertas
  }

  if (cat.ambiguaCon2007 && desdeMes < CORTE_REFORMA_AUTONOMOS && hastaMes >= CORTE_REFORMA_AUTONOMOS) {
    alertas.push({
      nivel: 'advertencia',
      codigo: 'cruza_2007',
      mensaje:
        `La categoría «${cat.clave}» cambió de esquema en 03/2007 (Decreto 1866/2006). `
        + 'Separá el tramo hasta 02/2007 y desde 03/2007 para verificar cada equivalencia.',
    })
    return alertas
  }

  if (cat.esquema === 'autonomo_historico' && hastaMes > FIN_ESQUEMA_HISTORICO) {
    alertas.push({
      nivel: 'advertencia',
      codigo: 'fuera_vigencia',
      mensaje:
        `La categoría histórica «${cat.clave}» rigió hasta 02/2007, pero el tramo llega hasta ${formatoMes(hastaMes)}. `
        + 'Revisá la recategorización del Decreto 1866/2006 en el original.',
    })
  } else if (cat.esquema === 'autonomo_2007' && desdeMes < CORTE_REFORMA_AUTONOMOS) {
    alertas.push({
      nivel: 'advertencia',
      codigo: 'fuera_vigencia',
      mensaje:
        `La categoría «${cat.clave}» del Decreto 1866/2006 rige desde 03/2007, pero el tramo empieza en ${formatoMes(desdeMes)}. `
        + 'Confirmá la categoría histórica (A–J) en el original.',
    })
  } else if (cat.esquema === 'monotributo' && desdeMes < INICIO_MONOTRIBUTO) {
    alertas.push({
      nivel: 'advertencia',
      codigo: 'fuera_vigencia',
      mensaje:
        `El Monotributo rige desde 11/1998, pero el tramo empieza en ${formatoMes(desdeMes)}. `
        + 'Verificá si corresponde a autónomos históricos.',
    })
  }

  return alertas
}

/** Opciones legibles para `<CaseSelect>` al cargar o corregir tramos SICAM manualmente. */
export const OPCIONES_CATEGORIA_SICAM: Record<string, string> = {
  A: 'A (histórica hasta 02/2007)',
  B: 'B (histórica hasta 02/2007)',
  C: 'C (histórica hasta 02/2007)',
  D: 'D (histórica hasta 02/2007)',
  E: 'E (histórica hasta 02/2007)',
  F: 'F (histórica hasta 02/2007)',
  G: 'G (histórica hasta 02/2007)',
  H: 'H (histórica hasta 02/2007)',
  I: 'I (hist. hasta 02/2007 · cat. I desde 03/2007)',
  J: 'J (histórica hasta 02/2007)',
  "A'": "A' (diferencial hasta 02/2007)",
  "B'": "B' (diferencial hasta 02/2007)",
  "C'": "C' (diferencial hasta 02/2007)",
  "D'": "D' (diferencial hasta 02/2007)",
  "E'": "E' (diferencial hasta 02/2007)",
  "F'": "F' (diferencial hasta 02/2007)",
  "G'": "G' (diferencial hasta 02/2007)",
  "H'": "H' (diferencial hasta 02/2007)",
  "I'": "I' (diferencial hist. · cat. I' desde 03/2007)",
  "J'": "J' (diferencial hasta 02/2007)",
  II: 'II (Decreto 1866/2006 desde 03/2007)',
  III: 'III (Decreto 1866/2006 desde 03/2007)',
  IV: 'IV (Decreto 1866/2006 desde 03/2007)',
  V: 'V (Decreto 1866/2006 desde 03/2007)',
  "II'": "II' (diferencial desde 03/2007)",
  "III'": "III' (diferencial desde 03/2007)",
  "IV'": "IV' (diferencial desde 03/2007)",
  "V'": "V' (diferencial desde 03/2007)",
  MT: 'Monotributo (sin especificar categoría)',
  'MT-10': 'Monotributo cod. 10 (trabajador activo)',
  'MT-11': 'Monotributo cod. 11',
  'MT-12': 'Monotributo cod. 12',
  'MT-13': 'Monotributo cod. 13',
  'MT-A': 'Monotributo cat. A',
  'MT-B': 'Monotributo cat. B',
  'MT-C': 'Monotributo cat. C',
  'MT-D': 'Monotributo cat. D',
  'MT-E': 'Monotributo cat. E',
  'MT-F': 'Monotributo cat. F',
  'MT-G': 'Monotributo cat. G',
  'MT-H': 'Monotributo cat. H',
  'MT-I': 'Monotributo cat. I',
  'MT-J': 'Monotributo cat. J',
  'MT-K': 'Monotributo cat. K',
}
