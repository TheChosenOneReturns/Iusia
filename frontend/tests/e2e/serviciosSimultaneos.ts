import type { Page } from '@playwright/test'
import solicitud from '../../../contracts/ejemplos/haber-inicial-simultaneos.solicitud.json' with { type: 'json' }
import resultado from '../../../contracts/ejemplos/haber-inicial-simultaneos.resultado.json' with { type: 'json' }
import { expect } from './fixtures'

/**
 * T-156: dependencia y autónomo a la vez. El mismo recorrido corre contra Prism y contra FastAPI: los dos devuelven el
 * ejemplo dorado del contrato.
 */
export async function dependenciaYAutonomo(page: Page) {
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto('/inicio')
  const respuesta = page.waitForResponse((r) => r.url().endsWith('/v1/haber-inicial') && r.request().method() === 'POST')
  await page.locator('input[type="file"][accept*="json"]').setInputFiles({
    name: 'caso-ficticio.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(solicitud.value)),
  })
  expect(await (await respuesta).json()).toEqual(resultado.value)
  await expect(page.getByRole('region', { name: 'Haber inicial bruto informado' })).toContainText('$ 2.171.269,74')

  await page.getByRole('button', { name: 'Expandir todo' }).first().click()
  const reclamo = page.getByRole('article', { name: 'Sin el tope a la suma de trabajos simultáneos' })
  await expect(reclamo).toContainText('$ 2.385.171,76')
  await expect(reclamo).toContainText('+ $ 213.902,02')
  await expect(reclamo).toContainText('Lohle')

  const remuneraciones = page.locator('#remuneraciones-section')
  await expect(remuneraciones.getByText('Con excedente descontado')).toBeVisible()

  const traza = page.getByRole('region', { name: 'Trazabilidad del cálculo' })
  await traza.getByRole('button', { name: 'Expandir fórmulas' }).click()
  await expect(traza).toContainText('24 meses en dependencia y como autónomo a la vez, contados una sola vez')
  await expect(traza).toContainText('388 meses en dependencia × $ 3.567.017,00 + 24 meses como autónomo × $ 1.411.159,49) / 388 meses')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
}
