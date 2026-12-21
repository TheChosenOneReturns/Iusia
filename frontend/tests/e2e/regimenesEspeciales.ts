import { expect, type Page } from './fixtures'
import deductionRequest from '../../../contracts/ejemplos/haber-inicial-docente-deduccion.solicitud.json' with { type: 'json' }
import titleRequest from '../../../contracts/ejemplos/haber-inicial-docente-titulo.solicitud.json' with { type: 'json' }
import magistrateRequest from '../../../contracts/ejemplos/haber-inicial-magistrado.solicitud.json' with { type: 'json' }
import tempusRequest from '../../../contracts/ejemplos/haber-inicial-magistrado-prorrata.solicitud.json' with { type: 'json' }
import simultaneityRequest from '../../../contracts/ejemplos/haber-inicial-universitaria-simultanea.solicitud.json' with { type: 'json' }
import prorationRequest from '../../../contracts/ejemplos/haber-inicial-docente-prorrateo.solicitud.json' with { type: 'json' }
import compensationRequest from '../../../contracts/ejemplos/haber-inicial-docente-compensacion.solicitud.json' with { type: 'json' }
import generalRequest from '../../../contracts/ejemplos/haber-inicial-docente-general.solicitud.json' with { type: 'json' }
import differentialRequest from '../../../contracts/ejemplos/haber-inicial-docente-diferencial.solicitud.json' with { type: 'json' }
import bonusRequest from '../../../contracts/ejemplos/haber-inicial-docente-bonificacion.solicitud.json' with { type: 'json' }
import { archivoDePlanilla } from './planilla'
import { pickActivity } from './regimenesDiferenciales'

/**
 * Recorridos de T-56 (#176) y T-132 con las solicitudes de los ejemplos de T-50 y T-130. Los usan `regimenesEspeciales.spec.ts`
 * (Prism) y `regimenesEspeciales.integration.ts` (FastAPI): cada uno carga el caso, calcula y devuelve la respuesta.
 */
type Cargo = { cargo: string; desde: string; hasta: string; remuneracion: string }
type Title = { tribunal: string; autos: string; fecha_sentencia: string; fecha_firmeza: string; alcance: string[]; fuente: string }
type SpecialExample = {
  periodo_alta: string
  fecha_cese: string
  afiliado: { sexo: string; fecha_nacimiento: string }
  servicios: { desde: string; hasta: string; tipo: string; con_aportes: boolean; regimen_diferencial?: string }[]
  actividad_diferencial?: string
  promedio_actualizado: string
  regimen: string
  regimen_especial: {
    cargos?: Cargo[]
    remuneracion_cargo?: string
    anios_servicios_regimen: number
    anios_frente_a_alumnos?: number
    anios_escuelas_desfavorables?: number
    anios_continuos_regimen?: number
    ultimo_cese_en_regimen?: boolean
    simultaneidad?: { mejor_cargo: Cargo; horas_semanales: number; periodos: { desde: string; hasta: string }[] }
    titulo_ejecucion?: Title
  }
}

const simultaneity = simultaneityRequest.value as SpecialExample
export const specialExamples = {
  deduction: deductionRequest.value as SpecialExample,
  title: titleRequest.value as SpecialExample,
  magistrate: magistrateRequest.value as SpecialExample,
  /** El juez con 6 años de cámara: cobra el suplemento a prorrata tempore (T-181). */
  tempus: tempusRequest.value as SpecialExample,
  proration: prorationRequest.value as SpecialExample,
  /** 24 años docentes, 62 de edad y vicedirector hace 8 meses (T-184). */
  compensation: compensationRequest.value as SpecialExample,
  general: generalRequest.value as SpecialExample,
  differential: differentialRequest.value as SpecialExample,
  bonus: bonusRequest.value as SpecialExample,
  /** Con simultaneidad la API no evalúa el último cese, así que la carga no lo pide ni lo manda. */
  simultaneity: {
    ...simultaneity,
    regimen_especial: Object.fromEntries(Object.entries(simultaneity.regimen_especial)
      .filter(([key]) => key !== 'ultimo_cese_en_regimen')) as SpecialExample['regimen_especial'],
  },
}

const money = (amount: string) => amount.replace(/\.00$/, '')
const specialRegion = (page: Page, regime: string) => page.getByRole('region', { name: 'Régimen especial · ' + regime })
const kpi = (page: Page, regime: string, label: string) =>
  specialRegion(page, regime).locator('.verdict-kpi').filter({ has: page.getByText(label, { exact: true }) }).locator('dd')

/** Carga el caso: datos, régimen (con `fillRegime`), servicios por CSV y el promedio. */
async function loadCase(page: Page, input: SpecialExample, fillRegime: () => Promise<void>, fillServices?: () => Promise<void>) {
  await page.goto('/caso')
  await page.getByLabel(/^Período de alta/).fill(input.periodo_alta)
  await page.getByLabel(/^Fecha de cese/).fill(input.fecha_cese)
  await page.getByLabel(/^Sexo a efectos/).selectOption(input.afiliado.sexo)
  await page.getByLabel(/^Fecha de nacimiento/).fill(input.afiliado.fecha_nacimiento)
  // v5.2: el régimen va plegado con su valor; sus datos, en el paso «Régimen».
  await page.getByText('Régimen de jubilación').click()
  await page.getByRole('combobox', { name: 'Régimen', exact: true }).selectOption(input.regimen)
  await page.getByRole('button', { name: 'Continuar' }).click()
  await expect(page.getByRole('heading', { name: 'Régimen', exact: true })).toBeVisible()
  const special = input.regimen_especial
  await page.getByLabel(/^Años de servicios en el régimen/).fill(String(special.anios_servicios_regimen))
  if (special.anios_frente_a_alumnos !== undefined) await page.getByLabel(/^Años frente a alumnos/).fill(String(special.anios_frente_a_alumnos))
  if (special.anios_continuos_regimen !== undefined) await page.getByLabel(/^Años continuos en el régimen/).fill(String(special.anios_continuos_regimen))
  await fillRegime()
  await page.getByRole('button', { name: 'Continuar' }).click()

  await (await archivoDePlanilla(page, 'servicios')).setInputFiles({
    name: 'servicios.csv', mimeType: 'text/csv',
    buffer: Buffer.from(['desde;hasta;tipo;con_aportes;regimen_diferencial', ...input.servicios.map(({ desde, hasta, tipo, con_aportes, regimen_diferencial }) =>
      [desde, hasta, tipo, con_aportes ? 'sí' : 'no', regimen_diferencial ?? ''].join(';'))].join('\n')),
  })
  if (input.servicios.length <= 2) await expect(page.getByRole('group', { name: `Servicio ${input.servicios.length}`, exact: true })).toBeVisible()
  await fillServices?.()
  await page.getByRole('button', { name: 'Continuar' }).click()
  await page.getByLabel('Simular con promedio ya actualizado').check()
  await page.getByLabel(/^Promedio actualizado/).fill(money(input.promedio_actualizado))
  await page.getByRole('button', { name: 'Revisar solicitud' }).click()
  await expect(page.getByRole('heading', { name: 'Datos del régimen especial' })).toBeVisible()
}

async function calculate(page: Page, input: SpecialExample) {
  const waiting = page.waitForResponse((response) => response.url().endsWith('/v1/haber-inicial') && response.request().method() === 'POST')
  await page.getByRole('button', { name: 'Calcular haber inicial' }).click()
  const response = await waiting
  expect(response.request().postDataJSON()).toEqual(input)
  await expect(page.getByRole('region', { name: 'Haber inicial bruto informado' })).toBeVisible()
  return response
}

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

async function fillTitle(page: Page, title: Title) {
  await page.getByLabel(/título de ejecución/).check()
  await page.getByLabel(/^Tribunal/).fill(title.tribunal)
  await page.getByLabel(/^Autos/).fill(title.autos)
  await page.getByLabel(/^Fecha de la sentencia/).fill(title.fecha_sentencia)
  await page.getByLabel(/^Fecha en que quedó firme/).fill(title.fecha_firmeza)
  await page.getByLabel(/^Alcance de la sentencia/).selectOption(title.alcance.length > 1 ? 'ambos' : title.alcance[0])
  await page.getByLabel(/^Dónde lo dispone la sentencia/).fill(title.fuente)
}

/** Docente con dos cargos al cese. Antes, una remuneración en cero se marca sin llamar a la API. */
export async function calculateDeduction(page: Page) {
  const input = specialExamples.deduction
  await loadCase(page, input, async () => {
    await fillCargos(page, input.regimen_especial.cargos!.map((cargo, index) => index === 1 ? { ...cargo, remuneracion: '0' } : cargo))
    await page.getByRole('button', { name: 'Continuar' }).click()
    const second = page.getByRole('group', { name: 'Cargo 2', exact: true }).getByLabel(/^Remuneración al valor del cese/)
    await expect(second).toHaveAttribute('aria-invalid', 'true')
    await expect(page.getByText('Ingresá un importe mayor que cero.')).toBeVisible()
    await second.fill(money(input.regimen_especial.cargos![1].remuneracion))
  })
  await expect(page.getByRole('list', { name: 'Cargos del régimen' }).getByRole('listitem')).toHaveCount(2)
  return calculate(page, input)
}

export async function calculateTitle(page: Page) {
  const input = specialExamples.title
  await loadCase(page, input, async () => {
    await fillCargos(page, input.regimen_especial.cargos!)
    await fillTitle(page, input.regimen_especial.titulo_ejecucion!)
  })
  await expect(page.getByText('Alcance de la sentencia', { exact: true })).toBeVisible()
  return calculate(page, input)
}

export async function calculateMagistrate(page: Page, input = specialExamples.magistrate) {
  await loadCase(page, input, async () => {
    await expect(page.getByLabel(/^Años frente a alumnos/)).toHaveCount(0)
    await fillCargos(page, input.regimen_especial.cargos!)
    await page.getByLabel(/^¿El último cese fue en un cargo del Anexo I/).selectOption('si')
  })
  return calculate(page, input)
}

export async function calculateSimultaneity(page: Page) {
  const input = specialExamples.simultaneity
  const { mejor_cargo: best, horas_semanales: hours, periodos: periods } = input.regimen_especial.simultaneidad!
  await loadCase(page, input, async () => {
    await page.getByLabel(/^Base del haber del régimen/).selectOption('simultaneidad')
    await expect(page.getByLabel(/^¿El último cese fue en la universidad/)).toHaveCount(0)
    await page.getByLabel(/^Mejor cargo(?! desde| hasta)/).fill(best.cargo)
    await page.getByLabel(/^Remuneración actual del mejor cargo/).fill(money(best.remuneracion))
    await page.getByLabel(/^Mejor cargo desde/).fill(best.desde)
    await page.getByLabel(/^Mejor cargo hasta/).fill(best.hasta)
    await page.getByLabel(/^Horas semanales del cargo simultáneo/).fill(String(hours))
    const period = page.getByRole('group', { name: 'Período simultáneo 1', exact: true })
    await period.getByLabel(/^Período simultáneo desde/).fill(periods[0].desde)
    await period.getByLabel(/^Período simultáneo hasta/).fill(periods[0].hasta)
  })
  return calculate(page, input)
}

/** 15 años docentes y 14 en un comercio: se carga como siempre, con todos los servicios. */
export async function calculateProration(page: Page) {
  const input = specialExamples.proration
  await loadCase(page, input, async () => {
    await page.getByLabel(/^Remuneración del cargo al cese/).fill(money(input.regimen_especial.remuneracion_cargo!))
  })
  return calculate(page, input)
}

/** Sin otros servicios: la edad compensa el año docente que falta (T-184). */
export async function calculateCompensation(page: Page) {
  const input = specialExamples.compensation
  await loadCase(page, input, () => fillCargos(page, input.regimen_especial.cargos!))
  return calculate(page, input)
}

export async function expectCompensation(page: Page) {
  await expect(page.getByRole('region', { name: 'Haber inicial bruto informado' })).toContainText('$ 1.558.000,00')
  const requirements = page.getByRole('region', { name: 'Requisitos', exact: true })
  await expect(requirements).toContainText('24 años, 20 frente a alumnos, más 1 por exceso de edad')
  await expect(requirements).not.toContainText('No cumple')
  await expect(page.getByText(/Vicedirector \(8 meses\)/)).toHaveCount(1)
}

/** 36 años en total y solo 5 docentes: no cumple el régimen docente y sí el general (T-163). */
export async function calculateGeneral(page: Page) {
  const input = specialExamples.general
  await loadCase(page, input, async () => {
    await page.getByLabel(/^Remuneración del cargo al cese/).fill(money(input.regimen_especial.remuneracion_cargo!))
  })
  return calculate(page, input)
}

/** 12 años docentes, 10 en una mina y 8 en un comercio: cada clase entra con los límites de su régimen (T-166). */
export async function calculateDifferential(page: Page) {
  const input = specialExamples.differential
  await loadCase(page, input, async () => {
    await page.getByLabel(/^Remuneración del cargo al cese/).fill(money(input.regimen_especial.remuneracion_cargo!))
  }, async () => {
    await expect(page.getByText(/se prorratean con ellos, con la edad y los años de su régimen/)).toBeVisible()
    await pickActivity(page, 'socavon', /^Minas subterráneas/)
  })
  return calculate(page, input)
}

/** 23 años docentes, 6 en educación especial. Antes, más años que los del régimen se marcan sin llamar a la API. */
export async function calculateBonus(page: Page) {
  const input = specialExamples.bonus
  await loadCase(page, input, async () => {
    await page.getByLabel(/^Remuneración del cargo al cese/).fill(money(input.regimen_especial.remuneracion_cargo!))
    const hardship = page.getByLabel(/^Años en escuelas muy desfavorables/)
    await hardship.fill('24')
    await page.getByRole('button', { name: 'Continuar' }).click()
    await expect(hardship).toHaveAttribute('aria-invalid', 'true')
    await hardship.fill(String(input.regimen_especial.anios_escuelas_desfavorables))
  })
  return calculate(page, input)
}

export async function expectProration(page: Page) {
  const requirements = page.getByRole('region', { name: 'Requisitos' })
  await expect(requirements).toContainText('14 comunes + 15 docentes × 30 / 25 = 32 años equivalentes; se exigen 30.')
  await expect(requirements).toContainText('se exigen 58 años y 2 meses por el prorrateo')
  await expect(page.getByText(/Cambian los requisitos, no el porcentaje/)).toBeVisible()
  await expect(page.getByRole('region', { name: 'Haber inicial bruto informado' })).toContainText('$ 1.312.000,00')
}

export async function expectDifferential(page: Page) {
  const requirements = page.getByRole('region', { name: 'Requisitos' })
  await expect(requirements).toContainText('8 comunes + 12 docentes × 30 / 25 + 10 diferenciales × 30 / 25 = 34 años y 4 meses equivalentes; se exigen 30.')
  await expect(requirements).toContainText('se exigen 54 años y 6 meses por el prorrateo')
  await expect(page.getByRole('region', { name: 'Haber inicial bruto informado' })).not.toContainText('No cumple los requisitos')
}

export async function expectGeneral(page: Page) {
  const verdict = page.getByRole('region', { name: 'Haber inicial bruto informado' })
  await expect(verdict).toContainText('No cumple los requisitos')
  await expect(verdict).toContainText('Por el régimen general sí cumple lo evaluado: $ 905.182,22 por mes.')
  // El importe va sobre la tinta: en el tema claro tiene que heredar el blanco del renglón.
  const sameColor = await verdict.getByRole('note').locator('.tabular-amount')
    .evaluate((amount) => getComputedStyle(amount).color === getComputedStyle(amount.parentElement!).color)
  expect(sameColor).toBe(true)
  const via = page.getByRole('article', { name: 'Jubilación ordinaria del régimen general' })
  await expect(via).toContainText('Los servicios del régimen especial cuentan como comunes')
  await expect(via).toContainText('Decreto 473/92 art. 2 inc. 3')
}

export async function expectBonus(page: Page) {
  await expect(page.getByRole('region', { name: 'Requisitos' }))
    .toContainText('más 2 años por 6 años en escuelas muy desfavorables o de educación especial: 25 años')
  await expect(page.getByRole('list', { name: 'Pasos del cálculo' })).toContainText('Años docentes con la bonificación de 4 por 3')
}

export async function expectDeduction(page: Page) {
  await expect(kpi(page, 'Docente', 'Deducción del art. 9 ap. 2 (Ley 24.463)')).toHaveText('$ 43.685,13')
  await expect(kpi(page, 'Docente', 'Escala de la deducción')).toHaveText('Res. SSS 6/2009 (altas desde marzo 2009)')
  await expect(page.getByRole('region', { name: 'Haber inicial bruto informado' })).toContainText('$ 3.236.314,87')
}

export async function expectTitle(page: Page) {
  await expect(specialRegion(page, 'Docente')).toContainText('Título de ejecución: sin la deducción del art. 9 ap. 2 de la Ley 24.463.')
  await expect(kpi(page, 'Docente', 'Deducción del art. 9 ap. 2 (Ley 24.463)')).toHaveText('$ 0,00')
  await expect(page.getByRole('region', { name: 'Haber inicial bruto informado' })).toContainText('$ 3.280.000,00')
}

export async function expectMagistrate(page: Page) {
  const regime = 'Magistratura y Ministerio Público'
  await expect(kpi(page, regime, 'Límite del cargo (remuneración al cese menos el 18 % de aporte)')).toHaveText('$ 9.020.000,00')
  await expect(kpi(page, regime, 'Haber del régimen especial')).toHaveText('$ 8.364.000,00')
  await expect(specialRegion(page, regime).getByText(/^Deducción/)).toHaveCount(0)
}

/** La prorrata tempore del juez con 6 de 36 años en cargos del régimen (Ley 24.018 art. 10 bis). */
export async function expectTempus(page: Page) {
  const regime = 'Magistratura y Ministerio Público'
  await expect(kpi(page, regime, 'Parte del tiempo en cargos del régimen')).toHaveText('16,67 %')
  await expect(kpi(page, regime, 'Suplemento sin la prorrata')).toHaveText('$ 7.196.817,78')
  await expect(kpi(page, regime, 'Suplemento a prorrata tempore (Ley 24.018 art. 10 bis)')).toHaveText('$ 1.199.469,63')
  await expect(page.getByRole('region', { name: 'Haber inicial bruto informado' })).toContainText('$ 3.022.651,85')
  await expect(page.getByRole('region', { name: 'Requisitos', exact: true })).toContainText('Prorrata tempore')
}

export async function expectSimultaneity(page: Page) {
  const regime = 'Docente universitario'
  await expect(kpi(page, regime, 'Años de servicios simultáneos')).toHaveText('27')
  await expect(kpi(page, regime, 'Porcentaje del adicional')).toHaveText('60,515262 %')
  await expect(kpi(page, regime, 'Adicional por simultaneidad')).toHaveText('$ 423.606,83')
  await expect(page.getByRole('region', { name: 'Haber inicial bruto informado' })).toContainText('$ 1.436.789,05')
}
