import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import comparativo from '../../../contracts/ejemplos/comparativo.resultado.json'
import type { components } from '../../src/api/schema'
import { CriteriosAplicados } from '../../src/components/ui/CriteriosAplicados'
import { criteriaSheets } from '../../src/features/exportacion/reportData'
import { escenariosDelComparativo, type Criterio } from '../../src/lib/criterios'

// T-159: el enlace al dictamen y los criterios de cada escenario del comparativo.

type Comparado = components['schemas']['ComparativoResultado']
const resultado = comparativo.value as unknown as Comparado & { criterios: Criterio[] }
const DICTAMEN = 'https://github.com/TheChosenOneReturns/Iusia/issues/15#issuecomment-1'
const validado: Criterio = {
  id: 'CRITERIO_FICTICIO', nombre: 'Criterio ficticio', descripcion: 'Qué hace.', norma: 'Ley X art. 1',
  estado: 'validado', validado: '2026-12-01', pr: 900, dictamen_url: DICTAMEN,
}

describe('El dictamen de un criterio validado', () => {
  it('enlaza el dictamen y no nombra a nadie', async () => {
    render(<CriteriosAplicados criterios={[validado]} />)
    await userEvent.click(screen.getByText('Criterio ficticio'))
    expect(screen.getByRole('link', { name: /Ver el dictamen/ })).toHaveAttribute('href', DICTAMEN)
    expect(screen.queryByText('Profesional no identificado en el registro')).not.toBeInTheDocument()
    expect(criteriaSheets(['', { criterios: [validado] }])[0].rows[0]).toEqual(expect.arrayContaining(['Firmado en el dictamen', DICTAMEN]))
  })

  it.each([
    ['sin el enlace, como en un resultado guardado antes', { ...validado, dictamen_url: undefined }, 'Profesional no identificado en el registro'],
    ['con un enlace que no es https', { ...validado, dictamen_url: 'javascript:alert(1)' }, 'Profesional no identificado en el registro'],
  ])('%s, lo dice y no arma ningún enlace', (_caso, criterio, texto) => {
    render(<CriteriosAplicados criterios={[criterio as Criterio]} />)
    expect(screen.getByText(texto)).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /dictamen/ })).not.toBeInTheDocument()
  })

  it('un criterio pendiente nunca muestra un dictamen, aunque venga', () => {
    render(<CriteriosAplicados criterios={[{ ...validado, estado: 'pendiente' }]} />)
    expect(screen.queryByRole('link', { name: /dictamen/ })).not.toBeInTheDocument()
  })
})

describe('Los criterios de cada escenario', () => {
  it('cada ficha dice en qué escenarios se usó', () => {
    render(<CriteriosAplicados escenarios={escenariosDelComparativo(resultado)} />)
    const grupo = screen.getByRole('group', { name: /criterios de interpretación/ })
    const isbic = within(grupo).getByRole('button', { name: /Remuneraciones hasta febrero 2009 con el ISBIC/ }).closest('li')!
    const conIsbic = resultado.escenarios.filter((e) => e.criterios_aplicados?.includes('ISBIC_HASTA_FEBRERO_2009')).map(({ nombre }) => nombre)
    expect(conIsbic.length).toBeGreaterThan(0)
    expect(isbic).toHaveTextContent(conIsbic.join(' · '))
    expect(isbic).not.toHaveTextContent('Cálculo legal ·')
  })

  it('no pierde ningún criterio del cálculo', () => {
    const repartidos = new Set(escenariosDelComparativo(resultado)!.flatMap(([, r]) => r!.criterios!.map(({ id }) => id)))
    expect(repartidos).toEqual(new Set(resultado.criterios.map(({ id }) => id)))
  })

  it('un resultado guardado sin ese dato los muestra juntos, sin inventar el reparto', () => {
    const viejo = structuredClone(resultado)
    viejo.escenarios.forEach((e) => delete e.criterios_aplicados)
    expect(escenariosDelComparativo(viejo)).toBeUndefined()
    render(<CriteriosAplicados criterios={viejo.criterios} escenarios={escenariosDelComparativo(viejo)} />)
    expect(screen.getByRole('group', { name: `${viejo.criterios.length} criterios de interpretación` })).toBeInTheDocument()
  })

  it('lo que no usó ningún escenario es de lo cobrado estimado', () => {
    const copia = structuredClone(resultado)
    const [primero] = copia.criterios
    copia.escenarios.forEach((e) => { e.criterios_aplicados = e.criterios_aplicados?.filter((id) => id !== primero.id) })
    const ultimo = escenariosDelComparativo(copia)!.at(-1)!
    expect(ultimo[0]).toBe('Lo que pagó ANSES (estimado)')
    expect(ultimo[1]!.criterios).toEqual([primero])
  })
})
