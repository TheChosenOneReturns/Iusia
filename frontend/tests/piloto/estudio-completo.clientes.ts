import type { Page } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { CUENTA, esperado, expect, ingresar, pedir, persona, pesos, sumar, test } from './pasos'
import { API, WEB } from './servidor'

/**
 * Ensayo de E4-08, el piloto de estudio: el recorrido entero de `docs/plan-maestro/piloto-estudio-e4-08.md`, desde la
 * pantalla y con cuatro cuentas. Lo hacen dos personas habilitadas; una tercera y alguien de otro estudio no ven nada.
 * No mide a una persona: los segundos sirven para comparar corridas.
 */
const CLIENTE = 'Piloto Ficticio, Juan'
const TAREA = 'Proyectar la movilidad y entregar el resumen'
const BRUNO = persona('Bruno Ficticio', 'bruno.piloto@ejemplo.test')
const ELENA = persona('Elena Ficticia', 'elena.piloto@ejemplo.test')
const ANA = persona('Ana Ajena', 'ana.piloto@ejemplo.test')
interface CasoApi { id: string; nombre: string; version: number; cliente: { id: string } | null; resultados: Record<string, unknown> }

const abrirMenu = (page: Page, destino: string) => page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: destino, exact: true }).click()

test('un caso pasa de una persona a otra hasta la entrega, y quien no tiene acceso no ve nada', async ({ page: laura, browser, servidor, recorrido }) => {
  test.setTimeout(180_000)
  const tiempos: string[] = []
  async function paso<T>(nombre: string, hacer: () => Promise<T>) {
    const inicio = Date.now()
    const valor = await test.step(nombre, hacer)
    tiempos.push(`${((Date.now() - inicio) / 1000).toFixed(1).padStart(5)} s  ${nombre}`)
    return valor
  }
  const r = await recorrido('G1')
  const haber = pesos(esperado('G1').haber_inicial)
  await laura.addInitScript(() => { window.print = () => undefined })

  await paso('0. Un caso que ya existía, sin cliente', async () => {
    await ingresar(laura, '/caso')
    await r.cargar()
    await r.calcular('Calcular haber inicial', 'haber-inicial')
    await r.guardar()
  })
  const { id } = await r.guardado()
  const ver = (page: Page) => pedir<CasoApi>(page, `/v1/casos/${id}`)
  const alPrincipio = await ver(laura)
  const bruno = await sumar(laura, browser, servidor, BRUNO)
  const elena = await sumar(laura, browser, servidor, ELENA)
  await bruno.addInitScript(() => { window.print = () => undefined })
  const ana = await (await browser.newContext({ reducedMotion: 'reduce' })).newPage()
  await ana.goto(`${WEB}/crear-cuenta`)
  await ana.getByLabel('Nombre y apellido').fill(ANA.nombre)
  await ana.getByLabel('Correo').fill(ANA.correo)
  await ana.getByLabel('Contraseña', { exact: true }).fill(ANA.contrasena)
  await ana.getByRole('checkbox').check()
  // El registro ya tiene el enlace de la primera cuenta: hay que esperar el suyo.
  const anterior = await servidor.enlace('/verificar')
  await ana.getByRole('button', { name: 'Crear la cuenta', exact: true }).click()
  await expect.poll(() => servidor.enlace('/verificar')).not.toBe(anterior)
  await ana.goto(await servidor.enlace('/verificar'))
  await ana.waitForURL((url) => url.pathname !== '/verificar', { timeout: 15_000 })

  const clienteId = await paso('1. Un cliente con dos asuntos: el que ya existía y uno nuevo', async () => {
    await abrirMenu(laura, 'Clientes')
    await laura.getByRole('button', { name: 'Nuevo cliente' }).click()
    const alta = laura.getByRole('dialog', { name: 'Nuevo cliente' })
    await alta.getByLabel('Nombre').fill(CLIENTE)
    await alta.getByRole('button', { name: 'Crear cliente' }).click()
    await laura.getByRole('button', { name: 'Vincular un caso' }).click()
    const vincular = laura.getByRole('dialog', { name: 'Vincular casos' })
    await vincular.getByRole('checkbox', { name: new RegExp(r.nombre) }).check()
    await vincular.getByRole('button', { name: 'Vincular', exact: true }).click()
    const suyos = laura.getByRole('table', { name: `Casos de ${CLIENTE}` })
    await expect(suyos.locator('tbody tr')).toHaveCount(1)
    const ficha = laura.url()
    await laura.getByRole('button', { name: 'Nuevo caso' }).click()
    const creado = laura.waitForResponse((resp) => resp.url() === `${API}/v1/casos` && resp.request().method() === 'POST')
    await laura.getByLabel('Fecha de nacimiento').fill('1961-05-20')
    expect((await creado).status()).toBe(201)
    await laura.goto(ficha)
    await expect(suyos.locator('tbody tr')).toHaveCount(2)
    return ficha.split('/').pop()!
  })
  // Vincularlo no lo reconstruye: los resultados son los mismos.
  expect((await ver(laura)).resultados).toEqual(alPrincipio.resultados)

  await paso('2. Reservarlo, dar acceso y dejar la tarea', async () => {
    await laura.getByRole('table', { name: `Casos de ${CLIENTE}` }).getByRole('link', { name: r.nombre, exact: true }).click()
    const panel = laura.getByRole('region', { name: 'Quién puede verlo y cambiarlo' })
    await panel.getByRole('button', { name: 'Reservar' }).click()
    await laura.getByRole('dialog', { name: '¿Reservar este caso?' }).getByRole('button', { name: 'Reservar', exact: true }).click()
    await panel.getByLabel(`Acceso de ${BRUNO.nombre}`).selectOption('edicion')
    await expect(laura.getByText(`${BRUNO.nombre}: lo ve y lo cambia`)).toBeVisible()
    await laura.getByRole('button', { name: 'Nueva tarea' }).click()
    const dialogo = laura.getByRole('dialog', { name: 'Nueva tarea' })
    await dialogo.getByLabel('Qué hay que hacer').fill(TAREA)
    await dialogo.getByLabel('Responsable').selectOption({ label: BRUNO.nombre })
    const { hoy } = await pedir<{ hoy: string }>(laura, '/v1/tareas')
    await dialogo.getByLabel(/^Vence el/).fill(hoy)
    await dialogo.getByLabel('De dónde sale la fecha').selectOption({ label: 'La eligió el estudio' })
    await expect(dialogo.getByLabel('Responsable').getByRole('option', { name: ELENA.nombre })).toHaveCount(0)
    await dialogo.getByRole('button', { name: 'Crear tarea' }).click()
    await expect(dialogo).toHaveCount(0)
  })

  await paso('3. La otra persona retoma desde la agenda', async () => {
    await bruno.goto(`${WEB}/inicio`)
    await bruno.getByRole('link', { name: '1 tarea para hoy' }).click()
    await bruno.getByRole('region', { name: /^Para hoy/ }).getByRole('link', { name: r.nombre, exact: true }).click()
    await expect(bruno.getByText(`Cliente: ${CLIENTE}`)).toBeVisible()
    await bruno.getByRole('button', { name: /Ver resultado/ }).click()
    await expect(bruno.getByRole('main')).toContainText(haber)
  })

  const movido = await paso('4. Sigue el cálculo donde quedó y guarda', async () => {
    r.page = bruno
    await bruno.getByRole('main').getByRole('link', { name: 'Proyectar con movilidad' }).click()
    await r.campo(/^Período final/, '2026-12')
    const [movilidad] = await r.calcular<{ haber_final: string }>('Calcular movilidad', 'movilidad')
    await r.guardar()
    return pesos(movilidad.haber_final)
  })

  const version = await paso('5. Entrega el resumen para el cliente', async () => {
    await bruno.getByRole('button', { name: 'Entregar', exact: true }).click()
    await bruno.getByRole('button', { name: 'Entregar el expediente' }).click()
    const panel = bruno.getByRole('dialog', { name: 'Entregar' })
    await panel.getByRole('radio', { name: 'Resumen para el cliente' }).check()
    await panel.getByRole('button', { name: 'Ver el resumen para imprimir' }).click()
    await bruno.waitForURL('**/entrega?documento=resumen')
    await expect(bruno.getByRole('main')).toContainText(movido)
    // En las palabras de quien lo recibe.
    await expect(bruno.getByRole('region', { name: 'Qué se tuvo en cuenta' })).toHaveText(/Años de aportes: 30 o más, sin contar los de moratoria/)
    const codigo = /[0-9A-Z]{4}-[0-9A-Z]{4}/.exec(await bruno.getByText(/^.*Versión del cálculo: /).first().innerText())![0]
    const anotada = bruno.waitForResponse((resp) => resp.url() === `${API}/v1/casos/${id}/entregas` && resp.request().method() === 'POST')
    await bruno.getByRole('button', { name: 'Imprimir o guardar PDF' }).click()
    expect((await anotada).status()).toBe(201)
    return codigo
  })

  await paso('6. Marca la tarea como hecha', async () => {
    await abrirMenu(bruno, 'Agenda')
    await bruno.getByRole('checkbox', { name: `Hecha: ${TAREA}` }).check()
    await expect(bruno.getByText(`La hizo ${BRUNO.nombre}`, { exact: false })).toBeVisible()
  })

  await paso('7. El titular ve qué se entregó, quién y con qué versión', async () => {
    await laura.goto(`${WEB}/casos`)
    await laura.getByRole('button', { name: /Entregados en 30 días/ }).click()
    await laura.getByRole('table', { name: 'Casos del estudio' }).getByRole('link', { name: r.nombre, exact: true }).click()
    const entregas = laura.getByRole('region', { name: 'Entregas' })
    await expect(entregas.getByText('Resumen para el cliente, impreso o en PDF')).toBeVisible()
    await expect(entregas.getByText('Del último cálculo')).toBeVisible()
    await expect(entregas.getByText(new RegExp(`${BRUNO.nombre}.*Versión ${version}`))).toBeVisible()
    await laura.getByText('Hechas (1)').click()
    await expect(laura.getByText(`La hizo ${BRUNO.nombre}`, { exact: false })).toBeVisible()
  })

  const enlace = await paso('8. Abre el mismo informe, con los mismos importes', async () => {
    await laura.getByRole('region', { name: 'Entregas' }).getByRole('link', { name: /^Abrir Resumen para el cliente/ }).click()
    await expect(laura.getByRole('heading', { level: 1, name: /^Lo entregado el / })).toBeVisible()
    await expect(laura.getByText(new RegExp(`Lo generó ${BRUNO.nombre}`))).toContainText(version)
    const hoja = laura.locator('.hoja-resumen')
    for (const dato of [version, haber, movido, r.nombre]) await expect(hoja).toContainText(dato)
    return new URL(laura.url()).pathname
  })

  await paso('9. Sin acceso no hay nada: ni en las listas ni con la dirección', async () => {
    const { constancias } = await pedir<{ constancias: { id: string; codigo_verificacion: string }[] }>(laura, `/v1/casos/${id}/constancias`)
    expect(constancias.length).toBeGreaterThan(0)
    for (const [page, cuenta] of [[elena, ELENA], [ana, ANA]] as const) {
      await page.goto(`${WEB}/casos/${id}`)
      await expect(page.getByRole('alert'), cuenta.nombre).toContainText('No encontramos ese caso')
      // El enlace a lo entregado tampoco abre, ni dice de quién era.
      await page.goto(`${WEB}${enlace}`)
      await expect(page.getByRole('alert'), cuenta.nombre).toContainText('No encontramos ese caso')
      await expect(page.getByText(CLIENTE)).toHaveCount(0)
      await page.goto(`${WEB}/casos`)
      await expect(page.getByText(r.nombre)).toHaveCount(0)
      await page.goto(`${WEB}/agenda`)
      await expect(page.getByRole('heading', { level: 1, name: 'Agenda' })).toBeVisible()
      await expect(page.getByText(TAREA)).toHaveCount(0)
      const rutas = ['', '/accesos', '/constancias', '/tareas', '/entregas', enlace.replace(`/casos/${id}`, ''), `/constancias/${constancias[0].id}`, `/constancias/${constancias[0].id}/documento?formato=pdf`]
      for (const ruta of rutas) await expect(pedir(page, `/v1/casos/${id}${ruta}`), `${cuenta.nombre} ${ruta}`).rejects.toThrow(/NO_ENCONTRADO/)
    }
    // La ficha del cliente es del estudio: Elena la ve sin el caso reservado, y Ana no la ve.
    await elena.goto(`${WEB}/clientes/${clienteId}`)
    await expect(elena.getByRole('table', { name: `Casos de ${CLIENTE}` }).locator('tbody tr')).toHaveCount(1)
    await ana.goto(`${WEB}/clientes/${clienteId}`)
    await expect(ana.getByRole('alert')).toContainText(/No encontramos/)
    // El código de la constancia lo comprueba cualquiera, sin que diga de quién es ni cuánto da.
    await ana.goto(`${WEB}/verificacion/${constancias[0].codigo_verificacion}`)
    await expect(ana.getByText('La constancia es auténtica')).toBeVisible()
    const publico = await ana.getByRole('main').innerText()
    for (const dato of [CLIENTE, r.nombre, haber, movido, CUENTA.nombre]) expect(publico).not.toContain(dato)
  })

  await paso('10. Se retira el acceso y el caso deja de verse', async () => {
    await laura.goto(`${WEB}/casos/${id}`)
    await laura.getByRole('region', { name: 'Quién puede verlo y cambiarlo' }).getByLabel(`Acceso de ${BRUNO.nombre}`).selectOption('ninguno')
    await expect(laura.getByText(`${BRUNO.nombre}: no lo ve`)).toBeVisible()
    await bruno.goto(`${WEB}/casos/${id}`)
    await expect(bruno.getByRole('alert')).toContainText('No encontramos ese caso')
    await bruno.getByRole('link', { name: 'Volver a los casos' }).click()
    await expect(bruno.getByRole('heading', { level: 1, name: /Casos/ })).toBeVisible()
    await expect(bruno.getByText(r.nombre)).toHaveCount(0)
    // Lo que hizo queda en el expediente, a su nombre.
    const { entregas } = await pedir<{ entregas: { por: { nombre: string } }[] }>(laura, `/v1/casos/${id}/entregas`)
    expect(entregas.map(({ por }) => por.nombre)).toEqual([BRUNO.nombre])
  })
  // La guía para las personas promete estos importes.
  const guia = readFileSync(new URL('../../../docs/plan-maestro/piloto-estudio-e4-08.md', import.meta.url), 'utf8')
  for (const importe of [haber, movido]) expect(guia.replace(/\s/g, ' ')).toContain(importe.replace(/\s/g, ' '))
  console.log(`\nEnsayo del piloto de estudio\n${tiempos.join('\n')}\n`)

  // Los demás recorridos usan el mismo estudio: queda como estaba.
  const { casos } = await pedir<{ casos: CasoApi[] }>(laura, `/v1/casos?cliente=${clienteId}`)
  for (const caso of casos) {
    await pedir(laura, `/v1/casos/${caso.id}/archivo`, { method: 'POST' })
    await pedir(laura, `/v1/casos/${caso.id}`, { method: 'DELETE' })
  }
  await pedir(laura, `/v1/clientes/${clienteId}`, { method: 'DELETE' })
  const { integrantes } = await pedir<{ integrantes: { id: string; correo: string }[] }>(laura, '/v1/estudio/integrantes')
  for (const { id: persona, correo } of integrantes) if ([BRUNO.correo, ELENA.correo].includes(correo)) await pedir(laura, `/v1/estudio/integrantes/${persona}`, { method: 'DELETE' })
  for (const page of [bruno, elena, ana]) await page.context().close()
  // El servidor deja crear 10 cuentas por hora desde una misma conexión y todos los recorridos juntos crean 11.
  await servidor.apagar()
  await servidor.encender()
})
