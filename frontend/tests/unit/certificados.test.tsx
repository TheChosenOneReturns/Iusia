import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CaseWizard } from '../../src/features/caso/CaseWizard'
import { serviceSchema } from '../../src/features/caso/caseDraft'
import { conOrigen, editado, leerCertificado, procedencia, resolverCertificado, type Servicio } from '../../src/features/caso/certificados'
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
  apiEnv: { mode: 'mock' }, apiClient: { GET: vi.fn(async () => ({})), POST: vi.fn() },
}))

const archivo = () => new File(['%PDF'], 'persona-identificable.pdf', { type: 'application/pdf' })
const servicios = 'carga.servicios'
const uno = { id: 8, desde: '2010-01-01', hasta: '2012-12-31', tipo: 'dependencia' as const, con_aportes: true }
const anterior = conOrigen(uno, { fuente: 'historia', documento: 1, paginas: [2] })
const lineas = (...textos: string[]) => textos.map((text) => ({ page: 1, text }))
const certificado = {
  lines: lineas('CERTIFICACIÓN DE SERVICIOS Y REMUNERACIONES', 'CUIL 27-00000000-1',
    'EMPLEADOR PRIVADO FICTICIO', 'Servicios desde 01/01/2010 hasta 30/11/2012'),
  paginas: [{ giro: 0, numero: 1 }], problems: [],
}
const iniciar = (filas: Servicio[] = [anterior]) => {
  const store = new CaseStore()
  store.load({ 'carga.paso': 1, [servicios]: filas })
  return store
}
function montar(store: CaseStore) {
  return render(<QueryClientProvider client={new QueryClient()}>
    <CaseStoreContext value={store}><MemoryRouter><CaseWizard onCalculated={vi.fn()} /></MemoryRouter></CaseStoreContext>
  </QueryClientProvider>)
}

async function abrir() {
  await userEvent.upload(screen.getByLabelText('Archivo de certificación'), archivo())
  return within(await screen.findByRole('dialog', { name: 'Contrastar certificado' }))
}

beforeEach(() => leer.mockReset().mockResolvedValue(certificado))

describe('E2-05 · Procedencia y cotejo', () => {
  it('lee tramos explícitos, sin mezclar páginas ni tomar interrupciones o fechas personales', () => {
    const tramos = leerCertificado([
      ...lineas('Fecha de nacimiento 10/10/1950 · Expedición 01/01/2020', 'Fecha desde   Fecha hasta',
        '01/09/2001  02/12/2011', 'Desde 1999-05-31', 'Hasta 1999-05-31', 'Interrupciones',
        '04/11/2010  05/01/2011', 'Desde 01/05/2010 hasta 10/05/2010', 'Carácter de los servicios',
        '02 02 2013   30 04 2014', 'Desde 30/02/2020 hasta 01/05/2020', 'Desde 03/01/2020'),
      { page: 2, text: 'Hasta 06/01/2020' },
    ])
    expect(tramos.map((t) => [t.desde, t.hasta, t.lineas])).toEqual([
      ['2001-09-01', '2011-12-02', [2]], ['1999-05-31', '1999-05-31', [3, 4]],
      ['2013-02-02', '2014-04-30', [9]],
    ])
  })

  it('la Historia Laboral conserva sus páginas sin incorporar datos personales en el servicio', async () => {
    leer.mockResolvedValueOnce(lecturaFicticia())
    const store = iniciar([])
    montar(store)
    await userEvent.click(screen.getByRole('button', { name: 'Importar la Historia Laboral' }))
    await userEvent.upload(screen.getByLabelText('Elegir el archivo'), archivo())
    await userEvent.click(await screen.findByRole('button', { name: 'Agregar al caso' }))
    const filas = store.get<Servicio[]>(servicios)
    expect(filas).toHaveLength(4)
    for (const s of filas) {
      expect(procedencia(s).origen).toMatchObject({ fuente: 'historia', documento: 1, paginas: expect.any(Array) })
      expect(procedencia(s).origen.paginas?.length).toBeGreaterThan(0)
      expect(serviceSchema.parse(s)).not.toHaveProperty('procedencia')
    }
    expect(JSON.stringify(filas)).not.toMatch(/CUIL|CUIT|empresa|persona|\.pdf|lineas|razon_social/i)
  })

  it('descartar no toca el caso. Usar el certificado conserva la fuente anterior al reabrir', async () => {
    const store = iniciar()
    const vista = montar(store)
    const antes = store.snapshot()
    let d = await abrir()
    await userEvent.selectOptions(d.getByLabelText('Servicio a contrastar'), '8')
    expect(d.getByText('Las fechas son distintas')).toBeVisible()
    expect(d.getByText('01/01/2010 al 31/12/2012')).toBeVisible()
    expect(d.getByRole('button', { name: 'Confirmar cotejo' })).toBeDisabled()
    await userEvent.click(d.getByRole('button', { name: 'Cancelar' }))
    await screen.findByText(/Cotejo cancelado/)
    expect(store.snapshot()).toEqual(antes)
    d = await abrir()
    await userEvent.selectOptions(d.getByLabelText('Servicio a contrastar'), '8')
    await userEvent.click(d.getByLabelText('Usar las fechas del certificado'))
    await userEvent.click(d.getByRole('checkbox'))
    await userEvent.click(d.getByRole('button', { name: 'Confirmar cotejo' }))
    vista.unmount()
    const json = JSON.stringify(separar(store.snapshot()).borrador)
    expect(json).not.toMatch(/CUIL|00000000|empleador privado|identificable|\.pdf|lineas/i)
    const copia = new CaseStore()
    copia.restore(unir(JSON.parse(json), {}))
    montar(copia)
    const s = copia.get<Servicio[]>(servicios)[0]
    expect(s).toMatchObject({ ...uno, hasta: '2012-11-30' })
    expect(procedencia(s).origen).toMatchObject({ fuente: 'certificado', paginas: [1], documento: 2 })
    expect(procedencia(s).cotejos[0].anterior).toMatchObject({ hasta: uno.hasta, origen: anterior.procedencia.origen })
    expect(serviceSchema.parse(s)).toEqual({ desde: uno.desde, hasta: '2012-11-30', tipo: 'dependencia', con_aportes: true })
    await userEvent.click(screen.getByText(/Ver cotejos con certificados/))
    expect(screen.getByText(/Anterior ·/)).toHaveTextContent('Historia Laboral de ANSES · doc. 1 · pág. 2')
  })

  it('la entrada de Historia Laboral también deriva el PS 6.2 al contraste. Conservar no cambia el período', async () => {
    const store = iniciar()
    montar(store)
    await userEvent.click(screen.getByRole('button', { name: 'Importar la Historia Laboral' }))
    await userEvent.upload(screen.getByLabelText('Elegir el archivo'), archivo())
    const d = within(await screen.findByRole('dialog', { name: 'Contrastar certificado' }))
    await userEvent.selectOptions(d.getByLabelText('Servicio a contrastar'), '8')
    await userEvent.click(d.getByLabelText('Conservar el servicio cargado'))
    await userEvent.click(d.getByRole('checkbox'))
    await userEvent.click(d.getByRole('button', { name: 'Confirmar cotejo' }))
    const filas = store.get<Servicio[]>(servicios)
    expect(filas).toHaveLength(1)
    expect(filas[0]).toMatchObject(uno)
    expect(procedencia(filas[0]).cotejos[0].accion).toBe('conservar')
    expect(procedencia(filas[0]).origen).toEqual(anterior.procedencia.origen)
  })

  it('permite dos trabajos simultáneos solo después de elegir tipo, aportes y confirmar', async () => {
    const store = iniciar()
    montar(store)
    const d = await abrir()
    await userEvent.selectOptions(d.getByLabelText('Servicio a contrastar'), 'nuevo')
    expect(d.getByText(/Hay otros servicios en esas fechas/)).toBeVisible()
    expect(d.getByRole('checkbox')).toBeDisabled()
    await userEvent.selectOptions(d.getByLabelText('Tipo del nuevo servicio'), 'dependencia')
    await userEvent.selectOptions(d.getByLabelText('Aportes del nuevo servicio'), 'no')
    await userEvent.click(d.getByRole('checkbox'))
    await userEvent.click(d.getByRole('button', { name: 'Agregar servicio' }))
    const filas = store.get<Servicio[]>(servicios)
    expect(filas[0]).toEqual(anterior)
    expect(filas[1]).toMatchObject({ id: 9, con_aportes: false, desde: '2010-01-01' })
  })

  it('exige elegir el tramo y volver a confirmar si se corrige una fecha', async () => {
    leer.mockResolvedValueOnce({ ...certificado, lines: [...certificado.lines, ...lineas('Desde 01/12/2012 hasta 31/12/2012')] })
    const store = iniciar()
    montar(store)
    const d = await abrir()
    expect(d.queryByLabelText('Certificado desde')).toBeNull()
    await userEvent.selectOptions(d.getByLabelText('Tramo del certificado'), '1')
    await userEvent.selectOptions(d.getByLabelText('Servicio a contrastar'), '8')
    await userEvent.click(d.getByLabelText('Usar las fechas del certificado'))
    await userEvent.click(d.getByRole('checkbox'))
    await userEvent.clear(d.getByLabelText('Certificado hasta'))
    await userEvent.type(d.getByLabelText('Certificado hasta'), '2012-12-28')
    expect(d.getByLabelText('Certificado hasta')).toHaveValue('2012-12-28')
    expect(d.getByRole('checkbox')).not.toBeChecked()
    expect(d.getByRole('button', { name: 'Confirmar cotejo' })).toBeDisabled()
    await userEvent.click(d.getByLabelText('Usar las fechas del certificado'))
    await userEvent.click(d.getByRole('checkbox'))
    await userEvent.click(d.getByRole('button', { name: 'Confirmar cotejo' }))
    const fila = store.get<Servicio[]>(servicios)[0]
    expect(fila.hasta).toBe('2012-12-28')
    expect(procedencia(fila).cotejos[0].leido).toEqual({ desde: '2012-12-01', hasta: '2012-12-31' })
  })

  it('la transcripción manual funciona sin archivo y señala un vínculo sin coincidencias', async () => {
    const store = iniciar()
    montar(store)
    await userEvent.click(screen.getByRole('button', { name: 'Transcribir tramo' }))
    const d = within(screen.getByRole('dialog'))
    await userEvent.type(d.getByLabelText('Certificado desde'), '2013-01-01')
    await userEvent.type(d.getByLabelText('Certificado hasta'), '2013-05-31')
    await userEvent.selectOptions(d.getByLabelText('Servicio a contrastar'), '8')
    expect(d.getByText(/no comparten ningún día/)).toBeVisible()
    await userEvent.click(d.getByLabelText('Conservar el servicio cargado'))
    await userEvent.click(d.getByRole('checkbox'))
    await userEvent.click(d.getByRole('button', { name: 'Confirmar cotejo' }))
    const fila = store.get<Servicio[]>(servicios)[0]
    expect(procedencia(fila).cotejos[0].certificado.origen).toEqual({ fuente: 'certificado', documento: 2, transcrito: true })
    expect(leer).not.toHaveBeenCalled()
  })

  it('un cotejo antiguo no acredita las ediciones manuales ni borra información especial', () => {
    const fila = { ...uno, regimen_especial: 'docente' as const, frente_a_alumnos: true as const }
    const [nuevo] = resolverCertificado([fila], { accion: 'usar', id: fila.id, periodo: { ...uno, hasta: '2012-12-20' }, leido: uno }, 9)
    expect(nuevo).toMatchObject({ ...fila, hasta: '2012-12-20' })
    expect(procedencia(nuevo).cotejos[0].anterior?.origen.fuente).toBe('anterior')
    expect(procedencia(nuevo).origen.corregido).toBe(true)
    expect(editado({ ...nuevo, con_aportes: false })).toBe(true)
    expect(() => resolverCertificado([fila], { accion: 'usar', id: 99, periodo: uno }, 9)).toThrow()
  })
})
