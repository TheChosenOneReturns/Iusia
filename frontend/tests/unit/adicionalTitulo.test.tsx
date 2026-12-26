import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import adicionalRequest from '../../../contracts/ejemplos/intereses-adicional-titulo.solicitud.json'
import adicionalResult from '../../../contracts/ejemplos/intereses-adicional-titulo.resultado.json'
import liquidacionArcaRequest from '../../../contracts/ejemplos/liquidacion-arca.solicitud.json'
import { InterestResults } from '../../src/features/calculadoras/CalculadorasPage'
import { interestExample, parseInterest, type InterestRequest, type InterestResult } from '../../src/features/calculadoras/calculatorDrafts'
import { AdicionalTituloFields } from '../../src/features/intereses/AdicionalTituloFields'
import { adicionalVacio, type AdicionalDraft } from '../../src/features/intereses/adicionalTitulo'
import { issuesByPath } from '../../src/features/calculadoras/calculatorDrafts'
import { parseLiquidation, type LiquidationDraft, type LiquidationRequest } from '../../src/features/liquidacion/liquidationDraft'

// T-111: el adicional que ordena la sentencia sobre la tasa pasiva (contrato T-109, issue #290).

const request = adicionalRequest.value as InterestRequest
const titulo = request.adicional_titulo!
const borrador: AdicionalDraft = {
  activo: true, porcentaje: titulo.porcentaje_mensual, sentencia: titulo.sentencia, desde: titulo.desde ?? '',
}
const importes = request.importes.map((importe, id) => ({ id, concepto: '', ...importe }))

function liquidationDraft(extra: Partial<LiquidationDraft> = {}): LiquidationDraft {
  const body = liquidacionArcaRequest.value as LiquidationRequest
  return {
    ...body,
    tasa: 'pasiva_bcra',
    incluir_aguinaldo: body.incluir_aguinaldo ?? true,
    tope_declarado_inconstitucional: body.tope_declarado_inconstitucional ?? false,
    cobrado: body.cobrado.map((payment, id) => ({ ...payment, id })),
    tramos_sentencia: [], pagos_reconocidos: [], pagos_a_cuenta: [], aporte_inssjp: '', registrar: {},
    fallo_abarca_subsidios: false,
    ...extra,
  }
}

describe('T-111 · solicitudes', () => {
  it('la calculadora manda el adicional como el ejemplo del contrato', () => {
    const parsed = parseInterest({ fecha_liquidacion: request.fecha_liquidacion, tasa: 'pasiva_bcra', importes, adicional: borrador })
    expect(parsed.success && parsed.data).toEqual(request)
    expect(interestExample(request)).toBe('adicional_titulo')
  })

  it('apagado, con una tasa de ARCA o en un borrador anterior, no viaja', () => {
    const base = { fecha_liquidacion: request.fecha_liquidacion, importes }
    for (const draft of [
      { ...base, tasa: 'pasiva_bcra' as const, adicional: { ...borrador, activo: false } },
      { ...base, tasa: 'arca_resarcitorio' as const, adicional: borrador },
      base,
    ]) {
      const parsed = parseInterest(draft)
      expect(parsed.success && parsed.data).not.toHaveProperty('adicional_titulo')
    }
  })

  it('acepta la coma decimal y deja afuera la fecha vacía', () => {
    const parsed = parseInterest({
      fecha_liquidacion: request.fecha_liquidacion, importes, adicional: { ...borrador, porcentaje: '0,5', desde: '' },
    })
    expect(parsed.success && parsed.data.adicional_titulo).toEqual({ porcentaje_mensual: '0.5', sentencia: titulo.sentencia })
  })

  it('rechaza lo que la API rechaza, con el error junto a cada campo', () => {
    for (const [porcentaje, sentencia] of [['0', titulo.sentencia], ['10.5', titulo.sentencia], ['1,55555', titulo.sentencia], ['1', '  ']]) {
      const parsed = parseInterest({ fecha_liquidacion: request.fecha_liquidacion, importes, adicional: { ...borrador, porcentaje, sentencia } })
      expect(parsed.success).toBe(false)
      if (!parsed.success) {
        const errores = issuesByPath(parsed.error.issues)
        expect(Object.keys(errores).every((path) => path.startsWith('adicional_titulo.'))).toBe(true)
      }
    }
  })

  it('la liquidación lo manda solo con la tasa pasiva', () => {
    const conPasiva = parseLiquidation(liquidationDraft({ adicional: borrador }))
    expect(conPasiva.success && conPasiva.data.adicional_titulo).toEqual(titulo)
    expect(conPasiva.success && conPasiva.data).not.toHaveProperty('tasa')

    const conArca = parseLiquidation(liquidationDraft({ tasa: 'arca_resarcitorio', adicional: borrador }))
    expect(conArca.success && conArca.data).not.toHaveProperty('adicional_titulo')
    const anterior = parseLiquidation(liquidationDraft())
    expect(anterior.success && anterior.data).not.toHaveProperty('adicional_titulo')
  })
})

describe('T-111 · pantalla', () => {
  function Campos() {
    const [value, setValue] = useState(adicionalVacio)
    return <AdicionalTituloFields id="prueba" value={value} errors={{}} disabled={false} onChange={setValue} />
  }

  it('avisa que no tiene fuente legal antes de pedir los datos', async () => {
    render(<Campos />)
    expect(screen.queryByLabelText(/Porcentaje mensual/)).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('checkbox', { name: /suma un porcentaje mensual a la tasa pasiva/ }))
    expect(screen.getByText(/No tiene fuente legal propia/)).toHaveTextContent('Wortley')
    expect(screen.getByLabelText(/Porcentaje mensual/)).toHaveValue('1')
    expect(screen.getByLabelText(/Sentencia que lo ordena/)).toBeRequired()
    expect(screen.getByLabelText(/^Desde/)).not.toBeRequired()
  })

  it('el resultado nombra el adicional en el sello y muestra su paso con la sentencia', () => {
    const { container } = render(<MemoryRouter><InterestResults result={adicionalResult.value as InterestResult} /></MemoryRouter>)
    expect(container.querySelector('[data-asset="sello"]')).toHaveTextContent('TASA PASIVA + 1,00 % AL 30/11/2026')
    expect(within(screen.getByRole('list', { name: 'Pasos del cálculo' })).getByRole('button', { name: /^Adicional que ordena la sentencia/ })).toBeInTheDocument()
    expect(screen.getAllByText(new RegExp(titulo.sentencia.slice(0, 40))).length).toBeGreaterThan(0)
  })
})
