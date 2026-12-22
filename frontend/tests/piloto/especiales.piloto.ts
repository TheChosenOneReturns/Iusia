import { caso, esperado, expect, ingresar, pesos, test } from './pasos'

type Especial = { haber_inicial: string; regimen_especial: Record<string, string>; regimen_diferencial: Record<string, string> }

test('E1 · docente', async ({ page, recorrido }) => {
  const r = await recorrido('E1')
  const datos = caso<{ remuneracion_cargo: string; anios_docentes: number; anios_frente_a_alumnos: number }>('E1')
  const e = esperado('E1')
  await ingresar(page, '/caso')
  await r.cargar(undefined, {
    datos: async () => {
      await page.getByText('Régimen de jubilación').click()
      await r.escribir(page.getByRole('combobox', { name: 'Régimen', exact: true }), 'docente')
    },
    regimen: async () => {
      await r.campo(/^Años de servicios en el régimen/, String(datos.anios_docentes))
      await r.campo(/^Años frente a alumnos/, String(datos.anios_frente_a_alumnos))
      await r.campo(/^Remuneración del cargo/, datos.remuneracion_cargo)
    },
  })
  const [haber] = await r.calcular<Especial>('Calcular haber inicial', 'haber-inicial')
  r.comparar('haber general', e.haber_general, haber.regimen_especial.haber_general)
  r.comparar('suplemento', e.suplemento, haber.regimen_especial.suplemento)
  r.comparar('haber', e.haber_inicial, haber.haber_inicial)
  await r.guardar()
  await r.reabrir([{ pantalla: 'Haber inicial', importes: [e.haber_inicial, e.suplemento].map(pesos) }])
})

test('E2 · minas subterráneas', async ({ page, recorrido }) => {
  const r = await recorrido('E2')
  const e = esperado('E2')
  await ingresar(page, '/caso')
  await r.cargar(undefined, {
    servicios: async () => {
      const actividad = page.getByLabel(/^Actividad del régimen/)
      await actividad.click()
      await actividad.fill('socavon')
      await page.getByRole('listbox', { name: 'Catálogo de actividades' }).getByRole('option', { name: /^Minas subterráneas/ }).click()
    },
  })
  const [haber] = await r.calcular<Especial>('Calcular haber inicial', 'haber-inicial')
  r.comparar('años equivalentes', e.anios_equivalentes, haber.regimen_diferencial.anios_equivalentes)
  r.comparar('edad exigida', e.edad_exigida, haber.regimen_diferencial.edad_exigida)
  r.comparar('haber', e.haber_inicial, haber.haber_inicial)
  await r.guardar()
  await r.reabrir([{ pantalla: 'Haber inicial', importes: [pesos(e.haber_inicial), '30,60', '54,20'] }])
})

test('E3 · pensión con prorrata', async ({ page, recorrido }) => {
  const r = await recorrido('E3')
  const datos = caso<{ fallecimiento: string; haber_causante: string; beneficiarios: { tipo: string; nacimiento?: string }[] }>('E3')
  const e = esperado<{ total_pensiones: string; partes: string[] }>('E3')
  await ingresar(page, '/pension')
  await r.campo(/^Período de alta/, datos.alta)
  await r.campo(/^Fecha de fallecimiento/, datos.fallecimiento)
  await r.campo(/^Haber al fallecimiento/, datos.haber_causante)
  for (const [i, b] of datos.beneficiarios.entries()) {
    if (i > 0) await page.getByRole('button', { name: 'Agregar beneficiario' }).click()
    const ficha = page.getByRole('group', { name: `Beneficiario ${i + 1}`, exact: true })
    await r.escribir(ficha.getByLabel(/^Vínculo/), b.tipo)
    if (b.nacimiento) await r.escribir(ficha.getByLabel(/^Fecha de nacimiento/), b.nacimiento)
  }
  const [pension] = await r.calcular<{ total_pensiones: string; beneficiarios: { haber: string }[] }>('Calcular pensión', 'pension')
  r.comparar('total', e.total_pensiones, pension.total_pensiones)
  for (const [i, parte] of e.partes.entries()) r.comparar(`beneficiario ${i + 1}`, parte, pension.beneficiarios[i].haber)
  await expect(page.getByRole('region', { name: 'Total de pensiones' })).toContainText(pesos(e.total_pensiones))
  await r.guardar()
  await r.reabrir([{ pantalla: 'Pensión por fallecimiento', importes: [e.total_pensiones, e.partes[0], e.partes[1]].map(pesos) }])
})
