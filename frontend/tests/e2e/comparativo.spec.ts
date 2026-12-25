import { abrirEjemplo } from './abrirEjemplo'
import { expect, test } from './fixtures'

// T-72 contra Prism: del haber inicial al comparativo y, con un escenario, a Liquidación sin tipear montos.
// Prism devuelve siempre el ejemplo dorado del contrato (contracts/ejemplos/comparativo.resultado.json).
test('compara los escenarios del caso y liquida el que más paga', async ({ page }) => {
  await page.goto('/inicio')
  await abrirEjemplo(page)
  await expect(page.getByRole('heading', { name: 'Haber inicial', level: 1 })).toBeVisible()

  await page.getByRole('main').getByRole('link', { name: 'Comparar escenarios' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Comparar escenarios' })).toBeVisible()
  await expect(page.getByRole('form', { name: 'Datos del comparativo' })).toContainText('11/2026')

  const pedido = page.waitForRequest((request) => request.url().endsWith('/v1/comparativo') && request.method() === 'POST')
  await page.getByRole('button', { name: 'Comparar escenarios' }).click()
  // Sin fechas ni haberes cobrados, solo viaja el caso: la API propone los escenarios.
  expect(Object.keys((await pedido).postDataJSON())).toEqual(['haber_inicial'])

  await expect(page.getByText(/Tu caso tiene alta en 11\/2026/)).toContainText('ejemplo con alta en 09/2015')
  const veredicto = page.getByRole('region', { name: 'El escenario que más paga' })
  await expect(veredicto).toContainText('ISBIC y Ley 27.426 en 2020')
  await page.getByText('Ver los escenarios en una tabla').click()
  const tabla = page.getByRole('table', { name: 'Escenarios' })
  await expect(tabla.getByRole('row')).toHaveCount(5)
  await expect(tabla.getByRole('row', { name: /ISBIC y Ley 27\.426 en 2020/ })).toContainText('$ 4.713.524,48')
  await expect(page.getByText('No se comparan')).toBeVisible()

  const detalle = page.locator('details.comparativo-detalle').filter({ has: page.getByText('ISBIC y Ley 27.426 en 2020', { exact: true }) })
  await detalle.locator(':scope > summary').click()
  await detalle.getByRole('link', { name: /Liquidar este escenario/ }).click()
  await expect(page.getByText(/Usamos el escenario del comparativo/)).toBeVisible()
  await expect(page.getByLabel(/^Haber inicial judicial/)).toHaveValue('7854.64')
  await expect(page.getByLabel(/^Período de alta/)).toHaveValue('2015-09')
  await expect(page.getByLabel(/^Fecha del reclamo administrativo/)).toHaveValue('2026-03-31')
  await expect(page.getByLabel(/^Fecha de liquidación/)).toHaveValue('2026-11-30')
})

test('al cambiar una fecha conserva el aviso al imprimir y retira los pases a Liquidación', async ({ page }) => {
  await page.goto('/inicio')
  await abrirEjemplo(page)
  await page.getByRole('main').getByRole('link', { name: 'Comparar escenarios' }).click()
  await page.getByRole('button', { name: 'Comparar escenarios' }).click()
  await expect(page.getByRole('region', { name: 'Escenarios', exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Cambiar datos' }).click()
  await page.locator('#comparativo-liquidacion').fill('2026-11-30')
  const aviso = page.getByRole('status').filter({ hasText: /Cambiaron las fechas de la comparación/ })
  await expect(aviso).toBeVisible()
  await expect(page.getByRole('link', { name: /Liquidar este escenario/, includeHidden: true })).toHaveCount(0)
  await page.emulateMedia({ media: 'print' })
  await expect(aviso).toBeVisible()
})

// E3-01 contra Prism: partir de la propuesta automática, duplicar, editar nombre, cambiar base y verificar el payload.
test('personaliza escenarios desde la propuesta, advierte cambio de base y envía escenarios sin id', async ({ page }) => {
  await page.goto('/inicio')
  await abrirEjemplo(page)
  await page.getByRole('main').getByRole('link', { name: 'Comparar escenarios' }).click()
  await page.getByRole('button', { name: 'Comparar escenarios' }).click()
  await expect(page.getByRole('region', { name: 'Escenarios', exact: true })).toBeVisible()

  await page.getByRole('button', { name: 'Duplicar o editar estos escenarios' }).click()
  await expect(page.getByText('4 de 8 escenarios')).toBeVisible()
  await page.getByRole('button', { name: 'Duplicar escenario Cálculo legal' }).click()
  await expect(page.getByText('5 de 8 escenarios')).toBeVisible()

  const lista = page.getByRole('list', { name: 'Lista de escenarios personalizados' })
  // Renombrar la misma base sin cambiar su contenido no dispara advertencia de reemplazo.
  const primero = lista.getByRole('listitem').first()
  await primero.getByLabel(/^Nombre/).fill('Base oficial renombrada')
  await expect(page.getByRole('status').filter({ hasText: /Reemplazaste|Se editó el contenido/ })).toHaveCount(0)

  // Mover otra alternativa al 1.º lugar dispara advertencia aunque adopte el nombre original.
  const tercero = lista.getByRole('listitem').nth(2)
  await tercero.getByRole('button', { name: 'Usar como base' }).click()
  await expect(page.getByRole('status').filter({ hasText: /Reemplazaste la base estimada/ })).toBeVisible()
  await lista.getByRole('listitem').first().getByLabel(/^Nombre/).fill('Cálculo legal')
  await expect(page.getByRole('status').filter({ hasText: /aunque conserve el nombre «Cálculo legal»/ })).toBeVisible()

  await lista.getByRole('listitem').first().getByLabel(/^Nombre/).fill('Base ISBIC editada')

  // Protecciones: cancelar y confirmar al quitar y al volver a automático.
  await page.getByRole('button', { name: 'Quitar escenario Base ISBIC editada' }).click()
  const confirmQuitar = page.getByRole('region', { name: 'Confirmar eliminación de Base ISBIC editada' })
  await confirmQuitar.getByRole('button', { name: 'Cancelar' }).click()
  await expect(page.getByText('5 de 8 escenarios')).toBeVisible()

  await page.getByRole('button', { name: 'Quitar escenario Base ISBIC editada' }).click()
  await confirmQuitar.getByRole('button', { name: 'Confirmar eliminación' }).click()
  await expect(page.getByText('4 de 8 escenarios')).toBeVisible()
  await page.getByRole('button', { name: 'Deshacer eliminación' }).click()
  await expect(page.getByText('5 de 8 escenarios')).toBeVisible()

  const pedido = page.waitForRequest((request) => request.url().endsWith('/v1/comparativo') && request.method() === 'POST')
  await page.getByRole('button', { name: 'Comparar escenarios' }).click()
  const cuerpo = (await pedido).postDataJSON()
  expect(cuerpo.escenarios).toHaveLength(5)
  expect(cuerpo.escenarios[0]).toMatchObject({
    nombre: 'Base ISBIC editada',
    criterio_actualizacion: 'judicial_isbic',
    tope_haber_maximo: true,
    tramos_sentencia: [],
  })
  expect(Object.keys(cuerpo.escenarios[0])).not.toContain('id')
  await expect(page.getByText(/No constituye recomendación profesional/)).toBeVisible()

  // Al volver a automático tras comparar personalizados, no ofrece copiar el resultado personalizado.
  await page.getByRole('button', { name: 'Cambiar datos' }).click()
  await page.getByRole('button', { name: 'Volver a la propuesta automática' }).click()
  await page.getByRole('button', { name: 'Confirmar vuelta a automático' }).click()
  await expect(page.getByRole('button', { name: 'Editar a partir de esta propuesta' })).toHaveCount(0)
  await expect(page.getByText(/El resultado visible proviene de escenarios personalizados/)).toBeVisible()
})

// E3-01 contra Prism: una propuesta automática desactualizada no se ofrece para editar hasta recalcular.
test('oculta editar desde la propuesta cuando cambian los datos y conserva escenarios al navegar', async ({ page }) => {
  await page.goto('/inicio')
  await abrirEjemplo(page)
  await page.getByRole('main').getByRole('link', { name: 'Comparar escenarios' }).click()
  await page.getByRole('button', { name: 'Comparar escenarios' }).click()
  await page.getByRole('button', { name: 'Cambiar datos' }).click()
  await expect(page.getByRole('button', { name: 'Editar a partir de esta propuesta' })).toBeVisible()

  await page.locator('#comparativo-liquidacion').fill('2026-11-30')
  await expect(page.getByRole('button', { name: 'Editar a partir de esta propuesta' })).toHaveCount(0)
  await expect(page.getByText(/Cambiaron datos del cálculo respecto de la propuesta anterior/)).toBeVisible()

  await page.getByRole('button', { name: 'Comparar escenarios' }).click()
  await page.getByRole('button', { name: 'Cambiar datos' }).click()
  await expect(page.getByRole('button', { name: 'Editar a partir de esta propuesta' })).toBeVisible()
  await page.getByRole('button', { name: 'Editar a partir de esta propuesta' }).click()
  await page.getByRole('list', { name: 'Lista de escenarios personalizados' }).getByRole('listitem').nth(1).getByRole('button', { name: 'Usar como base' }).click()
  await expect(page.getByRole('status').filter({ hasText: /Reemplazaste la base estimada/ })).toBeVisible()

  // Navega a otra pantalla del caso y vuelve: conserva escenarios, identidad de base y advertencia.
  await page.getByRole('link', { name: 'Haber inicial' }).click()
  await page.getByRole('link', { name: 'Comparar escenarios' }).click()
  await expect(page.getByText('4 de 8 escenarios')).toBeVisible()
  await expect(page.getByRole('status').filter({ hasText: /Reemplazaste la base estimada/ })).toBeVisible()
})
