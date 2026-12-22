import { expect, test } from './fixtures'

test('E2-06 · coteja dos PDF SICAM, muestra el original, bloquea deuda impaga y no infiere rentas', async ({ page, browser }) => {
  test.setTimeout(90000)
  const hoja = await browser.newPage()
  async function pdf(name: string, paginas: string[]) {
    await hoja.setContent(
      '<style>section{break-after:page}div{font:12px/18px monospace;white-space:pre}</style>'
      + paginas.map((texto) => '<section>' + texto + '</section>').join(''),
    )
    return { name, mimeType: 'application/pdf', buffer: await hoja.pdf({ width: '1100px', height: '1240px' }) }
  }

  const revista = await pdf('sicam-revista-ficticia.pdf', [
    '<h1>AFIP - SICAM - F. 558/A</h1>'
      + '<div>Situación de Revista</div>'
      + '<div>01/1990 a 12/1992 Cat. A Ley 24.476</div>'
      + '<div>01/1998 a 12/1999 Cat. A Renuncia Ley 25.321</div>'
      + '<div>01/2008 a 12/2010 Cat. II</div>'
      + '<div>01/2015 a 12/2016 Cat. II</div>',
  ])
  const deuda = await pdf('sicam-deuda-ficticia.pdf', [
    '<h1>ARCA - SICAM - F. 558/C</h1>'
      + '<div>Detalle de Deuda</div>'
      + '<div>01/1990 a 12/1992 Regularizado Ley 24.476</div>'
      + '<div>01/2015 a 12/2016 Deuda impaga 185.420,50</div>'
      + '<div>Historia de Pagos</div>'
      + '<div>01/2008 a 12/2010 Pagado 12.300,00</div>',
  ])
  await hoja.close()

  await page.goto('/caso')
  await page.getByLabel(/^Período de alta/).fill('2026-11')
  await page.getByLabel(/^Fecha de cese/).fill('2026-10-31')
  await page.getByLabel(/^Sexo a efectos/).selectOption('varon')
  await page.getByLabel(/^Fecha de nacimiento/).fill('1960-04-15')
  await page.getByRole('button', { name: 'Continuar' }).click()

  await page.getByLabel('Archivos SICAM').setInputFiles([revista, deuda])
  const dialogo = page.getByRole('dialog', { name: /Cotejar SICAM/ })
  await expect(dialogo).toBeVisible({ timeout: 15000 })
  await expect(dialogo.getByText(/Qué falta para usar estos períodos/)).toBeVisible()
  await expect(dialogo.getByText(/Iusia no las infiere sin fuente/)).toBeVisible()
  await expect(dialogo.getByText('Deuda impaga', { exact: true }).first()).toBeVisible()
  await expect(dialogo.getByText(/Renuncia Ley 25\.321/).first()).toBeVisible()

  await dialogo.getByRole('button', { name: 'Ver en página 1, 2' }).first().click()
  await expect(dialogo.getByRole('img', { name: /Página 1 del documento/ })).toBeVisible()
  await dialogo.getByRole('button', { name: 'Ocultar el original' }).click()

  const confirmar = dialogo.getByRole('button', { name: /Agregar períodos elegidos \(2\)/ })
  await expect(confirmar).toBeDisabled()
  await dialogo.getByRole('checkbox', { name: /Revisé la Situación de Revista/ }).check()
  await confirmar.click()

  await expect(page.getByText(/SICAM \(ARCA\)/).first()).toBeVisible()
  await expect(page.getByText(/cat\. II/).first()).toBeVisible()
  await expect(page.getByText(/cat\. A · Ley 24\.476/).first()).toBeVisible()

  // Verificar que ControlDeServicios advierte las rentas pendientes sin haber inferido importes
  await page.getByRole('button', { name: 'Continuar' }).click()
  await expect(page.getByText(/Rentas de autónomo que faltan cargar/)).toBeVisible()
})
