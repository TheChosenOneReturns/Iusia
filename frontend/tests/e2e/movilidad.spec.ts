import { expect, test, type Page } from '@playwright/test'
import solicitud from '../../../contracts/ejemplos/movilidad.solicitud.json' with { type: 'json' }

async function fillBase(page: Page) {
  await page.getByLabel(/^Haber de partida/).fill(solicitud.value.haber.replace('.', ','))
  await page.getByLabel(/^Período base/).fill(solicitud.value.periodo_base)
  await page.getByLabel(/^Período final/).fill(solicitud.value.periodo_hasta)
}

test('consulta la movilidad y presenta la fuente del mes en una pantalla estrecha', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto('/movilidad')
  const calculate = page.getByRole('button', { name: 'Calcular movilidad' })
  await calculate.click()
  await expect(page.getByRole('group', { name: /^Revisá estos campos antes de calcular/ })).toBeFocused()

  await fillBase(page)
  const waitingForResult = page.waitForResponse((response) =>
    new URL(response.url()).pathname === '/v1/movilidad' && response.request().method() === 'POST',
  )
  await calculate.click()
  const response = await waitingForResult
  expect(response.status()).toBe(200)
  expect(response.request().postDataJSON()).toEqual(solicitud.value)
  await expect(page.getByRole('heading', { name: 'Resultado de movilidad' })).toBeFocused()
  const detail = page.getByRole('table', { name: 'Importes y fuentes por mes' })
  const november = detail.getByRole('row', { name: /11\/2026/ })
  await expect(november).toContainText('$ 1.019.300,00')
  await expect(november).toContainText('1,93 %')
  await expect(november).toContainText('IPC INDEC, septiembre 2026')
  await expect(page.getByText('Evolución mensual del haber')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
})

test('conserva el resultado legal cuando el motor informa que faltan datos para los tramos', async ({ page }) => {
  await page.route('**/v1/movilidad', async (route) => {
    const request = route.request()
    if (request.method() === 'POST' && request.postDataJSON()?.tramos_sentencia) {
      await route.fulfill({
        status: 404,
        json: { codigo: 'SIN_DATOS', mensaje: 'Faltan índices para el tramo indicado.' },
      })
    } else {
      await route.continue()
    }
  })

  await page.goto('/movilidad')
  await fillBase(page)
  await page.getByRole('button', { name: 'Agregar tramo' }).click()
  const interval = page.getByRole('group', { name: 'Tramo 1', exact: true })
  await interval.getByLabel(/^Desde/).fill('2026-11')
  await interval.getByLabel(/^Hasta/).fill('2026-11')
  await interval.getByLabel(/^Fórmula indicada/).selectOption('ley_27426')
  await page.getByRole('button', { name: 'Calcular movilidad' }).click()

  await expect(page.getByRole('form', { name: 'Haber y período de análisis' }).getByRole('status').filter({ hasText: 'Faltan índices' }))
    .toContainText('Con tramos de sentencia · Faltan índices para el tramo indicado.')
  await expect(page.getByRole('heading', { name: 'Criterio legal' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Con tramos de sentencia' })).toHaveCount(0)
  await expect(interval.getByLabel(/^Desde/)).toHaveValue('2026-11')
})
