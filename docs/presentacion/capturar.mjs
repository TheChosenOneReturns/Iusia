/**
 * Saca las imágenes de la presentación de la aplicación andando, con los ejemplos ficticios de la guía y el cálculo real.
 *   node docs/presentacion/capturar.mjs <carpeta> [base] [herramienta…]
 * Hace falta el backend en el 8000 y el frontend en el 5173 (`npm run dev` con IUSIA_API_URL).
 */
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

const require = createRequire(new URL('../../frontend/package.json', import.meta.url))
const { chromium } = require('@playwright/test')
const [, , carpeta, base = 'http://localhost:5173', ...solo] = process.argv
mkdirSync(carpeta, { recursive: true })

/** El bloque más chico que tiene todos esos textos. */
const bloque = (...textos) => async (pagina) => (await pagina.evaluateHandle((textos) => [...document.querySelectorAll('main *')]
  .filter((el) => el.getClientRects().length && textos.every((texto) => el.textContent.includes(texto))).at(-1), textos)).asElement()
/** Se pasa de pantalla sin recargar: el caso de ejemplo sigue en memoria. */
const ir = (pagina, ruta) => pagina.evaluate((ruta) => { history.pushState(null, '', ruta); dispatchEvent(new PopStateEvent('popstate')) }, ruta)

/** Los papeles que se entregan, tal como salen de la impresora. */
async function papeles(pagina) {
  for (const [nombre, ruta] of [['resumen', '/entrega?documento=resumen'], ['informe', '/entrega?documento=expediente']]) {
    await ir(pagina, ruta)
    await pagina.locator('.entrega').waitFor()
    await pagina.waitForTimeout(900)
    await pagina.pdf({ path: join(carpeta, `${nombre}.pdf`), preferCSSPageSize: true, printBackground: true })
    console.log('papel', nombre)
  }
}

/** Por herramienta, cada parte que se fotografía: el nombre del archivo y dónde está. */
const partes = {
  'haber-inicial': { fotos: [
    ['haber', '#haber-veredicto .result-primary'],
    // Al cerrar la guía la sección se vuelve a plegar.
    ['haber-cese', async (pagina) => { await pagina.locator('[data-anchor="fechas-cese-section"] > .haber-modulo-cabeza').click(); await pagina.waitForTimeout(700); return pagina.locator('.fechas-cese-veredicto') }],
    ['fundamento', async (pagina) => { await pagina.getByRole('button', { name: /^Ver fundamento/ }).first().click(); return pagina.getByRole('dialog', { name: /^Fundamento/ }) }],
  ] },
  derecho: { fotos: [['derecho', '.derecho-veredicto'], ['derecho-cuentas', '.derecho-kpis']] },
  encuadre: { fotos: [['encuadre', (pagina) => pagina.locator('.via-card').first().locator('..')]] },
  moratoria: { fotos: [['moratoria', '[aria-labelledby="moratoria-resumen"]']] },
  // En la presentación entra solo la parte de arriba del veredicto: sin el mazo, que quedaría cortado.
  'retiro-invalidez': { fotos: [['retiro', async (pagina) => { await pagina.addStyleTag({ content: '.verdict-mazo { visibility: hidden }' }); return pagina.locator('#retiro-veredicto .result-primary') }], ['retiro-requisitos', '[aria-labelledby="retiro-requirements"]']] },
  pension: { fotos: [['pension', '#pension-veredicto .result-primary'], ['pension-partes', '#pension-beneficiarios-sec']] },
  conciliacion: { fotos: [['anses', '[aria-labelledby="conciliacion-veredicto"] .result-primary'], ['anses-causas', '.surface:has(> div > #conciliacion-causas)']] },
  movilidad: { fotos: [['movilidad', bloque('Evolución mensual del haber', '11/2025', '12/2026')]] },
  comparativo: { fotos: [['comparativo', bloque('Retroactivo (capital + intereses)', 'ISBIC y Ley 27.426 hasta 06/2024', 'Intereses:')]] },
  liquidacion: { fotos: [['liquidacion', 'main .result-primary'], ['liquidacion-curva', bloque('Haberes mes a mes', 'Percibido (ANSES)', 'Reajustado')], ['liquidacion-meses', bloque('Detalle mensual de liquidación', 'Totales informados')]] },
  calculadoras: { fotos: [['calculadoras', '[aria-labelledby="calc-resultado-intereses"] .result-primary']] },
}
/** Las que no necesitan un ejemplo: se abren y se fotografían. */
const sueltas = {
  indices: { fotos: [['indices', async (pagina) => { await pagina.getByRole('button', { name: 'Comparar con RIPTE' }).click(); await pagina.waitForTimeout(600); return pagina.locator('.indices-grafico') }]] },
  agenda: { fotos: [['agenda', '[aria-labelledby="agenda-lista"]']] },
  // Un caso guardado de la demostración: los papeles llevan su nombre.
  'casos/caso-calculado': { fotos: [], despues: async (pagina) => {
    await pagina.getByText('Ver resultado').first().click()
    await pagina.waitForURL('**/haber-inicial')
    await papeles(pagina)
  } },
}

const navegador = await chromium.launch({ channel: 'chrome' })
const pedidas = [...Object.entries(partes), ...Object.entries(sueltas)].filter(([ruta]) => solo.length === 0 || solo.includes(ruta))

/** Corre el ejemplo de la guía hasta el resultado y lo deja en la pantalla. */
async function verFuncionando(pagina, ruta) {
  await pagina.goto(`${base}/guia`)
  await pagina.locator(`[data-ficha="/${ruta}"] .guia-ficha-pie button`).click()
  const carta = pagina.locator('.guia-tarjeta')
  for (;;) {
    await pagina.locator('.guia[data-busqueda="encontrado"], .guia:has(h2:text("Así funciona"))').first().waitFor()
    if (await carta.getByRole('heading', { name: 'Así funciona' }).count()) break
    const antes = await carta.locator('h2').innerText()
    await carta.locator('.guia-pie .inicio-primario').click()
    await pagina.waitForFunction((titulo) => document.querySelector('.guia-tarjeta h2')?.textContent !== titulo, antes)
  }
  await carta.getByRole('button', { name: 'Seguir mirando' }).click()
}

async function fotografiar([ruta, { fotos, despues }]) {
  const contexto = await navegador.newContext({ viewport: { width: 760, height: 1000 }, deviceScaleFactor: 2, colorScheme: 'light', reducedMotion: 'reduce' })
  await contexto.addInitScript(() => sessionStorage.setItem('iusia-sesion-demo', 'usr-01'))
  const pagina = await contexto.newPage()
  pagina.setDefaultTimeout(20_000)
  try {
    if (ruta in sueltas) {
      await pagina.goto(`${base}/${ruta}`)
      await pagina.locator('#main-heading').waitFor()
    } else await verFuncionando(pagina, ruta)
    // Lo que flota sobre la página no sale en las fotos.
    await pagina.addStyleTag({ content: '.app-topbar, .case-bar, .app-bottom-nav, .app-bottombar, [class*="toast"], nav { visibility: hidden !important } * { caret-color: transparent !important }' })
    await pagina.evaluate(() => document.activeElement?.blur())
    await pagina.waitForTimeout(500)
    for (const [nombre, donde] of fotos) {
      const parte = typeof donde === 'string' ? pagina.locator(donde).first() : await donde(pagina)
      if (!parte) { console.log(ruta, nombre, 'no está'); continue }
      await parte.screenshot({ path: join(carpeta, `${nombre}.jpg`), type: 'jpeg', quality: 93, animations: 'disabled' })
      const caja = await parte.boundingBox()
      console.log(ruta, nombre, Math.round(caja.width), 'x', Math.round(caja.height))
    }
    await despues?.(pagina)
  } catch (error) { console.log(ruta, 'FALLA', error.message.split('\n')[0]) }
  await contexto.close()
}

// De a tres, para no cargar de más la computadora.
for (let i = 0; i < pedidas.length; i += 3) await Promise.all(pedidas.slice(i, i + 3).map(fotografiar))
await navegador.close()
