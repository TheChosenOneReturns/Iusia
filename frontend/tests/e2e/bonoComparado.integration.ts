import { compararConBono, revisarElBono } from './bonoComparado'
import { expect, test } from './fixtures'

// T-223 contra FastAPI: los mismos importes que el ejemplo del contrato, y los haberes altos no muestran una tabla de ceros.
test('el bono de cada parte sale del backend real', async ({ page }) => {
  await compararConBono(page)
  await revisarElBono(page)
})

test('lo que cobra por mes queda igual también en la hoja del cliente', async ({ page }) => {
  await compararConBono(page)
  await page.getByRole('main').getByRole('button', { name: 'Entregar' }).click()
  await page.getByRole('button', { name: 'Entregar el expediente' }).click()
  const panel = page.getByRole('dialog', { name: 'Entregar' })
  await panel.getByRole('radio', { name: 'Resumen para el cliente' }).check()
  await panel.getByRole('button', { name: 'Ver el resumen para imprimir' }).click()
  await expect(page.locator('.hoja-resumen')).toContainText('el haber sube $ 27.953,52 por mes, pero baja lo que se suma aparte, como el bono')
  await expect(page.locator('.hoja-resumen')).toContainText('lo que cobra por mes queda igual')
})
