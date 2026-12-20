import { describe, expect, it } from 'vitest'
import type { CellObject } from 'write-excel-file/browser'
import solicitud from '../../../contracts/ejemplos/haber-inicial-detalle.solicitud.json'
import resultado from '../../../contracts/ejemplos/haber-inicial-detalle.resultado.json'
import moratoriaResultado from '../../../contracts/ejemplos/moratoria.resultado.json'
import type { components } from '../../src/api/schema'
import {
  analizarBaches,
  hojaBachesYMoratoria,
  hojaCalendarioRemuneraciones,
  hojaRemuneraciones,
  hojaTrazabilidad,
  libroRemuneraciones,
  nombreDelArchivo,
  type DatosDelDetalle,
} from '../../src/features/exportacion/remuneracionesWorkbook'

type Request = components['schemas']['HaberInicialSolicitud']
const datos = {
  result: resultado.value,
  request: solicitud.value as Request,
  nombre: 'Caso ficticio',
  criterio: 'Coeficientes oficiales',
} as DatosDelDetalle
const detalle = datos.result.detalle_promedio

const celda = (valor: unknown) => valor as CellObject
const textos = (fila: unknown[]) => fila.map((valor) => celda(valor)?.value).filter((valor) => valor !== undefined && valor !== '')

describe('Excel de las 120 remuneraciones (DESIGN.md §21.1t)', () => {
  const hoja = hojaRemuneraciones(datos, new Date(2026, 11, 12))
  const encabezado = hoja.data.findIndex((fila) => celda(fila[1])?.value === 'Remuneración declarada')
  const meses = hoja.data.slice(encabezado + 1, encabezado + 1 + detalle.meses.length)

  it('arma la hoja con la marca a la izquierda, el encabezado fijo y en horizontal', () => {
    expect(hoja.sheet).toBe('Remuneraciones')
    expect(hoja.stickyRowsCount).toBe(encabezado + 1)
    expect(hoja.orientation).toBe('landscape')
    expect(hoja.showGridLines).toBe(false)
    expect(textos(hoja.data[0])).toEqual(['Detalle del promedio de las remuneraciones'])
    expect(textos(hoja.data[encabezado])).toEqual([
      'Período', 'Remuneración declarada', 'SAC informado', 'Remuneración computable', 'Base imponible máxima',
      '¿Topeada?', 'Remuneración tomada', 'Coeficiente al cese', 'Remuneración actualizada',
    ])
  })

  it('pone los datos del caso que vinieron en la solicitud y el resultado', () => {
    const arriba = hoja.data.slice(0, encabezado).flatMap(textos)
    expect(arriba).toEqual(expect.arrayContaining([
      'Caso ficticio', 'Varón · 65 años al cese', '31/10/2026', '11/2026', '11/2023 a 10/2026',
      '36 de 120 · 1 con tope · 1 con tope al cese · 6 con SAC', 'Coeficientes oficiales', Number(detalle.promedio),
    ]))
  })

  it('lleva los meses computables en orden, con los importes de la API como números', () => {
    expect(meses).toHaveLength(detalle.meses.length)
    expect(meses).toHaveLength(36)
    expect(meses.map((fila) => celda(fila[0]).value)).toEqual(detalle.meses.map(({ periodo }) => `${periodo.slice(5)}/${periodo.slice(0, 4)}`))
    const conDatos = detalle.meses.findIndex(({ computa }) => computa)
    const mes = detalle.meses[conDatos]
    const fila = meses[conDatos].map(celda)
    expect(fila[1]).toMatchObject({ value: Number(mes.remuneracion), type: Number, format: '"$" #,##0.00' })
    expect(fila[3].value).toBe(Number(mes.computable))
    expect(fila[6].value).toBe(Number(mes.tomada))
    // El coeficiente guarda los 12 decimales y muestra 6.
    expect(fila[7]).toMatchObject({ value: Number(mes.coeficiente), format: '0.000000' })
    expect(fila[8].value).toBe(Number(mes.actualizada))
  })

  it('aclara los meses sin remuneración y resalta el mes topeado', () => {
    const hojaConHueco = hojaRemuneraciones({
      ...datos,
      result: {
        ...datos.result,
        detalle_promedio: {
          ...detalle,
          meses: [{ periodo: '2023-10', computa: false }, ...detalle.meses],
        },
      },
    }, new Date(2026, 11, 12))
    const filasConHueco = hojaConHueco.data.slice(encabezado + 1, encabezado + 1 + detalle.meses.length + 1)
    expect(celda(filasConHueco[0][1])).toMatchObject({
      value: 'Sin remuneración en relación de dependencia: no entra en el promedio', columnSpan: 8,
    })
    const topeado = detalle.meses.findIndex(({ topeada }) => topeada)
    expect(celda(meses[topeado][5])).toMatchObject({ value: 'Sí', backgroundColor: '#FFF1CC' })
    expect(celda(meses[topeado][4]).value).toBe(Number(detalle.meses[topeado].tope))
    const conSac = detalle.meses.findIndex(({ sac }) => sac !== undefined)
    expect(celda(meses[conSac][2]).value).toBe(Number(detalle.meses[conSac].sac))
  })

  it('cierra con la suma, el divisor y el promedio que informó la API, y con las notas', () => {
    const debajo = hoja.data.slice(encabezado + 1 + detalle.meses.length)
    const total = (etiqueta: string) => debajo.find((fila) => celda(fila[0])?.value === etiqueta)?.at(-1)
    expect(celda(total('Suma de las remuneraciones actualizadas')).value).toBe(Number(detalle.suma_actualizada))
    expect(celda(total('Meses computados (el divisor)')).value).toBe(36)
    expect(celda(total('Promedio actualizado')).value).toBe(Number(detalle.promedio))
    const notas = debajo.flatMap(textos).filter((valor) => typeof valor === 'string').join(' ')
    expect(notas).toContain('Generado con Iusia el 12/12/2026 · Datos de 12/2026')
    expect(notas).toContain('la planilla no recalcula nada')
  })

  it('sin la solicitud no inventa los datos de la persona', () => {
    const sola = hojaRemuneraciones({ result: datos.result }).data.slice(0, 8).flatMap(textos)
    expect(sola).toEqual(expect.arrayContaining(['Sin nombre', '—', 'Coeficientes oficiales']))
  })

  it('suma la hoja de trazabilidad con cada paso y nombra el archivo por el último mes', () => {
    const traza = hojaTrazabilidad(datos.result)
    expect(traza.data).toHaveLength(datos.result.trazabilidad.length + 1)
    expect(textos(traza.data[0])).toEqual(['Paso', 'Valor', 'Fórmula', 'Norma', 'Fuente'])
    expect(nombreDelArchivo(datos.result)).toBe('iusia-remuneraciones-2026-10.xlsx')
  })

  it('genera el libro con la biblioteca real (sin canvas, sin la marca)', async () => {
    const libro = await libroRemuneraciones(datos)
    expect(libro.size).toBeGreaterThan(5000)
  })

  it('nombra el archivo según la vista elegida', () => {
    expect(nombreDelArchivo(datos.result, 'efectivas')).toBe('iusia-remuneraciones-2026-10.xlsx')
    expect(nombreDelArchivo(datos.result, 'ultimos_10_anios')).toBe('iusia-remuneraciones-10-anios-2026-10.xlsx')
    expect(nombreDelArchivo(datos.result, 'completo_baches')).toBe('iusia-remuneraciones-completo-2026-10.xlsx')
  })

  it('arma la planilla completa con calendario, baches por año/servicio y moratoria', async () => {
    const reqConBache: Request = {
      ...datos.request!,
      servicios: [
        { desde: '1985-01-01', hasta: '1995-12-31', tipo: 'dependencia', con_aportes: true },
        { desde: '2018-01-01', hasta: '2023-10-31', tipo: 'dependencia', con_aportes: true },
      ],
    }
    const moratoria = moratoriaResultado.value as components['schemas']['MoratoriaResultado']

    const calendario = hojaCalendarioRemuneraciones({ ...datos, request: reqConBache }, new Date(2026, 11, 12))
    expect(calendario.sheet).toBe('Calendario y remuneraciones')
    const encCal = calendario.data.findIndex((fila) => celda(fila[1])?.value === 'Remuneración declarada')
    const filasMes = calendario.data.slice(encCal + 1, encCal + 1 + 120)
    expect(filasMes).toHaveLength(120)
    expect(celda(filasMes[0][1]).value).toContain('Sin servicio ni remuneración registrada (bache)')
    expect(celda(filasMes[15][1]).value).toBe('Servicio en relación de dependencia declarado sin remuneración cargada')

    const analisis = analizarBaches(reqConBache)
    expect(analisis.tramos.some((t) => t.tipo === 'Sin servicios (bache)' && t.posibleMoratoria.includes('Ley 27.705'))).toBe(true)

    const bachesSinMoratoria = hojaBachesYMoratoria({ ...datos, request: reqConBache }, new Date(2026, 11, 12))
    expect(bachesSinMoratoria.sheet).toBe('Baches y moratoria')
    const textosSin = bachesSinMoratoria.data.flatMap(textos)
    expect(textosSin).toContain('Resumen por año calendario (06/1979 a 10/2026)')
    expect(textosSin).not.toContain('Planificación oficial de moratoria (POST /v1/moratoria)')

    const bachesConMoratoria = hojaBachesYMoratoria(
      { ...datos, request: reqConBache, vista: 'completo_baches', moratoria },
      new Date(2026, 11, 12),
    )
    const textosCon = bachesConMoratoria.data.flatMap(textos)
    expect(textosCon).toContain('Planificación oficial de moratoria (POST /v1/moratoria)')
    expect(textosCon).toContain('Ley 24.476 (hasta 09/1993)')

    const libroCompleto = await libroRemuneraciones({
      ...datos, request: reqConBache, vista: 'completo_baches', moratoria,
    })
    expect(libroCompleto.size).toBeGreaterThan(5000)
  })
})
