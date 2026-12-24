import { expect, type Page } from './fixtures'
import teacherRetirement from '../../../contracts/ejemplos/retiro-invalidez-docente.solicitud.json' with { type: 'json' }
import magistrateRetirement from '../../../contracts/ejemplos/retiro-invalidez-magistrado.solicitud.json' with { type: 'json' }
import teacherPension from '../../../contracts/ejemplos/pension-docente.solicitud.json' with { type: 'json' }
import magistratePension from '../../../contracts/ejemplos/pension-magistrado.solicitud.json' with { type: 'json' }

/**
 * Recorridos de T-138 (#387) con las solicitudes de los ejemplos de T-136. Los usan `invalidezPensionEspecial.spec.ts`
 * (Prism) y `invalidezPensionEspecial.integration.ts` (FastAPI): cada uno carga el caso, calcula y devuelve la respuesta.
 */
type Cargo = { cargo: string; desde: string; hasta: string; remuneracion: string }
type Retirement = Omit<typeof teacherRetirement.value, 'regimen_especial'> & {
  regimen_especial: { en_funciones: boolean; remuneracion_cargo?: string; fecha_cese?: string; cargos?: Cargo[] }
}

export const retirementExamples: Record<'teacher' | 'magistrate', Retirement> = {
  teacher: teacherRetirement.value, magistrate: magistrateRetirement.value,
}

const money = (amount: string) => amount.replace(/\.00$/, '')
const response = (page: Page, path: string) =>
  page.waitForResponse((answer) => answer.url().endsWith(path) && answer.request().method() === 'POST')
export const regimeRegion = (page: Page, regime: string) => page.getByRole('region', { name: 'Régimen especial · ' + regime })
export const regimeKpi = (page: Page, regime: string, label: string) =>
  regimeRegion(page, regime).locator('.verdict-kpi').filter({ has: page.getByText(label, { exact: true }) }).locator('dd')

async function fillCargos(page: Page, cargos: Cargo[]) {
  await page.getByLabel(/^Base del haber del régimen/).selectOption('cargos')
  for (const [index, { cargo, desde, hasta, remuneracion }] of cargos.entries()) {
    if (index > 0) await page.getByRole('button', { name: 'Agregar cargo' }).click()
    const row = page.getByRole('group', { name: `Cargo ${index + 1}`, exact: true })
    await row.getByLabel(/^Nombre del cargo/).fill(cargo)
    await row.getByLabel(/^Remuneración al valor del cese/).fill(money(remuneracion))
    await row.getByLabel(/^Cargo desde/).fill(desde)
    await row.getByLabel(/^Cargo hasta/).fill(hasta)
  }
}

async function fillIncomeBase(page: Page, condition: string, amount: string) {
  await page.getByLabel(/^Condición del aportante/).selectOption(condition)
  await page.getByLabel('Simular con ingreso base informado').check()
  await page.getByLabel(/^Ingreso base informado/).fill(money(amount))
}

export async function calculateRetirement(page: Page, input: Retirement) {
  const { en_funciones: inService, remuneracion_cargo: amount, cargos, fecha_cese: cessation } = input.regimen_especial
  await page.goto('/retiro-invalidez')
  await page.getByRole('form', { name: 'Datos del retiro' }).getByLabel(/^Período de alta/).fill(input.periodo_alta)
  await page.getByLabel(/^Fecha de invalidez/).fill(input.fecha_invalidez)
  await page.getByLabel(/^Sexo a efectos/).selectOption(input.afiliado.sexo)
  await page.getByLabel(/^Fecha de nacimiento/).fill(input.afiliado.fecha_nacimiento)
  await page.getByLabel(/^Incapacidad dictaminada/).fill(input.porcentaje_incapacidad)
  await page.getByLabel(/^Régimen del cargo/).selectOption(input.regimen)
  await page.getByRole('button', { name: 'Continuar' }).click()
  await page.getByLabel(/^¿Se incapacitó en funciones/).selectOption(inService ? 'si' : 'no')
  if (amount) await page.getByLabel(/^Remuneración del cargo al cese/).fill(money(amount))
  if (cargos) await fillCargos(page, cargos)
  if (cessation) await page.getByLabel(/^Último día en que cobró el sueldo/).fill(cessation)
  await fillIncomeBase(page, input.condicion_aportante, input.ingreso_base)

  const waiting = response(page, '/v1/retiro-invalidez')
  await page.getByRole('button', { name: 'Calcular retiro' }).click()
  const answer = await waiting
  expect(answer.request().postDataJSON()).toEqual(input)
  await expect(page.getByRole('region', { name: 'Haber del retiro por invalidez' })).toBeVisible()
  return answer
}

async function fillPension(page: Page, { periodo_alta, fecha_fallecimiento }: { periodo_alta: string; fecha_fallecimiento: string }) {
  await page.goto('/pension')
  await page.getByRole('form', { name: 'Datos de la pensión' }).getByLabel(/^Período de alta/).fill(periodo_alta)
  await page.getByLabel(/^Fecha de fallecimiento/).fill(fecha_fallecimiento)
}

async function calculatePension(page: Page, input: unknown) {
  const waiting = response(page, '/v1/pension')
  await page.getByRole('button', { name: 'Calcular pensión' }).click()
  const answer = await waiting
  expect(answer.request().postDataJSON()).toEqual(input)
  await expect(page.getByRole('region', { name: 'Total de pensiones' })).toBeVisible()
  return answer
}

/** Directora que falleció en funciones, con dos cargos; cobran el cónyuge y dos hijos. */
export async function calculateTeacherPension(page: Page) {
  const input = teacherPension.value
  await fillPension(page, input)
  await page.getByLabel(/^Situación del causante/).selectOption('en_actividad')
  await page.getByLabel(/^Régimen del causante/).selectOption(input.causante.regimen)
  await page.getByLabel(/^¿Falleció en funciones/).selectOption('si')
  await fillCargos(page, input.causante.regimen_especial.cargos)
  await fillIncomeBase(page, input.causante.condicion_aportante, input.causante.ingreso_base)
  for (const [index, beneficiary] of input.beneficiarios.entries()) {
    if (index > 0) await page.getByRole('button', { name: 'Agregar beneficiario' }).click()
    const form = page.getByRole('group', { name: 'Beneficiario ' + (index + 1), exact: true })
    await form.getByLabel(/^Vínculo/).selectOption(beneficiary.tipo)
    await form.getByLabel(/^Identificador/).fill(beneficiary.etiqueta)
    if (beneficiary.fecha_nacimiento) await form.getByLabel(/^Fecha de nacimiento/).fill(beneficiary.fecha_nacimiento)
  }
  return calculatePension(page, input)
}

/** Viudo de una jueza jubilada: el haber trae todo junto, así que el suplemento queda vacío y no viaja. */
export async function calculateMagistratePension(page: Page) {
  const input = magistratePension.value
  await fillPension(page, input)
  await page.getByLabel(/^Régimen del causante/).selectOption(input.causante.regimen)
  await expect(page.getByLabel(/^Suplemento del régimen \(opcional\)/)).toBeVisible()
  await page.getByLabel(/^Haber al fallecimiento/).fill(money(input.causante.haber))
  await page.getByLabel('Accedió a la jubilación sin moratoria').check()
  await page.getByLabel(/^Vínculo/).selectOption(input.beneficiarios[0].tipo)
  await page.getByLabel(/^Identificador/).fill(input.beneficiarios[0].etiqueta)
  return calculatePension(page, input)
}

export async function expectTeacherRetirement(page: Page) {
  await expect(page.getByRole('region', { name: 'Haber del retiro por invalidez' })).toContainText('$ 1.312.000,00')
  await expect(regimeKpi(page, 'Docente', 'Suplemento del régimen especial')).toHaveText('$ 192.000,00')
}

export async function expectMagistrateRetirement(page: Page) {
  const regime = 'Magistratura y Ministerio Público'
  await expect(page.getByRole('region', { name: 'Haber del retiro por invalidez' })).toContainText('$ 4.610.923,07')
  await expect(regimeKpi(page, regime, 'Promedio de las remuneraciones (hasta 120)')).toHaveText('$ 5.623.076,92')
}

export async function expectTeacherPension(page: Page) {
  await expect(page.getByRole('region', { name: 'Total de pensiones' })).toContainText('$ 3.271.164,87')
  await expect(regimeKpi(page, 'Docente', 'Pensión del régimen especial')).toHaveText('$ 3.321.000,00')
  await page.getByText('Ver las partes en una tabla, con su fórmula').click()
  await expect(page.getByRole('table', { name: 'Importe y derecho por beneficiario' }).getByRole('row', { name: /^Hija mayor/ }))
    .toContainText('$ 726.925,53')
  await expect(page.getByRole('link', { name: 'Proyectar con movilidad' })).toHaveCount(0)
}

export async function expectMagistratePension(page: Page) {
  await expect(page.getByRole('region', { name: 'Total de pensiones' })).toContainText('$ 4.200.000,00')
  await expect(regimeKpi(page, 'Magistratura y Ministerio Público', 'Haber del causante')).toHaveText('$ 6.000.000,00')
}
