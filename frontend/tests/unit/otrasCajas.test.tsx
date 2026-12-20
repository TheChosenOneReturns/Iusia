import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import profesional from '../../../contracts/ejemplos/haber-inicial-caja-profesional.resultado.json'
import solicitudProfesional from '../../../contracts/ejemplos/haber-inicial-caja-profesional.solicitud.json'
import provincial from '../../../contracts/ejemplos/haber-inicial-caja-provincial.resultado.json'
import solicitudProvincial from '../../../contracts/ejemplos/haber-inicial-caja-provincial.solicitud.json'
import { serviceSchema, type ServiceInput } from '../../src/features/caso/caseDraft'
import { controlarServicios } from '../../src/features/caso/coberturaDeServicios'
import { importServiceRows } from '../../src/features/caso/historyCsv'
import { fundChange, fundName } from '../../src/features/caso/serviceFund'
import { ServiceClassField } from '../../src/features/caso/ServiceClassField'
import { ServiceFundField } from '../../src/features/caso/ServiceFundField'
import { initialReport } from '../../src/features/exportacion/reportData'
import { HaberInicialPage } from '../../src/features/haber-inicial/HaberInicialPage'
import { initialExample, type InitialCalculation } from '../../src/features/haber-inicial/initialCalculation'

/** T-174: la caja de cada servicio, quién otorga el beneficio y qué parte paga ANSES. */

type Resultado = InitialCalculation['result']
const base = { desde: '1994-11-01', hasta: '2006-10-31', tipo: 'dependencia', con_aportes: true } as const

function mostrar(result: Resultado) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter><HaberInicialPage calculation={{ result } as InitialCalculation} onCalculated={vi.fn()} /></MemoryRouter>
    </QueryClientProvider>,
  )
}

describe('La caja de un servicio', () => {
  it('borra lo que la API no admite en esa caja, y volver a ANSES no deja nada', () => {
    const docente = { ...base, regimen_especial: 'docente', frente_a_alumnos: true } as ServiceInput
    expect({ ...docente, ...fundChange('provincial') }).toMatchObject({ caja: 'provincial', regimen_especial: 'docente' })
    expect({ ...docente, ...fundChange('profesional') }).toEqual({ ...base, tipo: 'autonomo', caja: 'profesional' })
    expect({ ...base, moratoria: true as const, ...fundChange('provincial') }.moratoria).toBeUndefined()
    expect({ ...base, caja: 'provincial', caja_nombre: 'X', ...fundChange('anses') }).toEqual(base)
  })

  it('marca antes de enviar lo que la API rechaza', () => {
    const problema = (cambio: object) => serviceSchema.safeParse({ ...base, caja: 'provincial', ...cambio }).error?.issues[0]
    expect(problema({ caja_nombre: 'Caja X' })).toBeUndefined()
    expect(problema({ moratoria: true })).toMatchObject({ path: ['caja'] })
    expect(problema({ caja: 'profesional' })).toMatchObject({ path: ['caja'] })
    expect(problema({ caja_nombre: '  ' })?.message).toBe('Escribí el nombre de la caja o dejalo vacío.')
  })

  it('entra desde una planilla, como la escribe una persona', () => {
    const filas = ['desde;hasta;tipo;con_aportes;caja;caja_nombre', '1994-11-01;2006-10-31;dependencia;sí;Municipal;Caja X',
      '2006-11-01;2026-10-31;dependencia;sí;ANSES;', '2006-11-01;2026-10-31;autónomo;sí;profesional;'].join('\n')
    expect(importServiceRows(filas).map(({ caja, caja_nombre }) => [caja, caja_nombre]))
      .toEqual([['provincial', 'Caja X'], [undefined, undefined], ['profesional', undefined]])
  })

  it('una caja profesional no pide rentas de autónomo', () => {
    const servicio = { ...base, tipo: 'autonomo' } as const
    expect(controlarServicios([servicio], [])?.rentasPendientes).toHaveLength(1)
    expect(controlarServicios([{ ...servicio, caja: 'profesional' }], [])?.rentasPendientes).toEqual([])
  })

  it('se carga con su nombre, y con una profesión no se pregunta el régimen', async () => {
    const user = userEvent.setup()
    function Campos() {
      const [service, setService] = useState<ServiceInput>(base)
      const comun = { service, errors: {}, path: 'servicios.0', onChange: (cambio: Partial<ServiceInput>) => setService((s) => ({ ...s, ...cambio })) }
      return <><ServiceFundField id="caja" {...comun} /><ServiceClassField id="regimen" {...comun} /><output>{JSON.stringify(service)}</output></>
    }
    render(<Campos />)
    expect(screen.queryByLabelText(/^Nombre de la caja/)).not.toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText('Caja'), 'provincial')
    expect(screen.getByText('Si la provincia le transfirió su caja a la Nación, elegí ANSES.')).toBeVisible()
    await user.type(screen.getByLabelText(/^Nombre de la caja/), 'Caja X')
    expect(screen.getByLabelText('Régimen del servicio')).toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText('Caja'), 'profesional')
    expect(screen.queryByLabelText('Régimen del servicio')).not.toBeInTheDocument()
    expect(JSON.parse(screen.getByRole('status').textContent!)).toEqual({ ...base, tipo: 'autonomo', caja: 'profesional', caja_nombre: 'Caja X' })
  })

  it('el modo demostración pide el ejemplo de su caja', () => {
    expect(initialExample(solicitudProvincial.value as never)).toBe('caja_provincial')
    expect(initialExample(solicitudProfesional.value as never)).toBe('caja_profesional')
  })
})

describe('El resultado', () => {
  const cajas = () => screen.getByRole('region', { name: 'Servicios en más de una caja' })

  it('con una caja profesional dice que es la parte de ANSES', () => {
    mostrar(profesional.value as unknown as Resultado)
    const veredicto = screen.getByRole('region', { name: 'Haber inicial bruto informado' })
    expect(veredicto).toHaveTextContent('$ 516.988,89')
    expect(veredicto).toHaveTextContent('Es la parte de ANSES, el 62,50 % de su haber. Falta la de la otra caja.')
    expect(within(cajas()).getByRole('row', { name: 'Caja de una profesión · Caja de Abogados 144 Sí' })).toBeInTheDocument()
    expect(within(cajas()).getByRole('row', { name: /^Total, cada mes una vez 384/ })).toBeInTheDocument()
  })

  it('si otorga ANSES, el importe es el de siempre', () => {
    mostrar(provincial.value as unknown as Resultado)
    const veredicto = screen.getByRole('region', { name: 'Haber inicial bruto informado' })
    expect(veredicto).not.toHaveTextContent('parte de ANSES')
    expect(veredicto).not.toHaveTextContent('Importe de referencia')
    expect(within(cajas()).getByText(/^Otorga ANSES: tiene 20 años/)).toBeVisible()
  })

  it('si otorga otra caja, el importe queda como referencia y dice por qué', () => {
    const { reciprocidad, requisitos, ...resto } = provincial.value
    mostrar({
      ...resto,
      reciprocidad: { ...reciprocidad, otorga: 'otra_caja' },
      requisitos: requisitos.map((r) => r.requisito === 'Caja otorgante' ? { ...r, cumple: false } : r),
    } as unknown as Resultado)
    expect(screen.getByRole('region', { name: 'Haber inicial bruto informado' }))
      .toHaveTextContent('Importe de referencia. El beneficio lo otorga otra caja, con su propia ley.')
  })

  it('va a la planilla con una hoja propia', () => {
    const { sheets } = initialReport({ result: profesional.value } as unknown as InitialCalculation, false)
    expect(sheets.find(({ name }) => name === 'Cajas')?.rows.map((fila) => fila.slice(0, 3)))
      .toEqual([['ANSES', 240, 'Sí'], ['Caja de una profesión · Caja de Abogados', 144, 'Sí']])
    expect(JSON.stringify(sheets[0].rows)).toContain('ANSES paga el 62,50 % de su haber')
    expect(fundName('provincial')).toBe('Caja provincial o municipal')
  })
})
