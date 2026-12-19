import { expect, test } from './fixtures'

// El aviso de errores flota donde están los botones: al llegar a uno con el teclado, queda a la vista y sin nada encima.
for (const [width, height] of [[1280, 900], [640, 450], [360, 740]]) {
  test(`con errores a la vista, «Calcular movilidad» se puede tocar en ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.goto('/movilidad')
    const calcular = page.getByRole('button', { name: 'Calcular movilidad' })
    await calcular.click()
    await expect(page.getByRole('group', { name: /Revisá/ })).toBeVisible()
    await page.evaluate(() => {
      (document.activeElement as HTMLElement | null)?.blur()
      window.scrollTo({ top: 0, behavior: 'instant' })
    })
    await calcular.focus()
    // Las cuatro esquinas, con lugar para el contorno del foco.
    const libre = () => calcular.evaluate((boton) => {
      const { left, right, top, bottom } = boton.getBoundingClientRect()
      const aviso = document.querySelector('.error-summary-floating')!.getBoundingClientRect()
      return bottom + 4 <= aviso.top && [[left + 8, top + 8], [right - 8, top + 8], [left + 8, bottom - 8], [right - 8, bottom - 8]]
        .every(([x, y]) => boton.contains(document.elementFromPoint(x, y)))
    })
    await expect.poll(libre).toBe(true)
  })
}
