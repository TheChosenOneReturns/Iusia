import { expect, test } from './fixtures'
import { abrirElResumen, revisarLosDos } from './informe'
import { abrirElMesDeMayorQuita, compararConTope } from './topesYQuitas'

// E3-07 contra FastAPI: el resumen, el expediente y la planilla salen del mismo cálculo.
test('el resumen y el expediente salen del cálculo real y no cambian de versión al volver', async ({ page }) => {
  await compararConTope(page)
  await abrirElResumen(page)
  const hoja = page.locator('.hoja-resumen')
  await expect(hoja).not.toContainText('Demostración')
  const version = await revisarLosDos(page)

  // Volver no recalcula: misma versión y la misma recomendación.
  await page.goBack()
  await page.getByRole('main').getByRole('button', { name: 'Entregar' }).click()
  await page.getByRole('button', { name: 'Entregar el expediente' }).click()
  const panel = page.getByRole('dialog', { name: 'Entregar' })
  await panel.getByRole('radio', { name: 'Resumen para el cliente' }).check()
  await panel.getByRole('button', { name: 'Ver el resumen para imprimir' }).click()
  await expect(hoja).toContainText(`versión ${version}`)
  await expect(hoja).toContainText('Reclamar la inconstitucionalidad')
})

test('con la liquidación, el importe principal es el retroactivo y la versión es otra', async ({ page }) => {
  await compararConTope(page)
  await abrirElResumen(page)
  const hoja = page.locator('.hoja-resumen')
  const antes = (await hoja.textContent())!.match(/versión ([0-9A-Z-]{9})/)![1]
  await page.goBack()
  await page.getByRole('table', { name: 'Topes y quitas' }).waitFor()
  await abrirElMesDeMayorQuita(page)
  await page.getByRole('button', { name: 'Continuar' }).click()
  await page.getByRole('button', { name: 'Completar los haberes' }).click()
  await expect(page.getByText(/^Se agregaron \d+ haberes/)).toBeVisible()
  await page.getByRole('button', { name: 'Calcular liquidación' }).click()
  await page.getByRole('dialog', { name: '06/2024' }).waitFor()
  await page.keyboard.press('Escape')
  await abrirElResumen(page)
  await expect(hoja).toContainText('Retroactivo con intereses, al 30/11/2026')
  await expect(hoja).toContainText('Con estos datos, el cálculo no da diferencias a favor.')
  await expect(hoja).toContainText('Lo que cobró (estimado)')
  await expect(hoja).not.toContainText(antes)
})
