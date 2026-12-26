import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import solicitud from '../../../contracts/ejemplos/fechas-de-cese.solicitud.json'
import resultado from '../../../contracts/ejemplos/fechas-de-cese.resultado.json'
import simulacion from '../../../contracts/ejemplos/haber-inicial.solicitud.json'
import docente from '../../../contracts/ejemplos/haber-inicial-docente.solicitud.json'
import type { components } from '../../src/api/schema'
import { FechasDeCeseSection } from '../../src/features/haber-inicial/FechasDeCeseSection'
import { admiteFechasDeCese } from '../../src/features/haber-inicial/fechasDeCese'

type Request = components['schemas']['HaberInicialSolicitud']
type Result = components['schemas']['FechasDeCeseResultado']

const POST = vi.fn()
vi.mock('../../src/api/client', () => ({
  apiClient: { POST: (...args: unknown[]) => POST(...args) },
  apiEnv: { mode: 'backend' },
}))

const pedido = solicitud.value.haber_inicial as Request
const dorado = resultado.value as Result

describe('¿Conviene cesar otro mes? (T-99, DESIGN.md §21.1v)', () => {
  afterEach(() => vi.clearAllMocks())

  it('solo aparece con remuneraciones mes a mes en el régimen general', () => {
    expect(admiteFechasDeCese(pedido)).toBe(true)
    expect(admiteFechasDeCese(simulacion.value as Request)).toBe(false)
    expect(admiteFechasDeCese(docente.value as Request)).toBe(false)
    expect(admiteFechasDeCese({
      ...pedido,
      remuneraciones: [...pedido.remuneraciones!, { periodo: '2010-01', monto: '300000.00', tipo: 'autonomo' }],
    })).toBe(false)
    expect(admiteFechasDeCese(undefined)).toBe(false)

    const { container } = render(<FechasDeCeseSection request={simulacion.value as Request} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('pide la comparación con la solicitud del haber y muestra lo que devuelve la API', async () => {
    POST.mockResolvedValue({ data: dorado })
    render(<FechasDeCeseSection request={{ ...pedido, detalle_promedio: true }} />)

    await userEvent.click(screen.getByRole('button', { name: 'Comparar fechas de cese' }))

    expect(POST).toHaveBeenCalledWith('/v1/haber-inicial/fechas-de-cese', {
      body: { haber_inicial: { ...pedido, detalle_promedio: undefined } },
    })
    expect(await screen.findByRole('heading', { name: 'Conviene cesar el 31/08/2026' })).toHaveFocus()
    expect(screen.getByText(dorado.explicacion)).toBeInTheDocument()

    const tabla = screen.getByRole('table', { name: /llevado a 12\/2026/ })
    const filas = within(tabla).getAllByRole('row').slice(1)
    expect(filas).toHaveLength(8)

    const mejor = filas.find((fila) => within(fila).queryByText('La que más paga'))!
    expect(within(mejor).getByText('31/08/2026')).toBeInTheDocument()
    expect(within(mejor).getByText('+7,90 % en el mes')).toBeInTheDocument()
    expect(within(mejor).getByText('+$ 29.975,15')).toBeInTheDocument()

    const cargada = filas.find((fila) => within(fila).queryByText('La cargada'))!
    expect(within(cargada).getByText('27/11/2026')).toBeInTheDocument()
    expect(within(cargada).getByText('sin ajuste en el mes')).toBeInTheDocument()

    const mayo = filas.find((fila) => within(fila).queryByText('31/05/2026'))!
    expect(within(mayo).getByText('No cumple: edad')).toBeInTheDocument()
    expect(within(filas.find((fila) => within(fila).queryByText('31/07/2026'))!).getByText('-$ 16.015,19')).toBeInTheDocument()

    expect(screen.getByText('Qué se compara')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /La cuenta/ })).toBeInTheDocument()
  })

  it('un error del motor se muestra tal cual y deja reintentar', async () => {
    POST.mockResolvedValue({ error: { codigo: 'SIN_DATOS', mensaje: 'Con el cese el 31/01/2009 faltan el índice de remuneraciones.' } })
    render(<FechasDeCeseSection request={pedido} />)

    await userEvent.click(screen.getByRole('button', { name: 'Comparar fechas de cese' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Con el cese el 31/01/2009 faltan el índice de remuneraciones.')
    expect(screen.getByRole('button', { name: 'Comparar fechas de cese' })).toBeInTheDocument()
  })

  it('sin ninguna fecha con derecho no hay ganadora', async () => {
    POST.mockResolvedValue({
      data: {
        ...dorado,
        mejor: undefined,
        primera_con_derecho: undefined,
        explicacion: 'Ninguna de las fechas comparadas cumple los requisitos: no hay una que convenga.',
        fechas: dorado.fechas.map((fecha) => ({ ...fecha, mejor: false, cumple_requisitos: false })),
      },
    })
    render(<FechasDeCeseSection request={pedido} />)

    await userEvent.click(screen.getByRole('button', { name: 'Comparar fechas de cese' }))

    expect(await screen.findByRole('heading', { name: 'Ninguna fecha cumple los requisitos' })).toBeInTheDocument()
    expect(screen.queryByText('La que más paga')).not.toBeInTheDocument()
  })

  it('si cambia la solicitud, vuelve a ofrecer la comparación', async () => {
    POST.mockResolvedValue({ data: dorado })
    const { rerender } = render(<FechasDeCeseSection request={pedido} />)
    await userEvent.click(screen.getByRole('button', { name: 'Comparar fechas de cese' }))
    expect(await screen.findByRole('heading', { name: /La cuenta/ })).toBeInTheDocument()

    rerender(<FechasDeCeseSection request={{ ...pedido, fecha_cese: '2026-11-30', periodo_alta: '2026-12' }} />)

    expect(screen.queryByText('Trazabilidad de cada fecha')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Comparar fechas de cese' })).toBeInTheDocument()
  })
})
