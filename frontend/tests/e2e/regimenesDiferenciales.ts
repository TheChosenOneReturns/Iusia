import { expect, type Page } from './fixtures'
import flightRequest from '../../../contracts/ejemplos/haber-inicial-aeronavegante.solicitud.json' with { type: 'json' }
import antarcticRequest from '../../../contracts/ejemplos/haber-inicial-antartida.solicitud.json' with { type: 'json' }
import twoActivitiesRequest from '../../../contracts/ejemplos/haber-inicial-dos-diferenciales.solicitud.json' with { type: 'json' }
import constructionRequest from '../../../contracts/ejemplos/haber-inicial-construccion.solicitud.json' with { type: 'json' }
import hazardousRequest from '../../../contracts/ejemplos/haber-inicial-tareas-penosas.solicitud.json' with { type: 'json' }
import equivalenceRequest from '../../../contracts/ejemplos/haber-inicial-equivalencia-diferencial.solicitud.json' with { type: 'json' }
import insalubrityRequest from '../../../contracts/ejemplos/haber-inicial-insalubre.solicitud.json' with { type: 'json' }
import oilRequest from '../../../contracts/ejemplos/haber-inicial-petrolero.solicitud.json' with { type: 'json' }
import truckerRequest from '../../../contracts/ejemplos/haber-inicial-camionero-autonomo.solicitud.json' with { type: 'json' }
import { archivoDePlanilla } from './planilla'

/**
 * Recorridos de T-55 (#175), T-123 (#346) y T-141 (#393) con las solicitudes de los ejemplos de T-48, T-121 y T-139. Los usan
 * `regimenesDiferenciales.spec.ts` (Prism) y `regimenesDiferenciales.integration.ts` (FastAPI): cada uno carga el caso, calcula y devuelve la respuesta.
 */
type Service = {
  desde: string
  hasta: string
  tipo: string
  con_aportes: boolean
  regimen_diferencial?: string
  declaracion_insalubridad?: { fecha: string; norma: string }
  actividad_diferencial?: string
  horas_vuelo?: { categoria: string; horas: number }[]
}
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
  oil: oilRequest.value as DifferentialExample,
  trucker: truckerRequest.value as DifferentialExample,
  insalubrity: insalubrityRequest.value as DifferentialExample,
  equivalence: equivalenceRequest.value as DifferentialExample,
  flight: flightRequest.value as DifferentialExample,
  antarctic: antarcticRequest.value as DifferentialExample,
  twoActivities: twoActivitiesRequest.value as DifferentialExample,
  /** Las mismas minas subterráneas, como una actividad que no está en el catálogo: 50 años y 25 de servicios. */
  manual: {
    ...Object.fromEntries(Object.entries(hazardousRequest.value).filter(([key]) => key !== 'actividad_diferencial')),
    requisitos_diferenciales: { edad: 50, anios_servicios: 25 },
  } as DifferentialExample,
}

const activitySelect = (page: Page) => page.getByLabel(/^Actividad del régimen/)
const option = (page: Page, name: RegExp) => page.getByRole('listbox', { name: 'Catálogo de actividades' }).getByRole('option', { name })

/** Busca la actividad en el selector de tareas penosas y la elige con el mouse. */
export async function pickActivity(page: Page, search: string, name: RegExp) {
  await activitySelect(page).click()
  await activitySelect(page).fill(search)
  await option(page, name).click()
  await expect(page.getByRole('listbox')).toHaveCount(0)
}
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
  await page.getByLabel(/^Promedio (actualizado|en dependencia)/).fill(input.promedio_actualizado.replace('.00', ''))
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
    await pickActivity(page, 'socavon', /^Minas subterráneas/)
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
    // Una búsqueda sin resultados deja a la vista la salida: cargar los requisitos de la norma.
    await activitySelect(page).click()
    await activitySelect(page).fill('buzo')
    await expect(page.getByText('Ninguna actividad del catálogo coincide con «buzo».')).toBeVisible()
    await option(page, /^Otra actividad/).click()
    await page.getByLabel(/^Edad exigida por el régimen/).fill(String(input.requisitos_diferenciales!.edad))
    await page.getByLabel(/^Años de servicios exigidos/).fill(String(input.requisitos_diferenciales!.anios_servicios))
  })
  await expect(page.getByText('Requisitos declarados del régimen', { exact: true })).toBeVisible()
  return calculate(page, input)
}

/** Petrolero en boca de pozo (Decreto 2136/74), elegido con el teclado. */
export async function calculateOil(page: Page) {
  const input = differentialExamples.oil
  await loadCase(page, input, async () => {
    await activitySelect(page).focus()
    await page.keyboard.type('petroleo pozo')
    // Hasta que llega el catálogo, la única opción es «Otra actividad».
    await expect(option(page, /^Petrolero/)).toBeVisible()
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Enter')
    await expect(activitySelect(page)).toHaveValue(/Decreto 2136\/74/)
    const rules = page.getByRole('region', { name: /^Reglas de la actividad: Petrolero/ })
    await expect(rules.getByRole('list', { name: 'Cómo se prueba' })).toBeVisible()
    await expect(rules).toContainText('Contribución adicional')
  })
  return calculate(page, input)
}

/** Camionero como autónomo (Ley 20.740): la única actividad de tareas penosas que no es en relación de dependencia. */
export async function calculateTrucker(page: Page) {
  const input = differentialExamples.trucker
  await loadCase(page, input, async () => {
    await pickActivity(page, 'camion autonomo', /como autónomo/)
    await expect(page.getByRole('region', { name: /^Reglas de la actividad: Conductor de camiones/ })).toContainText('Aporte adicional')
  })
  return calculate(page, input)
}

/** Un lugar declarado insalubre después de empezar el servicio: la fecha y el acto van en el servicio. */
export async function calculateInsalubrity(page: Page) {
  const input = differentialExamples.insalubrity
  const { fecha, norma } = input.servicios[1].declaracion_insalubridad!
  await loadCase(page, input, async () => {
    await pickActivity(page, 'declarados insalubres', /^Lugares o ambientes/)
    const declaration = page.getByRole('group', { name: /^Declaración del servicio 2/ })
    await declaration.getByLabel('Fecha de la declaración').fill(fecha)
    await declaration.getByLabel('Acto que la declaró').fill(norma)
  })
  await expect(page.getByText(`01/03/2010 · ${norma}`)).toBeVisible()
  return calculate(page, input)
}

/** Petrolero con 30 años en boca de pozo: los 5 que pasan de 25 separan las dos lecturas de los años equivalentes (T-127). */
export async function calculateEquivalence(page: Page) {
  const input = differentialExamples.equivalence
  await loadCase(page, input, () => pickActivity(page, 'petroleo pozo', /Decreto 2136\/74/))
  return calculate(page, input)
}

/** Aeronavegante (Decreto 4257/68 art. 3): las horas de vuelo se cargan por función, con el punto de los miles. */
export async function calculateFlight(page: Page) {
  const input = differentialExamples.flight
  await loadCase(page, input, async () => {
    await pickActivity(page, 'azafata', /^Aeronavegante/)
    const hours = page.getByRole('group', { name: /^Horas del servicio 1/ })
    await expect(hours.getByRole('textbox')).toHaveCount(5)
    await expect(hours).toContainText('Un año cada 775 horas · Decreto 4257/68 art. 3 inc. d)')
    await hours.getByLabel(/^Pilotos que se alternan/).fill('7.750')
  })
  await expect(page.getByText('7.750 · Pilotos que se alternan')).toBeVisible()
  return calculate(page, input)
}

/** Antártida (Decreto 4257/68 art. 4): el tiempo doble sale de la actividad, sin otro dato. */
export async function calculateAntarctic(page: Page) {
  const input = differentialExamples.antarctic
  await loadCase(page, input, async () => {
    await pickActivity(page, 'antartida', /^Personal que se desempeña/)
    await expect(page.getByRole('region', { name: /^Reglas de la actividad: Personal/ })).toContainText('se computa como doble')
  })
  return calculate(page, input)
}

/** Camionero y después minero: cada servicio lleva su actividad. */
export async function calculateTwoActivities(page: Page) {
  const input = differentialExamples.twoActivities
  await loadCase(page, input, async () => {
    await page.getByLabel('Los servicios son de actividades distintas').check()
    for (const [service, search, name] of [[2, 'camion dependencia', /en relación de dependencia/], [3, 'socavon', /^Minas subterráneas/]] as const) {
      const field = page.getByLabel(new RegExp(`^Actividad del servicio ${service}`))
      await field.click()
      await field.fill(search)
      await option(page, name).click()
    }
    await expect(page.getByText(/la edad y los servicios se prorratean entre todas/)).toBeVisible()
  })
  await expect(page.getByText('Actividades de los servicios', { exact: true })).toBeVisible()
  return calculate(page, input)
}

const activityRow = (page: Page, regime: string, name: RegExp) =>
  differentialRegion(page, regime).getByRole('table', { name: 'Tiempo computado en cada actividad' }).getByRole('row', { name })

/** 22 años trabajados más 10 por las horas de vuelo: 32 para los requisitos y 22 para el haber. */
export async function expectFlight(page: Page) {
  const regime = 'Tareas penosas o insalubres'
  await expect(kpi(page, regime, 'Edad exigida (años)')).toHaveText('50,00')
  await expect(activityRow(page, regime, /^Aeronavegantes/).getByRole('cell')).toHaveText(['50 años de edad y 30 de servicios', '264', '120', '384', '32,00'])
  await expect(page.getByRole('region', { name: 'Haber inicial bruto informado' })).toContainText('$ 698.182,22')
}

export async function expectAntarctic(page: Page) {
  const regime = 'Tareas penosas o insalubres'
  await expect(kpi(page, regime, 'Edad exigida (años)')).toHaveText('61,00')
  await expect(activityRow(page, regime, /^Antártida/).getByRole('cell')).toHaveText(['55 años de edad y 30 de servicios', '72', '72', '144', '12,00'])
  await expect(page.getByRole('region', { name: 'Haber inicial bruto informado' })).toContainText('$ 743.182,22')
}

/** Sin un régimen único, el detalle va por actividad; el reclamo por los años equivalentes también alcanza a la mezcla. */
export async function expectTwoActivities(page: Page) {
  const regime = '2 actividades'
  await expect(kpi(page, regime, 'Edad exigida (años)')).toHaveText('55,00')
  await expect(kpi(page, regime, 'Edad propia del régimen diferencial (años)')).toHaveCount(0)
  await expect(activityRow(page, regime, /^Conducción de camiones/).getByRole('cell')).toHaveText(['55 años de edad y 25 de servicios', '120', '120', '12,00'])
  await expect(activityRow(page, regime, /^Minas subterráneas/).getByRole('cell')).toHaveText(['50 años de edad y 25 de servicios', '120', '120', '12,00'])
  await expect(page.getByRole('region', { name: 'Haber inicial bruto informado' })).toContainText('$ 788.182,22')
  await expect(page.getByRole('article', { name: 'Todos los años diferenciales' })).toContainText('$ 878.182,22')
}

/** Las dos lecturas, cada una con su respaldo y su cuenta, y el haber que paga ANSES sin tocar. */
export async function expectEquivalence(page: Page) {
  await expect(page.getByRole('region', { name: 'Haber inicial bruto informado' })).toContainText('$ 653.182,22')
  const section = page.getByRole('region', { name: 'Años diferenciales equivalentes en la PC y la PAP' })
  const all = section.getByRole('article', { name: 'Todos los años diferenciales' })
  const excess = section.getByRole('article', { name: 'Solo los años por encima del mínimo' })
  await expect(all).toContainText('$ 743.182,22')
  await expect(all).toContainText('Fallos de cámara')
  await expect(excess).toContainText('$ 668.182,22')
  await expect(excess).toContainText('Voto en disidencia')
  // El módulo de reclamos llega plegado (#411).
  await page.getByRole('button', { name: /^Reclamos posibles/ }).click()
  const steps = all.getByRole('list', { name: 'Pasos del reclamo: Todos los años diferenciales' })
  await steps.getByText('PAP con los años equivalentes').click()
  await expect(steps.getByText('0,015 × 36 años × $ 1.000.000,00')).toBeVisible()
}

/** Los meses anteriores a la declaración se computan, con su paso y su aviso. */
export async function expectInsalubrity(page: Page) {
  const regime = 'Tareas penosas o insalubres'
  await expect(kpi(page, regime, 'Actividad')).toHaveText('Lugares declarados insalubres (Decreto 4257/68 art. 1 inc. f)')
  await expect(page.getByText('Servicios anteriores a la declaración de insalubridad').first()).toBeVisible()
  await expect(page.getByText(/112 meses de servicios del régimen son anteriores a la declaración/).first()).toBeVisible()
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
