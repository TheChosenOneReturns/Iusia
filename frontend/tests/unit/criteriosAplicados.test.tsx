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
import { liquidationReport, movementReport } from '../../src/features/exportacion/reportData'
import type { LiquidationResult } from '../../src/features/liquidacion/liquidationDraft'
import { unirCriterios } from '../../src/lib/criterios'

type Criterio = components['schemas']['Criterio']
type MovementResult = components['schemas']['MovilidadResultado']

const pap = haberFixture.value.criterios as Criterio[]

describe('Criterios de interpretación (T-114)', () => {
  it('sin criterios no muestra nada', () => {
    const { container } = render(<CriteriosAplicados criterios={[]} />)

    expect(container).toBeEmptyDOMElement()
  })

  it('muestra cada criterio del resultado con su estado y, al abrirlo, qué hace y su norma', async () => {
    const user = userEvent.setup()
    render(<CriteriosAplicados criterios={pap} />)

    const grupo = screen.getByRole('group', { name: 'Criterio de interpretación' })
    expect(within(grupo).getAllByText('Sin validar')).toHaveLength(1) // con uno solo, la etiqueta del criterio
    expect(within(grupo).getByText(/todavía no las revisó un previsionalista/)).toBeInTheDocument()

    await user.click(within(grupo).getByText('Julio de 1994 entero va a la PAP'))
    expect(within(grupo).getByText(/cuentan para la PC y desde el 01\/07\/1994 para la PAP/)).toBeVisible()
    expect(within(grupo).getByText('Decreto 679/95 art. 30 · Res. SSS 3/2021 anexo III')).toBeVisible()
    expect(within(grupo).getByRole('link', { name: 'Texto oficial' })).toHaveAttribute(
      'href', 'https://www.boletinoficial.gob.ar/detalleAviso/primera/241052/20210222',
    )
  })

  it('un criterio validado dice cuándo lo validó un previsionalista', async () => {
    const user = userEvent.setup()
    const validado: Criterio = { ...pap[0], estado: 'validado', validado: '2027-01-15', pr: 400 }
    const otro = registro.value.criterios[1] as Criterio

    render(<CriteriosAplicados criterios={[validado, otro]} />)

    const grupo = screen.getByRole('group', { name: '2 criterios de interpretación' })
    expect(within(grupo).getByText('1 sin validar')).toBeInTheDocument()
    await user.click(within(grupo).getByText(validado.nombre))
    expect(within(grupo).getByText('Validado por un previsionalista el 15/01/2027.')).toBeVisible()
  })

  it('la movilidad junta los criterios de los dos escenarios sin repetirlos', () => {
    const legal = movilidadMinimo.value.criterios as Criterio[]
    const judicial = movilidadBadaro.value.criterios as Criterio[]

    expect(unirCriterios(legal, judicial, judicial, undefined).map((c) => c.id)).toEqual([
      'MINIMO_GARANTIZADO', 'BADARO_EN_ENERO', 'BADARO_PAUTA_ANSES',
    ])
  })

  it('las planillas suman la hoja «Criterios» con el estado de cada uno', () => {
    const liquidacion = liquidationReport(liquidacionFixture.value as LiquidationResult, false)
    const hoja = liquidacion.sheets.find((sheet) => sheet.name === 'Criterios')

    expect(hoja?.headers).toEqual(['Criterio de interpretación', 'Estado', 'Norma', 'Qué hace', 'Fuente'])
    expect(hoja?.rows.map((row) => [row[0], row[1]])).toEqual(
      (liquidacionFixture.value.criterios as Criterio[]).map((c) => [c.nombre, 'Sin validar']),
    )

    const movilidad = movementReport(
      movilidadMinimo.value as MovementResult, movilidadBadaro.value as MovementResult, false,
    )
    expect(movilidad.sheets.find((sheet) => sheet.name === 'Criterios')?.rows).toHaveLength(3)
  })
})
