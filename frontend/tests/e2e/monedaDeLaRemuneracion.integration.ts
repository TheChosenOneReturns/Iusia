import { expect, test } from './fixtures'
import { cargarLosSueldosDeSuEpoca, sinAguinaldo } from './monedaDeLaRemuneracion'

const backend = 'http://localhost:8000'

test('calcula con cada sueldo en la moneda de su época', async ({ page, request }) => {
  await cargarLosSueldosDeSuEpoca(page)
  await page.getByRole('button', { name: 'Revisar solicitud' }).click()
  await page.getByText('Revisar 8 remuneraciones').click()
  await expect(page.getByText('06/1984 · Relación de dependencia · $a 27.000,00')).toBeVisible()
  await expect(page.getByText('05/1988 · Relación de dependencia · A 1.800,00')).toBeVisible()

  const esperando = page.waitForResponse((r) => r.url() === `${backend}/v1/haber-inicial` && r.request().method() === 'POST')
  await page.getByRole('button', { name: 'Calcular haber inicial' }).click()
  const respuesta = await esperando
  expect(respuesta.request().postDataJSON().remuneraciones).toEqual(sinAguinaldo.remuneraciones)
  const resultado = await respuesta.json() as { haber_inicial: string; detalle_promedio: { meses: { periodo: string; tomada_exacta?: string }[] } }
  expect(resultado).toEqual(await (await request.post(`${backend}/v1/haber-inicial`, { data: sinAguinaldo })).json())
  expect(resultado.detalle_promedio.meses.find(({ periodo }) => periodo === '1984-06')?.tomada_exacta).toBe('0.0027')

  await expect(page).toHaveURL('/haber-inicial')
  await expect(page.locator('#haber-moneda')).toHaveCount(0)
  // El expediente muestra lo que se cargó y lo que se toma en pesos, sin redondear.
  await page.getByRole('button', { name: 'Entregar', exact: true }).click()
  await page.getByRole('button', { name: 'Entregar el expediente' }).click()
  const panel = page.getByRole('dialog', { name: 'Entregar' })
  await panel.getByRole('radio', { name: 'Expediente técnico' }).check()
  await panel.getByRole('button', { name: 'Ver el expediente para imprimir' }).click()
  const fila = page.getByRole('table', { name: /^Remuneraciones del promedio/ }).getByRole('row', { name: /^06\/1984/ })
  await expect(fila).toContainText('$a 27.000,00')
  await expect(fila).toContainText('$ 0,0027')
})

test('del aviso del resultado a la fila que falta corregir', async ({ page }) => {
  await cargarLosSueldosDeSuEpoca(page)
  // Alguien dice que A 8.070.000 ya son pesos.
  await page.getByLabel('Moneda de la remuneración 7', { exact: true }).selectOption('pesos')
  await page.getByRole('button', { name: 'Revisar solicitud' }).click()
  await page.getByRole('button', { name: 'Calcular haber inicial' }).click()

  await expect(page.locator('#haber-moneda')).toContainText('Una remuneración anterior a 1992 parece estar en la moneda de su época: $ 8.070.000,00 en 12/1991')
  await page.locator('#haber-moneda').getByRole('link', { name: 'Elegir la moneda en la carga' }).click()
  const moneda = page.getByLabel('Moneda de la remuneración 7', { exact: true })
  await expect(moneda).toBeFocused()
  await moneda.selectOption('australes')
  await page.getByRole('button', { name: 'Revisar solicitud' }).click()
  await page.getByRole('button', { name: 'Calcular haber inicial' }).click()
  await expect(page).toHaveURL('/haber-inicial')
  await expect(page.locator('#haber-moneda')).toHaveCount(0)
})
