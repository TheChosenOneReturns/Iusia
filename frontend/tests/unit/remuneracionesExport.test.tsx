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
const nombreDelArchivo = vi.fn((_result?: unknown, vista = 'efectivas') => (
  vista === 'ultimos_10_anios'
    ? 'iusia-remuneraciones-10-anios-2026-10.xlsx'
    : vista === 'completo_baches'
      ? 'iusia-remuneraciones-completo-2026-10.xlsx'
      : 'iusia-remuneraciones-2026-10.xlsx'
))
vi.mock('../../src/features/exportacion/remuneracionesWorkbook', () => ({
  libroRemuneraciones: (...args: unknown[]) => libroRemuneraciones(...args),
  nombreDelArchivo: (...args: unknown[]) => nombreDelArchivo(...args),
}))
const POST = vi.fn()
vi.mock('../../src/api/client', () => ({
  apiClient: { POST: (...args: unknown[]) => POST(...args) },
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
    expect(screen.getByText('11/2023 a 10/2026')).toBeInTheDocument()
    expect(screen.getByText('36 de 120')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Descargar en Excel' }))
    expect(libroRemuneraciones).toHaveBeenCalledWith(expect.objectContaining({
      result: conDetalle, request: pedido, nombre: 'Caso ficticio', criterio: 'Coeficientes oficiales', vista: 'efectivas',
    }))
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

  it('permite elegir los últimos 10 años calendario y los pide al motor si el cálculo actual usó otro modo', async () => {
    const detalle10Anios: Result = {
      ...conDetalle,
      detalle_promedio: { ...conDetalle.detalle_promedio!, desde: '2016-11' },
    }
    calculateInitial.mockResolvedValue({ calculation: { result: detalle10Anios, request: pedido } })
    render(<RemuneracionesExport result={conDetalle} request={pedido} />)

    await userEvent.click(screen.getByRole('radio', { name: /Últimos 10 años calendario/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Descargar en Excel' }))

    expect(calculateInitial).toHaveBeenCalledWith(
      { ...pedido, modo_promedio: 'ultimos_10_anios_calendario', detalle_promedio: true },
      false,
    )
    expect(libroRemuneraciones).toHaveBeenCalledWith(expect.objectContaining({
      result: detalle10Anios, vista: 'ultimos_10_anios',
    }))
    expect(showToast).toHaveBeenCalledWith('Planilla descargada: iusia-remuneraciones-10-anios-2026-10.xlsx')
  })

  it('en planilla completa consulta /v1/moratoria y arma las hojas de calendario y baches', async () => {
    const moratoriaMock = { meses_con_aportes: 183, meses_exigidos: 360, meses_faltantes: 177, edad_al_solicitar: 65, edad_exigida: 65, opciones: [], meses_faltantes_tras_el_plan: 177, servicios_propuestos: [], trazabilidad: [], advertencias: [] }
    POST.mockResolvedValue({ data: moratoriaMock })
    render(<RemuneracionesExport result={conDetalle} request={pedido} />)

    await userEvent.click(screen.getByRole('radio', { name: /Planilla completa: calendario, baches y moratoria/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Descargar en Excel' }))

    expect(POST).toHaveBeenCalledWith('/v1/moratoria', expect.objectContaining({
      body: expect.objectContaining({
        fecha_solicitud: pedido.fecha_cese,
        afiliado: pedido.afiliado,
        servicios: pedido.servicios,
        cuotas: 120,
      }),
    }))
    expect(libroRemuneraciones).toHaveBeenCalledWith(expect.objectContaining({
      result: conDetalle, vista: 'completo_baches', moratoria: moratoriaMock,
    }))
    expect(showToast).toHaveBeenCalledWith('Planilla descargada: iusia-remuneraciones-completo-2026-10.xlsx')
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
