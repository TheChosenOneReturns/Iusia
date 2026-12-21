import { historiaFicticia } from '../unit/historiaFicticia'
import { expect, test } from './fixtures'

test('E2-05 · contrasta dos PDF, corrige un período y deja el origen en la fila', async ({ page, browser }) => {
  test.setTimeout(90000)
  const hoja = await browser.newPage()
  async function pdf(name: string, paginas: string[]) {
    await hoja.setContent('<style>section{break-after:page}div{font:12px/17px monospace;white-space:pre}</style>'
      + paginas.map((texto) => '<section>' + texto + '</section>').join(''))
    return { name, mimeType: 'application/pdf', buffer: await hoja.pdf({ width: '1100px', height: '1240px' }) }
  }
  const historia = await pdf('historia-ficticia.pdf', [1, 2, 3].map((n) => historiaFicticia()
    .filter((l) => l.page === n).map((l) => '<div>' + l.text + '</div>').join('')))
  const certificado = await pdf('certificado-ficticio.pdf', [
    '<h1>Certificación de servicios y remuneraciones</h1><p>Formulario ficticio para una prueba de lectura sin datos personales. Ver el detalle en la segunda página.</p>',
    '<h2>Detalle de los servicios prestados</h2><p>Fecha desde y fecha hasta</p><p>Servicios desde 01/01/1991 hasta 30/11/1992</p><p>Comparar con la Historia Laboral.</p>',
  ])
  await hoja.close()
  await page.goto('/caso')
  await page.getByLabel('Elegir el archivo').setInputFiles(historia)
  await page.getByRole('button', { name: 'Agregar al caso' }).click()
  await page.getByLabel(/^Período de alta/).fill('2026-11')
  await page.getByLabel(/^Fecha de cese/).fill('2026-10-31')
  await page.getByLabel(/^Sexo a efectos/).selectOption('varon')
  await page.getByLabel(/^Fecha de nacimiento/).fill('1960-04-15')
  await page.getByRole('button', { name: 'Continuar' }).click()
  await page.getByLabel('Archivo de certificación').setInputFiles(certificado)
  const dialogo = page.getByRole('dialog', { name: 'Contrastar certificado' })
  await expect(dialogo.getByLabel('Certificado hasta')).toHaveValue('1992-11-30')
  await dialogo.getByRole('button', { name: 'Ver fechas en la página 2' }).click()
  await expect(dialogo.getByRole('img', { name: /Página 2 del documento/ })).toBeVisible()
  await dialogo.getByRole('button', { name: 'Ocultar el original' }).click()
  await dialogo.getByLabel('Servicio a contrastar').selectOption({ index: 1 })
  await expect(dialogo.getByText('Las fechas son distintas')).toBeVisible()
  await expect(dialogo.getByText(/^Historia Laboral de ANSES · doc/)).toBeVisible()
  const aplicar = dialogo.getByRole('button', { name: 'Confirmar cotejo' })
  await expect(aplicar).toBeDisabled()
  await dialogo.getByLabel('Usar las fechas del certificado').check()
  await dialogo.getByRole('checkbox').check()
  await aplicar.click()
  await expect(page.getByRole('textbox', { name: 'Servicio hasta', exact: true }).first()).toHaveValue('1992-11-30')
  await page.getByText('Ver cotejos con certificados (1)').click()
  await expect(page.getByText(/Anterior ·/)).toContainText('Historia Laboral de ANSES')
  await expect(page.getByText(/Certificación de servicios · doc. 2 · pág. 2 ·/)).toBeVisible()
})
