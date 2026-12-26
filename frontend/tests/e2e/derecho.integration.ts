import { expect, test } from './fixtures'

test('Derecho distingue una PUAM pendiente, otra prestación y una fecha fuera de vigencia', async ({ page }) => {
  // Evalúa cuatro veces: con el servidor recién arrancado pasa los 30 segundos.
  test.setTimeout(60_000)
  await page.goto('/derecho')
  const fecha = page.locator('#derecho-fecha')
  const nacimiento = page.locator('#derecho-nacimiento')
  // Sin trabajos cargados: primero la persona, después «Evaluar derecho».
  const evaluar = async () => {
    await page.getByRole('button', { name: 'Continuar', exact: true }).click()
    const resultado = page.waitForResponse((res) =>
      res.url().endsWith('/v1/derecho') && res.request().method() === 'POST',
    )
    await page.getByRole('button', { name: 'Evaluar derecho', exact: true }).click()
    return resultado
  }
  await fecha.fill('2026-10-31')
  await page.locator('#derecho-sexo').selectOption('varon')
  await nacimiento.fill('1960-01-15')
  const primera = await evaluar()
  // Con la respuesta a la vista, los datos están plegados.
  const corregir = async () => {
    await page.getByRole('button', { name: 'Cambiar datos' }).click()
    await page.getByRole('button', { name: 'Atrás', exact: true }).click()
  }
  // Mientras se integra #404, una versión anterior del servicio debe conservar
  // la carga sin emitir una conclusión. Registrar que el resto quedó sin probar.
  if (primera.status() === 404) {
    await expect(page.getByText(/No se pudo verificar el derecho/)).toBeVisible()
    await corregir()
    await expect(nacimiento).toHaveValue('1960-01-15')
    await expect(page.locator('#derecho-veredicto-titulo')).toHaveCount(0)
    test.skip(true, 'La API instalada todavía no incluye Derecho (#404).')
  }
  expect(primera.ok()).toBe(true)
  const titulo = page.locator('#derecho-veredicto-titulo')
  await expect(titulo).toHaveText(/PUAM.*a confirmar/)
  await expect(page.getByRole('button', { name: /primer haber/i })).toHaveCount(0)
  await page.getByRole('button', { name: /Otras vías con estos mismos datos/ }).click()
  await page.getByRole('button', { name: 'Revisar condiciones de la PUAM' }).press('Enter')
  const via = page.locator('#derecho-via-puam')
  await expect(via).toBeFocused()
  await expect(via).toContainText('Otras prestaciones. Falta saber si cobra')
  await expect(via).not.toContainText('No declara otras jubilaciones')
  await page.getByRole('button', { name: /Trazabilidad normativa/ }).click()
  await expect(page.locator('main')).not.toContainText(/califica para|accede a|solo cambia el bono/i)

  await corregir()
  await page.getByText('Otras jubilaciones, pensiones o retiros', { exact: true }).click()
  await page.locator('#otras_prestaciones').fill('50000')
  // Lo de antes queda sin poder usarse hasta que llega la evaluación nueva.
  await expect(page.locator('.mesa-resultado')).toHaveAttribute('inert', '')
  expect((await evaluar()).ok()).toBe(true)
  await expect(via).toContainText('Faltan requisitos')
  await expect(via).toContainText('Declara $ 50.000,00 por mes de otras prestaciones')
  await expect(via).toContainText('Opción. Si cobra una sola prestación')
  await expect(via).not.toContainText('PUAM de referencia')

  await corregir()
  await page.locator('#otras_prestaciones').fill('')
  await fecha.fill('2016-05-01')
  await nacimiento.fill('1949-05-01')
  expect((await evaluar()).ok()).toBe(true)
  await expect(via).toContainText('Vigencia')
  await expect(via).not.toContainText('PUAM de referencia')

  await corregir()
  await fecha.fill('2026-10-31')
  await nacimiento.fill('1990-05-01')
  expect((await evaluar()).ok()).toBe(true)
  await expect(via).toContainText('Faltan requisitos')
  await expect(via).toContainText('Edad')
  await expect(via).not.toContainText('PUAM de referencia')
})
