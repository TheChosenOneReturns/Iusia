import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { expect, it } from 'vitest'
import source from '../../../contracts/ejemplos/haber-inicial-docente.solicitud.json'
import expected from '../../../contracts/ejemplos/haber-inicial-docente.resultado.json'
import type { components } from '../../src/api/schema'
import { detailsSchema, payDetailsSchema, prepareCase, servicesSchema } from '../../src/features/caso/caseDraft'
import { initialRegimeDraft, regimeSchema } from '../../src/features/caso/specialRegime'
import { initialReport } from '../../src/features/exportacion/reportData'
import { HaberInicialPage } from '../../src/features/haber-inicial/HaberInicialPage'

const teacherDraft = {
  ...initialRegimeDraft,
  regimen: 'docente',
  remuneracion_cargo: '1600000,00',
  anios_servicios_regimen: '27',
  anios_frente_a_alumnos: '18',
}

it('genera la solicitud exacta del ejemplo docente de Prism', () => {
  const draft = source.value
  const details = detailsSchema.parse(draft)
  const services = servicesSchema.parse(draft)
  const pay = payDetailsSchema.parse({ ...draft, modo: 'simulacion' })
  expect(prepareCase(details, services, pay, regimeSchema.parse(teacherDraft))).toEqual(draft)
  const general = prepareCase(details, services, pay, regimeSchema.parse({ ...teacherDraft, regimen: 'general' }))
  expect(general).not.toHaveProperty('regimen')
  expect(general).not.toHaveProperty('regimen_especial')
})

it('valida los años docentes y conserva un cese universitario negativo', () => {
  const invalid = regimeSchema.safeParse({ ...teacherDraft, anios_frente_a_alumnos: '28' })
  expect(invalid.error?.issues[0].path).toEqual(['anios_frente_a_alumnos'])
  expect(regimeSchema.parse({
    ...teacherDraft, regimen: 'docente_universitario', ultimo_cese_en_regimen: 'no',
  })).toHaveProperty('ultimo_cese_en_regimen', false)
})

it('omite los campos de otro régimen al cambiar a magistratura', () => {
  const special = regimeSchema.parse({ ...teacherDraft, regimen: 'magistrado', promedio_remuneraciones: '1600000' })
  expect(special).toEqual({
    regimen: 'magistrado', promedio_remuneraciones: '1600000.00', anios_servicios_regimen: 27,
  })
})

it('muestra y exporta el haber general y el suplemento informado por el motor', () => {
  const result = expected.value as components['schemas']['HaberInicialResultado']
  render(<MemoryRouter><HaberInicialPage calculation={{ result }} /></MemoryRouter>)
  const special = screen.getByRole('region', { name: 'Régimen especial · Docente' })
  expect(within(special).getByText('$ 807.682,22')).toBeInTheDocument()
  expect(within(special).getByText('$ 504.317,78')).toBeInTheDocument()
  expect(within(special).getByText('82 %')).toBeInTheDocument()
  expect(screen.getByRole('region', { name: 'Requisitos' })).toHaveTextContent('Servicios docentes')
  expect(initialReport({ result }, true).sheets[0].rows).toContainEqual([
    'Suplemento del régimen especial', expect.objectContaining({ decimal: '504317.78' }),
  ])
})
