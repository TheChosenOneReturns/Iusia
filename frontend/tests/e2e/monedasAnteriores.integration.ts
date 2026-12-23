import { expect, test } from './fixtures'
import ejemplo from '../../../contracts/ejemplos/conversion-moneda.resultado.json' with { type: 'json' }

// T-236 contra FastAPI: el conversor de monedas y el aviso del haber. Datos ficticios.

const respuestaDe = (page: import('@playwright/test').Page, ruta: string) =>
  page.waitForResponse((respuesta) => respuesta.url().endsWith(ruta) && respuesta.request().method() === 'POST')

const fila = (page: import('@playwright/test').Page, n: number) => page.getByRole('group', { name: `Fila ${n}` })

test('convierte el ejemplo, y en junio 1985 pide la moneda', async ({ page }) => {
  await page.goto('/calculadoras')
  await page.getByRole('button', { name: 'Monedas anteriores' }).click()
  for (const [index, { monto, periodo, concepto }] of ejemplo.value.importes.entries()) {
    if (index) await page.getByRole('button', { name: 'Agregar importe' }).click()
    await fila(page, index + 1).getByLabel(/^Mes/).fill(periodo)
    await fila(page, index + 1).getByLabel(/^Importe/).fill(monto)
    if (concepto) await fila(page, index + 1).getByLabel(/^Concepto/).fill(concepto)
  }
  await page.getByRole('button', { name: 'Convertir a pesos' }).click()

  // La moneda cambió el 15/06/1985: la API no la adivina, y el botón lleva al campo.
  await page.getByRole('button', { name: /^Corregir/ }).click()
  const moneda = fila(page, 3).getByLabel(/^Moneda/)
  await expect(moneda).toBeFocused()
  await moneda.selectOption('pesos_argentinos')

  const respuesta = respuestaDe(page, '/v1/conversion-moneda')
  await page.getByRole('button', { name: 'Convertir a pesos' }).click()
  expect(await (await respuesta).json()).toEqual(ejemplo.value)
  await expect(page.getByRole('table', { name: 'Cada importe en pesos' }).getByRole('row').last()).toContainText('$ 500,13')
})

test('el haber avisa si los sueldos de 1991 están en australes, y convertidos ya no', async ({ page }) => {
  const meses = (anios: number[], monto: string) =>
    anios.flatMap((anio) => Array.from({ length: 12 }, (_, i) => ({ periodo: `${anio}-${String(i + 1).padStart(2, '0')}`, monto, tipo: 'dependencia' })))
  const solicitud = (sueldo: string) => ({
    periodo_alta: '2015-01', fecha_cese: '2014-12-31', prestacion: 'jubilacion_ordinaria',
    afiliado: { sexo: 'varon', fecha_nacimiento: '1949-06-10' },
    servicios: [['1980-01-01', '1994-12-31'], ['2000-01-01', '2014-12-31']].map(([desde, hasta]) => ({ desde, hasta, tipo: 'dependencia' })),
    remuneraciones: [...meses([1990, 1991], sueldo), ...meses([1992, 1993, 1994], '900.00'), ...meses([2010, 2011, 2012, 2013, 2014], '6000.00')],
  })
  const abrir = async (sueldo: string) => {
    await page.goto('/inicio')
    const haber = respuestaDe(page, '/v1/haber-inicial')
    await page.locator('input[type="file"][accept*="json"]').setInputFiles({
      name: 'caso.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(solicitud(sueldo))),
    })
    await expect(page.getByRole('heading', { name: 'Resultado y trazabilidad del haber inicial' })).toBeVisible()
    return (await (await haber).json()) as { haber_inicial: string }
  }

  await abrir('5000000.00')
  // Arriba del importe, sin abrir ninguna sección.
  await expect(page.locator('#haber-moneda')).toContainText('24 remuneraciones anteriores a 1992 parecen estar en la moneda de su época')
  await expect(page.locator('#haber-moneda').getByRole('link', { name: 'Abrir el conversor de monedas' })).toBeVisible()
  expect((await abrir('500.00')).haber_inicial).toBe('8021.28')
  await expect(page.locator('#haber-moneda')).toHaveCount(0)
})
