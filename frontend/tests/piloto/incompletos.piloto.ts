import { caso, esperado, expect, ingresar, pedir, pesos, test } from './pasos'
import { API } from './servidor'

test('I1 · derecho sin servicios', async ({ page, recorrido }) => {
  const r = await recorrido('I1')
  const datos = caso<{ evaluacion: string }>('I1')
  await ingresar(page, '/derecho')
  await r.escribir(page.locator('#derecho-fecha'), datos.evaluacion)
  await r.escribir(page.locator('#derecho-sexo'), datos.sexo)
  await r.escribir(page.locator('#derecho-nacimiento'), datos.nacimiento)
  await r.continuar()
  const [derecho] = await r.calcular<{ resumen: string; alternativas: { prestacion: string; a_confirmar: string[] }[] }>('Evaluar derecho', 'derecho')
  await expect(page.locator('#derecho-veredicto-titulo')).toHaveText(/PUAM.*a confirmar/)
  await expect(page.getByRole('main')).not.toContainText(/califica para|accede a/i)
  const puam = derecho.alternativas.find((a) => a.prestacion === 'puam')
  expect(puam?.a_confirmar.length).toBeGreaterThan(0)
  // Derecho no tiene la barra del caso, pero la evaluación queda igual en el borrador que se guarda solo.
  await expect.poll(async () => {
    const { casos } = await pedir<{ casos: { id: string; modificado: string }[] }>(page, '/v1/casos?limite=100')
    const ultimo = casos.toSorted((a, b) => b.modificado.localeCompare(a.modificado))[0]
    if (!ultimo) return undefined
    const { borrador } = await pedir<{ borrador: { fields: Record<string, { afiliado?: { fecha_nacimiento: string } }> } }>(page, `/v1/casos/${ultimo.id}`)
    return borrador.fields['derecho.solicitud']?.afiliado?.fecha_nacimiento
  }).toBe(datos.nacimiento)
  // El texto propio de la API todavía afirma el derecho (#404): la pantalla lo reemplaza y queda anotado.
  r.nota = /califica para/.test(derecho.resumen)
    ? 'La pantalla dice «a confirmar» y la evaluación se guardó sola. El resumen de la API todavía afirma que «califica» (#404).'
    : 'La pantalla y el resumen de la API piden confirmar las condiciones. La evaluación se guardó sola.'
})

test('I2 · cese equivocado', async ({ page, recorrido }) => {
  const r = await recorrido('I2')
  const datos = caso<{ cese_equivocado: string; alta_equivocada: string }>('I2')
  const e = esperado('I2')
  await ingresar(page, '/caso')
  await r.cargar({ ...datos, cese: datos.cese_equivocado, alta: datos.alta_equivocada })
  const rechazo = page.waitForResponse((res) => res.url() === `${API}/v1/haber-inicial` && res.request().method() === 'POST')
  await page.getByRole('main').getByRole('button', { name: 'Calcular haber inicial' }).click()
  expect((await rechazo).status()).toBe(422)
  await page.getByRole('main').getByRole('button', { name: 'Corregir «Fecha de cese»' }).click()
  const cese = page.getByRole('main').getByLabel(/^Fecha de cese/)
  await expect(cese).toBeFocused()
  await cese.fill(datos.cese)
  await page.getByRole('main').getByLabel(/^Período de alta/).fill(datos.alta)
  await r.continuar()
  await r.continuar()
  await expect(page.getByRole('form', { name: 'Remuneraciones' }).getByText('60 remuneraciones', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Revisar solicitud' }).click()
  const [haber] = await r.calcular<{ haber_inicial: string }>('Calcular haber inicial', 'haber-inicial')
  r.comparar('haber', e.haber_inicial, haber.haber_inicial)
  r.nota = 'El error llevó a «Fecha de cese» y conservó los servicios y las 60 remuneraciones.'
  await r.guardar()
  await r.reabrir([{ pantalla: 'Haber inicial', importes: [pesos(e.haber_inicial)] }])
})

test('I3 · caso antiguo sin solicitud', async ({ page, recorrido }) => {
  const r = await recorrido('I3')
  await ingresar(page, '/caso')
  await r.cargar()
  const [haber] = await r.calcular<{ haber_inicial: string }>('Calcular haber inicial', 'haber-inicial')
  // Como los guardaba una versión anterior: el resultado y los datos, sin la solicitud que lo produjo.
  const { promedio, alta, cese, sexo, nacimiento, servicios } = r.datos
  await pedir(page, '/v1/casos', { method: 'POST', cuerpo: {
    nombre: `${r.nombre} antiguo`, tramite: 'jubilacion_ordinaria',
    borrador: {
      fields: {
        'carga.paso': 3, 'carga.modo': 'simulacion', 'carga.promedio': '',
        'carga.datos': { periodo_alta: alta, fecha_cese: cese, prestacion: 'jubilacion_ordinaria', criterio_actualizacion: 'oficial', afiliado: { sexo, fecha_nacimiento: nacimiento } },
        'carga.servicios': servicios.map((s, id) => ({ ...s, id, tipo: 'dependencia', con_aportes: true })),
        'haber.calculo': { result: haber },
      },
      stages: {},
    },
  } })
  await r.ir('Casos guardados')
  await page.getByRole('button', { name: `Abrir ${r.nombre} antiguo`, exact: true }).click()
  // El caso anterior tiene un resultado sin guardar: la aplicación pregunta antes de dejarlo.
  const salida = page.getByRole('dialog')
  if (await salida.waitFor({ timeout: 3000 }).then(() => true, () => false)) {
    r.nota = 'Antes de abrir otro caso, preguntó por el resultado sin guardar. '
    await salida.getByRole('button', { name: /sin guardar|Descartar/i }).click()
  }
  await page.waitForURL((url) => url.pathname !== '/casos')
  await r.ir('Comparar escenarios')
  await expect(page.getByText('Falta la solicitud completa del haber inicial.')).toBeVisible()
  await expect(page.getByText('Falta el promedio actualizado de la simulación.')).toBeVisible()
  await page.getByRole('link', { name: 'Revisar los datos guardados' }).click()
  // Se recupera lo disponible y se pide lo único que falta.
  await r.campo(/^Promedio actualizado/, promedio!)
  await page.getByRole('button', { name: 'Revisar solicitud' }).click()
  await r.ir('Comparar escenarios')
  const [comparativo] = await r.calcular<{ escenarios: { haber_inicial: string }[] }>('Comparar escenarios', 'comparativo')
  r.comparar('haber del cálculo legal', haber.haber_inicial, comparativo.escenarios[0].haber_inicial)
  r.nota += 'Comparar escenarios pidió la solicitud, conservó los datos y calculó con el promedio agregado.'
})
