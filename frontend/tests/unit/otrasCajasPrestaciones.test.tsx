import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import pensionParte from '../../../contracts/ejemplos/pension-jubilado-en-proporcion.resultado.json'
import retiroParte from '../../../contracts/ejemplos/retiro-invalidez-caja-profesional.resultado.json'
import retiroSolicitud from '../../../contracts/ejemplos/retiro-invalidez-caja-profesional.solicitud.json'
import { apiClient } from '../../src/api/client'
import type { components } from '../../src/api/schema'
import { PensionResult } from '../../src/features/prestaciones/PensionResult'
import { pensionDraftSchema, pensionExample, emptyBeneficiary } from '../../src/features/prestaciones/pensionDraft'
import { RetiroPage, RetiroResult } from '../../src/features/prestaciones/RetiroPage'
import { retiroExample } from '../../src/features/prestaciones/retiroDraft'
import { otrasCajasSchema, sinOtrasCajas } from '../../src/features/reciprocidad/otrasCajasDraft'

/** T-177: el retiro y la pensión con aportes en otra caja. */

vi.mock('../../src/api/client', () => ({
  apiEnv: { mode: 'mock' },
  apiClient: { POST: vi.fn(async () => ({ data: retiroParte.value })) },
}))

describe('Los meses en cada caja', () => {
  it('sin otras cajas no viaja nada', () => {
    expect(otrasCajasSchema.parse(sinOtrasCajas)).toEqual({})
    expect(otrasCajasSchema.parse({ meses_anses: '240', cajas: [] })).toEqual({})
  })

  it('arma la parte de la solicitud del ejemplo', () => {
    const draft = { meses_anses: '240', cajas: [{ id: 1, caja: 'profesional' as const, nombre: ' Caja de Abogados ', meses: '144' }] }
    expect(otrasCajasSchema.parse(draft)).toEqual({ meses_anses: 240, otras_cajas: retiroSolicitud.value.otras_cajas })
  })

  it('marca lo que la API rechaza', () => {
    const errores = (draft: object) => otrasCajasSchema.safeParse(draft).error?.issues.map(({ path, message }) => [path.join('.'), message])
    expect(errores({ meses_anses: '', cajas: [{ id: 1, caja: 'provincial', nombre: '', meses: '12' }] }))
      .toEqual([['meses_anses', 'Ingresá los meses con aportes en ANSES.']])
    expect(errores({ meses_anses: '12', cajas: [{ id: 1, caja: 'provincial', nombre: '', meses: '0' }] }))
      .toEqual([['cajas.0.meses', 'Ingresá al menos un mes.']])
  })

  it('el porcentaje del jubilado viaja con punto, y solo entre 0 y 100', () => {
    const base = { periodo_alta: '2026-11', fecha_fallecimiento: '2026-10-15', beneficiarios: [{ ...emptyBeneficiary, tipo: 'conyuge' }] }
    const con = (porcentaje_anses: string) => pensionDraftSchema.safeParse({ ...base, causante: { situacion: 'jubilado', haber: '600000', porcentaje_anses } })
    expect(con('62,5').data?.causante).toEqual({ situacion: 'jubilado', haber: '600000.00', porcentaje_anses: '62.5' })
    expect(con('').data?.causante).not.toHaveProperty('porcentaje_anses')
    expect(con('100').error?.issues[0].message).toBe('Ingresá un porcentaje mayor que 0 y menor que 100.')
  })

  it('el modo demostración pide el ejemplo de cada uno', () => {
    expect(retiroExample(retiroSolicitud.value as never)).toBe('caja_profesional')
    expect(pensionExample({ causante: { situacion: 'jubilado', porcentaje_anses: '62.5' } as never, beneficiarios: [] })).toBe('jubilado_en_proporcion')
  })
})

describe('Los resultados', () => {
  it('el retiro dice que es la parte de ANSES y muestra las cajas', () => {
    render(<RetiroResult result={retiroParte.value as components['schemas']['RetiroInvalidezResultado']} focusResult={false} />)
    const veredicto = screen.getByRole('region', { name: 'Haber del retiro por invalidez' })
    expect(veredicto).toHaveTextContent('$ 991.088,66')
    expect(veredicto).toHaveTextContent('Es la parte de ANSES, el 62,50 % de su haber. Falta la de la otra caja.')
    const cajas = screen.getByRole('region', { name: 'Servicios en más de una caja' })
    expect(within(cajas).getByRole('row', { name: /^Total, cada mes una vez 384/ })).toBeInTheDocument()
  })

  it('la pensión de un jubilado en proporción también lo dice', () => {
    render(<PensionResult result={pensionParte.value as components['schemas']['PensionResultado']} focusResult={false} />)
    const veredicto = screen.getByRole('region', { name: 'Total de pensiones' })
    expect(veredicto).toHaveTextContent('$ 420.000,00')
    expect(veredicto).toHaveTextContent('Es la parte de ANSES, el 62,50 % de su haber.')
    expect(screen.queryByRole('region', { name: 'Servicios en más de una caja' })).not.toBeInTheDocument()
  })

  it('la otra caja se carga en el retiro y viaja con la solicitud', async () => {
    render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><RetiroPage /></MemoryRouter></QueryClientProvider>)
    const fill = (label: RegExp | string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
    fill(/^Período de alta/, '2026-11')
    fill(/^Fecha de invalidez/, '2026-09-30')
    fill(/^Sexo a efectos/, 'varon')
    fill(/^Fecha de nacimiento/, '1975-03-10')
    fill(/^Incapacidad dictaminada/, '70')
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }))
    fill(/^Condición del aportante/, 'regular')
    fireEvent.click(screen.getByLabelText('Simular con ingreso base informado'))
    fill(/^Ingreso base informado/, '2265345,52')
    fireEvent.click(screen.getByText('Aportes en otra caja (opcional)'))
    fireEvent.click(screen.getByRole('button', { name: 'Agregar otra caja' }))
    fill('Caja', 'profesional')
    fill(/^Meses con aportes en ANSES/, '240')
    fill(/^Meses con aportes(?! en)/, '144')
    fireEvent.click(screen.getByRole('button', { name: 'Calcular retiro' }))

    await screen.findByRole('region', { name: 'Haber del retiro por invalidez' })
    expect(vi.mocked(apiClient.POST).mock.calls.at(-1)?.[1]).toMatchObject({
      body: { meses_anses: 240, otras_cajas: [{ caja: 'profesional', meses: 144 }] },
      headers: { Prefer: 'example=caja_profesional' },
    })
  })
})
