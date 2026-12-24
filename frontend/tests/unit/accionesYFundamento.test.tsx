import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import haberRequest from '../../../contracts/ejemplos/haber-inicial.solicitud.json'
import haberResult from '../../../contracts/ejemplos/haber-inicial.resultado.json'
import { apiClient } from '../../src/api/client'
import { DatosRechazados } from '../../src/components/ui/DatosRechazados'
import { VerFundamento } from '../../src/components/ui/VerFundamento'
import { CaseInput, PlanillaInput } from '../../src/features/caso/CaseFields'
import { CaseWizard } from '../../src/features/caso/CaseWizard'
import { InicioPage } from '../../src/features/inicio/InicioPage'
import { MoratoriaPage } from '../../src/features/moratoria/MoratoriaPage'
import { MovilidadPage } from '../../src/features/movilidad/MovilidadPage'
import { CaseStore, CaseStoreContext } from '../../src/lib/caso/caseStore'
import { reiniciarAutoguardado } from '../../src/lib/casos/autoguardado'
import { SessionContext, type CasoAbierto, type SessionValue } from '../../src/lib/casos/session'
import { datosRechazados, mensajeLegible, nombreDelCampo, problemaLegible } from '../../src/lib/erroresDelMotor'
import { pasoDelImporte } from '../../src/lib/fundamento'

/** E1-07: cada acción funciona o dice qué falta, un error lleva al campo y el importe muestra su fundamento. */

vi.mock('../../src/api/client', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../src/api/client')>()
  return { ...original, apiClient: { ...original.apiClient, GET: vi.fn(async () => ({ data: { version_datos: '2026-12' } })), POST: vi.fn() } }
})

const calculateInitial = vi.fn()
vi.mock('../../src/features/haber-inicial/initialCalculation', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../src/features/haber-inicial/initialCalculation')>(),
  calculateInitial: (...args: unknown[]) => calculateInitial(...args),
}))

const rechazo = (mensaje: string, detalles?: { campo: string; problema: string }[]) => ({ codigo: 'SOLICITUD_INVALIDA', mensaje, detalles })

function conCaso(children: React.ReactNode, { store = new CaseStore(), casoAbierto = null as CasoAbierto | null, setCasoAbierto = vi.fn() } = {}) {
  const session = {
    estado: 'activa', sesion: null, salio: false, privado: false, casoAbierto, setCasoAbierto, conSesion: () => new Promise(() => undefined),
  } as unknown as SessionValue
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        <CaseStoreContext value={store}><SessionContext value={session}>{children}</SessionContext></CaseStoreContext>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return { store, setCasoAbierto, user: userEvent.setup() }
}

beforeEach(() => {
  vi.mocked(apiClient.POST).mockReset()
  calculateInitial.mockReset()
  reiniciarAutoguardado()
})

describe('Lo que rechaza el motor, en palabras', () => {
  it('nombra el dato como lo ve la persona y traduce los rechazos de formato', () => {
    expect(nombreDelCampo('remuneraciones.3.monto')).toBe('Remuneraciones › 4.º › Monto')
    expect(nombreDelCampo('haber', { haber: 'Haber de partida' })).toBe('Haber de partida')
    expect(problemaLegible("String should match pattern '^-?\\d+\\.\\d{2}$'")).toBe('No tiene el formato que espera el motor.')
    expect(problemaLegible('Input should be greater than or equal to 0')).toBe('Tiene que ser 0 o más.')
    expect(problemaLegible('Value error, El servicio termina antes de empezar.')).toBe('El servicio termina antes de empezar.')
    expect(problemaLegible('Field required')).toBe('Falta este dato.')
  })

  it('un mensaje sin detalles que empieza nombrando un dato también lleva a él', () => {
    const error = rechazo('periodo_hasta (2025-01) es anterior a periodo_base (2030-01).')
    expect(mensajeLegible(error.mensaje)).toBe('«Hasta» (2025-01) es anterior a «Período base» (2030-01).')
    expect(datosRechazados(error, { periodo_hasta: 'Período final' })[0]).toMatchObject({ campo: 'periodo_hasta', nombre: 'Período final' })
    expect(datosRechazados(rechazo('La solicitud no cumple el contrato.'))).toEqual([])
    // Sin tablas oficiales no hay un dato que corregir.
    expect(datosRechazados({ codigo: 'SIN_DATOS', mensaje: 'periodo_base fuera de las tablas.' })).toEqual([])
  })

  it('ofrece corregir solo los campos que la pantalla muestra', () => {
    render(<DatosRechazados error={rechazo('Revisá la solicitud.', [
      { campo: 'haber', problema: 'Field required' }, { campo: 'otro_dato', problema: 'Field required' },
    ])} puedeCorregir={['haber']} onCorregir={() => undefined} />)
    expect(screen.getAllByRole('listitem')).toHaveLength(2)
    expect(screen.getAllByRole('button')).toHaveLength(1)
    expect(screen.getByRole('button')).toHaveAccessibleName('Corregir «Haber»')
  })
})

describe('Un error lleva al campo y conserva la carga', () => {
  it('en Movilidad, marca el campo, lo enfoca y no borra lo cargado', async () => {
    vi.mocked(apiClient.POST).mockResolvedValue({ error: rechazo('Revisá los datos.', [{ campo: 'periodo_hasta', problema: 'El último mes con datos es 12/2026.' }]), response: new Response(null, { status: 422 }) } as never)
    const store = new CaseStore()
    store.load({ 'movilidad.borrador': { haber: '1000000.00', periodo_base: '2026-10', periodo_hasta: '2027-06', tramos_sentencia: [], treinta_anios_efectivos: false } })
    const { user } = conCaso(<MovilidadPage />, { store })
    await user.click(screen.getByRole('button', { name: 'Calcular movilidad' }))
    await user.click(await screen.findByRole('button', { name: 'Corregir «Período final»' }))

    const campo = screen.getByLabelText(/^Período final/)
    await waitFor(() => expect(campo).toHaveFocus())
    expect(campo).toHaveAttribute('aria-invalid', 'true')
    expect(campo).toHaveAccessibleDescription(/El último mes con datos es 12\/2026/)
    expect(screen.getByLabelText(/^Haber de partida/)).toHaveValue('1000000.00')
  })

  it('en la carga, vuelve al paso del dato señalado', async () => {
    vi.mocked(apiClient.POST).mockResolvedValue({ error: rechazo('Revisá la solicitud.', [{ campo: 'promedio_actualizado', problema: "String should match pattern 'x'" }]), response: new Response(null, { status: 422 }) } as never)
    calculateInitial.mockImplementation(async () => ({ error: rechazo('Revisá la solicitud.', [{ campo: 'promedio_actualizado', problema: "String should match pattern 'x'" }]) }))
    const store = new CaseStore()
    const { servicios, promedio_actualizado, ...datos } = haberRequest.value
    store.load({
      'carga.paso': 3, 'carga.datos': datos, 'carga.servicios': servicios.map((s, id) => ({ ...s, id })), 'carga.modo': 'simulacion',
      'carga.promedio': promedio_actualizado, 'carga.solicitud': haberRequest.value,
    })
    const { user } = conCaso(<CaseWizard onCalculated={() => undefined} />, { store })
    await user.click(screen.getByRole('button', { name: 'Calcular haber inicial' }))
    await user.click(await screen.findByRole('button', { name: 'Corregir «Promedio actualizado»' }))
    await waitFor(() => expect(screen.getByLabelText(/^Promedio actualizado/)).toHaveFocus())
    expect(screen.getByLabelText(/^Promedio actualizado/)).toHaveValue(promedio_actualizado)
  })

  it('Moratoria dice que no hubo respuesta y conserva lo cargado', async () => {
    vi.mocked(apiClient.POST).mockRejectedValue(new TypeError('Failed to fetch'))
    const store = new CaseStore()
    store.load({ 'carga.datos': { afiliado: { sexo: 'mujer', fecha_nacimiento: '1966-04-10' } } })
    const { user } = conCaso(<MoratoriaPage />, { store })
    await user.click(screen.getByRole('button', { name: 'Ver la moratoria' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('No pudimos comunicarnos con el servidor de cálculo. Lo que cargaste sigue acá')
    expect(screen.getByLabelText(/^Sexo/)).toHaveValue('mujer')
  })
})

describe('Cada acción visible funciona o dice qué falta', () => {
  it('un paso más adelante no está desactivado: muestra qué falta para llegar', async () => {
    const { user } = conCaso(<CaseWizard onCalculated={() => undefined} />)
    const revision = screen.getByRole('button', { name: /Revisión/ })
    expect(revision).toBeEnabled()
    await user.click(revision)
    expect(await screen.findByRole('group', { name: /Revisá estos campos/ })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Datos del caso' })).toBeInTheDocument()
  })

  it('pegar sin filas explica qué hacer y lleva al recuadro', async () => {
    const user = userEvent.setup()
    render(<PlanillaInput id="p" label="Archivo" columns="Período y monto." example="10/2026" onImport={() => 0} onBusy={() => undefined} />)
    await user.click(screen.getByText('Desde una planilla'))
    await user.click(screen.getByRole('button', { name: 'Agregar las filas pegadas' }))
    expect(screen.getByRole('status')).toHaveTextContent('Primero pegá las filas en el recuadro.')
    expect(screen.getByLabelText('Pegá las filas')).toHaveFocus()
  })

  it('«Abrir solicitud» empieza un caso nuevo: no escribe el resultado dentro del que estaba abierto', async () => {
    calculateInitial.mockResolvedValue({ calculation: { result: haberResult.value, request: haberRequest.value } })
    const store = new CaseStore()
    store.load({ 'carga.nombre': 'Gómez Ficticia', 'carga.servicios': [{ id: 0 }] })
    const onCalculated = vi.fn(() => expect(store.snapshot().fields).toEqual({}))
    const { user, setCasoAbierto } = conCaso(<InicioPage onCalculated={onCalculated} />, { store, casoAbierto: { id: 'caso-1', nombre: 'Gómez Ficticia', version: 3 } })
    expect(screen.getByRole('link', { name: 'Seguir con «Gómez Ficticia»' })).toHaveAttribute('href', '/caso')

    await screen.findByRole('button', { name: 'Abrir solicitud descargada' })
    await user.upload(document.querySelector<HTMLInputElement>('input[type="file"]')!, new File([JSON.stringify(haberRequest.value)], 'caso.json', { type: 'application/json' }))
    await waitFor(() => expect(onCalculated).toHaveBeenCalled())
    expect(setCasoAbierto).toHaveBeenCalledWith(null)
  })
})

describe('Ayuda de campo (B12)', () => {
  it('se abre con un toque o con el teclado y queda abierta, sin cambiar el nombre del campo', async () => {
    const user = userEvent.setup()
    render(<CaseInput id="cese" label="Fecha de cese" value="" onChange={() => undefined} ayuda={{ efecto: 'El último día trabajado.', ejemplo: '31/10/2026.' }} />)
    expect(screen.getByLabelText('Fecha de cese')).toHaveAttribute('id', 'cese')
    const boton = screen.getByRole('button', { name: 'Qué cambia con este dato' })
    expect(boton).toHaveAccessibleDescription('Fecha de cese')
    expect(boton).toHaveAttribute('aria-expanded', 'false')
    await user.tab()
    expect(boton).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(boton).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText('El último día trabajado.')).toBeVisible()
    expect(screen.getByText(/31\/10\/2026/)).toBeVisible()
  })
})

describe('Ver fundamento (B36)', () => {
  const resultado = haberResult.value

  it('el paso es el que da el importe, y si no está no se inventa', () => {
    expect(pasoDelImporte(resultado.trazabilidad as never, resultado.haber_inicial)?.paso).toBe('Haber inicial')
    expect(pasoDelImporte(resultado.trazabilidad as never, '1.00')).toBeUndefined()
  })

  it('muestra fórmula, norma con su fuente, período, datos y el estado de los criterios', async () => {
    const user = userEvent.setup()
    const verPasos = vi.fn()
    render(<VerFundamento titulo="Haber inicial" importe={resultado.haber_inicial} paso={pasoDelImporte(resultado.trazabilidad as never, resultado.haber_inicial)}
      periodo="Alta en 11/2026" versionDatos="2026-12" criterios={resultado.criterios as never} pasos={7} onVerPasos={verPasos} />)
    await user.click(screen.getByRole('button', { name: /Ver fundamento ?de Haber inicial/ }))

    const dialogo = screen.getByRole('dialog', { name: 'Fundamento · Haber inicial' })
    expect(dialogo).toHaveTextContent('$ 1.253.182,22')
    expect(dialogo).toHaveTextContent('Alta en 11/2026 · calculado con los datos oficiales de 12/2026')
    expect(dialogo).toHaveTextContent('mín($ 2.988.765,82; máx($ 444.158,46; $ 1.253.182,22))')
    expect(within(dialogo).getByRole('link')).toHaveAttribute('href', expect.stringMatching(/^https:/))
    expect(dialogo).toHaveTextContent('Sin validar')
    expect(dialogo).toHaveTextContent(resultado.criterios[0].nombre)

    await user.click(within(dialogo).getByRole('button', { name: 'Ver los 7 pasos' }))
    await waitFor(() => expect(verPasos).toHaveBeenCalled())
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('distingue «no informa criterios» de «no aplicó ninguno»', async () => {
    const user = userEvent.setup()
    const { rerender } = render(<VerFundamento titulo="Total" importe="1.00" periodo="p" versionDatos="2026-12" />)
    await user.click(screen.getByRole('button'))
    expect(screen.getByRole('dialog')).toHaveTextContent('Este resultado no informa los criterios aplicados')
    expect(screen.getByRole('dialog')).toHaveTextContent('La respuesta no señala un paso para este importe')
    rerender(<VerFundamento titulo="Total" importe="1.00" periodo="p" versionDatos="2026-12" criterios={[]} />)
    expect(screen.getByRole('dialog')).toHaveTextContent('Este cálculo no aplicó criterios de interpretación.')
  })
})
