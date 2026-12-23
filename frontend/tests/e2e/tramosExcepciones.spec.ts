import { expect, test } from './fixtures'

test('Movilidad muestra solapamientos, repetición, excepciones activas y restaura versión previa (Prism)', async ({ page }) => {
  await page.goto('/movilidad')
  await page.getByLabel(/^Haber de partida/).fill('100000')
  await page.getByLabel(/^Período base/).fill('2020-12')
  await page.getByLabel(/^Período final/).fill('2025-06')

  // Agregamos dos tramos solapados y verificamos la alerta antes de calcular.
  await page.getByRole('button', { name: 'Agregar tramo' }).click()
  const tramo1 = page.getByRole('group', { name: 'Tramo 1', exact: true })
  await tramo1.getByLabel(/^Desde/).fill('2021-01')
  await tramo1.getByLabel(/^Hasta/).fill('2022-06')
  await tramo1.getByLabel(/^Fórmula indicada/).selectOption('ley_27426')

  await page.getByRole('button', { name: 'Agregar tramo' }).click()
  const tramo2 = page.getByRole('group', { name: 'Tramo 2', exact: true })
  await tramo2.getByLabel(/^Desde/).fill('2022-01')
  await tramo2.getByLabel(/^Hasta/).fill('2023-12')
  await tramo2.getByLabel(/^Fórmula indicada/).selectOption('ley_27426')

  const timeline = page.getByRole('region', { name: 'Línea temporal de movilidad' })
  await expect(timeline.getByRole('alert')).toContainText('Tramo 1 y Tramo 2 se superponen')

  // Corregimos el solapamiento para repetir Ley 27.426 con hueco legal automático.
  await tramo1.getByLabel(/^Hasta/).fill('2021-12')
  await tramo2.getByLabel(/^Desde/).fill('2023-01')
  await expect(timeline).toContainText('2 fórmulas repetidas')
  await expect(timeline).toContainText('Ley 27.609')
  await expect(timeline).toContainText('DNU 274/2024')

  // Activamos un ajuste adicional y luego restauramos la versión previa conservando el haber.
  await page.getByRole('checkbox', { name: /Tiene derecho al haber mínimo garantizado/ }).check()
  const excepciones = page.getByRole('region', { name: 'Excepciones y ajustes activos' })
  await expect(excepciones).toContainText('Haber mínimo garantizado')
  await excepciones.getByText(/ver los \d+ que se pueden activar/).click()
  await expect(excepciones).toContainText('Zona austral')
  await excepciones.getByText(/Versiones previas de supuestos/).click()
  await excepciones.getByRole('button', { name: 'Restaurar esta versión' }).first().click()
  await expect(page.getByRole('checkbox', { name: /Tiene derecho al haber mínimo garantizado/ })).not.toBeChecked()
  await expect(page.getByLabel(/^Haber de partida/)).toHaveValue('100000')
})

test('Liquidación separa el adicional del título (B21) y restaura supuestos sin perder haberes (Prism)', async ({ page }) => {
  await page.goto('/liquidacion')
  await page.getByLabel(/^Período de alta/).fill('2026-01')
  await page.getByLabel(/^Fecha del reclamo/).fill('2026-02-10')
  await page.getByLabel(/^Fecha de liquidación/).fill('2026-11-30')
  await page.getByLabel(/^Haber inicial judicial/).fill('500000')
  await page.getByRole('button', { name: 'Continuar' }).click()

  await page.getByRole('button', { name: 'Agregar haber percibido' }).click()
  await page.getByLabel(/^Período percibido/).fill('2026-01')
  await page.getByLabel(/^Importe percibido/).fill('350000')
  await page.getByRole('button', { name: 'Ajustes opcionales' }).click()

  await page.getByRole('checkbox', { name: /La sentencia suma un porcentaje mensual a la tasa pasiva/ }).check()
  await page.getByLabel(/^Sentencia que lo ordena/).fill('CF Córdoba, autos 123')
  const excepciones = page.getByRole('region', { name: 'Excepciones y ajustes activos' })
  await expect(excepciones).toContainText('Adicional de la sentencia (tasa pasiva)')
  await expect(excepciones).toContainText('CF Córdoba, autos 123')
  await expect(excepciones).toContainText('redondeo')

  await excepciones.getByText(/Versiones previas de supuestos/).click()
  await excepciones.getByRole('button', { name: 'Restaurar esta versión' }).first().click()
  await expect(page.getByRole('checkbox', { name: /La sentencia suma un porcentaje mensual a la tasa pasiva/ })).not.toBeChecked()

  // Verificamos que los haberes percibidos siguen intactos.
  await page.getByRole('button', { name: 'Atrás' }).click()
  await expect(page.getByLabel(/^Importe percibido/)).toHaveValue('350000')
})
