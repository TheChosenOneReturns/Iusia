import { expect, test } from './fixtures'

test('navega a moratoria sin errores ni avisos de View Transition, consulta el plan en Prism y suma los servicios al caso', async ({ page }) => {
  const errores: string[] = []
  page.on('pageerror', (error) => errores.push(`pageerror: ${error.message}`))
  page.on('console', (msg) => {
    const text = msg.text()
    if (msg.type() === 'error' || /view transition/i.test(text)) {
      errores.push(`[${msg.type()}] ${text}`)
    }
  })

  await page.goto('/inicio')
  await page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: 'Moratoria', exact: true }).click()
  await expect(page).toHaveURL('/moratoria')
  await expect(page.getByRole('heading', { level: 1, name: 'Planificador de moratoria' })).toBeVisible()

  await page.getByLabel(/^Fecha de la solicitud/).fill('2024-06-15')
  await page.getByLabel(/^Fecha de nacimiento/).fill('1962-05-10')
  await page.getByLabel(/^Sexo a efectos del régimen/).selectOption('mujer')

  const esperando = page.waitForResponse((response) =>
    response.url().endsWith('/v1/moratoria') && response.request().method() === 'POST',
  )
  await page.getByRole('button', { name: 'Ver la moratoria' }).click()
  const respuesta = await esperando
  expect(respuesta.status()).toBe(200)

  await expect(page.getByRole('heading', { level: 2, name: 'Faltan 177 meses con aportes' })).toBeVisible()
  await expect(page.getByText('Con el plan se completan los 177 meses.')).toBeVisible()
  await expect(page.getByRole('heading', { level: 3, name: 'Ley 24.476' })).toBeVisible()
  await expect(page.getByRole('heading', { level: 3, name: 'Unidad de Pago de Deuda Previsional' })).toBeVisible()
  await expect(page.getByText('$ 1.758.388,32').first()).toBeVisible()
  await expect(page.getByText(/120 de \$ 14\.653,24/)).toBeVisible()
  await expect(page.getByRole('heading', { level: 2, name: 'Trazabilidad' })).toBeVisible()

  await page.getByRole('button', { name: 'Sumar los meses del plan al caso' }).click()
  await expect(page.getByText('Se sumaron 3 servicios por moratoria al caso.')).toBeVisible()

  await page.getByRole('link', { name: 'Ir a la carga del caso' }).click()
  await expect(page).toHaveURL('/caso')
  await expect(page.getByRole('group', { name: 'Servicio 1', exact: true })).toBeVisible()
  await expect(page.getByRole('group', { name: 'Servicio 3', exact: true })).toBeVisible()
  expect(errores).toEqual([])
})
