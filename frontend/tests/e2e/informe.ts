import { expect, type Page } from './fixtures'

/** Las hojas de un PDF, contadas en el archivo: la vista de impresión no dice dónde se corta. */
export async function hojasDelPdf(page: Page) {
  const pdf = await page.pdf({ preferCSSPageSize: true })
  return pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)!.length
}

/** Del menú «Entregar» del comparativo a la hoja del cliente. El navegador ya tiene el haber y los escenarios. */
export async function abrirElResumen(page: Page) {
  await page.getByRole('main').getByRole('button', { name: 'Entregar' }).click()
  await page.getByRole('button', { name: 'Entregar el expediente' }).click()
  const panel = page.getByRole('dialog', { name: 'Entregar' })
  await panel.getByRole('radio', { name: 'Resumen para el cliente' }).check()
  await panel.getByRole('button', { name: 'Ver el resumen para imprimir' }).click()
  await page.waitForURL('**/entrega?documento=resumen')
  await page.locator('html:not([data-nav-direction])').waitFor()
}

/** La hoja del cliente y el expediente técnico, con los importes del ejemplo del contrato T-195. */
export async function revisarLosDos(page: Page) {
  const hoja = page.locator('.hoja-resumen')
  await expect(hoja).toContainText('estimado con «Cálculo legal»')
  await expect(hoja.getByRole('row', { name: /Sin tope del haber máximo \(mayor importe\)/ })).toContainText('$ 7.176.187,66')
  await page.getByLabel('Recomendación del estudio (opcional)').fill('Reclamar la inconstitucionalidad del tope. '.repeat(14).slice(0, 600))
  await expect(hoja.getByRole('region', { name: 'Recomendación del estudio' })).toContainText('Reclamar la inconstitucionalidad')
  const version = (await hoja.textContent())!.match(/versión ([0-9A-Z]{4}-[0-9A-Z]{4})/)![1]
  expect(await hojasDelPdf(page)).toBe(1)

  await page.getByRole('button', { name: 'Expediente técnico' }).click()
  await expect(hoja).toBeHidden()
  await expect(page.getByText(`versión del cálculo ${version}`)).toBeVisible()
  const comparados = page.getByRole('region', { name: '2. Escenarios comparados' })
  await expect(comparados.getByRole('table', { name: 'Topes y quitas' })).toContainText('06/2024, $ 199.966,43')
  await expect(comparados.getByRole('region', { name: 'Parámetros del cálculo' })).toContainText('Reclamo administrativo')
  await expect(comparados.getByRole('link', { name: /Liquidar/ })).toHaveCount(0)
  return version
}

