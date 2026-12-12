import { describe, expect, it } from 'vitest'
import type { CellObject } from 'write-excel-file/browser'
import solicitud from '../../../contracts/ejemplos/haber-inicial-detalle.solicitud.json'
import resultado from '../../../contracts/ejemplos/haber-inicial-detalle.resultado.json'
import type { components } from '../../src/api/schema'
import {
  hojaRemuneraciones, hojaTrazabilidad, libroRemuneraciones, nombreDelArchivo, type DatosDelDetalle,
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
  const meses = hoja.data.slice(encabezado + 1, encabezado + 121)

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
      'Caso ficticio', 'Varón · 65 años al cese', '31/10/2026', '11/2026', '11/2016 a 10/2026',
      '36 de 120 · 1 con tope · 6 con SAC', 'Coeficientes oficiales', Number(detalle.promedio),
    ]))
  })

  it('lleva los 120 meses en orden, con los importes de la API como números', () => {
    expect(meses).toHaveLength(120)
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
    const vacio = detalle.meses.findIndex(({ computa }) => !computa)
    expect(celda(meses[vacio][1])).toMatchObject({
      value: 'Sin remuneración en relación de dependencia: no entra en el promedio', columnSpan: 8,
    })
    const topeado = detalle.meses.findIndex(({ topeada }) => topeada)
    expect(celda(meses[topeado][5])).toMatchObject({ value: 'Sí', backgroundColor: '#FFF1CC' })
    expect(celda(meses[topeado][4]).value).toBe(Number(detalle.meses[topeado].tope))
    const conSac = detalle.meses.findIndex(({ sac }) => sac !== undefined)
    expect(celda(meses[conSac][2]).value).toBe(Number(detalle.meses[conSac].sac))
  })

  it('cierra con la suma, el divisor y el promedio que informó la API, y con las notas', () => {
    const debajo = hoja.data.slice(encabezado + 121)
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
})
