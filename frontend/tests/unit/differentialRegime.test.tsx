import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { expect, it } from 'vitest'
import rural from '../../../contracts/ejemplos/haber-inicial-rural.resultado.json'
import type { components } from '../../src/api/schema'
import { servicesSchema } from '../../src/features/caso/caseDraft'
import { importServiceRows } from '../../src/features/caso/historyCsv'
import { initialReport } from '../../src/features/exportacion/reportData'
import { HaberInicialPage } from '../../src/features/haber-inicial/HaberInicialPage'

const ruralResult = rural.value as components['schemas']['HaberInicialResultado']

const rows = importServiceRows([
  'desde;hasta;tipo;con_aportes;regimen_diferencial',
  '2011-11-01;2026-10-31;dependencia;sí;rural',
  '2020-01-01;2020-12-31;dependencia;sí;',
].join('\n'))

it('importa el régimen y conserva los servicios simultáneos', () => {
  expect(rows[0].regimen_diferencial).toBe('rural')
  expect(rows[1]).not.toHaveProperty('regimen_diferencial')
  expect(servicesSchema.parse({ servicios: rows }).servicios).toEqual(rows)
})

it('rechaza dos regímenes y valida los requisitos declarados según el contrato', () => {
  expect(servicesSchema.safeParse({
    servicios: [rows[0], { ...rows[1], regimen_diferencial: 'construccion' }],
  }).error?.issues[0].message).toBe('Elegí un mismo régimen para todos los servicios diferenciales.')
  const input = { servicios: [{ ...rows[0], regimen_diferencial: 'ceguera' }] }
  expect(servicesSchema.safeParse(input).success).toBe(false)
  expect(servicesSchema.parse({ ...input, requisitos_diferenciales: { edad: '45', anios_servicios: '20' } }))
    .toHaveProperty('requisitos_diferenciales', { edad: 45, anios_servicios: 20 })
})

it('muestra y exporta la edad y los años equivalentes del ejemplo rural de Prism', () => {
  render(<MemoryRouter><HaberInicialPage calculation={{ result: ruralResult }} /></MemoryRouter>)
  const detail = within(screen.getByRole('region', { name: 'Régimen diferencial · Rural' }))
  expect(detail.getByText('Prorrateo')).toBeInTheDocument()
  expect(detail.getByText('60,20')).toBeInTheDocument()
  expect(detail.getByText('30,00')).toBeInTheDocument()
  expect(initialReport({ result: ruralResult }, true).sheets[0].rows).toContainEqual([
    'Años equivalentes', expect.objectContaining({ decimal: '30.00' }),
  ])
})

it('muestra los límites de construcción cuando la API omite años equivalentes', () => {
  const result: components['schemas']['HaberInicialResultado'] = {
    ...ruralResult,
    regimen_diferencial: {
      regimen: 'construccion', metodo: 'requisitos_propios', edad_general: 65, anios_generales: 30,
      edad_regimen: 55, anios_regimen: 25, meses_comunes: 84, meses_en_regimen: 300, edad_exigida: '55.00',
    },
  }
  render(<MemoryRouter><HaberInicialPage calculation={{ result }} /></MemoryRouter>)
  const detail = within(screen.getByRole('region', { name: 'Régimen diferencial · Construcción' }))
  expect(detail.getByText('Requisitos propios')).toBeInTheDocument()
  expect(detail.getByText('Edad de referencia general (años)').nextElementSibling).toHaveTextContent(/^65$/)
  expect(detail.getByText('Servicios exigidos en el régimen general (años)').nextElementSibling).toHaveTextContent(/^30$/)
  expect(detail.getByText('Edad propia del régimen diferencial (años)').nextElementSibling).toHaveTextContent(/^55$/)
  expect(detail.getByText('Servicios exigidos en el régimen diferencial (años)').nextElementSibling).toHaveTextContent(/^25$/)
  expect(detail.queryByText('Años equivalentes')).not.toBeInTheDocument()
  const entries = initialReport({ result }, true).sheets[0].rows
  expect(entries).toContainEqual(['Edad propia del régimen diferencial (años)', 55])
  expect(entries).toContainEqual(['Servicios exigidos en el régimen diferencial (años)', 25])
})
