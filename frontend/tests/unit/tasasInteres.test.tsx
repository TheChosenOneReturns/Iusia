import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import interesesArcaRequest from '../../../contracts/ejemplos/intereses-arca.solicitud.json'
import interesesArcaResult from '../../../contracts/ejemplos/intereses-arca.resultado.json'
import liquidacionArcaRequest from '../../../contracts/ejemplos/liquidacion-arca.solicitud.json'
import liquidacionArcaResult from '../../../contracts/ejemplos/liquidacion-arca.resultado.json'
import { InterestResults } from '../../src/features/calculadoras/CalculadorasPage'
import { interestExample, parseInterest, type InterestRequest, type InterestResult } from '../../src/features/calculadoras/calculatorDrafts'
import { interestReport } from '../../src/features/exportacion/reportData'
import { TasaInteresSelector } from '../../src/features/intereses/TasaInteresSelector'
import { TASA_POR_DEFECTO, tasasInteres, type TasaInteres } from '../../src/features/intereses/tasasInteres'
import { LiquidationResults } from '../../src/features/liquidacion/LiquidationResults'
import {
  liquidationExample, parseLiquidation, type LiquidationDraft, type LiquidationRequest, type LiquidationResult,
} from '../../src/features/liquidacion/liquidationDraft'

// T-102: la tasa de interés en Calculadoras y Liquidación, contra los ejemplos dorados de T-100.

const interesesRequest = interesesArcaRequest.value as InterestRequest
const liquidacionRequest = liquidacionArcaRequest.value as LiquidationRequest

function liquidationDraftOf(body: LiquidationRequest): LiquidationDraft {
  return {
    ...body,
    incluir_aguinaldo: body.incluir_aguinaldo ?? true,
    tope_declarado_inconstitucional: body.tope_declarado_inconstitucional ?? false,
    cobrado: body.cobrado.map((payment, id) => ({ ...payment, id })),
    tramos_sentencia: [],
    pagos_reconocidos: [],
    pagos_a_cuenta: [],
    aporte_inssjp: '',
    registrar: {},
    fallo_abarca_subsidios: false,
  }
}

describe('T-102 · solicitudes', () => {
  it('la calculadora manda la tasa elegida, como el ejemplo del contrato', () => {
    const parsed = parseInterest({
      fecha_liquidacion: interesesRequest.fecha_liquidacion,
      tasa: 'arca_resarcitorio',
      importes: interesesRequest.importes.map((importe, id) => ({ id, concepto: '', ...importe })),
    })
    expect(parsed.success && parsed.data).toEqual(interesesRequest)
    expect(interestExample(interesesRequest)).toBe('arca_resarcitorio')
  })

  it('un borrador guardado antes de T-100 sigue con la tasa pasiva', () => {
    const parsed = parseInterest({ fecha_liquidacion: '2026-11-30', importes: [{ id: 0, fecha: '2026-01-31', monto: '1000' }] })
    expect(parsed.success && parsed.data.tasa).toBe('pasiva_bcra')
    expect(interestExample({ fecha_liquidacion: '2026-11-30', tasa: 'pasiva_bcra', importes: [] })).toBeUndefined()
  })

  it('la liquidación manda la tasa solo si no es la pasiva', () => {
    const conArca = parseLiquidation(liquidationDraftOf(liquidacionRequest))
    expect(conArca.success && conArca.data).toEqual(liquidacionRequest)
    expect(liquidationExample(liquidacionRequest)).toBe('arca_resarcitorio')

    const conPasiva = parseLiquidation({ ...liquidationDraftOf(liquidacionRequest), tasa: TASA_POR_DEFECTO })
    expect(conPasiva.success && conPasiva.data).not.toHaveProperty('tasa')
    const sinTasa = { ...liquidationDraftOf(liquidacionRequest) }
    delete sinTasa.tasa
    const anterior = parseLiquidation(sinTasa)
    expect(anterior.success && anterior.data).not.toHaveProperty('tasa')
  })
})

describe('T-102 · selector', () => {
  function Selector() {
    const [tasa, setTasa] = useState<TasaInteres>(TASA_POR_DEFECTO)
    return (
      <>
        <TasaInteresSelector name="prueba" value={tasa} disabled={false} onChange={setTasa} />
        <output>{tasa}</output>
      </>
    )
  }

  it('muestra cada tasa con su norma y cambia la elegida', async () => {
    render(<Selector />)
    const grupo = screen.getByRole('group', { name: 'Tasa de interés' })
    expect(within(grupo).getAllByRole('radio')).toHaveLength(3)
    expect(within(grupo).getByRole('radio', { name: /Tasa pasiva del BCRA/ })).toBeChecked()
    expect(grupo).toHaveTextContent('Ley 11.683 art. 37')
    expect(grupo).toHaveTextContent('Ley 11.683 art. 52')
    expect(grupo).toHaveTextContent('CSJN, Spitale (2004)')

    await userEvent.click(within(grupo).getByRole('radio', { name: /Tasa resarcitoria de ARCA/ }))
    expect(screen.getByRole('status')).toHaveTextContent('arca_resarcitorio')
  })
})

describe('T-102 · resultados', () => {
  it('la calculadora muestra lo que informa la API con la tasa de ARCA', () => {
    const { container } = render(<MemoryRouter><InterestResults result={interesesArcaResult.value as InterestResult} /></MemoryRouter>)
    const filas = within(screen.getByRole('table', { name: 'Intereses de cada importe' })).getAllByRole('row')
    expect(filas[3]).toHaveTextContent('$ 7.218,75')
    expect(filas.at(-1)).toHaveTextContent('$ 353.175,42')
    expect(container.querySelector('[data-asset="sello"]')).toHaveTextContent('RESARCITORIA ARCA AL 30/11/2026')
    expect(screen.getByText(/Ley 11\.683 art\. 37 \(intereses resarcitorios\) · Res\. ME 3\/2024/)).toBeInTheDocument()
  })

  it('el Excel nombra la tasa y su norma', () => {
    const report = interestReport(interesesArcaResult.value as InterestResult, false)
    expect(report.sheets[0].rows).toContainEqual(['Tasa', `${tasasInteres.arca_resarcitorio.label} (${tasasInteres.arca_resarcitorio.norma})`])
  })

  it('la liquidación muestra los intereses de ARCA de cada mes y el paso con sus normas', () => {
    render(<MemoryRouter><LiquidationResults result={liquidacionArcaResult.value as LiquidationResult} /></MemoryRouter>)
    expect(screen.getAllByText('$ 659.623,93').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Intereses resarcitorios de ARCA').length).toBeGreaterThan(0)
  })
})
