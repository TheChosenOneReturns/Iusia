import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import publishedAmounts from '../../../contracts/ejemplos/montos-2026-11.json'
import haberRequest from '../../../contracts/ejemplos/haber-inicial.solicitud.json'
import haberResult from '../../../contracts/ejemplos/haber-inicial.resultado.json'
import { AppRoutes } from '../../src/App'
import haberEjemplo from '../../src/lib/casos/haberEjemplo.json'
import { CLAVE_SESION_DEMO, createMockRepositorio, ID_CUENTA_DEMO, MOCK_CUENTA } from '../../src/lib/casos/mock'
import { CLAVE_ANIMACIONES, reiniciarMovimientoParaTests } from '../../src/lib/movimiento'
import { caseState, CasosError } from '../../src/lib/casos/types'
import { reiniciarAutoguardado } from '../../src/lib/casos/autoguardado'
import { caseEntryPath } from '../../src/features/casos/caseActions'
import { diasRestantesPapelera, estaVencidoEnPapelera } from '../../src/lib/casos/papelera'
import { preloadRoute } from '../../src/routes'
import { setThemePreference } from '../../src/lib/theme'

vi.mock('../../src/api/client', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../src/api/client')>()
  return {
    ...original,
    getLatestPublishedAmounts: vi.fn(async () => publishedAmounts.value),
    apiClient: { ...original.apiClient, GET: vi.fn(async () => ({ data: { version_datos: '2026-12' } })) },
  }
})

const calculateInitial = vi.fn()
vi.mock('../../src/features/haber-inicial/initialCalculation', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../src/features/haber-inicial/initialCalculation')>(),
  calculateInitial: (...args: unknown[]) => calculateInitial(...args),
}))

const fast = () => createMockRepositorio({ latencia: [0, 0] })

function renderApp(path: string, repositorio = fast()) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <AppRoutes repositorio={repositorio} />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return repositorio
}

async function signIn(user: ReturnType<typeof userEvent.setup>) {
  await user.type(await screen.findByLabelText('Correo'), MOCK_CUENTA.correo)
  await user.type(screen.getByLabelText('Contraseña', { exact: true }), MOCK_CUENTA.contrasena)
  await user.click(screen.getByRole('button', { name: 'Ingresar' }))
}

beforeAll(async () => {
  await Promise.all(['/caso', '/haber-inicial', '/ingresar', '/casos', '/cuenta', '/movilidad', '/comparativo'].map(preloadRoute))
})

beforeEach(() => {
  reiniciarAutoguardado()
  calculateInitial.mockReset()
  calculateInitial.mockResolvedValue({ calculation: { result: haberResult.value } })
  window.localStorage.clear()
})

describe('Repositorio en memoria (DESIGN.md §3.7)', () => {
  it('el caso calculado de demostración es la respuesta dorada del contrato', () => {
    // #172: la copia había quedado con el corte PC/PAP anterior a T-42 y sin los campos de T-44.
    expect(haberEjemplo).toEqual(haberResult.value)
  })

  it('ingresa con la cuenta de prueba y responde un error genérico si no coincide', async () => {
    const repo = fast()
    await expect(repo.sesion.ingresar(MOCK_CUENTA.correo, 'otra')).rejects.toThrow('El correo o la contraseña no coinciden.')
    await expect(repo.sesion.ingresar('nadie@ejemplo.test', 'x')).rejects.toThrow('El correo o la contraseña no coinciden.')
    const sesion = await repo.sesion.ingresar(MOCK_CUENTA.correo, MOCK_CUENTA.contrasena)
    expect(sesion.estudio.nombre).toBe('Estudio Ficticio')
  })

  it('pide sesión, detecta conflictos y avisa cuando la sesión vence', async () => {
    window.sessionStorage.clear()
    const repo = fast()
    await expect(repo.casos.listar()).rejects.toMatchObject({ codigo: 'SIN_SESION' })
    await repo.sesion.ingresar(MOCK_CUENTA.correo, MOCK_CUENTA.contrasena)
    const [primero] = await repo.casos.listar()
    await repo.casos.guardar(primero.id, { snapshot: primero.snapshot, version: primero.version })
    await expect(repo.casos.guardar(primero.id, { snapshot: primero.snapshot, version: primero.version })).rejects.toMatchObject({ codigo: 'CONFLICTO' })
    repo.sesion.vencer?.()
    await expect(repo.casos.listar()).rejects.toBeInstanceOf(CasosError)
    await expect(repo.casos.listar()).rejects.toMatchObject({ codigo: 'SESION_VENCIDA' })
  })

  it('recuerda la sesión en la pestaña, sin datos de casos, y salir la borra', async () => {
    window.sessionStorage.clear()
    await fast().sesion.ingresar(MOCK_CUENTA.correo, MOCK_CUENTA.contrasena)
    expect({ ...window.sessionStorage }).toEqual({ [CLAVE_SESION_DEMO]: ID_CUENTA_DEMO })

    // Una recarga crea otro repositorio: la sesión sigue.
    const recargado = fast()
    expect(await recargado.sesion.actual()).toMatchObject({ usuario: { correo: MOCK_CUENTA.correo } })
    await recargado.sesion.salir()
    expect(window.sessionStorage.getItem(CLAVE_SESION_DEMO)).toBeNull()
    expect(await fast().sesion.actual()).toBeNull()
  })

  it('el estado sale de comparar la versión de datos de cada resultado con la vigente', () => {
    expect(caseState({ versiones: [] }, '2026-12')).toBe('borrador')
    expect(caseState({ versiones: ['2026-12'] }, '2026-12')).toBe('calculado')
    expect(caseState({ versiones: ['2026-10'] }, '2026-12')).toBe('desactualizado')
  })
})

describe('Acceso obligatorio (DESIGN.md §3.7)', () => {
  it('sin cuenta no se entra: cualquier pantalla lleva al acceso y, al ingresar, vuelve a donde se iba', async () => {
    window.sessionStorage.clear()
    const user = userEvent.setup()
    renderApp('/movilidad')
    expect(await screen.findByRole('heading', { name: 'Ingresar' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Seguir sin cuenta' })).not.toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: 'Principal' })).not.toBeInTheDocument()
    await signIn(user)
    expect(await screen.findByRole('heading', { name: 'Movilidad' })).toBeInTheDocument()
  })

  it('salir lleva al acceso sin «volver» y lo avisa', async () => {
    const user = userEvent.setup()
    renderApp('/cuenta')
    await user.click(await screen.findByRole('button', { name: 'Salir' }))
    expect(await screen.findByRole('heading', { name: 'Ingresar' })).toBeInTheDocument()
    expect(await screen.findByText('Saliste de tu cuenta.')).toBeInTheDocument()
    expect(window.sessionStorage.getItem(CLAVE_SESION_DEMO)).toBeNull()
    expect(screen.queryByRole('navigation', { name: 'Principal' })).not.toBeInTheDocument()
  })

  it('si la sesión no se pudo cerrar, lo dice y no sale: la pantalla sigue como estaba', async () => {
    const user = userEvent.setup()
    const repositorio = fast()
    repositorio.sesion.salir = async () => { throw new Error('sin conexión') }
    renderApp('/cuenta', repositorio)
    await user.click(await screen.findByRole('button', { name: 'Salir' }))
    expect(await screen.findByText('No pudimos cerrar la sesión. Probá otra vez.')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Ingresar' })).not.toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Principal' })).toBeInTheDocument()
    expect(document.documentElement.dataset.transicion).toBeUndefined()
  })
})

describe('Cuenta y casos guardados', () => {
  it('ingresa, guarda el caso del ejemplo, lo encuentra en la lista y nada queda en localStorage', async () => {
    window.sessionStorage.clear()
    const user = userEvent.setup()
    renderApp('/ingresar?volver=%2Finicio')
    await signIn(user)
    expect(await screen.findByRole('button', { name: /Cuenta de Laura Ficticia/ })).toBeInTheDocument()

    await screen.findByRole('button', { name: 'Abrir solicitud descargada' })
    const input = document.querySelector<HTMLInputElement>('input[type="file"]')!
    await user.upload(input, new File([JSON.stringify(haberRequest.value)], 'caso.json', { type: 'application/json' }))
    await screen.findByRole('heading', { name: 'Haber inicial', level: 1 }, { timeout: 10_000 })
    await screen.findByRole('link', { name: /^Borrador del / }, { timeout: 6000 })
    const nombre = 'Expediente 12'
    await user.click(screen.getByRole('button', { name: 'Guardar resultado' }))
    const dialog = await screen.findByRole('dialog', { name: 'Guardar el caso' })
    const nombreInput = within(dialog).getByLabelText('Nombre del caso')
    await user.clear(nombreInput)
    await user.type(nombreInput, nombre)
    await user.click(within(dialog).getByRole('button', { name: 'Guardar' }))
    expect(await screen.findByText(`Caso guardado: ${nombre}`)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: nombre })).toHaveAttribute('href', expect.stringMatching(/^\/casos\//))

    await user.click(screen.getAllByRole('link', { name: /Casos guardados/ })[0])
    const table = await screen.findByRole('table', { name: 'Casos del estudio' }, { timeout: 6000 })
    expect(within(table).getByRole('link', { name: nombre })).toBeInTheDocument()
    expect(within(table).getByRole('row', { name: /Rodríguez Ficticio, Marta/ })).toHaveTextContent('Desactualizado')

    const stored = Object.keys(window.localStorage).filter((key) => !['iusia-tema', 'iusia-densidad', 'iusia-rail', 'iusia-pista-columnas'].includes(key))
    expect(stored).toEqual([])
    expect(JSON.stringify(window.localStorage)).not.toContain(nombre)
    expect(JSON.stringify(window.localStorage)).not.toContain('ficticio')
    // En la pestaña solo queda el id de la sesión, nunca datos del caso.
    expect(Object.keys(window.sessionStorage)).toEqual([CLAVE_SESION_DEMO])
    expect(JSON.stringify(window.sessionStorage)).not.toContain('ficticio')
  }, 25_000)

  it('abrir un caso guardado restaura su resultado y lo nombra en la topbar', async () => {
    const user = userEvent.setup()
    const repo = fast()
    await repo.sesion.ingresar(MOCK_CUENTA.correo, MOCK_CUENTA.contrasena)
    renderApp('/casos', repo)
    await user.click(await screen.findByRole('button', { name: 'Abrir Pérez Ficticio, Juan' }))
    expect(await screen.findByRole('heading', { name: 'Haber inicial', level: 1 }, { timeout: 10_000 })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Pérez Ficticio, Juan' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Cobro del mes de alta/ }))
    expect(screen.getByRole('region', { name: 'Cobro del mes de alta' })).toHaveTextContent('$ 1.253.182,22')
  })

  it('conserva en ambas simulaciones la solicitud original sin identificadores de la grilla', async () => {
    const repo = fast()
    await repo.sesion.ingresar(MOCK_CUENTA.correo, MOCK_CUENTA.contrasena)
    for (const id of ['caso-calculado', 'caso-desactualizado']) {
      const { snapshot: { fields } } = await repo.casos.obtener(id)
      expect(fields['carga.solicitud']).toEqual(haberRequest.value)
      expect(fields['haber.calculo']).toMatchObject({
        request: haberRequest.value,
        result: { promedio_actualizado: haberRequest.value.promedio_actualizado, periodo_alta: haberRequest.value.periodo_alta },
      })
      expect(fields['carga.promedio']).toBe(haberRequest.value.promedio_actualizado)
    }
    const borrador = await repo.casos.obtener('caso-borrador')
    expect(borrador.snapshot.fields['carga.solicitud']).toBeUndefined()
  })

  it('un resultado antiguo sin solicitud vuelve a los datos y permite revisarlos sin recalcular al abrir', async () => {
    const user = userEvent.setup()
    const repo = fast()
    await repo.sesion.ingresar(MOCK_CUENTA.correo, MOCK_CUENTA.contrasena)
    const { id, version, snapshot } = await repo.casos.obtener('caso-calculado')
    snapshot.fields['haber.calculo'] = { result: haberEjemplo }
    delete snapshot.fields['carga.solicitud']
    snapshot.fields['carga.promedio'] = '1789012.34'
    await repo.casos.guardar(id, { version, snapshot })
    renderApp('/casos', repo)
    await user.click(await screen.findByRole('button', { name: 'Abrir Pérez Ficticio, Juan' }))
    const main = within(screen.getByRole('main'))
    await user.click(await main.findByRole('link', { name: 'Comparar escenarios' }, { timeout: 5000 }))
    expect(await screen.findByText('Falta la solicitud completa del haber inicial.')).toBeVisible()
    expect(screen.queryByRole('form', { name: 'Datos del comparativo' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'Revisar los datos guardados' }))
    expect(await screen.findByLabelText(/^Fecha de cese/)).toHaveValue('2026-10-31')
    await user.click(screen.getByRole('button', { name: 'Continuar' }))
    await user.click(screen.getByRole('button', { name: 'Continuar' }))
    expect(screen.getByLabelText(/^Promedio actualizado/)).toHaveValue('1789012.34')
    await user.click(screen.getByRole('button', { name: 'Revisar solicitud' }))
    expect(screen.getByRole('button', { name: 'Calcular haber inicial' })).toBeEnabled()
    expect(calculateInitial).not.toHaveBeenCalled()
    const guardado = await repo.casos.obtener(id)
    expect(guardado.snapshot.fields['haber.calculo']).toEqual({ result: haberEjemplo })
  }, 25_000)

  it('sin sesión, Casos lleva a ingresar y vuelve', async () => {
    window.sessionStorage.clear()
    const user = userEvent.setup()
    renderApp('/casos')
    expect(await screen.findByRole('heading', { name: 'Ingresar' })).toBeInTheDocument()
    await signIn(user)
    expect(await screen.findByRole('table', { name: 'Casos del estudio' }, { timeout: 6000 })).toBeInTheDocument()
  })

  it('con la sesión vencida, guardar pide reingresar y reintenta sin perder nada', async () => {
    const user = userEvent.setup()
    const repo = fast()
    await repo.sesion.ingresar(MOCK_CUENTA.correo, MOCK_CUENTA.contrasena)
    renderApp('/inicio', repo)
    await screen.findByRole('heading', { name: '¿Qué caso trabajamos hoy?' })
    // La sesión debe vencer antes de que el autoguardado alcance a crear un borrador.
    repo.sesion.vencer?.()
    await screen.findByRole('button', { name: 'Abrir solicitud descargada' })
    const input = document.querySelector<HTMLInputElement>('input[type="file"]')!
    await user.upload(input, new File([JSON.stringify(haberRequest.value)], 'caso.json', { type: 'application/json' }))
    await screen.findByRole('heading', { name: 'Haber inicial', level: 1 }, { timeout: 10_000 })

    await user.click(await screen.findByRole('button', { name: 'Guardar caso' }))
    const naming = await screen.findByRole('dialog', { name: 'Guardar el caso' })
    await user.type(within(naming).getByLabelText('Nombre del caso'), 'Caso vencido ficticio')
    await user.click(within(naming).getByRole('button', { name: 'Guardar' }))

    const reauth = await screen.findByRole('dialog', { name: 'Tu sesión venció' })
    await user.type(within(reauth).getByLabelText('Contraseña'), MOCK_CUENTA.contrasena)
    await user.click(within(reauth).getByRole('button', { name: 'Volver a ingresar' }))
    expect(await screen.findByText('Caso guardado: Caso vencido ficticio')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Cobro del mes de alta/ })).toBeInTheDocument()
  }, 25_000)

  it('el menú de la cuenta abre «Pantalla y sonido»; Escape vuelve, lo cierra y devuelve el foco a la persona', async () => {
    const user = userEvent.setup()
    const repo = fast()
    await repo.sesion.ingresar(MOCK_CUENTA.correo, MOCK_CUENTA.contrasena)
    renderApp('/inicio', repo)
    const persona = await screen.findByRole('button', { name: /Cuenta de Laura Ficticia/ })
    await user.click(persona)
    const menu = screen.getByRole('dialog', { name: 'Tu cuenta' })
    expect(persona).toHaveAttribute('aria-expanded', 'true')
    await waitFor(() => expect(within(menu).getByRole('link', { name: 'Ver mi cuenta' })).toHaveFocus())

    await user.click(within(menu).getByRole('button', { name: /Pantalla y sonido/ }))
    await user.click(within(menu).getByRole('radio', { name: /Oscuro/ }))
    expect(document.documentElement.dataset.theme).toBe('dark')
    await user.keyboard('{Escape}')
    expect(within(menu).getByRole('button', { name: /Pantalla y sonido/ })).toBeInTheDocument()
    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Tu cuenta' })).not.toBeInTheDocument())
    expect(persona).toHaveFocus()
    setThemePreference('system')
  })

  it('la portada muestra la cuenta corriente con el código de cada constancia (T-58)', async () => {
    const repo = fast()
    await repo.sesion.ingresar(MOCK_CUENTA.correo, MOCK_CUENTA.contrasena)
    const constancia = {
      id: 'cst_k3v9q2m8zt4a', codigo_verificacion: 'K3V9Q2M8ZT4A-P8ZBS996', verificacion_url: 'https://iusia.test/verificacion/K3V9Q2M8ZT4A-P8ZBS996',
      calculo: 'haber_inicial' as const, secuencia: 1, creada: '2026-12-06T11:40:00-03:00', calculado_por: null,
      version_motor: '1.0.0', commit: null, version_datos: '2026-12', huella_datos: `sha256:${'a'.repeat(64)}`, huella_registro: `sha256:${'b'.repeat(64)}`,
    }
    const conSello = { ...repo, constancias: { ...repo.constancias, sellado: true, listar: vi.fn(async () => [constancia]) } }
    renderApp('/casos/caso-calculado', conSello)

    const seccion = await screen.findByRole('region', { name: 'Constancias de cálculo' })
    const enlace = await within(seccion).findByRole('link', { name: 'Verificar la constancia K3V9Q2M8ZT4A-P8ZBS996' })
    expect(enlace).toHaveAttribute('href', '/verificacion/K3V9Q2M8ZT4A-P8ZBS996')
    expect(within(seccion).getByText('Persona que ya no está en el estudio · datos de 12/2026 · motor 1.0.0', { exact: false })).toBeInTheDocument()
    expect(conSello.constancias.listar).toHaveBeenCalledWith('caso-calculado')
  })

  it('cada constancia se descarga en PDF sellado o en Excel (T-120)', async () => {
    const user = userEvent.setup()
    const repo = fast()
    await repo.sesion.ingresar(MOCK_CUENTA.correo, MOCK_CUENTA.contrasena)
    const constancia = {
      id: 'cst_k3v9q2m8zt4a', codigo_verificacion: 'K3V9Q2M8ZT4A-P8ZBS996', verificacion_url: 'https://iusia.test/verificacion/K3V9Q2M8ZT4A-P8ZBS996',
      calculo: 'haber_inicial' as const, secuencia: 1, creada: '2026-12-06T11:40:00-03:00', calculado_por: null,
      version_motor: '1.3.0', commit: null, version_datos: '2026-12', huella_datos: `sha256:${'a'.repeat(64)}`, huella_registro: `sha256:${'b'.repeat(64)}`,
    }
    const documento = vi.fn(async () => ({ archivo: new Blob(['%PDF-1.7']), nombre: 'iusia-K3V9Q2M8ZT4A-P8ZBS996.pdf', huella: `sha256:${'c'.repeat(64)}` }))
    const crear = vi.fn(() => 'blob:documento')
    const revocar = vi.fn()
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: crear, revokeObjectURL: revocar }))
    const conSello = { ...repo, constancias: { ...repo.constancias, sellado: true, listar: vi.fn(async () => [constancia]), documento } }
    renderApp('/casos/caso-calculado', conSello)

    const seccion = await screen.findByRole('region', { name: 'Constancias de cálculo' })
    await user.click(await within(seccion).findByRole('button', { name: 'Descargar el PDF sellado de la constancia K3V9Q2M8ZT4A-P8ZBS996' }))

    expect(documento).toHaveBeenCalledWith('caso-calculado', 'cst_k3v9q2m8zt4a', 'pdf')
    expect(await within(seccion).findByText(/Descargaste el PDF sellado de K3V9Q2M8ZT4A-P8ZBS996/)).toBeInTheDocument()
    expect(crear).toHaveBeenCalledTimes(1)
    expect(within(seccion).getByRole('button', { name: 'Descargar el Excel con fórmulas de la constancia K3V9Q2M8ZT4A-P8ZBS996' })).toBeEnabled()
    vi.unstubAllGlobals()
  })

  it('en la demostración la portada explica que los cálculos no se sellan', async () => {
    const repo = fast()
    await repo.sesion.ingresar(MOCK_CUENTA.correo, MOCK_CUENTA.contrasena)
    renderApp('/casos/caso-calculado', repo)

    const seccion = await screen.findByRole('region', { name: 'Constancias de cálculo' })
    expect(await within(seccion).findByText(/En la demostración los cálculos no se sellan/)).toBeInTheDocument()
  })

  it('la portada muestra la consulta de derecho solo si se hizo, y la abre (T-217)', async () => {
    const user = userEvent.setup()
    const repo = fast()
    await repo.sesion.ingresar(MOCK_CUENTA.correo, MOCK_CUENTA.contrasena)
    renderApp('/casos/caso-calculado', repo)
    const etapas = () => within(screen.getByRole('region', { name: 'Etapas del expediente' }))
    await screen.findByRole('region', { name: 'Etapas del expediente' })
    expect(etapas().getAllByRole('listitem')).toHaveLength(6)
    expect(etapas().queryByText('Derecho')).not.toBeInTheDocument()
    cleanup()

    const caso = await repo.casos.obtener('caso-calculado')
    await repo.casos.guardar(caso.id, {
      snapshot: { ...caso.snapshot, stages: { ...caso.snapshot.stages, derecho: { at: '2026-12-22T10:00:00-03:00', path: '/derecho' } } },
      version: caso.version,
    })
    renderApp('/casos/caso-calculado', repo)
    await screen.findByRole('region', { name: 'Etapas del expediente' })
    const [primera, ...resto] = etapas().getAllByRole('listitem')
    expect(resto).toHaveLength(6)
    expect(primera).toHaveTextContent(/^Derecho.*Hecha/)
    await user.click(within(primera).getByRole('button', { name: 'Abrir' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Derecho a jubilarse' })).toBeInTheDocument()
  })

  it('un caso que no está o al que no hay acceso dice qué hacer y deja volver', async () => {
    const user = userEvent.setup()
    const repo = fast()
    await repo.sesion.ingresar(MOCK_CUENTA.correo, MOCK_CUENTA.contrasena)
    renderApp('/casos/no-existe', repo)
    expect(await screen.findByRole('alert')).toHaveTextContent('No encontramos ese caso.')
    expect(screen.getByText(/Puede que se haya borrado o que no tengas acceso/)).toBeInTheDocument()
    await user.click(screen.getByRole('link', { name: 'Volver a los casos' }))
    expect(await screen.findByRole('table', { name: 'Casos del estudio' }, { timeout: 6000 })).toBeInTheDocument()
  })

  it('el modo privado desenfoca los nombres de los otros casos', async () => {
    const user = userEvent.setup()
    const repo = fast()
    await repo.sesion.ingresar(MOCK_CUENTA.correo, MOCK_CUENTA.contrasena)
    renderApp('/cuenta', repo)
    await user.click(await screen.findByRole('tab', { name: 'Preferencias' }))
    await user.click(await screen.findByRole('switch', { name: /Modo privado/ }))
    expect(screen.getByText('Modo privado', { selector: '.status-pill' })).toBeInTheDocument()
    await user.click(screen.getAllByRole('link', { name: /Casos guardados/ })[0])
    const table = await screen.findByRole('table', { name: 'Casos del estudio' }, { timeout: 6000 })
    expect(within(table).getByRole('link', { name: 'Pérez Ficticio, Juan' })).toHaveClass('is-private')
  })

  it('en Preferencias se eligen las animaciones de este equipo, y en automático dice cómo están', async () => {
    vi.stubGlobal('matchMedia', (consulta: string) => ({ matches: false, media: consulta, addEventListener: () => undefined, removeEventListener: () => undefined }))
    try {
      const user = userEvent.setup()
      const repo = fast()
      await repo.sesion.ingresar(MOCK_CUENTA.correo, MOCK_CUENTA.contrasena)
      renderApp('/cuenta', repo)
      await user.click(await screen.findByRole('tab', { name: 'Preferencias' }))
      const grupo = screen.getByRole('group', { name: 'Animaciones' })
      expect(within(grupo).getByRole('radio', { name: /^Automáticas/ })).toBeChecked()
      expect(screen.getByText('Ahora están completas.')).toBeInTheDocument()

      await user.click(within(grupo).getByRole('radio', { name: /^Livianas/ }))
      expect(document.documentElement.dataset.movimiento).toBe('liviano')
      expect(window.localStorage.getItem(CLAVE_ANIMACIONES)).toBe('livianas')

      await user.click(within(grupo).getByRole('radio', { name: /^Completas/ }))
      expect(document.documentElement.dataset.movimiento).toBeUndefined()
      await user.click(within(grupo).getByRole('radio', { name: /^Automáticas/ }))
      expect(window.localStorage.getItem(CLAVE_ANIMACIONES)).toBeNull()
    } finally {
      reiniciarMovimientoParaTests()
      vi.unstubAllGlobals()
    }
  })

  it('mueve un caso a la papelera, muestra los días restantes y permite restaurarlo', async () => {
    const user = userEvent.setup()
    const repo = fast()
    await repo.sesion.ingresar(MOCK_CUENTA.correo, MOCK_CUENTA.contrasena)
    renderApp('/casos', repo)

    const activosTable = await screen.findByRole('table', { name: 'Casos del estudio' }, { timeout: 6000 })
    expect(within(activosTable).getByRole('link', { name: 'Pérez Ficticio, Juan' })).toBeInTheDocument()

    await user.click(within(activosTable).getByRole('button', { name: 'Más acciones de Pérez Ficticio, Juan' }))
    await user.click(within(activosTable).getByRole('button', { name: 'Mover a la papelera Pérez Ficticio, Juan' }))

    await waitFor(() => expect(within(activosTable).queryByRole('link', { name: 'Pérez Ficticio, Juan' })).not.toBeInTheDocument())
    const tabPapelera = screen.getByRole('tab', { name: /Papelera/ })
    await user.click(tabPapelera)

    const papeleraTable = await screen.findByRole('table', { name: 'Papelera de casos' })
    expect(within(papeleraTable).getByText('Pérez Ficticio, Juan')).toBeInTheDocument()
    expect(within(papeleraTable).getByText('Se borra en 10 días')).toBeInTheDocument()

    await user.click(within(papeleraTable).getByRole('button', { name: 'Restaurar Pérez Ficticio, Juan' }))
    await waitFor(() => expect(screen.queryByRole('table', { name: 'Papelera de casos' })).not.toBeInTheDocument())

    await user.click(screen.getByRole('tab', { name: /^Casos/ }))
    const restauradoTable = await screen.findByRole('table', { name: 'Casos del estudio' }, { timeout: 6000 })
    expect(within(restauradoTable).getByRole('link', { name: 'Pérez Ficticio, Juan' })).toBeInTheDocument()
  })

  it('elimina definitivamente un caso desde la papelera', async () => {
    const user = userEvent.setup()
    const repo = fast()
    await repo.sesion.ingresar(MOCK_CUENTA.correo, MOCK_CUENTA.contrasena)
    await repo.casos.archivar('caso-borrador', true)
    renderApp('/casos', repo)

    await user.click(await screen.findByRole('tab', { name: /Papelera/ }))
    const papeleraTable = await screen.findByRole('table', { name: 'Papelera de casos' })
    expect(within(papeleraTable).getByText('Gómez Ficticia, Ana')).toBeInTheDocument()

    await user.click(within(papeleraTable).getByRole('button', { name: 'Eliminar definitivamente Gómez Ficticia, Ana' }))
    expect(await screen.findByText('La papelera está vacía')).toBeInTheDocument()
    expect(await repo.casos.listarPapelera()).toHaveLength(0)
  })

  it('borra automáticamente los casos que llevan más de 10 días sin tocarse en la papelera', async () => {
    const base = new Date('2026-12-01T10:00:00-03:00').getTime()
    expect(estaVencidoEnPapelera({ modificado: '2026-12-01T10:00:00-03:00' }, base + 9 * 86_400_000)).toBe(false)
    expect(diasRestantesPapelera({ modificado: '2026-12-01T10:00:00-03:00' }, base + 9 * 86_400_000)).toBe(1)
    expect(estaVencidoEnPapelera({ modificado: '2026-12-01T10:00:00-03:00' }, base + 11 * 86_400_000)).toBe(true)

    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      vi.setSystemTime(new Date('2026-12-01T10:00:00-03:00'))
      const repo = fast()
      await repo.sesion.ingresar(MOCK_CUENTA.correo, MOCK_CUENTA.contrasena)
      await repo.casos.archivar('caso-calculado', true)

      vi.setSystemTime(new Date('2026-12-12T10:01:00-03:00'))
      expect(await repo.casos.listarPapelera()).toHaveLength(0)
      await expect(repo.casos.obtener('caso-calculado')).rejects.toMatchObject({ codigo: 'NO_ENCONTRADO' })
    } finally {
      vi.useRealTimers()
    }
  })

  it('guarda el resultado desde Haber inicial dentro del caso y caseEntryPath lleva directo al último resultado', async () => {
    expect(caseEntryPath({ snapshot: { fields: {}, stages: {} } })).toBe('/caso')
    expect(caseEntryPath({ snapshot: { fields: { 'haber.calculo': { result: haberResult.value } }, stages: { carga: { at: '2026-12-01T10:00:00Z', path: '/caso' } } } })).toBe('/haber-inicial')
    expect(caseEntryPath({ snapshot: { fields: { 'haber.calculo': {}, 'movilidad.resultado': {} }, stages: {} } })).toBe('/movilidad')
    expect(caseEntryPath({ snapshot: { fields: { 'movilidad.resultado': {}, 'liquidacion.resultado': {} }, stages: {} } })).toBe('/liquidacion')

    const user = userEvent.setup()
    const repo = fast()
    await repo.sesion.ingresar(MOCK_CUENTA.correo, MOCK_CUENTA.contrasena)
    renderApp('/inicio', repo)
    await screen.findByRole('heading', { name: '¿Qué caso trabajamos hoy?' })

    await screen.findByRole('button', { name: 'Abrir solicitud descargada' })
    const input = document.querySelector<HTMLInputElement>('input[type="file"]')!
    await user.upload(input, new File([JSON.stringify(haberRequest.value)], 'caso.json', { type: 'application/json' }))
    await screen.findByRole('heading', { name: 'Haber inicial', level: 1 }, { timeout: 10_000 })

    await user.click(screen.getByRole('button', { name: 'Guardar resultado' }))
    const dialog = await screen.findByRole('dialog', { name: 'Guardar el caso' })
    await user.type(within(dialog).getByLabelText('Nombre del caso'), 'Jofre Directo')
    await user.click(within(dialog).getByRole('button', { name: 'Guardar' }))

    expect(await screen.findByText('Guardado en «Jofre Directo»')).toBeInTheDocument()
  }, 25_000)
})
