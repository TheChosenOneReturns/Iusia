import ejemploDeAnses from '../../../../contracts/ejemplos/conciliacion.solicitud.json'
import { emptyCaseDetails, type CaseDetails, type CaseRequest } from '../caso/caseDraft'
import { borradorVacio } from '../comparativo/comparativoDraft'
import { detalleVacio, type CampoDelDetalle, type DetalleBorrador, type Procedencia } from '../conciliacion/conciliacionDraft'
import { sinDatos } from '../encuadre/encuadreDraft'
import { calculateInitial } from '../haber-inicial/initialCalculation'
import { camposDelWizard, exampleRequest } from '../inicio/quickCase'
import { liquidacionVacia, type LiquidationDraft } from '../liquidacion/liquidationDraft'
import { emptyIncomeBase, type IncomeBaseDraft } from '../prestaciones/incomeBase'
import { emptyBeneficiary, type BeneficiaryDraft } from '../prestaciones/pensionDraft'
import { completarCampo, type Trazo } from './escena'

/**
 * Los datos de ejemplo, escritos en vivo (DESIGN.md §11.20): cada parte arranca vacía y la pluma la completa sobre la
 * pantalla real. Al dejar el paso, la parte queda entera aunque la pluma no haya terminado. Todo es ficticio, y los
 * importes de lo cobrado salieron del motor: la guía no calcula nada.
 */
interface Parte { vacia: Record<string, unknown>; entera: Record<string, unknown>; trazos: readonly Trazo[] }

const completo = camposDelWizard(exampleRequest)
const datos = completo['carga.datos'] as CaseDetails
const servicios = completo['carga.servicios'] as readonly { desde: string; hasta: string }[]

const con = (campos: Partial<CaseDetails>, afiliado: Partial<CaseDetails['afiliado']>) =>
  ({ 'carga.datos': { ...emptyCaseDetails, ...campos, afiliado: { ...emptyCaseDetails.afiliado, ...afiliado } } })
const { sexo, fecha_nacimiento } = datos.afiliado
const { fecha_cese } = datos
const [primero, segundo] = servicios

const movilidad = (campos: Partial<Record<'haber' | 'periodo_base' | 'periodo_hasta', string>>) =>
  ({ 'movilidad.borrador': { haber: '', periodo_base: '', periodo_hasta: '', tramos_sentencia: [], treinta_anios_efectivos: false, ...campos } })

const liquidacion = (campos: Partial<LiquidationDraft>) => ({ 'liquidacion.borrador': { ...liquidacionVacia, ...campos } })
const fallo = { periodo_alta: '2025-11', haber_inicial_judicial: '860000', fecha_reclamo: '2026-03-10', fecha_liquidacion: '2026-11-30' }
const cobrado: LiquidationDraft['cobrado'] = [
  ['2025-11', '640000.00'], ['2025-12', '654976.00'], ['2026-01', '671153.91'], ['2026-02', '690281.80'],
  ['2026-03', '710161.92'], ['2026-04', '730756.62'], ['2026-05', '755456.19'], ['2026-06', '774946.96'],
  ['2026-07', '791608.32'], ['2026-08', '806569.72'], ['2026-09', '823588.34'], ['2026-10', '837259.91'],
].map(([periodo, monto], id) => ({ id, periodo, monto, procedencia: { version: 1, fuente: 'planilla' } }))

const intereses = (fecha_liquidacion: string, fila: { fecha?: string; monto?: string; concepto?: string } = {}) =>
  ({ 'calculadoras.intereses': { fecha_liquidacion, importes: [{ id: 0, fecha: '', monto: '', concepto: '', ...fila }] } })

/** Otro caso cargado, para las herramientas que comparan: con el del recorrido completo no habría nada que elegir. */
function casoCargado(solicitud: CaseRequest) {
  const remuneraciones = solicitud.remuneraciones?.map((fila, id) => ({ ...fila, id }))
  return { ...camposDelWizard(solicitud), ...(remuneraciones ? { 'carga.remuneraciones': remuneraciones } : {}), 'carga.solicitud': solicitud }
}

/** Una docente con años comunes. */
const docente = casoCargado({
  periodo_alta: '2026-11', fecha_cese: '2026-10-31', prestacion: 'jubilacion_ordinaria', criterio_actualizacion: 'oficial',
  afiliado: { sexo: 'mujer', fecha_nacimiento: '1966-03-10' },
  servicios: [
    { desde: '1990-03-01', hasta: '1999-02-28', tipo: 'dependencia', con_aportes: true },
    { desde: '1999-03-01', hasta: '2026-10-31', tipo: 'dependencia', con_aportes: true, regimen_especial: 'docente', frente_a_alumnos: true },
  ],
  promedio_actualizado: '1300000.00',
})
const conElCargo = (base: string) =>
  ({ 'encuadre.borrador': { docente: { ...sinDatos, base } } })

/** Alguien que se jubiló en 2015: ahí cada criterio paga distinto. Es el ejemplo del contrato. */
const jubilado = casoCargado({
  periodo_alta: '2015-09', fecha_cese: '2015-08-31', prestacion: 'jubilacion_ordinaria', criterio_actualizacion: 'oficial',
  afiliado: { sexo: 'varon', fecha_nacimiento: '1950-03-15' },
  servicios: [
    { desde: '1980-01-01', hasta: '1994-07-14', tipo: 'dependencia', con_aportes: true },
    { desde: '1994-07-15', hasta: '2015-08-31', tipo: 'dependencia', con_aportes: true },
  ],
  remuneraciones: Array.from({ length: 120 }, (_, i) => ({ periodo: `${2005 + Math.floor((i + 8) / 12)}-${String((i + 8) % 12 + 1).padStart(2, '0')}`, monto: '2000.00' })),
})
const comparacion = (fecha_reclamo: string, fecha_liquidacion: string) => ({ 'comparativo.borrador': { ...borradorVacio, fecha_reclamo, fecha_liquidacion } })

/** Alguien por jubilarse, con sus sueldos mes a mes, y lo que ANSES le otorgó con tres errores. Es el ejemplo del contrato. */
const porJubilarse = casoCargado(ejemploDeAnses.value.haber_inicial as CaseRequest)
const leido: Procedencia = { fuente: 'documento', pagina: 1 }
const { meses: mesesDeAnses, ...datosDeAnses } = ejemploDeAnses.value.detalle_beneficio
const detalleDeAnses: DetalleBorrador = {
  datos: { ...detalleVacio.datos, ...Object.fromEntries(Object.entries(datosDeAnses).map(([campo, valor]) => [campo, String(valor)])) },
  procedencias: Object.fromEntries(Object.keys(datosDeAnses).map((campo) => [campo as CampoDelDetalle, leido])),
  meses: mesesDeAnses.map(({ periodo, remuneracion, coeficiente, actualizada }, id) => ({ id, periodo, tipo: 'dependencia', monto: remuneracion, coeficiente, actualizada, procedencia: leido })),
}

const retiro = (campos: Partial<Record<'periodo_alta' | 'fecha_invalidez' | 'porcentaje_incapacidad', string>>, afiliado: { sexo?: string; fecha_nacimiento?: string } = {}) => ({
  'retiro.datos': {
    periodo_alta: '', fecha_invalidez: '', porcentaje_incapacidad: '', otras_prestaciones: '', zona_austral: '', ...campos,
    afiliado: { sexo: '', fecha_nacimiento: '', ...afiliado },
  },
})
const invalidez = { periodo_alta: '2026-11', fecha_invalidez: '2026-09-30' }
/** Los sesenta meses anteriores a la invalidez, con un sueldo que sube de a poco. */
const sesentaSueldos: IncomeBaseDraft['remuneraciones'] = Array.from({ length: 60 }, (_, id) => ({
  id, periodo: `${2021 + Math.floor((id + 9) / 12)}-${String((id + 9) % 12 + 1).padStart(2, '0')}`, monto: (120000 * 1.05 ** id).toFixed(2), tipo: 'dependencia',
}))
const ingreso = (campos: Partial<IncomeBaseDraft>) => ({ 'retiro.ingreso': { ...emptyIncomeBase, ...campos } })

const familiar = (id: number, campos: Partial<BeneficiaryDraft>): BeneficiaryDraft => ({ ...emptyBeneficiary, id, ...campos })
const familia = [
  familiar(0, { tipo: 'conyuge', etiqueta: 'Cónyuge' }),
  familiar(1, { etiqueta: 'Hija menor', fecha_nacimiento: '2016-08-20' }),
  familiar(2, { etiqueta: 'Hijo menor', fecha_nacimiento: '2012-05-01' }),
  familiar(3, { etiqueta: 'Hijo mayor', fecha_nacimiento: '2004-03-01' }),
]
const causante = { 'pension.fechas': { periodo_alta: '2026-11', fecha_fallecimiento: '2026-10-15' }, 'pension.situacion': 'jubilado' }

/** A quien le faltan dos años y pico, con un hueco antes de 1993 que la Ley 24.476 deja regularizar. */
const conHueco = casoCargado({
  periodo_alta: '2026-12', fecha_cese: '2026-10-31', prestacion: 'jubilacion_ordinaria', criterio_actualizacion: 'oficial',
  afiliado: { sexo: 'mujer', fecha_nacimiento: '1962-05-10' },
  servicios: [
    { desde: '1985-03-01', hasta: '1990-12-31', tipo: 'dependencia', con_aportes: true },
    { desde: '2005-01-01', hasta: '2026-10-31', tipo: 'dependencia', con_aportes: true },
  ],
  promedio_actualizado: '1200000.00',
})

const demostraciones = {
  'primer-caso': {
    datos: {
      vacia: con({}, {}),
      entera: { 'carga.datos': datos },
      trazos: [
        { en: '#sexo', escribe: con({}, { sexo }) },
        { en: '#fecha_nacimiento', escribe: con({}, { sexo, fecha_nacimiento }) },
        { en: '#fecha_cese', escribe: con({ fecha_cese }, { sexo, fecha_nacimiento }) },
        { en: '#periodo_alta', escribe: { 'carga.datos': datos } },
      ],
    },
    servicios: {
      vacia: { 'carga.servicios': [] },
      entera: { 'carga.servicios': servicios },
      trazos: [
        { en: '[data-guia="sumar-servicio"]', toca: true, escribe: { 'carga.servicios': [{ ...primero, desde: '', hasta: '' }] } },
        { en: '#servicio-desde-0', escribe: { 'carga.servicios': [{ ...primero, hasta: '' }] } },
        { en: '#servicio-hasta-0', escribe: { 'carga.servicios': [primero] } },
        { en: '[data-guia="sumar-servicio"]', toca: true, escribe: { 'carga.servicios': [primero, segundo] } },
      ],
    },
    importes: {
      vacia: { 'carga.modo': 'mensual', 'carga.promedio': '' },
      entera: { 'carga.modo': completo['carga.modo'], 'carga.promedio': completo['carga.promedio'] },
      trazos: [
        { en: 'label:has(> [name="modo"][value="simulacion"])', toca: true, escribe: { 'carga.modo': 'simulacion' } },
        { en: '#promedio_actualizado', letras: { campo: 'carga.promedio', texto: String(completo['carga.promedio']).replace(/\.00$/, '') } },
      ],
    },
  },
  '/derecho': {
    persona: {
      vacia: { ...con({}, {}), 'derecho.fecha': '', 'derecho.resultado': undefined },
      entera: { 'carga.datos': datos, 'derecho.fecha': fecha_cese },
      trazos: [
        { en: '#derecho-fecha', escribe: { 'derecho.fecha': fecha_cese } },
        { en: '#derecho-sexo', escribe: con({}, { sexo }) },
        { en: '#derecho-nacimiento', escribe: { 'carga.datos': datos } },
      ],
    },
    trabajos: {
      vacia: { 'carga.servicios': [] },
      entera: { 'carga.servicios': servicios },
      trazos: [{ escribe: { 'carga.servicios': servicios } }],
    },
  },
  '/movilidad': {
    haber: {
      vacia: { ...movilidad({}), 'movilidad.resultado': undefined },
      entera: movilidad({ haber: '640000', periodo_base: '2025-11', periodo_hasta: '2026-12' }),
      trazos: [
        { en: '#movilidad-haber', escribe: movilidad({ haber: '640000' }) },
        { en: '#movilidad-base', escribe: movilidad({ haber: '640000', periodo_base: '2025-11' }) },
        { en: '#movilidad-hasta', escribe: movilidad({ haber: '640000', periodo_base: '2025-11', periodo_hasta: '2026-12' }) },
      ],
    },
  },
  '/liquidacion': {
    fallo: {
      vacia: { ...liquidacion({}), 'liquidacion.resultado': undefined },
      entera: liquidacion(fallo),
      trazos: [
        { en: '#liquidacion-alta', escribe: liquidacion({ periodo_alta: fallo.periodo_alta }) },
        { en: '#liquidacion-haber', escribe: liquidacion({ ...fallo, fecha_reclamo: '', fecha_liquidacion: '' }) },
        { en: '#liquidacion-reclamo', escribe: liquidacion({ ...fallo, fecha_liquidacion: '' }) },
        { en: '#liquidacion-fecha', escribe: liquidacion(fallo) },
      ],
    },
    cobrado: {
      vacia: liquidacion(fallo),
      entera: liquidacion({ ...fallo, cobrado }),
      trazos: [{ escribe: liquidacion({ ...fallo, cobrado }) }],
    },
  },
  '/calculadoras': {
    hasta: {
      vacia: { ...intereses(''), 'calculadoras.intereses.resultado': undefined },
      entera: intereses('2026-11-30'),
      trazos: [{ en: '#calc-fecha-liquidacion', escribe: intereses('2026-11-30') }],
    },
    importe: {
      vacia: {},
      entera: intereses('2026-11-30', { fecha: '2024-03-31', monto: '100000', concepto: 'Diferencia de marzo' }),
      trazos: [
        { en: '#calc-fecha-0', escribe: intereses('2026-11-30', { fecha: '2024-03-31' }) },
        { en: '#calc-monto-0', escribe: intereses('2026-11-30', { fecha: '2024-03-31', monto: '100000' }) },
        { en: '#calc-concepto-0', escribe: intereses('2026-11-30', { fecha: '2024-03-31', monto: '100000', concepto: 'Diferencia de marzo' }) },
      ],
    },
  },
  '/encuadre': {
    cargo: {
      vacia: { ...docente, ...conElCargo('') },
      entera: { ...docente, ...conElCargo('1600000') },
      trazos: [{ en: '[id="base.docente"]', escribe: conElCargo('1600000') }],
    },
  },
  '/comparativo': {
    fechas: {
      vacia: { ...jubilado, ...comparacion('', ''), 'comparativo.resultado': undefined },
      entera: { ...jubilado, ...comparacion('2026-03-31', '2026-11-30') },
      trazos: [
        { en: '#comparativo-reclamo', escribe: comparacion('2026-03-31', '') },
        { en: '#comparativo-liquidacion', escribe: comparacion('2026-03-31', '2026-11-30') },
      ],
    },
  },
  '/haber-inicial': {
    caso: { vacia: porJubilarse, entera: porJubilarse, trazos: [] },
  },
  '/conciliacion': {
    detalle: {
      vacia: { ...porJubilarse, 'conciliacion.borrador': detalleVacio, 'conciliacion.resultado': undefined },
      entera: { ...porJubilarse, 'conciliacion.borrador': detalleDeAnses },
      trazos: [{ escribe: { 'conciliacion.borrador': detalleDeAnses } }],
    },
  },
  '/retiro-invalidez': {
    persona: {
      vacia: { ...retiro({}), 'retiro.resultado': undefined },
      entera: retiro({ ...invalidez, porcentaje_incapacidad: '70' }, { sexo: 'varon', fecha_nacimiento: '1975-03-10' }),
      trazos: [
        { en: '#periodo_alta', escribe: retiro({ periodo_alta: invalidez.periodo_alta }) },
        { en: '#fecha_invalidez', escribe: retiro(invalidez) },
        { en: '#sexo', escribe: retiro(invalidez, { sexo: 'varon' }) },
        { en: '#fecha_nacimiento', escribe: retiro(invalidez, { sexo: 'varon', fecha_nacimiento: '1975-03-10' }) },
        { en: '#porcentaje_incapacidad', escribe: retiro({ ...invalidez, porcentaje_incapacidad: '70' }, { sexo: 'varon', fecha_nacimiento: '1975-03-10' }) },
      ],
    },
    sueldos: {
      vacia: ingreso({}),
      entera: ingreso({ condicion_aportante: 'regular', remuneraciones: sesentaSueldos }),
      trazos: [
        { escribe: ingreso({ remuneraciones: sesentaSueldos }) },
        { en: '#condicion_aportante', escribe: ingreso({ condicion_aportante: 'regular', remuneraciones: sesentaSueldos }) },
      ],
    },
  },
  '/pension': {
    causante: {
      vacia: { 'pension.fechas': { periodo_alta: '', fecha_fallecimiento: '' }, 'pension.situacion': 'jubilado', 'pension.haber': '', 'pension.resultado': undefined },
      entera: { ...causante, 'pension.haber': '1500000' },
      trazos: [
        { en: '#periodo_alta', escribe: { 'pension.fechas': { periodo_alta: '2026-11', fecha_fallecimiento: '' } } },
        { en: '#fecha_fallecimiento', escribe: causante },
        { en: '#haber', letras: { campo: 'pension.haber', texto: '1500000' } },
      ],
    },
    familia: {
      vacia: { 'pension.beneficiarios': [familiar(0, {})] },
      entera: { 'pension.beneficiarios': familia },
      trazos: [
        { en: '#tipo-0', escribe: { 'pension.beneficiarios': familia.slice(0, 1) } },
        ...[2, 3, 4].map((cuantos): Trazo => ({ en: '[data-guia="sumar-beneficiario"]', toca: true, escribe: { 'pension.beneficiarios': familia.slice(0, cuantos) } })),
      ],
    },
  },
  '/moratoria': {
    persona: {
      vacia: conHueco,
      entera: conHueco,
      trazos: [
        { en: '#moratoria-fecha', pone: '2026-11-16' },
        { en: '#moratoria-nacimiento', pone: '1962-05-10' },
        { en: '#moratoria-sexo', pone: 'mujer' },
      ],
    },
  },
} satisfies Record<string, Record<string, Parte>>

const partesDe = (recorrido: string): Record<string, Parte> => (demostraciones as Record<string, Record<string, Parte>>)[recorrido] ?? {}

export const trazosDe = (recorrido: string, parte: string) => partesDe(recorrido)[parte]?.trazos
export const parteEntera = (recorrido: string, parte: string) => partesDe(recorrido)[parte]?.entera ?? {}
/** Lo que esa parte completa en la pantalla y no en el caso. */
export const completarPantalla = (recorrido: string, parte: string) =>
  trazosDe(recorrido, parte)?.forEach(({ en, pone }) => { if (en && pone !== undefined) completarCampo(en, pone) })

/** Lo que hay que calcular antes de empezar: el haber se muestra ya hecho, y lo hace el motor. `undefined` si no llegó. */
export async function preparar(recorrido: string): Promise<Record<string, unknown> | undefined> {
  if (recorrido !== '/haber-inicial') return {}
  const respuesta = await calculateInitial(porJubilarse['carga.solicitud'], false).catch(() => undefined)
  return respuesta && 'calculation' in respuesta ? { 'haber.calculo': respuesta.calculation } : undefined
}

/** El caso como tiene que verse: lo que ya se escribió, entero; lo demás, vacío. */
export const casoCon = (recorrido: string, escritas: ReadonlySet<string>): Record<string, unknown> =>
  Object.assign({}, ...Object.entries(partesDe(recorrido)).map(([nombre, { vacia, entera }]) => escritas.has(nombre) ? entera : vacia))
export const casoEntero = (recorrido: string) => casoCon(recorrido, new Set(Object.keys(partesDe(recorrido))))

/** Lo que se puede cambiar en «Cambiá un dato y mirá»: la misma solicitud del ejemplo, con un dato distinto. */
export const variantes: readonly { nombre: string; solicitud: CaseRequest }[] = [
  { nombre: 'Como está', solicitud: exampleRequest },
  { nombre: 'Doble sueldo', solicitud: { ...exampleRequest, promedio_actualizado: '4000000.00' } },
  { nombre: '10 años menos', solicitud: { ...exampleRequest, servicios: [exampleRequest.servicios[0], { ...exampleRequest.servicios[1], desde: '2011-11-01' }] } },
]
