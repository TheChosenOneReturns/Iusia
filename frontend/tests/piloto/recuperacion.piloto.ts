import { esperado, expect, ingresar, pedir, pesos, reingresar, test } from './pasos'

type Borrador = { version: number; borrador: { fields: { 'carga.datos': { prestacion: string; afiliado: { sexo: string } } } } }
const guardo = (codigo: number) => (r: { request(): { method(): string }; status(): number }) => r.request().method() === 'PATCH' && r.status() === codigo

test('R1 · recargar, retomar y reingresar', async ({ page, recorrido }) => {
  const r = await recorrido('R1')
  await ingresar(page, '/caso')
  await r.cargar()
  await r.guardar()
  page.on('dialog', (aviso) => void aviso.accept())
  await page.reload()
  // Nada del caso queda en el navegador: se ofrece el último, que se trae del servidor.
  const almacen = await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }))
  expect(almacen).not.toContain(r.nombre)
  await page.getByRole('button', { name: `Retomar «${r.nombre}»` }).click()
  await expect(page.getByRole('button', { name: 'Calcular haber inicial' })).toBeVisible()

  // La sesión vence con un cambio sin guardar: al reingresar se guarda solo.
  await page.getByRole('button', { name: /^1\b.*Datos|Datos del caso/ }).first().click()
  await pedir(page, '/v1/sesion', { method: 'DELETE' })
  await page.getByRole('main').getByLabel(/^Prestación/).selectOption('edad_avanzada')
  await page.getByRole('button', { name: 'Volver a ingresar' }).first().click()
  const guardado = page.waitForResponse(guardo(200))
  await reingresar(page)
  await guardado
  const caso = await r.guardado() as unknown as Borrador
  expect(caso.borrador.fields['carga.datos'].prestacion).toBe('edad_avanzada')
  r.nota = 'Retomó el caso desde el servidor. El cambio hecho con la sesión vencida se guardó al reingresar.'
})

test('R2 · dos sesiones sobre el mismo caso', async ({ page, recorrido }) => {
  const r = await recorrido('R2')
  await ingresar(page, '/caso')
  await r.cargar()
  await r.guardar()
  await page.getByRole('button', { name: /^1\b.*Datos|Datos del caso/ }).first().click()
  const otra = await r.otraSesion()
  await r.ir('Carga del caso', otra)
  await otra.getByRole('button', { name: /^1\b.*Datos|Datos del caso/ }).first().click()

  const suya = otra.waitForResponse(guardo(200))
  await otra.getByRole('main').getByLabel(/^Sexo a efectos/).selectOption('mujer')
  await suya
  const choque = page.waitForResponse(guardo(409))
  await page.getByRole('main').getByLabel(/^Prestación/).selectOption('edad_avanzada')
  await choque
  const antes = await r.guardado(otra) as unknown as Borrador
  expect(antes.borrador.fields['carga.datos']).toMatchObject({ prestacion: 'jubilacion_ordinaria', afiliado: { sexo: 'mujer' } })

  await page.getByRole('button', { name: 'Revisar cambios' }).first().click()
  const cambios = page.getByRole('dialog', { name: /cambió en otra sesión/ })
  await expect(cambios.getByRole('row', { name: /Sexo/ })).toContainText('Mujer')
  await cambios.getByRole('button', { name: 'Guardar lo mío aparte' }).click()
  await expect(page.getByText(`Caso guardado: ${r.nombre} (mi versión)`).first()).toBeVisible()
  const despues = await r.guardado(otra) as unknown as Borrador
  expect(despues).toEqual(antes)
  r.nota = `Nadie pisó a nadie: la versión ${antes.version} quedó como estaba y lo propio se guardó aparte.`
  await otra.context().close()
})

test('R3 · respaldo y restauración', async ({ page, recorrido, servidor }) => {
  const r = await recorrido('R3')
  const e = esperado('R3')
  await ingresar(page, '/caso')
  await r.cargar()
  const [haber] = await r.calcular<{ haber_inicial: string }>('Calcular haber inicial', 'haber-inicial')
  r.comparar('haber', e.haber_inicial, haber.haber_inicial)
  await r.guardar()
  const antes = await r.guardado()

  const inicio = Date.now()
  const copia = await servidor.respaldar()
  await servidor.perderYRestaurar(copia)
  const segundos = ((Date.now() - inicio) / 1000).toFixed(1).replace('.', ',')

  // La recuperación cierra las sesiones (T-211): hay que volver a ingresar.
  await ingresar(page)
  expect(await r.guardado()).toEqual(antes)
  await r.reabrir([{ pantalla: 'Haber inicial', importes: [pesos(e.haber_inicial)] }])
  r.nota = `Base borrada y restaurada desde el respaldo en ${segundos} s: mismo caso y constancias válidas, con un nuevo ingreso.`
})
