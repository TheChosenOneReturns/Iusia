import { expect, test } from './fixtures'
import { archivoDePlanilla } from './planilla'

// E2-05: después de cargar los servicios se ve qué meses cubren, sin calcular nada. Datos ficticios.
for (const ancho of [1280, 360]) {
  test(`muestra huecos, trabajos a la vez y rentas pendientes antes de calcular, a ${ancho} px`, async ({ page }) => {
    await page.setViewportSize({ width: ancho, height: 800 })
    await page.goto('/caso')
    await page.getByLabel(/^Período de alta/).fill('2026-11')
    await page.getByLabel(/^Fecha de cese/).fill('2026-10-31')
    await page.getByLabel(/^Sexo a efectos/).selectOption('varon')
    await page.getByLabel(/^Fecha de nacimiento/).fill('1961-05-20')
    await page.getByRole('button', { name: 'Continuar' }).click()
    await (await archivoDePlanilla(page, 'servicios')).setInputFiles({
      name: 'servicios-ficticios.csv', mimeType: 'text/csv',
      buffer: Buffer.from([
        'desde;hasta;tipo;con_aportes',
        '1990-03-01;2005-12-31;dependencia;sí',
        '2007-01-01;2026-10-31;dependencia;sí',
        '2024-01-01;2026-10-31;autonomo;sí',
      ].join('\n')),
    })

    const control = page.getByRole('region', { name: 'Qué cubren los servicios' })
    await expect(control).toContainText('428 meses con aportes de los 440')
    await control.getByText('12 meses sin servicios · 34 meses con más de un trabajo').click()
    await expect(control.getByText('01/2006 a 12/2006 · 12 meses')).toBeVisible()
    await expect(control.getByText('01/2024 a 10/2026 · 34 meses · en dependencia y como autónomo')).toBeVisible()
    // Todavía no se llegó a Remuneraciones: no reclama importes.
    await expect(control).not.toContainText('sin importe')

    await page.getByRole('button', { name: 'Continuar' }).click()
    await (await archivoDePlanilla(page, 'remuneraciones')).setInputFiles({
      name: 'remuneraciones-ficticias.csv', mimeType: 'text/csv',
      buffer: Buffer.from(['periodo;monto;tipo', ...Array.from({ length: 120 }, (_, i) => {
        const n = 2016 * 12 + 10 + i
        return `${Math.floor(n / 12)}-${String(n % 12 + 1).padStart(2, '0')};900000,00;dependencia`
      })].join('\n')),
    })
    await expect(control).toContainText('34 meses sin importe')
    await expect(control.getByText('Rentas de autónomo que faltan cargar')).toBeVisible()
    await expect(control).not.toContainText('Remuneraciones que faltan')
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  })
}
