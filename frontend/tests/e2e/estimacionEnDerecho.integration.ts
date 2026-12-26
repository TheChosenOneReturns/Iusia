import { expect, test, type Page } from './fixtures'
import { archivoDePlanilla } from './planilla'

// T-216 contra FastAPI: el haber que estima la consulta de derecho es, al centavo, el que da el paso siguiente.
interface Caso {
  titulo: string
  fecha: string
  sexo: 'mujer' | 'varon'
  nacimiento: string
  servicio: [string, string]
  via: string
  /** El alta que tiene que quedar en el caso. */
  alta: string
  promedio?: string
}
const CASOS: Caso[] = [
  { titulo: 'ordinaria, con las remuneraciones del caso', fecha: '2026-10-31', sexo: 'varon', nacimiento: '1961-05-20', servicio: ['1990-03-01', '2026-10-31'], via: 'Jubilación ordinaria', alta: '2026-11' },
  { titulo: 'ordinaria, con un promedio escrito en la consulta', fecha: '2026-10-15', sexo: 'mujer', nacimiento: '1966-02-10', servicio: ['1992-01-01', '2026-10-15'], via: 'Jubilación ordinaria', alta: '2026-10', promedio: '1850000,50' },
  { titulo: 'edad avanzada, como alternativa', fecha: '2026-11-30', sexo: 'varon', nacimiento: '1955-04-02', servicio: ['2010-01-01', '2026-11-30'], via: 'Prestación por edad avanzada', alta: '2026-12', promedio: '900000' },
]
const formatear = (periodo: string) => periodo.split('-').reverse().join('/')
const importe = (page: Page) => page.getByRole('region', { name: 'Haber estimado' }).locator('.derecho-estimacion-importe')
const subir = async (page: Page, que: 'servicios' | 'remuneraciones', filas: string[]) => (await archivoDePlanilla(page, que))
  .setInputFiles({ name: `${que}.csv`, mimeType: 'text/csv', buffer: Buffer.from(`${filas.join('\n')}\n`) })

for (const caso of CASOS) {
  test(`${caso.titulo}: el importe es el mismo del cálculo`, async ({ page }) => {
    await page.goto('/derecho')
    await page.locator('#derecho-fecha').fill(caso.fecha)
    await page.locator('#derecho-sexo').selectOption(caso.sexo)
    await page.locator('#derecho-nacimiento').fill(caso.nacimiento)
    await page.getByRole('button', { name: 'Continuar', exact: true }).click()
    await subir(page, 'servicios', ['desde;hasta;tipo;con_aportes', `${caso.servicio.join(';')};dependencia;si`])
    if (!caso.promedio) {
      // Los sueldos van por la carga, que comparte el caso con la consulta.
      const ir = (nombre: string) => page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: nombre }).click()
      await ir('Carga del caso')
      await page.getByLabel(/^Período de alta/).fill(caso.alta)
      await page.getByLabel(/^Fecha de cese/).fill(caso.fecha)
      for (let paso = 0; paso < 2; paso++) await page.getByRole('main').getByRole('button', { name: 'Continuar' }).click()
      const meses = Array.from({ length: 120 }, (_, i) => `${2016 + Math.floor((i + 10) / 12)}-${String((i + 10) % 12 + 1).padStart(2, '0')};${1000 + i * 12_500}`)
      await subir(page, 'remuneraciones', ['periodo;monto', ...meses])
      await ir('Derecho a jubilarse')
    }
    await page.getByRole('button', { name: 'Evaluar derecho', exact: true }).click()
    const cuadro = page.getByRole('region', { name: 'Haber estimado' })
    await expect(cuadro).toContainText(caso.via)
    if (caso.promedio) {
      await cuadro.getByLabel('Promedio actualizado').fill(caso.promedio)
      await cuadro.getByRole('button', { name: 'Estimar el haber' }).click()
    }
    await expect(importe(page)).toHaveText(/^\$ [\d.]+,\d{2}$/)
    const estimado = await importe(page).textContent()

    // Se sigue al cálculo: ningún dato se vuelve a escribir y el veredicto es el mismo importe.
    await page.getByRole('button', { name: /^(Calcular primer haber|Simular)/ }).click()
    await page.waitForURL('**/caso')
    await page.getByRole('main').getByRole('button', { name: /^(Continuar|Revisar)/ }).click()
    await expect(page.getByRole('main').getByText(formatear(caso.alta)).first()).toBeVisible()
    await page.getByRole('main').getByRole('button', { name: 'Calcular haber inicial' }).click()
    await expect(page.locator('.result-primary .result-total')).toHaveText(estimado!)

    // La consulta quedó como una etapa del caso, y vuelve como estaba (T-217).
    const hilo = page.getByRole('navigation', { name: 'Etapas del caso' })
    await hilo.getByRole('button', { name: 'Etapa Haber inicial' }).click()
    await expect(hilo.getByText('Desactualizado')).toHaveCount(0)
    await hilo.getByRole('link', { name: /^Derecho \(hecha el/ }).click()
    await page.waitForURL('**/derecho')
    await expect(page.locator('#derecho-veredicto-titulo')).toBeVisible()
    await expect(page.getByText(/La evaluación anterior no corresponde/)).toHaveCount(0)
    // Con un servicio menos, lo evaluado ya no vale y la barra lo dice.
    await page.getByRole('button', { name: 'Cambiar datos' }).click()
    await page.getByRole('button', { name: 'Quitar servicio 1' }).click()
    await hilo.getByRole('button', { name: 'Etapa Derecho' }).click()
    await expect(hilo.getByRole('listitem').filter({ hasText: /^Derecho/ })).toContainText('Desactualizado')
  })
}

test('en papel salen el importe y todo lo que hay que tener en cuenta, sin el campo', async ({ page }) => {
  await page.goto('/derecho')
  await page.locator('#derecho-fecha').fill('2026-10-31')
  await page.locator('#derecho-sexo').selectOption('varon')
  await page.locator('#derecho-nacimiento').fill('1961-05-20')
  await page.getByRole('button', { name: 'Continuar', exact: true }).click()
  await subir(page, 'servicios', ['desde;hasta;tipo;con_aportes', '1990-03-01;2026-10-31;dependencia;si'])
  await page.getByRole('button', { name: 'Evaluar derecho', exact: true }).click()
  const cuadro = page.getByRole('region', { name: 'Haber estimado' })
  await cuadro.getByLabel('Promedio actualizado').fill('2000000')
  await cuadro.getByRole('button', { name: 'Estimar el haber' }).click()
  await expect(importe(page)).toBeVisible()
  // El aviso va plegado en la pantalla; el papel no se puede tocar.
  const aviso = cuadro.getByText(/Modo simulación: el promedio/)
  await expect(aviso).toBeHidden()
  await page.emulateMedia({ media: 'print' })
  await expect(importe(page)).toBeVisible()
  await expect(aviso).toBeVisible()
  await expect(cuadro.getByLabel('Probar con otro promedio')).toBeHidden()
})

test('una fecha sin montos oficiales no deja un importe', async ({ page }) => {
  await page.goto('/derecho')
  await page.locator('#derecho-fecha').fill('2031-05-10')
  await page.locator('#derecho-sexo').selectOption('varon')
  await page.locator('#derecho-nacimiento').fill('1960-01-15')
  await page.getByRole('button', { name: 'Continuar', exact: true }).click()
  await subir(page, 'servicios', ['desde;hasta;tipo;con_aportes', '1990-01-01;2026-10-31;dependencia;si'])
  await page.getByRole('button', { name: 'Evaluar derecho', exact: true }).click()
  const cuadro = page.getByRole('region', { name: 'Haber estimado' })
  await cuadro.getByLabel('Promedio actualizado').fill('1000000')
  await cuadro.getByRole('button', { name: 'Estimar el haber' }).click()
  await expect(cuadro.getByRole('alert')).toContainText('No se puede estimar con estos datos.')
  await expect(importe(page)).toHaveCount(0)
})
