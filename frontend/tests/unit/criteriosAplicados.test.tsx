import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import haberFixture from '../../../contracts/ejemplos/haber-inicial.resultado.json'
import liquidacionFixture from '../../../contracts/ejemplos/liquidacion-galleta.resultado.json'
import movilidadBadaro from '../../../contracts/ejemplos/movilidad-badaro.resultado.json'
import movilidadMinimo from '../../../contracts/ejemplos/movilidad-minimo-garantizado.resultado.json'
import registro from '../../../contracts/ejemplos/criterios.json'
import type { components } from '../../src/api/schema'
import { CriteriosAplicados } from '../../src/components/ui/CriteriosAplicados'
import { criteriaSheets, initialReport, liquidationReport, movementReport } from '../../src/features/exportacion/reportData'
import type { LiquidationResult } from '../../src/features/liquidacion/liquidationDraft'
import { criteriosDeEscenarios } from '../../src/lib/criterios'

type Criterio = components['schemas']['Criterio']
type MovementResult = components['schemas']['MovilidadResultado']

const pap = haberFixture.value.criterios as Criterio[]

describe('Criterios de interpretación (T-114)', () => {
  it('conserva ID, norma, fuente y estado de todo el registro en el informe', () => {
    const criterios = registro.value.criterios as Criterio[]
    const [hoja] = criteriaSheets(['Registro', { criterios }])
    expect(hoja.rows).toHaveLength(criterios.length)
    hoja.rows.forEach((fila, i) => {
      const c = criterios[i]
      expect(fila).toHaveLength(hoja.headers.length)
      expect(fila[5]).toBe(c.id)
      expect(fila[2]).toBe(c.norma)
      expect(fila[4]).toBe(c.fuente_url ?? 'Sin enlace a la fuente')
      if (c.estado === 'pendiente') {
        expect(fila[1]).toBe('Sin validar')
        expect(fila[9]).toBe(`#${c.issue}`)
      }
    })
  })

  it('sin criterios no muestra nada', () => {
    const { container } = render(<CriteriosAplicados criterios={[]} />)

    expect(container).toBeEmptyDOMElement()
  })

  it('muestra cada criterio del resultado con su estado y, al abrirlo, qué hace y su norma', async () => {
    const user = userEvent.setup()
    render(<CriteriosAplicados criterios={pap} />)

    const grupo = screen.getByRole('group', { name: 'Criterio de interpretación' })
    expect(within(grupo).getAllByText('Sin validar')).toHaveLength(1) // con uno solo, la etiqueta del criterio
    expect(within(grupo).getByText(/consultá con un previsionalista/)).toBeInTheDocument()

    await user.click(within(grupo).getByText('Julio de 1994 entero va a la PAP'))
    expect(within(grupo).getByText(/cuentan para la PC y desde el 01\/07\/1994 para la PAP/)).toBeVisible()
    expect(within(grupo).getByText('Decreto 679/95 art. 30 · Res. SSS 3/2021 anexo III')).toBeVisible()
    expect(within(grupo).getByRole('link', { name: 'Consultar fuente' })).toHaveAttribute(
      'href', 'https://www.boletinoficial.gob.ar/detalleAviso/primera/241052/20210222',
    )
  })

  it('un criterio validado dice cuándo lo validó un previsionalista', async () => {
    const user = userEvent.setup()
    const validado: Criterio = { ...pap[0], estado: 'validado', validado: '2025-01-15', pr: 400 }
    const otro = registro.value.criterios[1] as Criterio

    render(<CriteriosAplicados criterios={[validado, otro]} />)

    const grupo = screen.getByRole('group', { name: '2 criterios de interpretación' })
    expect(within(grupo).getByText('1 sin validar')).toBeInTheDocument()
    await user.click(within(grupo).getByText(validado.nombre))
    expect(within(grupo).getByText('Fecha informada · 15/01/2025')).toBeVisible()
    expect(within(grupo).getByText('PR #400')).toBeVisible()
    expect(within(grupo).getByText('Profesional no identificado en el registro')).toBeVisible()
    expect(within(grupo).getByText(validado.id)).toBeVisible()
    expect(criteriaSheets(['Haber', { criterios: [validado] }])[0].rows[0]).toEqual(expect.arrayContaining([
      'Validado', validado.id, '2025-01-15', '#400',
    ]))
  })

  it('la movilidad junta los criterios de los dos escenarios sin repetirlos', () => {
    const legal = movilidadMinimo.value.criterios as Criterio[]
    const judicial = movilidadBadaro.value.criterios as Criterio[]

    const { criterios } = criteriosDeEscenarios(['Legal', { criterios: legal }], ['Judicial', { criterios: judicial }], ['Otro', { criterios: judicial }])
    expect(criterios[1].escenarios).toEqual(['Judicial', 'Otro'])
    expect(criterios.map((c) => c.id)).toEqual([
      'MINIMO_GARANTIZADO', 'BADARO_EN_ENERO', 'BADARO_PAUTA_ANSES',
    ])
  })

  it.each([
    [undefined, 400], ['2025-01-15', undefined], ['2025-01-15', -2], ['2025-01-15', 0.5], ['2025-02-29', 400], ['2999-01-01', 400],
  ] as const)('exige fecha real y PR positivo (%s, %s)', async (validado, pr) => {
    const criterios: Criterio[] = [{ ...pap[0], estado: 'validado', validado, pr, fuente_url: 'javascript:alert(1)' }]
    render(<CriteriosAplicados criterios={criterios} />)
    expect(screen.getByText('Sin validar')).toBeVisible()
    await userEvent.click(screen.getByText(pap[0].nombre))
    expect(screen.getByText(/Revisión incompleta/)).toBeVisible()
    expect(screen.getByText(/Sin enlace a la fuente/)).toBeVisible()
    expect(screen.queryByRole('link')).toBeNull()
    const fila = criteriaSheets(['Prueba', { criterios }])[0].rows[0]
    expect(fila[1]).toBe('Sin validar')
    expect(fila[4]).toBe('Sin enlace a la fuente')
  })

  it('distingue una lista vacía de un cálculo sin registro', () => {
    render(<CriteriosAplicados escenarios={[['Actual', { criterios: [] }], ['Anterior', {}]]} />)
    expect(screen.getByText(/Anterior · Este resultado no informa/)).toBeVisible()
    expect(criteriaSheets(['Actual', { criterios: [] }])).toEqual([])
    expect(criteriaSheets(['Anterior', {}])[0].rows[0][1]).toBe('Sin registro')
  })

  it('conserva el criterio de la alternativa y señala versiones contradictorias en ambos escenarios', async () => {
    const result = haberFixture.value as components['schemas']['HaberInicialResultado']
    const anterior: Criterio = { ...pap[0], estado: 'validado', validado: '2025-01-15', pr: 400 }
    const otro = registro.value.criterios[1] as Criterio
    const principal = { ...result, criterios: [anterior] }
    const alternativa = { ...result, criterios: [pap[0], otro] }
    render(<CriteriosAplicados escenarios={[['Oficial', principal], ['Judicial', alternativa]]} />)
    expect(screen.getByText('Todos sin validar')).toBeVisible()
    await userEvent.click(screen.getAllByText(anterior.nombre)[0])
    expect(screen.getByText('Oficial')).toBeVisible()
    expect(screen.getAllByText(/Hay versiones distintas/)[0]).toBeVisible()
    const libro = initialReport({
      result: principal, criterion: 'oficial', comparison: { criterion: 'judicial_isbic', result: alternativa },
    }, false)
    const filas = libro.sheets.find(s => s.name === 'Criterios')!.rows
    expect(filas.map(fila => [fila[5], fila[6], fila[1]])).toEqual([
      [anterior.id, 'Coeficientes oficiales', 'Sin validar'],
      [anterior.id, 'Criterio judicial ISBIC', 'Sin validar'],
      [otro.id, 'Criterio judicial ISBIC', 'Sin validar'],
    ])
    expect(filas[1][11]).toMatch(/Hay versiones distintas/)
    expect(filas[2][11]).toBe('')
  })

  it('las planillas suman la hoja «Criterios» con el estado de cada uno', () => {
    const liquidacion = liquidationReport(liquidacionFixture.value as LiquidationResult, false)
    const hoja = liquidacion.sheets.find((sheet) => sheet.name === 'Criterios')

    expect(hoja?.headers).toEqual(['Criterio de interpretación', 'Estado', 'Norma', 'Qué hace', 'Fuente', 'ID', 'Escenario', 'Responsable', 'Fecha informada', 'Consulta', 'PR', 'Observación', 'Dictamen'])
    expect(hoja?.rows.map((row) => [row[0], row[1]])).toEqual(
      (liquidacionFixture.value.criterios as Criterio[]).map((c) => [c.nombre, 'Sin validar']),
    )

    const movilidad = movementReport(
      movilidadMinimo.value as MovementResult, movilidadBadaro.value as MovementResult, false,
    )
    expect(movilidad.sheets.find((sheet) => sheet.name === 'Criterios')?.rows).toHaveLength(3)
  })
})
