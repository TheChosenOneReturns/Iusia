import { expect, type Page } from './fixtures'
import constructionRequest from '../../../contracts/ejemplos/haber-inicial-construccion.solicitud.json' with { type: 'json' }
import hazardousRequest from '../../../contracts/ejemplos/haber-inicial-tareas-penosas.solicitud.json' with { type: 'json' }
import { archivoDePlanilla } from './planilla'

/**
 * Recorridos de T-55 (#175) con las solicitudes de los ejemplos de T-48. Los usan `regimenesDiferenciales.spec.ts`
 * (Prism) y `regimenesDiferenciales.integration.ts` (FastAPI): cada uno carga el caso, calcula y devuelve la respuesta.
 */
type Service = { desde: string; hasta: string; tipo: string; con_aportes: boolean; regimen_diferencial?: string }
type DifferentialExample = {
  periodo_alta: string
  fecha_cese: string
  afiliado: { sexo: string; fecha_nacimiento: string }
  servicios: Service[]
  promedio_actualizado: string
  actividad_diferencial?: string
  requisitos_diferenciales?: { edad: number; anios_servicios: number }
}

export const differentialExamples = {
  construction: constructionRequest.value as DifferentialExample,
  hazardous: hazardousRequest.value as DifferentialExample,
  /** Las mismas minas subterráneas, como una actividad que no está en el catálogo: 50 años y 25 de servicios. */
  manual: {
    ...Object.fromEntries(Object.entries(hazardousRequest.value).filter(([key]) => key !== 'actividad_diferencial')),
    requisitos_diferenciales: { edad: 50, anios_servicios: 25 },
  } as DifferentialExample,
}

const activitySelect = (page: Page) => page.getByLabel(/^Actividad del régimen/)
const differentialRegion = (page: Page, regime: string) => page.getByRole('region', { name: 'Régimen diferencial · ' + regime })
const kpi = (page: Page, regime: string, label: string) =>
  differentialRegion(page, regime).locator('.verdict-kpi').filter({ has: page.getByText(label, { exact: true }) }).locator('dd')

/** Carga el caso en el wizard: datos, servicios por CSV, la actividad (o los requisitos) y el promedio. */
async function loadCase(page: Page, input: DifferentialExample, chooseActivity: (page: Page) => Promise<void>) {
  await page.goto('/caso')
  await page.getByLabel(/^Período de alta/).fill(input.periodo_alta)
  await page.getByLabel(/^Fecha de cese/).fill(input.fecha_cese)
  await page.getByLabel(/^Sexo a efectos/).selectOption(input.afiliado.sexo)
  await page.getByLabel(/^Fecha de nacimiento/).fill(input.afiliado.fecha_nacimiento)
  await page.getByRole('button', { name: 'Continuar' }).click()

  await (await archivoDePlanilla(page, 'servicios')).setInputFiles({
    name: 'servicios.csv', mimeType: 'text/csv',
    buffer: Buffer.from([
      'desde;hasta;tipo;con_aportes;regimen_diferencial',
      ...input.servicios.map((row) => [row.desde, row.hasta, row.tipo, row.con_aportes ? 'sí' : 'no', row.regimen_diferencial ?? ''].join(';')),
    ].join('\n')),
  })
  await expect(page.getByRole('group', { name: `Servicio ${input.servicios.length}`, exact: true })).toBeVisible()
  await chooseActivity(page)
  await page.getByRole('button', { name: 'Continuar' }).click()
  await page.getByLabel('Simular con promedio ya actualizado').check()
  await page.getByLabel(/^Promedio actualizado/).fill(input.promedio_actualizado.replace('.00', ''))
  await page.getByRole('button', { name: 'Revisar solicitud' }).click()
}

async function calculate(page: Page, input: DifferentialExample) {
  const waiting = page.waitForResponse((response) => response.url().endsWith('/v1/haber-inicial') && response.request().method() === 'POST')
  await page.getByRole('button', { name: 'Calcular haber inicial' }).click()
  const response = await waiting
  expect(response.request().postDataJSON()).toEqual({ prestacion: 'jubilacion_ordinaria', criterio_actualizacion: 'oficial', ...input })
  await expect(page.getByRole('region', { name: 'Haber inicial bruto informado' })).toBeVisible()
  return response
}

/** Minas subterráneas, elegida del catálogo con sus reglas y fuentes. */
export async function calculateHazardous(page: Page) {
  const input = differentialExamples.hazardous
  await loadCase(page, input, async () => {
    // Sin elegir la actividad, no sigue.
    await page.getByRole('button', { name: 'Continuar' }).click()
    await expect(activitySelect(page)).toHaveAttribute('aria-invalid', 'true')
    await activitySelect(page).selectOption('decreto_4257_art2_b')
    const rules = page.getByRole('region', { name: 'Reglas de la actividad: Minas subterráneas' })
    await expect(rules).toContainText('50 años')
    await expect(rules.getByRole('listitem').first()).toContainText('Decreto 4257/68 art. 2 inc. b)')
    await expect(rules.getByRole('link', { name: /Texto oficial/ }).first()).toHaveAttribute('href', /^https:\/\//)
  })
  await expect(page.getByText('Actividad del régimen', { exact: true })).toBeVisible()
  return calculate(page, input)
}

/** Construcción no elige actividad: muestra sus reglas, con la ventana de 180 meses. */
export async function calculateConstruction(page: Page) {
  const input = differentialExamples.construction
  await loadCase(page, input, async () => {
    await expect(activitySelect(page)).toHaveCount(0)
    await expect(page.getByRole('region', { name: /^Reglas de la actividad: Trabajador de la industria de la construcción/ }))
      .toContainText('180 meses')
    await expect(page.getByLabel(/^Fecha de la solicitud/)).toHaveValue('')
  })
  return calculate(page, input)
}

/** Una actividad que no está en el catálogo: solo viajan los requisitos declarados. */
export async function calculateManual(page: Page) {
  const input = differentialExamples.manual
  await loadCase(page, input, async () => {
    await activitySelect(page).selectOption('otra')
    await page.getByLabel(/^Edad exigida por el régimen/).fill(String(input.requisitos_diferenciales!.edad))
    await page.getByLabel(/^Años de servicios exigidos/).fill(String(input.requisitos_diferenciales!.anios_servicios))
  })
  await expect(page.getByText('Requisitos declarados del régimen', { exact: true })).toBeVisible()
  return calculate(page, input)
}

/** Construcción sin los 144 meses: prorrateo subsidiario, con los meses de la ventana. */
export async function expectSubsidiaryProration(page: Page) {
  await expect(kpi(page, 'Construcción', 'Método')).toHaveText('Prorrateo subsidiario')
  await expect(kpi(page, 'Construcción', 'Meses en el régimen dentro de la ventana')).toHaveText('108 de 180')
  await expect(kpi(page, 'Construcción', 'Fin de la ventana')).toHaveText('31/10/2026')
  await expect(kpi(page, 'Construcción', 'Requisitos aplicados')).toHaveText('Del régimen diferencial')
  await expect(page.getByRole('heading', { name: 'Requisitos del régimen diferencial' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Haber inicial bruto informado' })).toContainText('$ 653.182,22')
}

/** No cumple el régimen diferencial y sí el art. 19: se dice que los requisitos son los del régimen general. */
export async function expectGeneralRules(page: Page, { activity }: { activity: boolean }) {
  const regime = 'Tareas penosas o insalubres'
  await expect(kpi(page, regime, 'Actividad')).toHaveCount(activity ? 1 : 0)
  if (activity) await expect(kpi(page, regime, 'Actividad')).toHaveText('Minas subterráneas (Decreto 4257/68 art. 2 inc. b)')
  await expect(kpi(page, regime, 'Método')).toHaveText('Prorrateo')
  await expect(kpi(page, regime, 'Requisitos aplicados')).toHaveText('Del régimen general (Ley 24.241 art. 19)')
  await expect(differentialRegion(page, regime)).toContainText('Se evaluaron los del régimen general (Ley 24.241 art. 19)')
  await expect(page.getByRole('region', { name: 'Requisitos del régimen general (art. 19)' }))
    .toContainText('27 años + 3 por exceso de edad; se exigen 30.')
  await expect(page.getByRole('region', { name: 'Haber inicial bruto informado' })).toContainText('$ 608.182,22')
}
