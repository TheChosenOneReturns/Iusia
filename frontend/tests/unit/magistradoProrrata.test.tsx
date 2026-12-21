import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import tempusRequest from '../../../contracts/ejemplos/haber-inicial-magistrado-prorrata.solicitud.json'
import tempusResult from '../../../contracts/ejemplos/haber-inicial-magistrado-prorrata.resultado.json'
import magistrateRequest from '../../../contracts/ejemplos/haber-inicial-magistrado.solicitud.json'
import magistrateResult from '../../../contracts/ejemplos/haber-inicial-magistrado.resultado.json'
import type { components } from '../../src/api/schema'
import type { CaseRequest } from '../../src/features/caso/caseDraft'
import { regimenDelCaso } from '../../src/features/comparativo/comparativoDraft'
import { regimeDetails } from '../../src/features/caso/specialRegime'
import { initialReport } from '../../src/features/exportacion/reportData'
import { HaberInicialPage } from '../../src/features/haber-inicial/HaberInicialPage'
import { initialExample } from '../../src/features/haber-inicial/initialCalculation'
import { regimenDelResultado } from '../../src/features/movilidad/regimenMovil'

type Result = components['schemas']['HaberInicialResultado']

const request = tempusRequest.value as CaseRequest
const result = tempusResult.value as Result

describe('T-183 · el magistrado sin los años en el cargo (Ley 24.018 art. 10 bis)', () => {
  it('la demostración pide el ejemplo de la prorrata y deja el de los cargos para quien tiene los años', () => {
    expect(initialExample(request)).toBe('magistrado_prorrata_tempore')
    expect(initialExample(magistrateRequest.value as CaseRequest)).toBe('magistrado_por_cargos')
  })

  it('muestra los años en cada régimen, la parte del tiempo y los dos suplementos, como vienen de la API', () => {
    render(<MemoryRouter><HaberInicialPage calculation={{ result, request }} /></MemoryRouter>)
    const regime = screen.getByRole('region', { name: /^Régimen especial · Magistratura/ })
    expect(within(regime).getByText('Prorrata tempore')).toBeInTheDocument()
    expect(regime).toHaveTextContent('Años en cargos del régimen6,00')
    expect(regime).toHaveTextContent('Años en el régimen general30,00')
    expect(regime).toHaveTextContent('Parte del tiempo en cargos del régimen16,67 %')
    expect(regime).toHaveTextContent('Suplemento sin la prorrata$ 7.196.817,78')
    expect(regime).toHaveTextContent('Suplemento a prorrata tempore (Ley 24.018 art. 10 bis)$ 1.199.469,63')
    expect(screen.getByRole('region', { name: 'Requisitos' })).toHaveTextContent('el suplemento va en proporción, el 16,67 % del tiempo')
    expect(screen.getAllByText('La prorrata tempore del magistrado').length).toBeGreaterThan(0)
  })

  it('sin la prorrata, el detalle sigue igual', () => {
    const labels = regimeDetails((magistrateResult.value as Result).regimen_especial!).map(([label]) => label)
    expect(labels).toContain('Suplemento del régimen especial')
    expect(labels).not.toContain('Suplemento sin la prorrata')
  })

  it('el Excel lleva las mismas filas', () => {
    const rows = initialReport({ result, request }, false).sheets.flatMap((sheet) => sheet.rows.map((row) => row.join(' ')))
    expect(rows.some((row) => row.includes('Parte del tiempo en cargos del régimen'))).toBe(true)
    expect(rows.some((row) => row.includes('Suplemento a prorrata tempore'))).toBe(true)
  })

  it('la movilidad es la general: con la prorrata el régimen general tiene más años', () => {
    expect(regimenDelResultado(result)).toBeUndefined()
    expect(regimenDelResultado(magistrateResult.value as Result)?.regimen).toBe('magistrado')
  })

  it('el comparativo no pide la serie del cargo con la prorrata', () => {
    expect(regimenDelCaso(request, result)).toEqual({ regimen: undefined, simultaneidad: false, prorrata: true })
    expect(regimenDelCaso(magistrateRequest.value as CaseRequest, magistrateResult.value as Result).regimen).toBe('magistrado')
  })
})
