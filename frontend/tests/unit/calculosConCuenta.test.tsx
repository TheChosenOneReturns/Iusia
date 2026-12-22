import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { MemoryRouter } from 'react-router'
import vencida from '../../../contracts/ejemplos/error-sesion-vencida.json'
import solicitud from '../../../contracts/ejemplos/haber-inicial.solicitud.json'
import resultado from '../../../contracts/ejemplos/haber-inicial.resultado.json'
import { alPedirCuenta, apiClient } from '../../src/api/client'
import type { components } from '../../src/api/schema'
import { CaseStore, CaseStoreContext } from '../../src/lib/caso/caseStore'
import { createMockRepositorio, MOCK_CUENTA } from '../../src/lib/casos/mock'
import { SessionProvider } from '../../src/lib/casos/SessionProvider'
import { useSession } from '../../src/lib/casos/session'

const body = solicitud.value as components['schemas']['HaberInicialSolicitud']
const calcular = () => apiClient.POST('/v1/haber-inicial', { body })
const responder = (cuerpo: unknown, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json' } })

/** Un servidor que pide la cuenta hasta que `abierta` sea verdadero. Guarda qué le mandaron cada vez. */
function servidor() {
  const estado = { abierta: false, recibidos: [] as unknown[] }
  vi.stubGlobal('fetch', vi.fn(async (_: string, { body }: { body: string }) => {
    estado.recibidos.push(JSON.parse(body))
    return estado.abierta ? responder(resultado.value) : responder(vencida.value, 401)
  }))
  return estado
}

afterEach(() => {
  alPedirCuenta(null)
  vi.unstubAllGlobals()
})

describe('Un cálculo con la sesión vencida (T-227)', () => {
  it('después de reingresar, sale otra vez con lo mismo', async () => {
    const api = servidor()
    alPedirCuenta(async () => { api.abierta = true; return true })

    const { data } = await calcular()

    expect(data?.haber_inicial).toBe('1253182.22')
    expect(api.recibidos).toEqual([solicitud.value, solicitud.value])
  })

  it('no insiste: si vuelve a pedir la cuenta, devuelve el aviso', async () => {
    const api = servidor()
    const reingresar = vi.fn(async () => true)
    alPedirCuenta(reingresar)

    const { error } = await calcular()

    expect(error).toMatchObject(vencida.value)
    expect(api.recibidos).toHaveLength(2)
    expect(reingresar).toHaveBeenCalledTimes(1)
  })

  it.each([['si la persona cancela', async () => false], ['en la demostración, que no tiene cuentas', null]])('%s, recibe el aviso y no repite', async (_, reingresar) => {
    const api = servidor()
    alPedirCuenta(reingresar)

    const { error } = await calcular()

    expect(error).toMatchObject(vencida.value)
    expect(api.recibidos).toHaveLength(1)
  })
})

/** Dos cálculos a la vez, como la comparación de criterios. */
function DosCalculos() {
  const { sesion } = useSession()
  const [respuestas, setRespuestas] = useState<string[]>([])
  return (
    <>
      {sesion && <button onClick={() => {
        void Promise.all([calcular(), calcular()]).then((r) => setRespuestas(r.map(({ data, error }) => data?.haber_inicial ?? error?.mensaje ?? '')))
      }}>Calcular</button>}
      <p role="status">{respuestas.join(' y ')}</p>
    </>
  )
}

describe('El diálogo de reingreso y los cálculos', () => {
  beforeAll(() => import('../../src/lib/casos/ReauthDialog'))

  async function abrir() {
    const user = userEvent.setup()
    const repo = createMockRepositorio({ latencia: [0, 0] })
    await repo.sesion.ingresar(MOCK_CUENTA.correo, MOCK_CUENTA.contrasena)
    render(
      <MemoryRouter>
        <CaseStoreContext value={new CaseStore()}>
          <SessionProvider repositorio={repo}><DosCalculos /></SessionProvider>
        </CaseStoreContext>
      </MemoryRouter>,
    )
    const api = servidor()
    await user.click(await screen.findByRole('button', { name: 'Calcular' }))
    return { api, user, repo, dialogo: await screen.findByRole('dialog', { name: 'Tu sesión venció' }) }
  }

  it('con dos a la vez, se ingresa una sola vez y terminan los dos', async () => {
    const { api, user, repo, dialogo } = await abrir()
    const ingresar = vi.spyOn(repo.sesion, 'ingresar')
    await waitFor(() => expect(api.recibidos).toHaveLength(2))
    api.abierta = true

    await user.type(within(dialogo).getByLabelText('Contraseña'), MOCK_CUENTA.contrasena)
    await user.click(within(dialogo).getByRole('button', { name: 'Volver a ingresar' }))

    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('1253182.22 y 1253182.22'))
    expect(ingresar).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('si cancela, cada uno dice que la sesión venció, y la próxima vez se lo vuelve a pedir', async () => {
    const { api, user, dialogo } = await abrir()
    await user.click(within(dialogo).getByRole('button', { name: 'Cancelar' }))

    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent(`${vencida.value.mensaje} y ${vencida.value.mensaje}`))
    expect(api.recibidos, 'cancelar no repite nada').toHaveLength(2)
    await user.click(screen.getByRole('button', { name: 'Calcular' }))
    expect(await screen.findByRole('dialog', { name: 'Tu sesión venció' })).toBeInTheDocument()
  })
})
