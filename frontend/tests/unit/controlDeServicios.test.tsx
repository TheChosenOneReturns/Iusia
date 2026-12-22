import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { ControlDeServicios } from '../../src/features/caso/ControlDeServicios'
import { controlarServicios, type ImporteDelControl, type ServicioDelControl } from '../../src/features/caso/coberturaDeServicios'

// E2-05: qué cubren los servicios cargados. Datos ficticios.

const servicio = (desde: string, hasta: string, cambios: Partial<ServicioDelControl> = {}): ServicioDelControl =>
  ({ desde, hasta, tipo: 'dependencia', con_aportes: true, ...cambios })
const importes = (desde: number, cantidad: number, tipo: 'dependencia' | 'autonomo' = 'dependencia'): ImporteDelControl[] =>
  Array.from({ length: cantidad }, (_, i) => {
    const n = desde + i
    return { periodo: `${Math.floor(n / 12)}-${String(n % 12 + 1).padStart(2, '0')}`, monto: '100000', tipo }
  })
const mes = (anio: number, numero: number) => anio * 12 + numero - 1

describe('Control de los servicios', () => {
  it('no atribuye meses de un servicio sin tipo a los demás servicios', () => {
    const incompleto = { desde: '2000-01-01', hasta: '2000-03-31', con_aportes: true }
    const control = controlarServicios([
      incompleto as ServicioDelControl, servicio('2000-02-01', '2000-02-29'),
    ], [])!
    expect(control).toMatchObject({ conAportes: 1, simultaneos: [], total: 1 })
  })

  it.each([
    { periodo: '2000-01', tipo: 'dependencia' },
    { periodo: '2000-01', tipo: '', monto: '123' },
    { periodo: '2000-01', tipo: 'desconocido', monto: '123' },
    { periodo: '2000-01', monto: '123' },
  ])('mantiene pendiente el mes si el borrador está incompleto ($tipo, $monto)', (fila) => {
    const control = controlarServicios(
      [servicio('2000-01-01', '2000-02-29')],
      [fila as ImporteDelControl, { periodo: '2000-02', tipo: 'dependencia', monto: '123' }],
    )!
    expect(control.remuneracionesPendientes).toEqual([{ desde: '2000-01', hasta: '2000-01', meses: 1 }])
  })

  it('cada mes cuenta una vez, y dice dónde hubo más de un trabajo', () => {
    const control = controlarServicios([
      servicio('2000-01-01', '2009-12-31'),
      servicio('2005-01-01', '2005-12-31'),
      servicio('2008-01-01', '2010-06-30', { tipo: 'autonomo' }),
    ], undefined)!
    expect(control).toMatchObject({ desde: '2000-01', hasta: '2010-06', total: 126, conAportes: 126, huecos: [], sinAportes: [] })
    expect(control.simultaneos).toEqual([
      { desde: '2005-01', hasta: '2005-12', meses: 12, detalle: '2 empleos en dependencia' },
      { desde: '2008-01', hasta: '2009-12', meses: 24, detalle: 'en dependencia y como autónomo' },
    ])
    // En la simulación no se cargan importes: nada queda pendiente.
    expect(control.rentasPendientes).toEqual([])
    expect(control.remuneracionesPendientes).toEqual([])
  })

  it('separa los huecos de los servicios sin aportes, y mira hasta el cese', () => {
    const control = controlarServicios([
      servicio('2010-01-15', '2012-03-10'),
      servicio('2013-01-01', '2013-06-30', { con_aportes: false }),
      servicio('2014-01-01', '2015-12-31'),
    ], undefined, '2016-03-31')!
    expect(control.huecos).toEqual([
      { desde: '2012-04', hasta: '2012-12', meses: 9 },
      { desde: '2013-07', hasta: '2013-12', meses: 6 },
      { desde: '2016-01', hasta: '2016-03', meses: 3 },
    ])
    expect(control.sinAportes).toEqual([{ desde: '2013-01', hasta: '2013-06', meses: 6 }])
    expect(control.total).toBe(75)
    expect(control.conAportes).toBe(51)
  })

  it('encuentra las rentas de autónomo y las remuneraciones que faltan', () => {
    const control = controlarServicios(
      [servicio('2000-01-01', '2026-10-31'), servicio('2024-01-01', '2026-10-31', { tipo: 'autonomo' })],
      [...importes(mes(2016, 11), 100), ...importes(mes(2025, 1), 22, 'autonomo'), { periodo: '2024-06', monto: ' ', tipo: 'autonomo' }],
      '2026-10-31',
    )!
    expect(control.rentasPendientes).toEqual([{ desde: '2024-01', hasta: '2024-12', meses: 12 }])
    // Solo importan los últimos 120 meses en dependencia: de 11/2016 a 10/2026.
    expect(control.remuneracionesPendientes).toEqual([{ desde: '2025-03', hasta: '2026-10', meses: 20 }])
  })

  it('por años calendario, no pide los meses en dependencia anteriores a esos 10 años', () => {
    const servicios = [servicio('2000-01-01', '2018-12-31'), servicio('2024-01-01', '2026-10-31')]
    const cargados = importes(mes(2016, 11), 26)
    expect(controlarServicios(servicios, cargados, '2026-10-31', 'ultimos_10_anios_calendario')!.remuneracionesPendientes)
      .toEqual([{ desde: '2024-01', hasta: '2026-10', meses: 34 }])
    // Las últimas 120 trabajadas sí llegan más atrás: 34 meses de 2024 a 2026 y 86 hasta 12/2018.
    expect(controlarServicios(servicios, cargados, '2026-10-31')!.remuneracionesPendientes)
      .toEqual([{ desde: '2011-11', hasta: '2016-10', meses: 60 }, { desde: '2024-01', hasta: '2026-10', meses: 34 }])
  })

  it('los meses de una moratoria cuentan, pero no piden un importe', () => {
    const control = controlarServicios(
      [servicio('2000-01-01', '2004-12-31', { tipo: 'autonomo', moratoria: true })], [], '2004-12-31',
    )!
    expect(control.conAportes).toBe(60)
    expect(control.rentasPendientes).toEqual([])
  })

  it.each([
    ['sin servicios', []],
    ['con una fila a medio cargar', [servicio('2000-01-01', '')]],
    ['con el año a medio escribir', [servicio('0020-01-01', '2020-12-31')]],
    ['con las fechas al revés', [servicio('2010-01-01', '2000-01-01')]],
  ])('%s, no dice nada', (_caso, servicios) => {
    expect(controlarServicios(servicios, [])).toBeUndefined()
  })

  it('con un cese anterior a todo lo cargado, muestra lo cargado', () => {
    expect(controlarServicios([servicio('2010-01-01', '2010-12-31')], undefined, '1990-01-31')).toMatchObject({ desde: '2010-01', hasta: '2010-12' })
  })

  it('muestra el resumen con palabras y lleva a cargar lo que falta', async () => {
    const cargar = vi.fn()
    const control = controlarServicios(
      [servicio('2015-01-01', '2020-12-31'), servicio('2022-01-01', '2024-12-31', { tipo: 'autonomo' })],
      importes(mes(2015, 1), 72), '2024-12-31',
    )
    render(<MemoryRouter><ControlDeServicios control={control} onCargarImportes={cargar} /></MemoryRouter>)
    const seccion = screen.getByRole('region', { name: 'Qué cubren los servicios' })
    expect(within(seccion).getByText(/108 meses con aportes de los 120/)).toBeVisible()
    expect(within(seccion).getByText('Hay meses para revisar')).toBeVisible()
    expect(within(seccion).getByText('12 meses sin servicios · 36 meses sin importe')).toBeVisible()
    expect(within(seccion).getByText('01/2022 a 12/2024 · 36 meses')).toBeVisible()
    expect(within(seccion).getByText('01/2021 a 12/2021 · 12 meses')).toBeVisible()
    expect(within(seccion).getByRole('link', { name: /regularizar/ })).toHaveAttribute('href', '/moratoria')
    await userEvent.click(within(seccion).getByRole('button', { name: 'Ir a cargar los importes' }))
    expect(cargar).toHaveBeenCalledOnce()
  })

  it('con todo cubierto, lo dice y no abre ninguna lista', () => {
    render(<MemoryRouter><ControlDeServicios control={controlarServicios([servicio('2015-01-01', '2020-12-31')], importes(mes(2015, 1), 72))} /></MemoryRouter>)
    expect(screen.getByText('Sin huecos ni importes pendientes')).toBeVisible()
    expect(screen.queryByRole('group')).not.toBeInTheDocument()
  })

  it('una lista larga muestra los primeros y cuenta el resto', () => {
    const salteados = Array.from({ length: 10 }, (_, i) => servicio(`${2000 + i}-01-01`, `${2000 + i}-06-30`))
    render(<MemoryRouter><ControlDeServicios control={controlarServicios(salteados, undefined)} /></MemoryRouter>)
    expect(screen.getByText('y 3 más, 18 meses')).toBeInTheDocument()
  })
})
