import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { expect, it } from 'vitest'
import source from '../../../contracts/ejemplos/haber-inicial-docente.solicitud.json'
import expected from '../../../contracts/ejemplos/haber-inicial-docente.resultado.json'
import type { components } from '../../src/api/schema'
import { detailsSchema, payDetailsSchema, prepareCase, servicesSchema } from '../../src/features/caso/caseDraft'
import { initialRegimeDraft, parseRegime, type RegimeDraft } from '../../src/features/caso/specialRegime'
import { initialReport } from '../../src/features/exportacion/reportData'
import { HaberInicialPage } from '../../src/features/haber-inicial/HaberInicialPage'

const teacherDraft: RegimeDraft = {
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
  const regime = parseRegime(teacherDraft)
  if (!regime.success) throw new Error('El borrador docente no valida.')
  expect(prepareCase(details, services, pay, regime.data)).toEqual(draft)
  const general = parseRegime({ ...teacherDraft, regimen: 'general' })
  expect(general).toEqual({ success: true, data: { regimen: 'general' } })
  const generalCase = prepareCase(details, services, pay, general.success ? general.data : undefined)
  expect(generalCase).not.toHaveProperty('regimen')
  expect(generalCase).not.toHaveProperty('regimen_especial')
})

it('valida los años docentes y conserva un cese universitario negativo', () => {
  const invalid = parseRegime({ ...teacherDraft, anios_frente_a_alumnos: '28' })
  expect(invalid.success ? [] : invalid.issues.map(({ path }) => path)).toEqual([['anios_frente_a_alumnos']])
  expect(parseRegime({
    ...teacherDraft, regimen: 'docente_universitario', ultimo_cese_en_regimen: 'no',
  })).toMatchObject({ success: true, data: { ultimo_cese_en_regimen: false } })
})

it('omite los campos docentes en magistratura', () => {
  expect(parseRegime({ ...teacherDraft, remuneracion_cargo: '', regimen: 'magistrado', promedio_remuneraciones: '1600000' })).toEqual({
    success: true, data: { regimen: 'magistrado', promedio_remuneraciones: '1600000.00', anios_servicios_regimen: 27 },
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
