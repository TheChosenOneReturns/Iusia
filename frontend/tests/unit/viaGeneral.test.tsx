import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import general from '../../../contracts/ejemplos/haber-inicial-docente-general.resultado.json'
import solicitudDocente from '../../../contracts/ejemplos/haber-inicial-docente-general.solicitud.json'
import vias from '../../../contracts/ejemplos/haber-inicial-vias.resultado.json'
import type { components } from '../../src/api/schema'
import { initialReport } from '../../src/features/exportacion/reportData'
import { HaberInicialPage } from '../../src/features/haber-inicial/HaberInicialPage'
import { CaseStore, CaseStoreContext } from '../../src/lib/caso/caseStore'

/** T-165: quien no cumple su régimen especial ve que por el régimen general sí, y puede recalcular el caso por esa vía. */

type Haber = components['schemas']['HaberInicialResultado']
type Solicitud = components['schemas']['HaberInicialSolicitud']

const calculateInitial = vi.fn()
vi.mock('../../src/features/haber-inicial/initialCalculation', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../src/features/haber-inicial/initialCalculation')>(),
  calculateInitial: (...args: unknown[]) => calculateInitial(...args),
}))

const resultado = general.value as Haber
const solicitud = solicitudDocente.value as Solicitud
const boton = 'Calcular por el régimen general'

function mostrar({ result = resultado, request = solicitud as Solicitud | undefined, store = new CaseStore(), onCalculated = vi.fn() as ((c: unknown) => void) | undefined } = {}) {
  render(
    <CaseStoreContext value={store}>
      <MemoryRouter><HaberInicialPage calculation={{ result, request }} onCalculated={onCalculated} /></MemoryRouter>
    </CaseStoreContext>,
  )
  const veredicto = screen.getByRole('region', { name: 'Haber inicial bruto informado' })
  return { store, onCalculated, veredicto, user: userEvent.setup() }
}

beforeEach(() => { calculateInitial.mockReset() })

describe('La vía del régimen general', () => {
  it('el veredicto la dice con su importe, y la sección de vías ya está abierta', () => {
    const { veredicto } = mostrar()
    expect(within(veredicto).getByText('No cumple los requisitos')).toBeInTheDocument()
    expect(within(veredicto).getByRole('note')).toHaveTextContent('Por el régimen general sí cumple lo evaluado: $ 905.182,22 por mes.')

    const via = screen.getByRole('article', { name: 'Jubilación ordinaria del régimen general' })
    expect(via).toBeVisible()
    expect(within(via).getByText('Cumple lo evaluado')).toBeInTheDocument()
    expect(via).toHaveTextContent('Decreto 473/92 art. 2 inc. 3')
    expect(within(via).getByRole('button', { name: boton })).toBeInTheDocument()
  })

  it('recalcula con los mismos datos sin el régimen, y deja la carga en el general', async () => {
    const store = new CaseStore()
    store.load({ 'carga.solicitud': solicitud, 'carga.regimen': { regimen: 'docente', anios_servicios_regimen: '5' } })
    const calculation = { result: resultado }
    calculateInitial.mockResolvedValue({ calculation })
    const { veredicto, onCalculated, user } = mostrar({ store })

    await user.click(within(veredicto).getByRole('button', { name: boton }))

    const esperada = { ...solicitud }
    delete esperada.regimen
    delete esperada.regimen_especial
    expect(calculateInitial).toHaveBeenCalledWith(esperada, false)
    expect(onCalculated).toHaveBeenCalledWith(calculation)
    expect(store.get('carga.solicitud')).toEqual(esperada)
    // Los años docentes quedan: volver al régimen docente no obliga a cargarlos de nuevo.
    expect(store.get('carga.regimen')).toEqual({ regimen: 'general', anios_servicios_regimen: '5' })
  })

  it('si el motor lo rechaza, lo dice y no toca la carga', async () => {
    const store = new CaseStore()
    store.load({ 'carga.solicitud': solicitud, 'carga.regimen': { regimen: 'docente' } })
    calculateInitial.mockResolvedValue({ error: { codigo: 'SIN_DATOS', mensaje: 'Faltan los montos del mes.' } })
    const { veredicto, onCalculated, user } = mostrar({ store })

    await user.click(within(veredicto).getByRole('button', { name: boton }))

    expect(within(veredicto).getByRole('alert')).toHaveTextContent('Faltan los montos del mes.')
    expect(onCalculated).not.toHaveBeenCalled()
    expect(store.get('carga.regimen')).toEqual({ regimen: 'docente' })
    expect(store.get('carga.solicitud')).toEqual(solicitud)
  })

  it('no la anuncia si tampoco se cumple, ni en un caso del régimen general', () => {
    const [via, ...otras] = resultado.alternativas!
    const { veredicto } = mostrar({ result: { ...resultado, alternativas: [{ ...via, disponible: false }, ...otras] } })
    expect(within(veredicto).queryByRole('note')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: boton })).not.toBeInTheDocument()
  })

  it('en las vías de siempre los nombres no cambian', () => {
    mostrar({ result: vias.value as Haber })
    expect(screen.queryByText('Jubilación ordinaria del régimen general')).not.toBeInTheDocument()
    expect(screen.queryByRole('note')).not.toBeInTheDocument()
  })

  it('en el expediente y en Excel queda el dato, sin el botón', () => {
    render(<MemoryRouter><HaberInicialPage calculation={{ result: resultado, request: solicitud }} onCalculated={vi.fn()} embedded /></MemoryRouter>)
    expect(screen.getByRole('note')).toHaveTextContent('$ 905.182,22')
    expect(screen.queryByRole('button', { name: boton })).not.toBeInTheDocument()

    const hoja = initialReport({ result: resultado }, false).sheets.find(({ name }) => name === 'Otras vías')!
    expect(hoja.rows[0].slice(0, 2)).toEqual(['Jubilación ordinaria del régimen general', 'Cumple lo evaluado'])
  })
})
