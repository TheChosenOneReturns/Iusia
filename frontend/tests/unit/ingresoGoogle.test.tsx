import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, useLocation } from 'react-router'
import publishedAmounts from '../../../contracts/ejemplos/montos-2026-11.json'
import { AppRoutes } from '../../src/App'
import { CANAL_GOOGLE, type AvisoGoogle } from '../../src/lib/casos/google'
import { createMockRepositorio, MOCK_CUENTA, MOCK_CUENTA_GOOGLE } from '../../src/lib/casos/mock'
import { CasosError, type Repositorio } from '../../src/lib/casos/types'
import { preloadRoute } from '../../src/routes'

vi.mock('../../src/api/client', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../src/api/client')>()
  return {
    ...original,
    getLatestPublishedAmounts: vi.fn(async () => publishedAmounts.value),
    apiClient: { ...original.apiClient, GET: vi.fn(async () => ({ data: { version_datos: '2026-12' } })) },
  }
})

const fast = () => createMockRepositorio({ latencia: [0, 0] })

/** La ruta y el fragmento actuales, para ver que el error sale de la barra. */
function Barra() {
  const { pathname, search, hash } = useLocation()
  return <output data-testid="barra">{`${pathname}${search}${hash}`}</output>
}

function renderApp(path: string, repositorio: Repositorio = fast()) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <AppRoutes repositorio={repositorio} />
        <Barra />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return repositorio
}

/** Lo que llega por el canal de la ventana aparte. */
function escucharCanal() {
  const recibidos: AvisoGoogle[] = []
  const canal = new BroadcastChannel(CANAL_GOOGLE)
  canal.onmessage = (event: MessageEvent<AvisoGoogle>) => recibidos.push(event.data)
  return { recibidos, cerrar: () => canal.close() }
}

/** Ingresa con «Continuar con Google» del mock: la cuenta ficticia, sin contraseña. */
async function conGoogle(user: ReturnType<typeof userEvent.setup>, path = '/ingresar?volver=/cuenta') {
  const repo = renderApp(path)
  await user.click(await screen.findByRole('button', { name: 'Continuar con Google' }))
  await screen.findByRole('heading', { level: 1, name: MOCK_CUENTA_GOOGLE.nombre })
  return repo
}

beforeAll(async () => {
  await Promise.all(['/ingresar', '/cuenta', '/inicio'].map(preloadRoute))
})

beforeEach(() => {
  window.sessionStorage.clear()
})

describe('Continuar con Google en el acceso', () => {
  it('con el mock, ingresa con la cuenta ficticia y vuelve a `volver`', async () => {
    const user = userEvent.setup()
    await conGoogle(user)

    expect(screen.getByTestId('barra')).toHaveTextContent('/cuenta')
    expect(screen.getByText(MOCK_CUENTA_GOOGLE.correo, { selector: '.cuenta-portada-correo' })).toBeInTheDocument()
  })

  it('va debajo de «Ingresar» y también en crear cuenta, con los términos', async () => {
    renderApp('/crear-cuenta')

    const google = await screen.findByRole('button', { name: 'Continuar con Google' })
    expect(screen.getByText(/Al continuar, aceptás los términos de uso/)).toBeInTheDocument()
    const crear = screen.getByRole('button', { name: 'Crear la cuenta' })
    expect(crear.compareDocumentPosition(google) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('sin Google en el servidor, no hay botón', async () => {
    const repo = fast()
    vi.spyOn(repo.google, 'disponible').mockResolvedValue(false)
    renderApp('/ingresar', repo)

    expect(await screen.findByRole('button', { name: 'Ingresar' })).toBeInTheDocument()
    await waitFor(() => expect(document.querySelector('.acceso-google')).toBeNull())
    expect(screen.queryByRole('button', { name: 'Continuar con Google' })).not.toBeInTheDocument()
  })

  it.each([
    ['GOOGLE_CANCELADO', /Cancelaste el ingreso con Google/],
    ['GOOGLE_ESTADO_INVALIDO', /venció o empezó en otra pestaña/],
    ['GOOGLE_CORREO_SIN_VERIFICAR', /Google no confirma que ese correo sea tuyo/],
    ['GOOGLE_FALLO', /No pudimos completar el ingreso con Google/],
    ['DEMASIADOS_INTENTOS', /Demasiados intentos seguidos/],
  ])('el error %s que deja el servidor se muestra y sale de la barra', async (codigo, mensaje) => {
    renderApp(`/ingresar?volver=%2Fcasos#error=${codigo}`)

    expect(await screen.findByRole('alert')).toHaveTextContent(mensaje)
    await waitFor(() => expect(screen.getByTestId('barra')).toHaveTextContent(/^\/ingresar\?volver=%2Fcasos$/))
  })

  it('un error del mock al abrir Google se muestra en el acceso', async () => {
    const user = userEvent.setup()
    const repo = fast()
    vi.spyOn(repo.google, 'ingresar').mockRejectedValue(new CasosError('SIN_CONEXION', 'No pudimos conectar con el servidor.'))
    renderApp('/ingresar', repo)

    await user.click(await screen.findByRole('button', { name: 'Continuar con Google' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('No pudimos conectar con el servidor.')
    expect(screen.getByRole('button', { name: 'Continuar con Google' })).not.toHaveAttribute('aria-disabled')
  })
})

describe('La ventana aparte del reingreso', () => {
  it('al volver bien, avisa a la pestaña que la abrió y se cierra', async () => {
    const canal = escucharCanal()
    const cerrar = vi.spyOn(window, 'close').mockImplementation(() => undefined)
    renderApp('/ingreso-google')

    expect(await screen.findByRole('heading', { name: 'Listo' })).toBeInTheDocument()
    await waitFor(() => expect(canal.recibidos).toEqual([{ ok: true }]))
    expect(cerrar).toHaveBeenCalled()
    canal.cerrar()
  })

  it('al volver con un error, también le avisa', async () => {
    const canal = escucharCanal()
    renderApp('/ingresar?volver=%2Fingreso-google#error=GOOGLE_CANCELADO')

    expect(await screen.findByRole('alert')).toHaveTextContent(/Cancelaste/)
    await waitFor(() => expect(canal.recibidos).toEqual([{ ok: false, codigo: 'GOOGLE_CANCELADO' }]))
    canal.cerrar()
  })
})

describe('Una cuenta creada con Google', () => {
  it('con la sesión vencida, vuelve a ingresar con Google sin pedir contraseña y reintenta', async () => {
    const user = userEvent.setup()
    const repo = await conGoogle(user)
    const google = vi.spyOn(repo.google, 'ingresar')
    repo.sesion.vencer?.()

    const nombre = screen.getByLabelText('Nombre y apellido')
    await user.clear(nombre)
    await user.type(nombre, 'Sofía Ficticia de Prueba')
    await user.click(within(screen.getByRole('region', { name: 'Perfil' })).getByRole('button', { name: 'Guardar' }))

    const reauth = await screen.findByRole('dialog', { name: 'Tu sesión venció' })
    expect(within(reauth).queryByLabelText('Contraseña')).not.toBeInTheDocument()
    await user.click(within(reauth).getByRole('button', { name: 'Continuar con Google' }))

    expect(await screen.findByText('Cambiaste tu nombre.')).toBeInTheDocument()
    expect(google).toHaveBeenCalledWith(expect.objectContaining({ volver: '/ingreso-google', correo: MOCK_CUENTA_GOOGLE.correo, ventana: true }))
  })

  it('dice cómo ingresa y crea su primera contraseña; si el servidor pide reingresar, lo pide y reintenta', async () => {
    const user = userEvent.setup()
    const repo = await conGoogle(user)
    const metodos = screen.getByRole('list', { name: 'Cómo ingresás' })
    expect(within(metodos).getByText('Sin contraseña')).toBeInTheDocument()
    expect(within(metodos).getByText('Vinculado')).toBeInTheDocument()
    const crear = vi.spyOn(repo.cuenta, 'cambiarContrasena')
      .mockRejectedValueOnce(new CasosError('REINGRESO_REQUERIDO', 'Por seguridad, volvé a ingresar con Google y repetí la acción.'))

    expect(screen.queryByLabelText('Contraseña actual')).not.toBeInTheDocument()
    await user.type(screen.getByLabelText('Contraseña nueva'), 'contrasena-propia-2026')
    await user.click(screen.getByRole('button', { name: 'Crear la contraseña' }))
    const confirmar = await screen.findByRole('dialog', { name: 'Confirmá que sos vos' })
    await user.click(within(confirmar).getByRole('button', { name: 'Continuar con Google' }))

    expect(await screen.findByText('Creaste tu contraseña. Ya podés ingresar también con tu correo.')).toBeInTheDocument()
    expect(crear).toHaveBeenLastCalledWith(null, 'contrasena-propia-2026')
    expect(within(screen.getByRole('list', { name: 'Cómo ingresás' })).getByText('Activo')).toBeInTheDocument()
    expect(screen.getByLabelText('Contraseña actual')).toBeInTheDocument()
  })

  it('se da de baja escribiendo su correo', async () => {
    const user = userEvent.setup()
    await conGoogle(user)

    await user.click(screen.getByRole('button', { name: 'Quiero dar de baja la cuenta' }))
    const baja = screen.getByRole('form', { name: 'Dar de baja la cuenta' })
    expect(within(baja).queryByLabelText('Contraseña')).not.toBeInTheDocument()
    await user.type(within(baja).getByLabelText('Escribí tu correo para confirmar'), 'otra@ejemplo.test')
    await user.click(within(baja).getByRole('checkbox', { name: 'Entiendo que no se puede deshacer.' }))
    await user.click(within(baja).getByRole('button', { name: 'Dar de baja' }))
    expect(await within(baja).findByRole('alert')).toHaveTextContent('Escribí el correo de tu cuenta para confirmar la baja.')

    await user.clear(within(baja).getByLabelText('Escribí tu correo para confirmar'))
    await user.type(within(baja).getByLabelText('Escribí tu correo para confirmar'), MOCK_CUENTA_GOOGLE.correo)
    await user.click(within(baja).getByRole('button', { name: 'Dar de baja' }))

    expect(await screen.findByText('Diste de baja tu cuenta.')).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: 'Ingresar' })).toBeInTheDocument()
  })

  it('una cuenta con contraseña no ve Google en el reingreso si no lo vinculó', async () => {
    const user = userEvent.setup()
    const repo = fast()
    await repo.sesion.ingresar(MOCK_CUENTA.correo, MOCK_CUENTA.contrasena)
    renderApp('/cuenta', repo)
    const metodos = await screen.findByRole('list', { name: 'Cómo ingresás' })
    expect(within(metodos).getByText('Sin vincular')).toBeInTheDocument()
    repo.sesion.vencer?.()

    const nombre = screen.getByLabelText('Nombre y apellido')
    await user.type(nombre, ' Segunda')
    await user.click(within(screen.getByRole('region', { name: 'Perfil' })).getByRole('button', { name: 'Guardar' }))

    const reauth = await screen.findByRole('dialog', { name: 'Tu sesión venció' })
    expect(within(reauth).getByLabelText('Contraseña')).toBeInTheDocument()
    expect(within(reauth).queryByRole('button', { name: 'Continuar con Google' })).not.toBeInTheDocument()
  })
})

describe('la versión para compartir (IUSIA_DEMO)', () => {
  beforeEach(() => {
    sessionStorage.clear()
    vi.stubEnv('IUSIA_DEMO', '1')
    return () => vi.unstubAllEnvs()
  })

  it('se entra sin escribir correo ni contraseña, y «Crear cuenta» lleva al mismo lugar', async () => {
    const user = userEvent.setup()
    renderApp('/crear-cuenta')
    const entrar = await screen.findByRole('button', { name: 'Entrar a probar' })
    expect(screen.queryByLabelText('Correo')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Contraseña')).not.toBeInTheDocument()
    await user.click(entrar)
    await waitFor(() => expect(screen.getByTestId('barra')).toHaveTextContent('/inicio'))
  })
})

it('la cuenta ficticia de Google sigue abierta al recargar', async () => {
  sessionStorage.clear()
  await fast().google.ingresar({ volver: '/inicio' })
  expect((await fast().sesion.actual())?.usuario.nombre).toBe(MOCK_CUENTA_GOOGLE.nombre)
})
