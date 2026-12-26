import { expect, test } from './fixtures'
import { actualizarConSalarios } from './indiceDeSalarios'

// T-245 contra FastAPI. Datos ficticios.

test('el índice de salarios da el ejemplo, avisa las reservas y no cruza de una serie a la otra', async ({ page }) => {
  await actualizarConSalarios(page)
  await expect(page.getByText(/El INDEC pide tomar con reservas/)).toHaveCount(0)

  const calcular = page.getByRole('button', { name: 'Actualizar importes', exact: true }).last()
  await page.getByRole('button', { name: 'Cambiar datos' }).click()
  await page.getByLabel(/^Período de destino/).fill('2010-06')
  await calcular.click()
  await expect(page.getByText(/La cuenta usa índices de salarios de 2007 a 2015\. El INDEC pide tomar con reservas/)).toBeVisible()

  await page.getByRole('button', { name: 'Cambiar datos' }).click()
  await page.getByLabel(/^Período de destino/).fill('2020-06')
  await calcular.click()
  await expect(page.getByText(/Desde 2016-10 está la serie actual, y el INDEC no publicó un empalme entre las dos/)).toBeVisible()
  // La última cuenta que sí dio queda atenuada y sin poder usarse, y el pie dice por qué.
  await expect(page.locator('.mesa-resultado')).toHaveAttribute('inert', '')
  await expect(page.locator('.mesa-lectura')).toContainText('Hay un dato para corregir')
})

test('el índice de remuneraciones también se ofrece en la calculadora', async ({ page }) => {
  await page.goto('/calculadoras')
  await page.getByRole('button', { name: 'Actualizar importes', pressed: false }).click()
  await page.getByLabel(/^Serie/).selectOption('remuneraciones')
  await page.getByLabel(/^Período de destino/).fill('2026-12')
  const fila = page.getByRole('group', { name: 'Fila 1' })
  await fila.getByLabel(/^Período/).fill('2016-12')
  await fila.getByLabel(/^Importe/).fill('25000')
  await page.getByRole('button', { name: 'Actualizar importes', exact: true }).last().click()

  await expect(page.getByRole('table', { name: 'Cada importe actualizado' }).getByRole('row').nth(1)).toContainText(/\$\s2\.757\.351,38/)
  await expect(page.getByText(/da el coeficiente del haber inicial si el período de destino es/)).toBeVisible()
})

test('Índices muestra las dos series de salarios enteras, con su nota', async ({ page }) => {
  await page.goto('/indices')
  await page.getByRole('button', { name: 'Salarios', exact: true }).click()
  await expect(page.getByText(/Hasta octubre de 2015 está la serie anterior/)).toBeVisible()
  await expect(page.getByText(/^10\/2016 a /)).toBeVisible()

  await page.getByRole('button', { name: 'Salarios 2001-2015', exact: true }).click()
  await expect(page.getByText('10/2001 a 10/2015')).toBeVisible()
  await expect(page.getByText(/pide tomar con reservas/)).toBeVisible()
  await page.getByRole('combobox', { name: 'Período' }).selectOption({ label: 'Toda la serie' })
  await page.getByRole('button', { name: 'Ver los 169 meses' }).click()
  await expect(page.getByRole('table', { name: 'Mes por mes' }).getByRole('row').last()).toContainText('100,11')
})
