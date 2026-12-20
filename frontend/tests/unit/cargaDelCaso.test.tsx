import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import solicitudSimulada from '../../../contracts/ejemplos/haber-inicial.solicitud.json'
import { apiClient } from '../../src/api/client'
import { CaseWizard } from '../../src/features/caso/CaseWizard'
import { NuevoCaso } from '../../src/features/caso/NuevoCaso'
import { CaseStore, CaseStoreContext } from '../../src/lib/caso/caseStore'
import { reiniciarAutoguardado } from '../../src/lib/casos/autoguardado'
import { createMockRepositorio, MOCK_CUENTA } from '../../src/lib/casos/mock'
import { SessionContext, type CasoAbierto, type SessionValue } from '../../src/lib/casos/session'
import type { Repositorio } from '../../src/lib/casos/types'
import { lecturaFicticia } from './historiaFicticia'

const lectura = vi.hoisted(() => ({ fn: vi.fn() }))
vi.mock('../../src/lib/documentos/leerDocumento', () => {
  class ReadingError extends Error {
    override name = 'ReadingError'
  }
  return { ReadingError, leerDocumento: (...args: unknown[]) => lectura.fn(...args) }
})
vi.mock('../../src/api/client', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../src/api/client')>(),
  apiEnv: { mode: 'mock' },
  apiClient: { GET: vi.fn(async () => ({ data: undefined })), POST: vi.fn() },
}))

const aviso = 'No hay remuneraciones en relación de dependencia entre 2016-12 y 2026-11, los 120 meses anteriores al cese: la última es de 2015-08. Si el cese fue entonces, corregí la fecha de cese.'

beforeEach(() => {
  reiniciarAutoguardado()
  lectura.fn.mockReset()
  lectura.fn.mockResolvedValue(lecturaFicticia())
})

function renderWizard(fields: Record<string, unknown> = {}) {
  const store = new CaseStore()
  store.load(fields)
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <CaseStoreContext value={store}>
        <MemoryRouter><CaseWizard onCalculated={vi.fn()} /></MemoryRouter>
      </CaseStoreContext>
    </QueryClientProvider>,
  )
  return store
}

describe('Recuperación de filas antiguas en el control de servicios (E2-05)', () => {
  it('permite completar el tipo del servicio conservando las fechas y los aportes', async () => {
    const user = userEvent.setup()
    const fila = { id: 4, desde: '2021-01-01', hasta: '2021-12-31', con_aportes: true }
    const store = renderWizard({ 'carga.paso': 1, 'carga.servicios': [fila] })
    const tipo = screen.getByRole('combobox', { name: /Tipo de servicio/ })
    expect(tipo).toHaveValue('')
    expect(store.get('carga.servicios')).toEqual([fila])
    await user.selectOptions(tipo, 'dependencia')
    expect(store.get('carga.servicios')).toEqual([{ ...fila, tipo: 'dependencia' }])
  })

  it('deja corregir el tipo y el importe del mes sin perder el período', async () => {
    const user = userEvent.setup()
    const fila = { id: 9, periodo: '2021-01', tipo: '' }
    const store = renderWizard({
      'carga.paso': 2,
      'carga.servicios': [{ id: 0, desde: '2021-01-01', hasta: '2021-01-31', tipo: 'autonomo', con_aportes: true }],
      'carga.remuneraciones': [fila],
    })
    const tipo = document.getElementById('remuneracion-tipo-9')!
    expect(tipo).toHaveValue('')
    await user.selectOptions(tipo, 'autonomo')
    await user.type(document.getElementById('remuneracion-monto-9')!, '12000')
    expect(store.get('carga.remuneraciones')).toEqual([{ ...fila, monto: '12000', tipo: 'autonomo' }])
  })
})

describe('Carga del caso con la Historia Laboral (T-65)', () => {
  it('agrega servicios, remuneraciones, el cese y el nombre, y después queda como una línea', async () => {
    const user = userEvent.setup()
    const store = renderWizard()

    await user.upload(screen.getByLabelText('Elegir el archivo'), new File(['%PDF'], 'historia.pdf', { type: 'application/pdf' }))
    await user.click(await screen.findByRole('checkbox', { name: /Nombrar el caso/ }))
    await user.click(screen.getByRole('button', { name: 'Agregar al caso' }))

    expect(store.get('carga.servicios')).toHaveLength(4)
    expect(store.get('carga.remuneraciones')).toHaveLength(10)
    expect(store.get('carga.nombre')).toBe('Persona Ficticia')
    expect(store.get<{ fecha_cese: string; afiliado: { sexo: string } }>('carga.datos')).toMatchObject({ fecha_cese: '2026-10-31', afiliado: { sexo: '' } })
    expect(screen.getByLabelText(/^Fecha de cese/)).toHaveValue('2026-10-31')
    expect(screen.getByRole('button', { name: 'Importar otra' })).toHaveFocus()
    expect(screen.queryByLabelText('Elegir el archivo')).not.toBeInTheDocument()
  })

  it('conserva el sexo ya elegido y no asigna el nombre si queda desmarcado', async () => {
    const user = userEvent.setup()
    const store = renderWizard()
    await user.selectOptions(screen.getByLabelText(/^Sexo a efectos/), 'varon')
    await user.upload(screen.getByLabelText('Elegir el archivo'), new File(['%PDF'], 'historia.pdf', { type: 'application/pdf' }))
    await user.click(await screen.findByRole('button', { name: 'Agregar al caso' }))
    expect(store.get('carga.nombre')).toBeUndefined()
    expect(store.get('carga.datos')).toMatchObject({ afiliado: { sexo: 'varon' } })
  })

  it('en la revisión no aparece la importación', () => {
    renderWizard({ 'carga.paso': 3, 'carga.solicitud': solicitudSimulada.value })
    expect(screen.getByRole('heading', { name: 'Revisión' })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: /Historia Laboral/ })).not.toBeInTheDocument()
    expect(document.getElementById('historia-laboral')).toBeNull()
  })

  it('si el motor señala la fecha de cese, un botón lleva al campo con el aviso (T-64)', async () => {
    const user = userEvent.setup()
    vi.mocked(apiClient.POST).mockResolvedValueOnce({
      error: { codigo: 'SOLICITUD_INVALIDA', mensaje: aviso, detalles: [{ campo: 'fecha_cese', problema: aviso }] },
      response: new Response(null, { status: 422 }),
    } as never)
    renderWizard({ 'carga.paso': 3, 'carga.solicitud': solicitudSimulada.value, 'carga.datos': { ...solicitudSimulada.value, fecha_cese: '2026-11-30' } })

    await user.click(screen.getByRole('button', { name: 'Calcular haber inicial' }))
    expect(await screen.findByText(aviso)).toBeVisible()
    // El detalle repite el mensaje: no se lista dos veces.
    expect(screen.getAllByText(new RegExp(aviso.slice(0, 40)))).toHaveLength(1)

    await user.click(screen.getByRole('button', { name: 'Corregir «Fecha de cese»' }))
    expect(screen.getByRole('heading', { name: 'Datos del caso' })).toBeInTheDocument()
    const resumen = await screen.findByRole('group', { name: /Revisá estos campos/ })
    // El foco termina en el campo, con el motivo al lado; el resumen queda a la vista.
    await waitFor(() => expect(screen.getByLabelText(/^Fecha de cese/)).toHaveFocus())
    expect(within(resumen).getByRole('link', { name: /Fecha de cese/ })).toBeVisible()
  })
})

function ConSesion({ repo, abierto, children }: { repo: Repositorio; abierto: CasoAbierto | null; children: React.ReactNode }) {
  const [caso, setCaso] = useState(abierto)
  const value = {
    estado: 'activa', sesion: null, salio: false, privado: false, casoAbierto: caso, setCasoAbierto: setCaso,
    conSesion: (accion: (r: Repositorio) => Promise<unknown>) => accion(repo),
  } as unknown as SessionValue
  return (
    <SessionContext value={value}>
      {children}
      <output data-testid="abierto">{caso?.nombre ?? 'ninguno'}</output>
    </SessionContext>
  )
}

describe('Caso nuevo (T-65)', () => {
  it('sin guardar, descarta lo cargado y vacía la carga', async () => {
    const user = userEvent.setup()
    const repo = createMockRepositorio({ latencia: [0, 0] })
    const store = new CaseStore()
    store.load({ 'carga.servicios': [{ id: 0 }], 'carga.nombre': 'Persona Ficticia' })
    const onNuevo = vi.fn()
    render(<CaseStoreContext value={store}><ConSesion repo={repo} abierto={null}><NuevoCaso onNuevo={onNuevo} /></ConSesion></CaseStoreContext>)

    await user.click(screen.getByRole('button', { name: 'Caso nuevo' }))
    const dialogo = screen.getByRole('dialog', { name: '¿Empezar un caso nuevo?' })
    expect(dialogo).toHaveTextContent('Se borra lo que cargaste: este caso no está guardado.')
    await user.click(within(dialogo).getByRole('button', { name: 'Descartar y empezar' }))

    await waitFor(() => expect(onNuevo).toHaveBeenCalledOnce())
    expect(store.snapshot().fields).toEqual({})
  })

  it('un caso guardado queda guardado; si se pide, se archiva', async () => {
    const user = userEvent.setup()
    const repo = createMockRepositorio({ latencia: [0, 0] })
    await repo.sesion.ingresar(MOCK_CUENTA.correo, MOCK_CUENTA.contrasena)
    const caso = await repo.casos.crear({ nombre: 'Persona Ficticia', tramite: 'jubilacion_ordinaria', snapshot: { fields: {}, stages: {} } })
    const store = new CaseStore()
    store.load({ 'carga.servicios': [{ id: 0 }] })
    render(
      <CaseStoreContext value={store}>
        <ConSesion repo={repo} abierto={{ id: caso.id, nombre: caso.nombre, version: caso.version }}><NuevoCaso onNuevo={vi.fn()} /></ConSesion>
      </CaseStoreContext>,
    )

    await user.click(screen.getByRole('button', { name: 'Caso nuevo' }))
    const dialogo = screen.getByRole('dialog', { name: '¿Empezar un caso nuevo?' })
    expect(dialogo).toHaveTextContent('«Persona Ficticia» queda en Casos guardados')
    await user.click(within(dialogo).getByRole('checkbox', { name: /Archivarlo también/ }))
    await user.click(within(dialogo).getByRole('button', { name: 'Empezar un caso nuevo' }))

    await waitFor(() => expect(screen.getByTestId('abierto')).toHaveTextContent('ninguno'))
    expect(store.snapshot().fields).toEqual({})
    expect((await repo.casos.listar()).map(({ id }) => id)).not.toContain(caso.id)
  })
})
