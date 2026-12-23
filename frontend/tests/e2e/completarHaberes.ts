import { expect, type Page } from '@playwright/test'

/** Liquidación en «Haberes percibidos», con las fechas y sin ningún mes cargado (T-242). Datos ficticios. */
export async function irALosHaberesPercibidos(page: Page, { alta, liquidacion }: { alta: string; liquidacion: string }) {
  await page.goto('/liquidacion')
  await page.getByLabel(/^Período de alta/).fill(alta)
  await page.getByLabel(/^Fecha del reclamo/).fill('2026-02-10')
  await page.getByLabel(/^Fecha de liquidación/).fill(liquidacion)
  await page.getByLabel(/^Haber inicial judicial/).fill('900000')
  await page.getByRole('button', { name: 'Continuar' }).click()
}

export async function cargarUnMes(page: Page, periodo: string, importe: string) {
  await page.getByRole('button', { name: 'Agregar haber percibido' }).click()
  const fila = page.getByRole('group', { name: /^Haber percibido \d+/ }).last()
  await fila.getByLabel(/^Período percibido/).fill(periodo)
  await fila.getByLabel(/^Importe percibido/).fill(importe)
  await expect(page.getByRole('radio', { name: /^Desde lo que ya cargaste/ })).toBeChecked()
}
