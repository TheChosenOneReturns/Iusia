import { esperado, expect, ingresar, pesos, test } from './pasos'

type Haber = {
  haber_inicial: string; haber_sin_topes: string; promedio_actualizado: string; tope_aplicado: string
  componentes: { pbu: string; pc: string; pap: string }; bono_previsional?: { monto: string }
}

for (const id of ['G1', 'G2', 'G3', 'G4', 'G5']) {
  test(`${id} · haber inicial`, async ({ page, recorrido }) => {
    const r = await recorrido(id)
    const e = esperado(id)
    await ingresar(page, '/caso')
    await r.cargar()
    const [haber] = await r.calcular<Haber>('Calcular haber inicial', 'haber-inicial')
    r.comparar('promedio', e.promedio_actualizado, haber.promedio_actualizado)
    r.comparar('PBU', e.pbu, haber.componentes.pbu)
    r.comparar('PC', e.pc, haber.componentes.pc)
    r.comparar('PAP', e.pap, haber.componentes.pap)
    r.comparar('haber', e.haber_inicial, haber.haber_inicial)
    r.comparar('tope', e.tope, haber.tope_aplicado)
    r.comparar('bono', e.bono, haber.bono_previsional?.monto)
    await expect(page.getByRole('region', { name: 'Haber inicial bruto informado' })).toContainText(pesos(e.haber_inicial))
    await r.guardar()
    await r.reabrir([{ pantalla: 'Haber inicial', importes: [e.haber_inicial, e.pbu, e.pap].map(pesos) }])
  })
}

test('G6 · comparación de criterios', async ({ page, recorrido }) => {
  const r = await recorrido('G6')
  const e = esperado<Record<string, string>>('G6') as unknown as Record<'oficial' | 'judicial_isbic', Record<string, string>>
  await ingresar(page, '/caso')
  await r.cargar()
  await page.getByRole('checkbox', { name: 'Comparar criterio oficial y judicial ISBIC con esta historia laboral' }).check()
  const respuestas = await r.calcular<Haber>('Calcular haber inicial', 'haber-inicial', 2)
  const importes = respuestas.map((h) => h.haber_inicial).sort()
  r.comparar('haber oficial', e.oficial.haber_inicial, importes[0])
  r.comparar('haber ISBIC', e.judicial_isbic.haber_inicial, importes[1])
  await page.getByRole('tab', { name: 'Importes', exact: true }).click()
  const total = page.getByRole('table', { name: 'Importes para la misma historia laboral' }).getByRole('row', { name: /^Haber inicial bruto/ })
  await expect(total.getByRole('cell')).toHaveText([pesos(e.oficial.haber_inicial), pesos(e.judicial_isbic.haber_inicial)])
  await r.guardar()
  await r.reabrir([{ pantalla: 'Haber inicial', importes: [pesos(e.oficial.haber_inicial)] }])
})
