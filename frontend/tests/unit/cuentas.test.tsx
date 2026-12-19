import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import publishedAmounts from '../../../contracts/ejemplos/montos-2026-11.json'
import { AppRoutes } from '../../src/App'
import { olvidarToken } from '../../src/lib/casos/enlace'
import { CLAVE_SESION_DEMO, createMockRepositorio, ID_CUENTA_DEMO, MOCK_CUENTA, MOCK_TOKEN } from '../../src/lib/casos/mock'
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

function renderApp(path: string, repositorio: Repositorio = fast()) {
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

/** Arranca con la sesión de la cuenta de prueba recordada en la pestaña, como si ya hubiera ingresado. */
function conSesion() {
  window.sessionStorage.setItem(CLAVE_SESION_DEMO, ID_CUENTA_DEMO)
  return fast()
}

beforeAll(async () => {
  await Promise.all(['/ingresar', '/casos', '/cuenta', '/caso'].map(preloadRoute))
})

beforeEach(() => {
  window.sessionStorage.clear()
  for (const ruta of ['verificar', 'recuperar', 'invitacion'] as const) olvidarToken(ruta)
})

describe('Enlaces de los correos', () => {
  it('verificar abre la sesión con el token del enlace y lleva a Inicio', async () => {
    renderApp(`/verificar#token=${MOCK_TOKEN}`)

    expect(await screen.findByRole('heading', { name: '¿Qué caso trabajamos hoy?' })).toBeInTheDocument()
    expect(window.sessionStorage.getItem(CLAVE_SESION_DEMO)).toBe(ID_CUENTA_DEMO)
  })

  it('un enlace de verificación vencido ofrece pedir otro', async () => {
    const user = userEvent.setup()
    renderApp('/verificar#token=token-vencido-de-veinte-letras')

    expect(await screen.findByRole('heading', { name: 'No pudimos verificar la cuenta' })).toBeInTheDocument()
    expect(screen.getByText(/El enlace venció o ya se usó/)).toBeInTheDocument()
    await user.type(screen.getByLabelText('Correo'), 'laura@ejemplo.test')
    await user.click(screen.getByRole('button', { name: 'Enviar el enlace' }))
    expect(await screen.findByText(/Si hay una cuenta con ese correo, te enviamos un enlace/)).toBeInTheDocument()
  })

  it('recuperar con el enlace elige la contraseña nueva', async () => {
    const user = userEvent.setup()
    renderApp(`/recuperar#token=${MOCK_TOKEN}`)

    await user.type(await screen.findByLabelText('Contraseña nueva'), 'corta')
    await user.click(screen.getByRole('button', { name: 'Guardar la contraseña' }))
    expect(screen.getByText('La contraseña no cumple los requisitos.')).toBeInTheDocument()
    await user.type(screen.getByLabelText('Contraseña nueva'), '-y-con-numeros-2027')
    await user.click(screen.getByRole('button', { name: 'Guardar la contraseña' }))

    expect(await screen.findByRole('heading', { name: 'Contraseña nueva lista' })).toBeInTheDocument()
  })

  it('la invitación muestra quién invita y crea la cuenta con el correo invitado', async () => {
    const user = userEvent.setup()
    const repo = fast()
    const crear = vi.spyOn(repo.sesion, 'crearCuenta')
    renderApp(`/invitacion#token=${MOCK_TOKEN}`, repo)

    expect(await screen.findByRole('heading', { name: 'Laura Ficticia te invitó a Estudio Ficticio' })).toBeInTheDocument()
    expect(screen.getByText(/es para sofia@ejemplo.test y vence el 10\/12\/2026/)).toBeInTheDocument()
    expect(screen.queryByLabelText('Correo')).not.toBeInTheDocument()
    await user.type(screen.getByLabelText('Nombre y apellido'), 'Sofía Ficticia')
    await user.type(screen.getByLabelText('Contraseña'), 'contrasena-ficticia-2026')
    await user.click(screen.getByRole('checkbox'))
    await user.click(screen.getByRole('button', { name: 'Crear la cuenta y sumarme' }))

    expect(await screen.findByRole('heading', { name: 'Listo' })).toBeInTheDocument()
    expect(crear).toHaveBeenCalledWith({ nombre: 'Sofía Ficticia', contrasena: 'contrasena-ficticia-2026', correo: 'sofia@ejemplo.test', invitacion: MOCK_TOKEN })
  })

  it('con otra cuenta abierta, la invitación pide ingresar con el correo invitado', async () => {
    renderApp(`/invitacion#token=${MOCK_TOKEN}`, conSesion())

    expect(await screen.findByText(/Ingresaste como laura@ejemplo.test. Para aceptarla, salí e ingresá con sofia@ejemplo.test./)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Sumarme/ })).not.toBeInTheDocument()
  })

  it('una invitación vencida lo dice y no muestra el formulario', async () => {
    renderApp('/invitacion#token=token-vencido-de-veinte-letras')

    expect(await screen.findByRole('heading', { name: 'La invitación no está disponible' })).toBeInTheDocument()
  })
})

describe('Acceso con el contrato', () => {
  it('con la cuenta sin verificar ofrece reenviar el enlace', async () => {
    const user = userEvent.setup()
    const repo = fast()
    vi.spyOn(repo.sesion, 'ingresar').mockRejectedValue(new CasosError('CUENTA_SIN_VERIFICAR', 'Todavía no verificaste tu correo.'))
    const reenviar = vi.spyOn(repo.sesion, 'reenviarVerificacion')
    renderApp('/ingresar', repo)

    await user.type(await screen.findByLabelText('Correo'), MOCK_CUENTA.correo)
    await user.type(screen.getByLabelText('Contraseña', { exact: true }), MOCK_CUENTA.contrasena)
    await user.click(screen.getByRole('button', { name: 'Ingresar' }))
    await user.click(await screen.findByRole('button', { name: 'Reenviar el enlace' }))

    expect(reenviar).toHaveBeenCalledWith(MOCK_CUENTA.correo)
    expect(await screen.findByText(/te enviamos un enlace nuevo a laura@ejemplo.test/)).toBeInTheDocument()
  })

  it('crear la cuenta muestra el aviso del servidor, exista o no la cuenta', async () => {
    const user = userEvent.setup()
    renderApp('/crear-cuenta')

    await user.type(await screen.findByLabelText('Nombre y apellido'), 'Laura Ficticia')
    await user.type(screen.getByLabelText('Correo'), MOCK_CUENTA.correo)
    await user.type(screen.getByLabelText('Contraseña'), 'contrasena-ficticia-2026')
    await user.click(screen.getByRole('checkbox'))
    await user.click(screen.getByRole('button', { name: 'Crear la cuenta' }))

    expect(await screen.findByRole('heading', { name: 'Revisá tu correo' })).toBeInTheDocument()
    expect(screen.getByText(/Si el correo es correcto, te enviamos un enlace/)).toBeInTheDocument()
  })
})

describe('Cuenta y estudio', () => {
  it('cambia el nombre, invita y cancela la invitación', async () => {
    const user = userEvent.setup()
    renderApp('/cuenta', conSesion())

    const nombre = await screen.findByLabelText('Nombre y apellido')
    await user.clear(nombre)
    await user.type(nombre, 'Laura Ficticia de Prueba')
    await user.click(within(screen.getByRole('region', { name: 'Perfil' })).getByRole('button', { name: 'Guardar' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Laura Ficticia de Prueba' })).toBeInTheDocument()

    // v5.2: la cuenta va en pestañas; invitar está en «Estudio».
    await user.click(screen.getByRole('tab', { name: 'Estudio' }))
    await user.type(screen.getByLabelText('Correo de la persona'), 'sofia@ejemplo.test')
    await user.click(screen.getByRole('button', { name: 'Invitar' }))
    const pendientes = await screen.findByRole('list', { name: 'Invitaciones pendientes' })
    expect(within(pendientes).getByText(/sofia@ejemplo.test/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Cancelar la invitación a sofia@ejemplo.test' }))
    expect(await screen.findByText('Cancelaste la invitación a sofia@ejemplo.test')).toBeInTheDocument()
  })

  it('cambiar la contraseña pide la actual', async () => {
    const user = userEvent.setup()
    renderApp('/cuenta', conSesion())

    await user.type(await screen.findByLabelText('Contraseña actual'), 'no-es-esta')
    await user.type(screen.getByLabelText('Contraseña nueva'), 'otra-contrasena-2027')
    await user.click(screen.getByRole('button', { name: 'Cambiar la contraseña' }))
    expect(await screen.findByText('La contraseña no coincide con la de tu cuenta.')).toBeInTheDocument()

    await user.clear(screen.getByLabelText('Contraseña actual'))
    await user.type(screen.getByLabelText('Contraseña actual'), MOCK_CUENTA.contrasena)
    await user.click(screen.getByRole('button', { name: 'Cambiar la contraseña' }))
    expect(await screen.findByText('Cambiaste la contraseña. Cerramos tus otras sesiones.')).toBeInTheDocument()
  })

  it('el titular con integrantes no se da de baja; quitar pide confirmar', async () => {
    const user = userEvent.setup()
    renderApp('/cuenta', conSesion())

    await user.click(await screen.findByRole('button', { name: 'Quiero dar de baja la cuenta' }))
    const baja = screen.getByRole('form', { name: 'Dar de baja la cuenta' })
    await user.type(within(baja).getByLabelText('Contraseña'), MOCK_CUENTA.contrasena)
    await user.click(within(baja).getByRole('checkbox', { name: 'Entiendo que no se puede deshacer.' }))
    await user.click(screen.getByRole('button', { name: 'Dar de baja' }))
    expect(await screen.findByText(/El estudio tiene otros integrantes/)).toBeInTheDocument()

    await user.click(screen.getByRole('tab', { name: 'Estudio' }))
    await user.click(screen.getByRole('button', { name: 'Quitar a Tomás Ficticio' }))
    expect(screen.getByRole('button', { name: 'Quitar a Tomás Ficticio' })).toHaveTextContent('Confirmar')
    await user.click(screen.getByRole('button', { name: 'Quitar a Tomás Ficticio' }))
    expect(await screen.findByText('Quitaste a Tomás Ficticio. Sus casos quedaron a tu nombre.')).toBeInTheDocument()

    await user.click(screen.getByRole('tab', { name: 'Perfil' }))
    await user.click(screen.getByRole('button', { name: 'Dar de baja' }))
    expect(await screen.findByText('Diste de baja tu cuenta.')).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: 'Ingresar' })).toBeInTheDocument()
  })

  it('con la suscripción vencida avisa antes de guardar', async () => {
    const user = userEvent.setup()
    const repo = conSesion()
    const actual = repo.sesion.actual.bind(repo.sesion)
    vi.spyOn(repo.sesion, 'actual').mockImplementation(async () => {
      const sesion = await actual()
      return sesion && { ...sesion, suscripcion: { estado: 'vencida', vence: '2026-11-30' } }
    })
    const crear = vi.spyOn(repo.casos, 'crear')
    renderApp('/casos', repo)

    expect(await screen.findByText(/La suscripción del estudio está vencida: podés ver, archivar y borrar/)).toBeInTheDocument()
    await user.click(await screen.findByRole('button', { name: /Nuevo caso/ }))
    await user.click(await screen.findByRole('button', { name: /Guardar caso/ }))

    expect(await screen.findByText(/no guardar cambios/)).toBeInTheDocument()
    expect(crear).not.toHaveBeenCalled()
  })
})
