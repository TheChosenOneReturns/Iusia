/**
 * El ejemplo de cada página de módulo, tal cual sale de los ejemplos dorados del contrato (`contracts/ejemplos/`): los
 * mismos que el backend reproduce exactos en sus pruebas. El sitio no calcula: solo elige qué mostrar y le da formato
 * (DESIGN.md §1.5). Las normas de cada página salen de la trazabilidad de su ejemplo.
 */
import type { components } from '../../../src/api/schema'
import { formatDecimal, formatIsoDate, formatPeriodo, formatPesos } from '../../../src/lib/format'
import type { SlugDeModulo } from '../../../src/features/landing/modulos'
import actualizacionDorada from '../../../../contracts/ejemplos/actualizacion.resultado.json'
import comparativoDorado from '../../../../contracts/ejemplos/comparativo.resultado.json'
import haberDorado from '../../../../contracts/ejemplos/haber-inicial.resultado.json'
import interesesDorados from '../../../../contracts/ejemplos/intereses.resultado.json'
import liquidacionDorada from '../../../../contracts/ejemplos/liquidacion-badaro.resultado.json'
import moratoriaDorada from '../../../../contracts/ejemplos/moratoria.resultado.json'
import movilidadBadaro from '../../../../contracts/ejemplos/movilidad-badaro.resultado.json'
import movilidadDorada from '../../../../contracts/ejemplos/movilidad.resultado.json'
import pensionDorada from '../../../../contracts/ejemplos/pension.resultado.json'
import retiroDorado from '../../../../contracts/ejemplos/retiro-invalidez.resultado.json'

type Esquemas = components['schemas']
export type Paso = Esquemas['Paso']

const HABER = haberDorado.value as Esquemas['HaberInicialResultado']
const RETIRO = retiroDorado.value as Esquemas['RetiroInvalidezResultado']
const PENSION = pensionDorada.value as Esquemas['PensionResultado']
const MORATORIA = moratoriaDorada.value as Esquemas['MoratoriaResultado']
const MOVILIDAD = movilidadDorada.value as Esquemas['MovilidadResultado']
const BADARO = movilidadBadaro.value as Esquemas['MovilidadResultado']
const LIQUIDACION = liquidacionDorada.value as Esquemas['LiquidacionResultado']
const COMPARATIVO = comparativoDorado.value as Esquemas['ComparativoResultado']
const INTERESES = interesesDorados.value as Esquemas['InteresesResultado']
const ACTUALIZACION = actualizacionDorada.value as Esquemas['ActualizacionResultado']

export interface Cifra {
  rotulo: string
  valor: string
}

export interface Tabla {
  /** Lo que dice la tabla, para el lector de pantalla. */
  leyenda: string
  columnas: readonly { titulo: string; numero?: boolean }[]
  filas: readonly (readonly string[])[]
}

export interface Bloque {
  titulo: string
  bajada?: string
  cifras?: readonly Cifra[]
  tabla?: Tabla
  lista?: readonly string[]
  pasos?: readonly Paso[]
}

export interface Fuente {
  texto: string
  url: string
}

export interface Ejemplo {
  /** Los archivos de `contracts/ejemplos/` de donde sale todo lo que muestra. */
  archivos: readonly string[]
  bloques: readonly Bloque[]
  /** Las normas que cita la trazabilidad del ejemplo, sin repetir. */
  normas: readonly string[]
  /** Las fuentes oficiales con dirección pública que cita la trazabilidad. */
  fuentes: readonly Fuente[]
  /** Lo que la respuesta advierte, tal cual. */
  advertencias: readonly string[]
}

/** Lo que cita una norma: «Ley», «Decreto», «CSJN»… Deja afuera «Dato de entrada» o «Sentencia de reajuste». */
const ES_NORMA = /^(Ley|Leyes|Decreto|DNU|Res\.|Resolución|Disposición|CSJN|Art\.|Badaro|Código)/

interface ConNorma {
  norma?: string | null
  fuente?: string | null
  fuente_url?: string | null
}

/** La cabeza de cada norma (lo que va antes de «: »), sin repetir y en el orden de la traza. */
function normasDe(citas: readonly ConNorma[]) {
  const normas = citas
    .map(({ norma }) => norma?.split(': ')[0].trim())
    .filter((norma): norma is string => Boolean(norma && ES_NORMA.test(norma)))
  return [...new Set(normas)]
}

/** El nombre de cada sitio oficial que citan los ejemplos, para las fuentes que no traen el suyo. */
const SITIOS_OFICIALES: Record<string, string> = {
  'www.argentina.gob.ar': 'Argentina.gob.ar',
  'servicios.infoleg.gob.ar': 'InfoLEG',
  'www.boletinoficial.gob.ar': 'Boletín Oficial',
  'biblioteca.afip.gob.ar': 'Biblioteca electrónica de ARCA',
  'biblioteca.arca.gob.ar': 'Biblioteca electrónica de ARCA',
  'api.bcra.gob.ar': 'API del BCRA',
  'apis.datos.gob.ar': 'Series de tiempo de datos.gob.ar',
  'www.indec.gob.ar': 'INDEC',
}

/**
 * Las fuentes con una dirección pública, sin repetir la dirección. Si el paso no nombra su fuente, se nombra con el
 * sitio y la norma que cita, así ninguna queda como una dirección suelta.
 */
function fuentesDe(citas: readonly ConNorma[]) {
  const vistas = new Map<string, Fuente>()
  for (const { fuente, fuente_url: url, norma } of citas) {
    if (!url?.startsWith('https://') || vistas.has(url)) continue
    const sitio = SITIOS_OFICIALES[new URL(url).host] ?? new URL(url).host
    const cabeza = norma?.split(': ')[0].trim()
    vistas.set(url, { texto: fuente ?? (cabeza ? `${sitio}: ${cabeza}` : sitio), url })
  }
  return [...vistas.values()]
}

/** El haber cita sus normas en la traza y también en el suplemento, el bono y el neto del mes. */
const CITAS_DEL_HABER: ConNorma[] = [...HABER.trazabilidad, HABER.suplemento_smvm, HABER.bono_previsional, HABER.neto_estimado]
  .filter((cita): cita is NonNullable<typeof cita> => Boolean(cita))

const anios =(valor: string | number) => `${formatDecimal(String(valor))} años`
const porcentaje = (valor: string) => `${formatDecimal(valor)} %`
const siNo = (valor: boolean) => (valor ? 'Sí' : 'No')

const REGIMENES_MORATORIA: Record<string, string> = {
  ley_24476: 'Ley 24.476',
  ley_27705_unidad_pago: 'Ley 27.705 · Unidad de Pago',
  ley_27705_ucap: 'Ley 27.705 · UCAP',
}

const FORMULAS: Record<string, string> = {
  dnu_274_2024: 'DNU 274/2024',
  badaro: 'Badaro',
  ley_24463: 'Ley 24.463',
  ley_26417: 'Ley 26.417',
  ley_27426: 'Ley 27.426',
  ley_27609: 'Ley 27.609',
  titulo: 'Regla del título',
}

function mesesDeMovilidad(resultado: Esquemas['MovilidadResultado'], leyenda: string): Tabla {
  return {
    leyenda,
    columnas: [{ titulo: 'Mes' }, { titulo: 'Fórmula' }, { titulo: 'Movilidad', numero: true }, { titulo: 'Haber', numero: true }, { titulo: 'Norma' }],
    filas: resultado.meses.map((mes) => [
      formatPeriodo(mes.periodo),
      FORMULAS[mes.formula] ?? mes.formula,
      porcentaje(mes.movilidad),
      formatPesos(mes.haber),
      mes.norma,
    ]),
  }
}

const haber: Ejemplo = {
  archivos: ['haber-inicial.resultado.json'],
  bloques: [
    {
      titulo: 'Jubilación ordinaria con alta en ' + formatPeriodo(HABER.periodo_alta),
      bajada: 'Un caso ficticio en modo simulación: el promedio de las remuneraciones se informa y el motor arma el haber.',
      cifras: [
        { rotulo: 'Haber inicial', valor: formatPesos(HABER.haber_inicial) },
        { rotulo: 'PBU', valor: formatPesos(HABER.componentes.pbu) },
        { rotulo: 'PC', valor: formatPesos(HABER.componentes.pc) },
        { rotulo: 'PAP', valor: formatPesos(HABER.componentes.pap) },
        { rotulo: 'Promedio actualizado', valor: formatPesos(HABER.promedio_actualizado) },
        { rotulo: 'Años computados', valor: anios(HABER.anios_computados.total) },
        ...(HABER.total_mensual ? [{ rotulo: 'Total del mes', valor: formatPesos(HABER.total_mensual) }] : []),
      ],
      lista: HABER.requisitos.map(({ requisito, cumple, detalle }) => `${requisito}: ${cumple ? 'cumple' : 'no cumple'}. ${detalle}`),
      pasos: HABER.trazabilidad,
    },
  ],
  normas: normasDe(CITAS_DEL_HABER),
  fuentes: fuentesDe(CITAS_DEL_HABER),
  advertencias: HABER.advertencias,
}

const retiro: Ejemplo = {
  archivos: ['retiro-invalidez.resultado.json'],
  bloques: [
    {
      titulo: 'Retiro por invalidez con alta en ' + formatPeriodo(RETIRO.periodo_alta),
      bajada: 'Un aportante regular ficticio, con la invalidez del ' + formatIsoDate(RETIRO.fecha_invalidez) + '.',
      cifras: [
        { rotulo: 'Ingreso base', valor: formatPesos(RETIRO.ingreso_base) },
        { rotulo: 'Meses computados', valor: String(RETIRO.meses_computados) },
        { rotulo: 'Porcentaje aplicado', valor: porcentaje(RETIRO.porcentaje_aplicado) },
        { rotulo: 'Haber inicial', valor: formatPesos(RETIRO.haber_inicial) },
        ...(RETIRO.total_mensual ? [{ rotulo: 'Total del mes', valor: formatPesos(RETIRO.total_mensual) }] : []),
      ],
      lista: RETIRO.requisitos.map(({ requisito, cumple, detalle }) => `${requisito}: ${cumple ? 'cumple' : 'no cumple'}. ${detalle}`),
      pasos: RETIRO.trazabilidad,
    },
  ],
  normas: normasDe(RETIRO.trazabilidad),
  fuentes: fuentesDe(RETIRO.trazabilidad),
  advertencias: RETIRO.advertencias,
}

const pension: Ejemplo = {
  archivos: ['pension.resultado.json'],
  bloques: [
    {
      titulo: 'Pensión de un jubilado, con cónyuge y tres hijos',
      bajada: 'Un grupo ficticio en el que la suma de los porcentajes legales pasa del 100 %: las partes se reducen a prorrata.',
      cifras: [
        { rotulo: 'Haber base', valor: formatPesos(PENSION.haber_base) },
        { rotulo: 'Suma de los porcentajes legales', valor: porcentaje(PENSION.porcentaje_legal_total) },
        { rotulo: 'Prorrata', valor: siNo(PENSION.prorrata_aplicada) },
        { rotulo: 'Total de pensiones', valor: formatPesos(PENSION.total_pensiones) },
      ],
      tabla: {
        leyenda: 'La parte de cada beneficiario',
        columnas: [{ titulo: 'Beneficiario' }, { titulo: 'Con derecho' }, { titulo: 'Porcentaje legal', numero: true }, { titulo: 'Porcentaje aplicado', numero: true }, { titulo: 'Haber', numero: true }],
        filas: PENSION.beneficiarios.map((beneficiario) => [
          beneficiario.etiqueta ?? beneficiario.tipo,
          siNo(beneficiario.tiene_derecho),
          porcentaje(beneficiario.porcentaje_legal),
          porcentaje(beneficiario.porcentaje_aplicado),
          formatPesos(beneficiario.haber),
        ]),
      },
      pasos: PENSION.trazabilidad,
    },
  ],
  normas: normasDe(PENSION.trazabilidad),
  fuentes: fuentesDe(PENSION.trazabilidad),
  advertencias: PENSION.advertencias,
}

const moratoria: Ejemplo = {
  archivos: ['moratoria.resultado.json'],
  bloques: [
    {
      titulo: 'Una persona de ' + MORATORIA.edad_al_solicitar + ' años con ' + MORATORIA.meses_con_aportes + ' meses con aportes',
      bajada: 'Un caso ficticio: los meses que faltan para los 30 años y lo que ofrece cada régimen.',
      cifras: [
        { rotulo: 'Meses con aportes', valor: String(MORATORIA.meses_con_aportes) },
        { rotulo: 'Meses exigidos', valor: String(MORATORIA.meses_exigidos) },
        { rotulo: 'Meses que faltan', valor: String(MORATORIA.meses_faltantes) },
        { rotulo: 'Meses que faltan con el plan', valor: String(MORATORIA.meses_faltantes_tras_el_plan) },
      ],
      tabla: {
        leyenda: 'Lo que ofrece cada régimen de moratoria',
        columnas: [{ titulo: 'Régimen' }, { titulo: 'Disponible' }, { titulo: 'Meses a regularizar', numero: true }, { titulo: 'Deuda', numero: true }, { titulo: 'Cuota', numero: true }, { titulo: 'Motivo' }],
        filas: MORATORIA.opciones.map((opcion) => [
          REGIMENES_MORATORIA[opcion.regimen] ?? opcion.regimen,
          siNo(opcion.disponible),
          String(opcion.meses_a_regularizar),
          opcion.deuda ? formatPesos(opcion.deuda) : 'No se calcula',
          opcion.cuota && opcion.cuotas ? `${opcion.cuotas} de ${formatPesos(opcion.cuota)}` : '—',
          opcion.motivo,
        ]),
      },
      pasos: MORATORIA.trazabilidad,
    },
  ],
  normas: normasDe([...MORATORIA.trazabilidad, ...MORATORIA.opciones.map(({ norma, fuente_url }) => ({ norma, fuente: norma, fuente_url }))]),
  fuentes: fuentesDe([...MORATORIA.trazabilidad, ...MORATORIA.opciones.map(({ norma, fuente_url }) => ({ norma, fuente: norma, fuente_url }))]),
  advertencias: MORATORIA.advertencias,
}

const movilidad: Ejemplo = {
  archivos: ['movilidad.resultado.json', 'movilidad-badaro.resultado.json'],
  bloques: [
    {
      titulo: 'Con la ley de cada período',
      bajada: `${formatPesos(MOVILIDAD.haber_base)} de ${formatPeriodo(MOVILIDAD.periodo_base)}, movido con la movilidad legal hasta ${formatPeriodo(MOVILIDAD.periodo_final)}.`,
      cifras: [
        { rotulo: `Haber de ${formatPeriodo(MOVILIDAD.periodo_final)}`, valor: formatPesos(MOVILIDAD.haber_final) },
        { rotulo: 'Variación acumulada', valor: porcentaje(MOVILIDAD.variacion_acumulada) },
      ],
      tabla: mesesDeMovilidad(MOVILIDAD, 'La movilidad legal de cada mes'),
    },
    {
      titulo: 'Con el tramo de una sentencia: Badaro',
      bajada: `${formatPesos(BADARO.haber_base)} de ${formatPeriodo(BADARO.periodo_base)}, con el índice de salarios del INDEC en el tramo de la sentencia y la ley después.`,
      cifras: [
        { rotulo: `Haber de ${formatPeriodo(BADARO.periodo_final)}`, valor: formatPesos(BADARO.haber_final) },
        { rotulo: 'Variación acumulada', valor: porcentaje(BADARO.variacion_acumulada) },
      ],
      tabla: mesesDeMovilidad(BADARO, 'La movilidad de cada mes, con el tramo de Badaro'),
    },
  ],
  normas: normasDe([...MOVILIDAD.meses, ...BADARO.meses]),
  fuentes: [],
  advertencias: [],
}

const liquidacion: Ejemplo = {
  archivos: ['liquidacion-badaro.resultado.json'],
  bloques: [
    {
      titulo: 'Una sentencia por Badaro, con el índice del INDEC',
      bajada: `Las diferencias de ${formatPeriodo(LIQUIDACION.meses[0].periodo)} a ${formatPeriodo(LIQUIDACION.meses[LIQUIDACION.meses.length - 1].periodo)}, con un pago ya reconocido. Datos ficticios.`,
      cifras: [
        { rotulo: 'Capital', valor: formatPesos(LIQUIDACION.totales.capital) },
        { rotulo: 'Intereses', valor: formatPesos(LIQUIDACION.totales.intereses) },
        { rotulo: 'Total a cobrar', valor: formatPesos(LIQUIDACION.totales.total) },
        { rotulo: 'Meses liquidados', valor: String(LIQUIDACION.meses.length) },
      ],
      pasos: LIQUIDACION.trazabilidad,
    },
  ],
  normas: normasDe(LIQUIDACION.trazabilidad),
  fuentes: fuentesDe(LIQUIDACION.trazabilidad),
  advertencias: LIQUIDACION.advertencias,
}

const comparativo: Ejemplo = {
  archivos: ['comparativo.resultado.json'],
  bloques: [
    {
      titulo: 'Un alta de ' + formatPeriodo(COMPARATIVO.periodo_alta) + ', reclamada en ' + formatIsoDate(COMPARATIVO.fecha_reclamo),
      bajada: 'Los escenarios que la API propone para un caso ficticio, liquidados contra lo que pagó ANSES al ' + formatIsoDate(COMPARATIVO.fecha_liquidacion) + '.',
      cifras: [
        { rotulo: 'Lo que pagó ANSES en el último mes', valor: formatPesos(COMPARATIVO.cobrado_final) },
        ...(COMPARATIVO.mayor_total ? [{ rotulo: 'Escenario de mayor total', valor: COMPARATIVO.mayor_total }] : []),
      ],
      tabla: {
        leyenda: 'Cada escenario, lado a lado',
        columnas: [{ titulo: 'Escenario' }, { titulo: 'Haber inicial', numero: true }, { titulo: 'Haber del último mes', numero: true }, { titulo: 'Diferencia mensual', numero: true }, { titulo: 'Total', numero: true }],
        filas: COMPARATIVO.escenarios.map((escenario) => [
          escenario.nombre,
          escenario.haber_inicial ? formatPesos(escenario.haber_inicial) : '—',
          escenario.haber_final ? formatPesos(escenario.haber_final) : '—',
          escenario.diferencia_mensual ? formatPesos(escenario.diferencia_mensual) : '—',
          escenario.totales ? formatPesos(escenario.totales.total) : '—',
        ]),
      },
      lista: [
        ...COMPARATIVO.escenarios.map(({ nombre, descripcion }) => `${nombre}: ${descripcion}`),
        ...COMPARATIVO.no_aplican.map(({ nombre, motivo }) => `${nombre} no aplica. ${motivo}`),
      ],
      pasos: COMPARATIVO.trazabilidad,
    },
  ],
  normas: normasDe(COMPARATIVO.trazabilidad),
  fuentes: fuentesDe(COMPARATIVO.trazabilidad),
  advertencias: COMPARATIVO.advertencias,
}

const calculadoras: Ejemplo = {
  archivos: ['intereses.resultado.json', 'actualizacion.resultado.json'],
  bloques: [
    {
      titulo: 'Intereses a tasa pasiva al ' + formatIsoDate(INTERESES.fecha_liquidacion),
      bajada: 'Tres importes ficticios llevados a la fecha de liquidación con la tasa pasiva del BCRA.',
      cifras: [
        { rotulo: 'Capital', valor: formatPesos(INTERESES.totales.capital) },
        { rotulo: 'Intereses', valor: formatPesos(INTERESES.totales.intereses) },
        { rotulo: 'Total', valor: formatPesos(INTERESES.totales.total) },
      ],
      tabla: {
        leyenda: 'Cada importe con su coeficiente y su interés',
        columnas: [{ titulo: 'Fecha' }, { titulo: 'Concepto' }, { titulo: 'Importe', numero: true }, { titulo: 'Coeficiente', numero: true }, { titulo: 'Interés', numero: true }, { titulo: 'Total', numero: true }],
        filas: INTERESES.importes.map((importe) => [
          formatIsoDate(importe.fecha),
          importe.concepto ?? '—',
          formatPesos(importe.monto),
          formatDecimal(importe.coeficiente),
          formatPesos(importe.interes),
          formatPesos(importe.total),
        ]),
      },
      pasos: INTERESES.trazabilidad,
    },
    {
      titulo: 'Actualización con el IPC a ' + formatPeriodo(ACTUALIZACION.periodo_destino),
      bajada: 'Dos importes ficticios llevados a otro mes con el índice de precios del INDEC.',
      cifras: [
        { rotulo: 'Importes originales', valor: formatPesos(ACTUALIZACION.totales.original) },
        { rotulo: 'Actualizados', valor: formatPesos(ACTUALIZACION.totales.actualizado) },
      ],
      tabla: {
        leyenda: 'Cada importe con su coeficiente',
        columnas: [{ titulo: 'Período' }, { titulo: 'Concepto' }, { titulo: 'Importe', numero: true }, { titulo: 'Coeficiente', numero: true }, { titulo: 'Actualizado', numero: true }],
        filas: ACTUALIZACION.importes.map((importe) => [
          formatPeriodo(importe.periodo),
          importe.concepto ?? '—',
          formatPesos(importe.monto),
          formatDecimal(importe.coeficiente),
          formatPesos(importe.actualizado),
        ]),
      },
      pasos: ACTUALIZACION.trazabilidad,
    },
  ],
  normas: normasDe([...INTERESES.trazabilidad, ...ACTUALIZACION.trazabilidad]),
  fuentes: fuentesDe([...INTERESES.trazabilidad, ...ACTUALIZACION.trazabilidad]),
  advertencias: [...INTERESES.advertencias, ...ACTUALIZACION.advertencias],
}

/** El índice de la tasa pasiva a la liquidación, como lo informa el primer paso de la calculadora de intereses. */
const TASA_PASIVA = INTERESES.trazabilidad[0]

const indices: Ejemplo = {
  archivos: ['actualizacion.resultado.json', 'intereses.resultado.json'],
  bloques: [
    {
      titulo: 'Valores de las series, tal como los usa el motor',
      bajada: 'Los mismos valores con que las calculadoras de los ejemplos llevan los importes: el IPC de cada período y el índice de la tasa pasiva.',
      tabla: {
        leyenda: 'Valores de las series oficiales',
        columnas: [{ titulo: 'Serie' }, { titulo: 'Período o fecha' }, { titulo: 'Valor', numero: true }, { titulo: 'Fuente' }],
        filas: [
          ...ACTUALIZACION.importes.map((importe) => ['IPC', formatPeriodo(importe.periodo), formatDecimal(importe.valor_origen), 'INDEC']),
          ['IPC', formatPeriodo(ACTUALIZACION.periodo_destino), formatDecimal(ACTUALIZACION.valor_destino), 'INDEC'],
          ['Tasa pasiva del BCRA (índice)', formatIsoDate(INTERESES.fecha_liquidacion), formatDecimal(TASA_PASIVA.valor), 'BCRA'],
        ],
      },
      pasos: [ACTUALIZACION.trazabilidad[0], TASA_PASIVA],
    },
  ],
  normas: normasDe([ACTUALIZACION.trazabilidad[0], TASA_PASIVA]),
  fuentes: fuentesDe([ACTUALIZACION.trazabilidad[0], TASA_PASIVA]),
  advertencias: [],
}

export const EJEMPLOS: Record<SlugDeModulo, Ejemplo> = {
  'haber-inicial': haber,
  'retiro-por-invalidez': retiro,
  'pension-por-fallecimiento': pension,
  moratoria,
  movilidad,
  'liquidacion-de-sentencias': liquidacion,
  'comparar-escenarios': comparativo,
  calculadoras,
  'indices-oficiales': indices,
}
