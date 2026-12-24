import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CaseWizard } from '../../src/features/caso/CaseWizard'
import { serviceSchema, type PayInput, type ServiceInput } from '../../src/features/caso/caseDraft'
import { normalizarCategoriaSicam, validarVigenciaCategoria } from '../../src/features/caso/catalogoAutonomos'
import { conOrigen, procedencia, textoFuente } from '../../src/features/caso/certificados'
import {
  aplicarPropuestasSicam,
  combinarLecturasSicam,
  conciliarSicam,
  leerSicam,
  pareceSicam,
} from '../../src/features/caso/sicam'
import { DerechoPage } from '../../src/features/derecho/DerechoPage'
import { CaseStore, CaseStoreContext } from '../../src/lib/caso/caseStore'
import { separar, unir } from '../../src/lib/casos/resultados'
import { lecturaFicticia } from './historiaFicticia'

const leer = vi.hoisted(() => vi.fn())
vi.mock('../../src/lib/documentos/leerDocumento', () => ({ leerDocumento: leer, ReadingError: class extends Error {} }))
vi.mock('../../src/lib/documentos/original', () => ({ Original: class {
  dibujar = async () => document.createElement('canvas')
  cerrar = vi.fn()
} }))
vi.mock('../../src/api/client', async (original) => ({
  ...await original<typeof import('../../src/api/client')>(),
  apiEnv: { mode: 'mock' },
  apiClient: { GET: vi.fn(async () => ({})), POST: vi.fn() },
}))

const lineas = (...textos: string[]) => textos.map((text, i) => ({ page: 1, text, ...(i >= 0 ? {} : {}) }))
const archivo = (nombre = 'sicam-privado.pdf') => new File(['%PDF'], nombre, { type: 'application/pdf' })

const sicamRevista = {
  lines: lineas(
    'AFIP - SICAM - F. 558/A',
    'CUIL 20-00000000-1 APELLIDO Y NOMBRE PERSONA FICTICIA',
    'Situación de Revista',
    '01/1990 a 12/1992 Cat. A Ley 24.476',
    '01/1998 a 12/1999 Cat. A Renuncia Ley 25.321',
    '01/2008 a 12/2010 Cat. II',
    '01/2015 a 12/2016 Cat. II',
  ),
  paginas: [{ giro: 0, numero: 1 }],
  problems: [],
}

const sicamDeuda = {
  lines: lineas(
    'ARCA - SICAM - F. 558/C',
    'Detalle de Deuda',
    '01/1990 a 12/1992 Regularizado Ley 24.476',
    '01/2015 a 12/2016 Deuda impaga 185.420,50',
    'Historia de Pagos',
    '01/2008 a 12/2010 Pagado 12.300,00',
  ),
  paginas: [{ giro: 0, numero: 1 }],
  problems: [],
}

const sicamCombinado = {
  lines: [
    ...sicamRevista.lines,
    ...sicamDeuda.lines.map((l) => ({ ...l, page: 2 })),
  ],
  paginas: [{ giro: 0, numero: 1 }, { giro: 0, numero: 2 }],
  problems: [],
}

function montarWizard(store: CaseStore) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <CaseStoreContext value={store}>
        <MemoryRouter><CaseWizard onCalculated={vi.fn()} /></MemoryRouter>
      </CaseStoreContext>
    </QueryClientProvider>,
  )
}

function montarDerecho(store: CaseStore) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <CaseStoreContext value={store}>
        <MemoryRouter><DerechoPage /></MemoryRouter>
      </CaseStoreContext>
    </QueryClientProvider>,
  )
}

beforeEach(() => leer.mockReset().mockResolvedValue(sicamCombinado))

describe('E2-06 · Catálogo histórico de autónomos y monotributo (T11)', () => {
  it('normaliza categorías históricas, Decreto 1866/2006 y Monotributo', () => {
    expect(normalizarCategoriaSicam("Cat. B'", '1995-01')).toMatchObject({ clave: "B'", esquema: 'autonomo_historico' })
    expect(normalizarCategoriaSicam('Tabla II Cat III', '2012-06')).toMatchObject({ clave: 'III', esquema: 'autonomo_2007' })
    expect(normalizarCategoriaSicam('10', '2005-01')).toMatchObject({ clave: 'MT-10', esquema: 'monotributo' })
    expect(normalizarCategoriaSicam('Monotributo cat. F', '2018-04')).toMatchObject({ clave: 'MT-F', esquema: 'monotributo' })
  })

  it('desambigua I / I prima antes y desde 03/2007 y alerta cruces de vigencia', () => {
    const pre = normalizarCategoriaSicam('I', '2006-12')
    const post = normalizarCategoriaSicam('I', '2007-03')
    expect(pre?.esquema).toBe('autonomo_historico')
    expect(post?.esquema).toBe('autonomo_2007')
    expect(validarVigenciaCategoria(pre, '2006-01', '2007-06')[0]?.codigo).toBe('cruza_2007')
    expect(validarVigenciaCategoria(normalizarCategoriaSicam('B', '2008-01'), '2008-01', '2008-12')[0]?.codigo).toBe('fuera_vigencia')
    expect(validarVigenciaCategoria(normalizarCategoriaSicam('II', '2006-01'), '2006-01', '2006-12')[0]?.codigo).toBe('fuera_vigencia')
    expect(validarVigenciaCategoria(normalizarCategoriaSicam('MT-10', '1997-01'), '1997-01', '1997-12')[0]?.codigo).toBe('fuera_vigencia')
    expect(validarVigenciaCategoria(null, '2010-01', '2010-12')[0]?.codigo).toBe('sin_categoria')
  })
})

describe('E2-06 · Detección, lectura y conciliación SICAM (B47)', () => {
  it('reconoce SICAM y no confunde Historia Laboral ni Certificación de Servicios (PS 6.2)', () => {
    expect(pareceSicam(sicamRevista.lines)).toBe(true)
    expect(pareceSicam(sicamDeuda.lines)).toBe(true)
    expect(pareceSicam(lecturaFicticia().lines)).toBe(false)
    expect(pareceSicam(lineas('CERTIFICACIÓN DE SERVICIOS Y REMUNERACIONES', 'PS 6.2', 'Servicios desde 01/01/2010 hasta 31/12/2012'))).toBe(false)
  })

  it('extrae Situación de Revista, Deuda/Pagos y formularios sin capturar PII', () => {
    const parsed = leerSicam(sicamCombinado.lines)
    expect(parsed.tieneRevista).toBe(true)
    expect(parsed.tieneDeudaOPagos).toBe(true)
    expect(parsed.formulariosDetectados).toEqual(['F.558/A', 'F.558/C'])
    expect(parsed.revista.map((r) => [r.desde, r.hasta, r.categoria, r.beneficio])).toEqual([
      ['1990-01', '1992-12', 'A', 'ley_24476'],
      ['1998-01', '1999-12', 'A', 'ley_25321'],
      ['2008-01', '2010-12', 'II', 'ninguno'],
      ['2015-01', '2016-12', 'II', 'ninguno'],
    ])
    expect(parsed.deudaOPagos.map((d) => [d.desde, d.hasta, d.estado])).toEqual([
      ['1990-01', '1992-12', 'regularizado'],
      ['2015-01', '2016-12', 'con_deuda'],
      ['2008-01', '2010-12', 'pagado'],
    ])
    expect(JSON.stringify(parsed)).not.toMatch(/20-00000000-1|PERSONA FICTICIA/i)
  })

  it('combina dos archivos SICAM ajustando páginas y líneas', () => {
    const a = leerSicam(sicamRevista.lines)
    const b = leerSicam(sicamDeuda.lines)
    const unido = combinarLecturasSicam(a, b, 1, sicamRevista.lines.length)
    expect(unido.tieneRevista).toBe(true)
    expect(unido.tieneDeudaOPagos).toBe(true)
    expect(unido.deudaOPagos[0].page).toBe(2)
    expect(unido.deudaOPagos[0].lineas?.[0]).toBeGreaterThanOrEqual(sicamRevista.lines.length)
  })

  it('parte un tramo entre meses pagados y con deuda, bloquea deuda impaga y nunca infiere rentas', () => {
    const revista = [{
      id: 'r1', desde: '2010-01', hasta: '2010-12', categoria: 'II', beneficio: 'ninguno' as const, origen: 'leido' as const,
    }]
    const pagos = [
      { id: 'p1', desde: '2010-01', hasta: '2010-06', estado: 'pagado' as const, origen: 'leido' as const },
      { id: 'p2', desde: '2010-07', hasta: '2010-12', estado: 'con_deuda' as const, origen: 'leido' as const },
    ]
    const rentasCargadas: PayInput[] = [{ periodo: '2010-01', monto: '50000', tipo: 'autonomo' }]
    const res = conciliarSicam(revista, pagos, [], rentasCargadas)

    expect(res.propuestas).toHaveLength(2)
    expect(res.propuestas[0]).toMatchObject({
      desdeMes: '2010-01', hastaMes: '2010-06', clasificacion: 'listo_aportes', seleccionInicial: true, mesesConRentaCargada: 1, mesesSinRenta: 5,
    })
    expect(res.propuestas[1]).toMatchObject({
      desdeMes: '2010-07', hastaMes: '2010-12', clasificacion: 'bloqueado_deuda', seleccionInicial: false, soloSinAportes: true,
    })
    expect(res.contadores.mesesSinRentaPorCategoria).toEqual({ II: 5 })

    // Invariante de seguridad: deuda impaga nunca sale con aportes = true
    const filas = aplicarPropuestasSicam(res.propuestas, 2)
    expect(filas[0]).toMatchObject({ desde: '2010-01-01', hasta: '2010-06-30', tipo: 'autonomo', con_aportes: true })
    expect(filas[1]).toMatchObject({ desde: '2010-07-01', hasta: '2010-12-31', tipo: 'autonomo', con_aportes: false })
  })

  it('detecta prescripción, renuncia, moratoria fuera de tope, cruce 03/2007 en categoría I, falta de pagos y superposiciones', () => {
    const revista = [
      { id: 'r1', desde: '1994-01', hasta: '1994-03', categoria: 'A', beneficio: 'ley_24476' as const, origen: 'manual' as const },
      { id: 'r2', desde: '2000-01', hasta: '2000-06', categoria: 'B', beneficio: 'prescripcion_14236' as const, origen: 'manual' as const },
      { id: 'r3', desde: '2009-01', hasta: '2009-06', categoria: 'II', beneficio: 'ninguno' as const, origen: 'manual' as const },
      { id: 'r4', desde: '2006-01', hasta: '2007-06', categoria: 'I', beneficio: 'ninguno' as const, origen: 'manual' as const },
    ]
    const pagos = [
      { id: 'p4', desde: '2006-01', hasta: '2007-06', estado: 'pagado' as const, origen: 'manual' as const },
    ]
    const existentes: ServiceInput[] = [
      { desde: '2009-01-01', hasta: '2009-03-31', tipo: 'dependencia', con_aportes: true },
      { desde: '2009-04-01', hasta: '2009-06-30', tipo: 'autonomo', con_aportes: true },
    ]
    const res = conciliarSicam(revista, pagos, existentes, [])
    expect(res.propuestas.find((p) => p.desdeMes === '1994-01')?.clasificacion).toBe('revisar')
    expect(res.propuestas.find((p) => p.desdeMes === '2000-01')).toMatchObject({ clasificacion: 'excluido_beneficio', soloSinAportes: true })
    expect(res.propuestas.find((p) => p.desdeMes === '2009-01')?.superposicionDependencia).toBe(true)
    expect(res.propuestas.find((p) => p.desdeMes === '2009-04')?.superposicionAutonomo).toBe(true)
    const cruce2007 = res.propuestas.find((p) => p.desdeMes === '2006-01')
    expect(cruce2007?.clasificacion).toBe('revisar')
    expect(cruce2007?.motivos.some((m) => /03\/2007/.test(m) && /1866\/2006/.test(m))).toBe(true)

    const sinPagos = conciliarSicam(revista.slice(0, 3), [], existentes, [])
    expect(sinPagos.contadores.faltaDeudaOPagos).toBe(true)

    const filas = aplicarPropuestasSicam(res.propuestas, 3)
    expect(filas.find((f) => f.desde === '2000-01-01')?.con_aportes).toBe(false)
    expect(textoFuente(procedencia(filas[2]).origen)).toContain('SICAM (ARCA)')
  })
})

describe('E2-06 · Integración UI, privacidad y persistencia', () => {
  it('en CaseWizard cancela sin mutar y al confirmar guarda procedencia SICAM sin PII ni rentas inventadas', async () => {
    const store = new CaseStore()
    store.load({ 'carga.paso': 1, 'carga.servicios': [] })
    const vista = montarWizard(store)
    const antes = store.snapshot()

    await userEvent.upload(screen.getByLabelText('Archivos SICAM'), archivo('juan-perez-sicam.pdf'))
    let d = within(await screen.findByRole('dialog', { name: /Cotejar SICAM/ }))
    expect(d.getByText(/Qué falta para usar estos períodos/)).toBeVisible()
    expect(d.getByText(/Iusia no las infiere sin fuente/)).toBeVisible()
    expect(d.getByRole('button', { name: /Agregar períodos elegidos \(2\)/ })).toBeDisabled()

    await userEvent.click(d.getByRole('button', { name: 'Cancelar' }))
    await screen.findByText(/Cotejo SICAM cancelado/)
    expect(store.snapshot()).toEqual(antes)

    await userEvent.upload(screen.getByLabelText('Archivos SICAM'), archivo('juan-perez-sicam.pdf'))
    d = within(await screen.findByRole('dialog', { name: /Cotejar SICAM/ }))
    await userEvent.click(d.getByRole('checkbox', { name: /Revisé la Situación de Revista/ }))
    await userEvent.click(d.getByRole('button', { name: /Agregar períodos elegidos \(2\)/ }))
    vista.unmount()

    const borradorJson = JSON.stringify(separar(store.snapshot()).borrador)
    expect(borradorJson).not.toMatch(/20-00000000-1|PERSONA FICTICIA|juan-perez|185\.420|12\.300|\.pdf/i)

    const copia = new CaseStore()
    copia.restore(unir(JSON.parse(borradorJson), {}))
    const filas = copia.get<ServiceInput[]>('carga.servicios')
    expect(filas).toHaveLength(2)
    expect(copia.get<PayInput[]>('carga.remuneraciones')).toEqual([])
    expect(procedencia(filas[0]).origen).toMatchObject({ fuente: 'sicam', categoria: 'A', beneficio: 'ley_24476', estado_pago: 'regularizado' })
    expect(procedencia(filas[1]).origen).toMatchObject({ fuente: 'sicam', categoria: 'II', estado_pago: 'pagado' })
    for (const s of filas) {
      expect(serviceSchema.parse(s)).not.toHaveProperty('procedencia')
    }

    montarWizard(copia)
    expect(screen.getAllByText(/SICAM \(ARCA\)/).length).toBeGreaterThanOrEqual(2)
  })

  it('permite sumar un segundo archivo dentro del diálogo y editar un tramo reiniciando confirmación', async () => {
    leer.mockResolvedValueOnce(sicamRevista).mockResolvedValueOnce(sicamDeuda)
    const store = new CaseStore()
    store.load({ 'carga.paso': 1, 'carga.servicios': [] })
    montarWizard(store)

    await userEvent.upload(screen.getByLabelText('Archivos SICAM'), archivo('revista.pdf'))
    const d = within(await screen.findByRole('dialog', { name: /Cotejar SICAM/ }))
    expect(d.getByText(/Falta el Detalle de Deuda o la Historia de Pagos/)).toBeVisible()

    await userEvent.upload(d.getByLabelText('Sumar otro archivo SICAM'), archivo('deuda.pdf'))
    await d.findByText(/Se sumó el archivo/)
    expect(d.getByRole('button', { name: /Agregar períodos elegidos \(2\)/ })).toBeDisabled()

    await userEvent.click(d.getByRole('checkbox', { name: /Revisé la Situación de Revista/ }))
    expect(d.getByRole('button', { name: /Agregar períodos elegidos \(2\)/ })).toBeEnabled()

    // Editar un tramo leído en la pestaña Situación de Revista debe marcarlo corregido y reiniciar confirmación
    await userEvent.click(d.getByRole('tab', { name: /Situación de Revista/ }))
    const catSelects = d.getAllByLabelText('Categoría / código')
    await userEvent.selectOptions(catSelects[2], 'III')
    await userEvent.click(d.getByRole('tab', { name: /Cotejo y propuestas/ }))
    expect(d.getByRole('checkbox', { name: /Revisé la Situación de Revista/ })).not.toBeChecked()
    expect(d.getAllByText('Leído y corregido').length).toBeGreaterThanOrEqual(1)
  })

  it('permite carga manual sin archivo y deriva SICAM desde HistoryDocumentInput en DerechoPage', async () => {
    const store = new CaseStore()
    store.load({ 'carga.servicios': [conOrigen({ id: 1, desde: '2008-01-01', hasta: '2008-06-30', tipo: 'dependencia', con_aportes: true }, { fuente: 'manual' })] })
    montarDerecho(store)

    // Carga manual
    await userEvent.click(screen.getByRole('button', { name: 'Revisar 1 servicio' }))
    await userEvent.click(screen.getByRole('button', { name: 'Cargar SICAM a mano' }))
    let d = within(await screen.findByRole('dialog', { name: /Cotejar SICAM/ }))
    await userEvent.click(d.getByRole('tab', { name: /Situación de Revista/ }))
    await userEvent.click(d.getByRole('button', { name: 'Agregar tramo' }))
    fireEvent.change(d.getByLabelText('Desde (mes)'), { target: { value: '2008-01' } })
    fireEvent.change(d.getByLabelText('Hasta (mes)'), { target: { value: '2008-12' } })
    await userEvent.selectOptions(d.getByLabelText('Categoría / código'), 'II')
    await userEvent.click(d.getByRole('tab', { name: /Pagos y deuda/ }))
    await userEvent.click(d.getByRole('button', { name: 'Agregar registro' }))
    fireEvent.change(d.getByLabelText('Desde (mes)'), { target: { value: '2008-01' } })
    fireEvent.change(d.getByLabelText('Hasta (mes)'), { target: { value: '2008-12' } })
    await userEvent.click(d.getByRole('tab', { name: /Cotejo y propuestas/ }))
    expect(d.getByText(/Simultáneo con relación de dependencia/)).toBeVisible()
    await userEvent.click(d.getByRole('checkbox', { name: /Revisé la Situación de Revista/ }))
    await userEvent.click(d.getByRole('button', { name: /Agregar períodos elegidos/ }))
    expect(store.get<ServiceInput[]>('carga.servicios')).toHaveLength(3)

    // Derivación automática desde HistoryDocumentInput
    await userEvent.click(screen.getByRole('button', { name: 'Importar otra' }))
    await userEvent.upload(screen.getByLabelText('Elegir el archivo'), archivo('sicam-desde-historia.pdf'))
    d = within(await screen.findByRole('dialog', { name: /Cotejar SICAM/ }))
    expect(d.getByText(/F\. 558\/A|F\.558\/A/)).toBeVisible()
    await userEvent.click(d.getByRole('button', { name: 'Cancelar' }))
  })
})
