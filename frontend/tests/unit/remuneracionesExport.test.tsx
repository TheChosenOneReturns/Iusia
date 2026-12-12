import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import solicitud from '../../../contracts/ejemplos/haber-inicial-detalle.solicitud.json'
import resultado from '../../../contracts/ejemplos/haber-inicial-detalle.resultado.json'
import simulacion from '../../../contracts/ejemplos/haber-inicial.solicitud.json'
import type { components } from '../../src/api/schema'
import { RemuneracionesExport } from '../../src/features/haber-inicial/RemuneracionesExport'

type Request = components['schemas']['HaberInicialSolicitud']
type Result = components['schemas']['HaberInicialResultado']

const libroRemuneraciones = vi.fn<(...args: unknown[]) => Promise<Blob>>(async () => new Blob(['xlsx']))
vi.mock('../../src/features/exportacion/remuneracionesWorkbook', () => ({
  libroRemuneraciones: (...args: unknown[]) => libroRemuneraciones(...args),
  nombreDelArchivo: () => 'iusia-remuneraciones-2026-10.xlsx',
}))
const calculateInitial = vi.fn()
vi.mock('../../src/features/haber-inicial/initialCalculation', () => ({
  calculateInitial: (...args: unknown[]) => calculateInitial(...args),
}))
const showToast = vi.fn()
vi.mock('../../src/lib/toast', () => ({ showToast: (...args: unknown[]) => showToast(...args) }))

const conDetalle = resultado.value as Result
const sinDetalle: Result = { ...conDetalle, detalle_promedio: undefined }
const pedido = solicitud.value as Request

describe('Las 120 remuneraciones al final del resultado (DESIGN.md §21.1t)', () => {
  beforeEach(() => {
    URL.createObjectURL = vi.fn(() => 'blob:planilla')
    URL.revokeObjectURL = vi.fn()
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)
  })
  afterEach(() => {
    vi.clearAllMocks()
    vi.restoreAllMocks()
  })

  it('muestra el resumen del detalle y descarga la planilla con los datos del caso', async () => {
    render(<RemuneracionesExport result={conDetalle} request={pedido} nombre="Caso ficticio" criterio="Coeficientes oficiales" />)
    expect(screen.getByRole('heading', { name: 'Las 120 remuneraciones del promedio' })).toBeInTheDocument()
    expect(screen.getByText('11/2016 a 10/2026')).toBeInTheDocument()
    expect(screen.getByText('36 de 120')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Descargar en Excel' }))
    expect(libroRemuneraciones).toHaveBeenCalledWith({
      result: conDetalle, request: pedido, nombre: 'Caso ficticio', criterio: 'Coeficientes oficiales',
    })
    expect(calculateInitial).not.toHaveBeenCalled()
    expect(HTMLAnchorElement.prototype.click).toHaveBeenCalledOnce()
    expect(showToast).toHaveBeenCalledWith('Planilla descargada: iusia-remuneraciones-2026-10.xlsx')
  })

  it('un cálculo anterior al detalle lo pide a la API con la misma solicitud', async () => {
    calculateInitial.mockResolvedValue({ calculation: { result: conDetalle, request: pedido } })
    render(<RemuneracionesExport result={sinDetalle} request={pedido} />)
    expect(screen.queryByText('36 de 120')).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Descargar en Excel' }))
    expect(calculateInitial).toHaveBeenCalledWith({ ...pedido, detalle_promedio: true }, false)
    expect(libroRemuneraciones).toHaveBeenCalledWith(expect.objectContaining({ result: conDetalle }))
  })

  it('no aparece sin remuneraciones en relación de dependencia (modo simulación)', () => {
    const { container } = render(<RemuneracionesExport result={sinDetalle} request={simulacion.value as Request} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('si la planilla no se puede armar, lo dice y deja reintentar', async () => {
    libroRemuneraciones.mockRejectedValueOnce(new Error('falló'))
    render(<RemuneracionesExport result={conDetalle} request={pedido} />)
    await userEvent.click(screen.getByRole('button', { name: 'Descargar en Excel' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo armar la planilla')
    expect(screen.getByRole('button', { name: 'Descargar en Excel' })).toBeInTheDocument()
    expect(showToast).not.toHaveBeenCalled()
  })
})
