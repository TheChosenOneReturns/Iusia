import ejemplo from '../../../contracts/ejemplos/haber-inicial.solicitud.json' with { type: 'json' }
import type { Page } from './fixtures'

// Inicio permite abrir el JSON del caso dorado sin pasar por los casos guardados del estudio.
export async function abrirEjemplo(page: Page) {
  const selector = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: /Abrir solicitud/ }).click()
  await (await selector).setFiles({
    name: 'simulacion.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(ejemplo.value)),
  })
  await page.waitForURL('**/haber-inicial')
  // El encabezado puede estar montado mientras la transición aún bloquea los clics.
  await page.locator('html:not([data-nav-direction])').waitFor()
}
