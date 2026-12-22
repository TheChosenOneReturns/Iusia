import type { Browser } from '@playwright/test'

/**
 * Un recibo inventado, a dos columnas, como PDF y como foto acostada. Da la solicitud del ejemplo `recibo` del
 * contrato. No copia uno real: ANSES no publica el formato.
 */
export async function generarRecibo(browser: Browser) {
  const ancho = 1100
  const alto = 1240
  const page = await browser.newPage({ viewport: { width: ancho, height: alto }, deviceScaleFactor: 2 })
  const filas = [
    ['001001', 'PRESTACIÓN BÁSICA UNIVERSAL', '203.182,22', ''], ['001002', 'PRESTACIÓN COMPENSATORIA', '250.000,00', ''],
    ['001003', 'PREST. ADICIONAL POR PERMANENCIA', '155.000,00', ''], ['', 'OBRA SOCIAL', '', '23.166,18'], ['', 'CRÉDITO ANSES', '', '20.000,00'],
  ]
  const hoja = `<style>*{margin:0;box-sizing:border-box}body{font:24px/40px Arial;background:white}section{width:${ancho}px;height:${alto}px;padding:60px}
    table{width:100%;border-collapse:collapse;margin:24px 0}td,th{padding:4px 8px;text-align:left}td:nth-child(n+3),th:nth-child(n+3){text-align:right}
    .giro{width:${alto}px;height:${ancho}px;overflow:hidden}.giro section{transform-origin:0 0;transform:translateX(${alto}px) rotate(90deg)}</style>`
  const recibo = `<section><h3>ADMINISTRACIÓN NACIONAL DE LA SEGURIDAD SOCIAL</h3><p>RECIBO DE HABERES</p>
    <p>APELLIDO Y NOMBRE: PERSONA FICTICIA</p><p>CUIL: 27-00000000-1</p><p>FECHA DE PAGO: 10/11/2026</p><p>MENSUAL 11/2026</p>
    <table><tr><th>CÓDIGO</th><th>CONCEPTO</th><th>HABERES</th><th>DESCUENTOS</th></tr>
    ${filas.map((fila) => `<tr>${fila.map((celda) => `<td>${celda}</td>`).join('')}</tr>`).join('')}</table>
    <p>NETO A COBRAR $ 565.016,04</p></section>`
  await page.setContent(hoja + recibo)
  const pdf = { name: 'recibo-persona-ficticia.pdf', mimeType: 'application/pdf', buffer: await page.pdf({ width: `${ancho}px`, height: `${alto}px` }) }
  await page.setViewportSize({ width: alto, height: ancho })
  await page.setContent(`${hoja}<div class="giro">${recibo}</div>`)
  const foto = { name: 'recibo-persona-ficticia.png', mimeType: 'image/png', buffer: await page.screenshot() }
  await page.close()
  return { pdf, foto }
}
