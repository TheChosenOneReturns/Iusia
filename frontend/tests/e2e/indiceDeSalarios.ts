import { expect, type Page } from './fixtures'
import solicitud from '../../../contracts/ejemplos/actualizacion-salarios.solicitud.json' with { type: 'json' }
import resultado from '../../../contracts/ejemplos/actualizacion-salarios.resultado.json' with { type: 'json' }

// T-245: el índice de salarios del INDEC en Calculadoras. Lo usan los recorridos con Prism y con FastAPI.

export async function actualizarConSalarios(page: Page) {
  await page.goto('/calculadoras')
  await page.getByRole('button', { name: 'Actualizar importes', pressed: false }).click()
  await page.getByLabel(/^Serie/).selectOption({ label: 'Índice de salarios del INDEC, 2001 a 2015' })
  await expect(page.getByText(/De octubre 2001 a octubre 2015\. Es el índice de Badaro/)).toBeVisible()
  await page.getByLabel(/^Período de destino/).fill(solicitud.value.periodo_destino)
  for (const [i, { periodo, monto, concepto }] of solicitud.value.importes.entries()) {
    if (i) await page.getByRole('button', { name: 'Agregar importe' }).click()
    const fila = page.getByRole('group', { name: `Fila ${i + 1}` })
    await fila.getByLabel(/^Período/).fill(periodo)
    await fila.getByLabel(/^Importe/).fill(monto)
    if (concepto) await fila.getByLabel(/^Concepto/).fill(concepto)
  }
  const espera = page.waitForResponse((r) => r.url().endsWith('/v1/actualizacion') && r.request().method() === 'POST')
  await page.getByRole('button', { name: 'Actualizar importes', exact: true }).last().click()
  const respuesta = await espera
  expect(respuesta.request().postDataJSON()).toEqual(solicitud.value)
  expect(await respuesta.json()).toEqual(resultado.value)

  const tabla = page.getByRole('table', { name: 'Cada importe actualizado' })
  await expect(tabla.getByRole('row').nth(1)).toContainText('88,57 %')
  await expect(tabla.getByRole('row').nth(1)).toContainText(/\$\s1\.885,65/)
}
