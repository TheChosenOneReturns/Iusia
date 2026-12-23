import { expect, test } from './fixtures'
import { cargarUnMes, irALosHaberesPercibidos } from './completarHaberes'

test('completa desde un recibo, encuentra un reajuste con otro y liquida', async ({ page }) => {
  await irALosHaberesPercibidos(page, { alta: '2025-08', liquidacion: '2026-10-31' })
  const completar = page.getByRole('button', { name: 'Completar los haberes' })

  // Desde el recibo de agosto 2026, un año para atrás y dos meses para adelante.
  await cargarUnMes(page, '2026-08', '574795.45')
  await completar.click()
  await expect(page.getByText(/^Se agregaron 14 haberes, de 08\/2025 a 10\/2026/)).toBeVisible()
  const serie = page.getByRole('region', { name: 'Estado de la serie de cobros' })
  await expect(serie).toContainText('Estimados · 14')

  // Otro recibo, más bajo de lo que da la movilidad: hubo un aumento en el medio.
  await cargarUnMes(page, '2026-02', '450000')
  await completar.click()
  const aviso = page.getByRole('status').filter({ hasText: 'Hay recibos que no coinciden con la movilidad legal' })
  await expect(aviso).toContainText(/Con la movilidad legal, el haber de febrero 2026 \(\$\s450\.000,00\) llega a \$\s525\.808,98 en agosto 2026\. El recibo dice \$\s574\.795,45: \$\s48\.986,47 más \(9,32 %\)\./)
  await expect(aviso).toContainText('De 03/2026 a 07/2026, entre esos recibos.')
  await expect(page.getByText('03/2026 a 07/2026', { exact: true })).toBeVisible()

  // Con un tercer recibo que sigue al de febrero, el aumento queda en agosto y no falta ningún mes.
  await cargarUnMes(page, '2026-07', '516055.53')
  await completar.click()
  await expect(aviso).toContainText('julio 2026')
  await expect(page.getByText('Períodos sin cargar entre los cobros')).toHaveCount(0)
  await expect(serie).toContainText('Estimados · 12')

  await page.getByRole('button', { name: 'Ajustes opcionales' }).click()
  const respuesta = page.waitForResponse((r) => r.url().endsWith('/v1/liquidacion') && r.request().method() === 'POST')
  await page.getByRole('button', { name: 'Calcular liquidación' }).click()
  const liquidacion = await respuesta
  expect(liquidacion.status()).toBe(200)
  const { cobrado } = liquidacion.request().postDataJSON() as { cobrado: { periodo: string; monto: string }[] }
  expect(cobrado).toHaveLength(15)
  expect(cobrado.find(({ periodo }) => periodo === '2026-07')).toEqual({ periodo: '2026-07', monto: '516055.53' })
  expect(cobrado.every((mes) => Object.keys(mes).length === 2)).toBe(true)
})
