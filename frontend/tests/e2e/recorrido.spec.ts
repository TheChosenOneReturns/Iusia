import { abrirEjemplo } from './abrirEjemplo'
import { expect, test } from './fixtures'

// DESIGN.md §3.6: del haber inicial a la liquidación sin volver a tipear un monto (Prism devuelve los ejemplos fijos).
test('recorre el caso de ejemplo hasta la liquidación sin tipear montos', async ({ page }) => {
  await page.goto('/inicio')
  await abrirEjemplo(page)
  await expect(page.getByRole('heading', { name: 'Haber inicial', level: 1 })).toBeVisible()
  const thread = page.getByRole('navigation', { name: 'Etapas del caso' })
  await thread.getByRole('button', { expanded: false }).click()
  await expect(thread).toBeVisible()
  await expect(thread.getByRole('link', { name: /^Movilidad/ })).toContainText('Siguiente')

  await page.getByRole('link', { name: 'Proyectar con movilidad' }).click()
  await expect(page.getByLabel(/^Haber de partida/)).toHaveValue('1253182.22')
  await expect(page.getByLabel(/^Período base/)).toHaveValue('2026-11')
  await page.getByLabel(/^Período final/).fill('2026-12')
  await page.getByRole('button', { name: 'Calcular movilidad' }).click()
  await expect(page.getByRole('heading', { name: 'Resultado de movilidad' })).toBeVisible()

  await page.getByRole('link', { name: 'Liquidar la sentencia' }).click()
  await expect(page.getByText(/Usamos la movilidad calculada/)).toBeVisible()
  // Prism responde siempre el ejemplo de movilidad: haber de $ 1.000.000,00 con base en 2026-10.
  await expect(page.getByLabel(/^Haber inicial judicial/)).toHaveValue('1000000.00')
  await expect(page.getByLabel(/^Período de alta/)).toHaveValue('2026-10')
  await page.getByText('Datos del cálculo', { exact: true }).click()
  const historial = page.getByRole('list', { name: 'Traspasos del caso' })
  await expect(historial.getByRole('listitem')).toHaveCount(2)
  await expect(historial.getByRole('listitem').first()).toContainText('la movilidad calculada → Liquidación')
  await expect(historial.getByRole('listitem').first()).toContainText('Datos 2026-')
  await expect(historial.getByRole('listitem').last()).toContainText('→ Movilidad')
  await page.getByRole('dialog').getByRole('button', { name: 'Cerrar' }).click()

  // Volver a Movilidad encuentra el resultado como quedó (DESIGN.md §3.2).
  await thread.getByRole('button', { expanded: false }).click()
  await thread.getByRole('link', { name: /^Movilidad/ }).click()
  await expect(page.getByRole('heading', { name: 'Resultado de movilidad' })).toBeVisible()
  await page.getByText('Datos del cálculo', { exact: true }).click()
  await expect(historial.getByRole('listitem')).toHaveCount(2)
})
