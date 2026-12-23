import { formatIsoDate, formatPeriodo } from '../../lib/format'
import { formatOriginales, formatPesosExacto } from '../../lib/monedas'
import { criteriaSheets, type ReportSheet, type WorkbookReport } from '../exportacion/reportData'
import { etiquetaDeCausa, tiposDelMes, type ConciliacionResultado } from './conciliacionDraft'

const pesos = (decimal?: string) => (decimal === undefined ? '' : { decimal, format: '"$" #,##0.00' })
const coeficiente = (decimal?: string) => (decimal === undefined ? '' : { decimal, format: '0.000000' })
const estados = { coincide: 'Coincide', difiere: 'Difiere', sin_dato: 'Sin dato' }

/** La planilla de la comparación con ANSES: los datos, las causas y cada mes, tal como los devolvió la API. */
export function conciliacionReport(resultado: ConciliacionResultado, mock: boolean): WorkbookReport {
  const { explicacion } = resultado
  const valor = (texto: string | undefined, unidad: string) => (texto === undefined ? '' : unidad === 'pesos' ? pesos(texto)
    : unidad === 'periodo' ? formatPeriodo(texto) : unidad === 'fecha' ? formatIsoDate(texto) : texto)
  const hojas: ReportSheet[] = [
    {
      name: 'Resumen', headers: ['Concepto', 'Valor'], widths: [34, 68],
      rows: [
        ['Informe', 'Comparación con el detalle del beneficio de ANSES'],
        ...(mock ? [['Aviso', 'Resultado de demostración: importes del ejemplo fijo del contrato']] : []),
        ['Datos oficiales', formatPeriodo(resultado.version_datos)],
        ['Mes de alta', formatPeriodo(resultado.periodo_alta)],
        ['Promedio de Iusia', resultado.origen_promedio === 'simulado' ? 'Simulado: cargado a mano' : 'Reconstruido con las remuneraciones'],
        ...(explicacion ? [
          ['Haber del documento', pesos(explicacion.haber_informado)],
          ['Haber que calcula Iusia', pesos(explicacion.haber_calculado)],
          ['Diferencia (Iusia menos el documento)', pesos(explicacion.diferencia)],
          ['Sin explicar', pesos(explicacion.sin_explicar)],
          ...explicacion.notas.map((nota) => ['Nota', nota]),
        ] : []),
        ...resultado.controles_del_documento.map(({ nombre, coincide, detalle }) => [`Control: ${nombre}`, `${coincide ? 'Sí' : 'No'}. ${detalle}`]),
        ...resultado.advertencias.map((aviso) => ['Aviso', aviso]),
      ],
    },
    {
      name: 'Datos', headers: ['Dato', 'Documento', 'Iusia', 'Diferencia', 'Estado'], widths: [34, 20, 20, 20, 14],
      rows: resultado.conceptos.map(({ nombre, unidad, informado, calculado, diferencia, estado }) =>
        [nombre, valor(informado, unidad), valor(calculado, unidad), valor(diferencia, unidad), estados[estado]]),
    },
  ]
  if (explicacion?.causas.length) {
    hojas.push({
      name: 'Causas', headers: ['Causa', 'Importe', 'Detalle', 'Meses'], widths: [44, 18, 70, 44],
      rows: explicacion.causas.map(({ nombre, importe, detalle, periodos }) => [nombre, pesos(importe), detalle, (periodos ?? []).map(formatPeriodo).join(', ')]),
    })
  }
  if (resultado.meses) {
    hojas.push({
      name: 'Meses',
      headers: ['Mes', 'Tipo', 'Remuneración (documento)', 'Coeficiente (documento)', 'Actualizada (documento)',
        'Remuneración (Iusia)', 'SAC (Iusia)', 'Tomada (Iusia)', 'Coeficiente (Iusia)', 'Actualizada (Iusia)', 'Diferencia', 'Causa', 'Detalle'],
      widths: [12, 24, 20, 16, 20, 20, 18, 20, 16, 20, 18, 26, 70],
      rows: resultado.meses.map(({ periodo, tipo, informado, calculado, diferencia, causa, detalle }) => [
        formatPeriodo(periodo), tiposDelMes[tipo],
        pesos(informado?.remuneracion), coeficiente(informado?.coeficiente), pesos(informado?.actualizada),
        calculado?.originales ? formatOriginales(calculado.originales) : pesos(calculado?.remuneracion), pesos(calculado?.sac),
        calculado?.tomada_exacta ? formatPesosExacto(calculado.tomada_exacta) : pesos(calculado?.tomada), coeficiente(calculado?.coeficiente), pesos(calculado?.actualizada),
        pesos(diferencia), causa ? etiquetaDeCausa[causa] ?? causa : 'Coincide', detalle ?? '',
      ]),
    })
  }
  return {
    filename: `iusia-comparacion-anses-${resultado.periodo_alta}.xlsx`,
    sheets: [...hojas, ...criteriaSheets(['', resultado])],
  }
}
