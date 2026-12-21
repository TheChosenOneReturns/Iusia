import type { Browser } from '@playwright/test'
import ejemplo from '../../../contracts/ejemplos/conciliacion.solicitud.json' with { type: 'json' }

const pesos = (monto: string) => {
  const [entero, centavos] = monto.split('.')
  return `${entero.replace(/\B(?=(\d{3})+$)/g, '.')},${centavos}`
}
const mes = (periodo: string) => periodo.split('-').reverse().join('/')

/**
 * Un detalle del beneficio inventado, de dos páginas, con los datos del ejemplo `conciliacion` del contrato. No copia
 * uno real: ANSES no publica el formato. La foto es de la primera página, con 14 meses.
 */
export async function generarDetalle(browser: Browser) {
  const d = ejemplo.value.detalle_beneficio
  const page = await browser.newPage({ viewport: { width: 900, height: 1200 }, deviceScaleFactor: 2 })
  const fila = (m: (typeof d.meses)[number]) => `<tr><td>${mes(m.periodo)}</td><td>${pesos(m.remuneracion)}</td><td>${m.coeficiente.replace('.', ',')}</td><td>${pesos(m.actualizada)}</td></tr>`
  const tabla = (filas: typeof d.meses) => `<table><tr><th>PERÍODO</th><th>REMUNERACIÓN</th><th>COEFICIENTE</th><th>ACTUALIZADA</th></tr>${filas.map(fila).join('')}</table>`
  await page.setContent(`<style>body{font:14px/24px Arial;margin:0}section{padding:48px;break-after:page}table{width:100%;border-collapse:collapse;margin-top:16px}td,th{text-align:right;padding:2px 8px}td:first-child,th:first-child{text-align:left}</style>
    <section><h3>DETALLE DEL BENEFICIO</h3><p>APELLIDO Y NOMBRE: PERSONA FICTICIA</p><p>CUIL: 20-00000000-0</p>
      <p>FECHA DE CESE: 31/10/2026</p><p>FECHA DE ALTA: 01/11/2026</p>
      <p>PRESTACIÓN BÁSICA UNIVERSAL $ ${pesos(d.pbu)}</p><p>PRESTACIÓN COMPENSATORIA $ ${pesos(d.pc)}</p><p>PRESTACIÓN ADICIONAL POR PERMANENCIA $ ${pesos(d.pap)}</p>
      <p>AÑOS PC: ${d.anios_pc}</p><p>AÑOS PAP: ${d.anios_pap}</p><p>PROMEDIO DE REMUNERACIONES $ ${pesos(d.promedio_dependencia)}</p><p>HABER INICIAL $ ${pesos(d.haber_inicial)}</p>
      ${tabla(d.meses.slice(0, 14))}</section>
    <section><p>REMUNERACIONES (CONTINUACIÓN)</p>${tabla(d.meses.slice(14))}</section>`)
  const pdf = { name: 'detalle-persona-ficticia.pdf', mimeType: 'application/pdf', buffer: await page.pdf({ format: 'A4' }) }
  const foto = { name: 'detalle-persona-ficticia.png', mimeType: 'image/png', buffer: await page.locator('section').first().screenshot() }
  await page.close()
  return { pdf, foto }
}
