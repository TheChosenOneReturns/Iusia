import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import verificacion from '../../../contracts/ejemplos/verificacion.json'
import verificacionDocumento from '../../../contracts/ejemplos/verificacion-documento.json'
import clavePublica from '../../../contracts/ejemplos/clave-publica.json'
import { AppRoutes } from '../../src/App'
import { createMockRepositorio } from '../../src/lib/casos/mock'
import { firmaEnElNavegador, normalizarCodigo } from '../../src/features/verificacion/codigo'
import { preloadRoute } from '../../src/routes'

type Respuesta = { status: number; cuerpo?: unknown; headers?: Record<string, string> }
const respuestas = vi.hoisted(() => ({
  verificacion: { status: 200 } as { status: number; cuerpo?: unknown; headers?: Record<string, string> },
  documento: { status: 200 } as { status: number; cuerpo?: unknown; headers?: Record<string, string> },
}))
const envios = vi.hoisted(() => [] as { ruta: string; opciones: { body?: unknown; headers?: Record<string, string> } }[])

vi.mock('../../src/api/client', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../src/api/client')>()
  const GET = vi.fn(async (ruta: string) => {
    const responder = ({ status, cuerpo, headers = {} }: Respuesta) => ({
      data: status === 200 ? cuerpo : undefined,
      error: status === 200 ? undefined : cuerpo,
      response: new Response(null, { status, headers }),
    })
    if (ruta === '/v1/verificacion/{codigo}') return responder(respuestas.verificacion)
    if (ruta === '/v1/constancias/clave-publica') return responder({ status: 200, cuerpo: (await import('../../../contracts/ejemplos/clave-publica.json')).default.value })
    return responder({ status: 200, cuerpo: { version_datos: '2026-12' } })
  })
  const POST = vi.fn(async (ruta: string, opciones: { body?: unknown; headers?: Record<string, string> }) => {
    envios.push({ ruta, opciones })
    const { status, cuerpo, headers = {} } = respuestas.documento
    return { data: status === 200 ? cuerpo : undefined, error: status === 200 ? undefined : cuerpo, response: new Response(null, { status, headers }) }
  })
  return { ...original, apiClient: { ...original.apiClient, GET, POST } }
})

const CODIGO = verificacion.value.codigo_verificacion

function renderPagina(ruta: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[ruta]}>
        <AppRoutes repositorio={createMockRepositorio({ latencia: [0, 0] })} />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeAll(async () => {
  await preloadRoute('/verificacion/x')
})

beforeEach(() => {
  respuestas.verificacion = { status: 200, cuerpo: verificacion.value }
  respuestas.documento = { status: 200, cuerpo: verificacionDocumento.value }
  envios.length = 0
})

describe('Código de verificación', () => {
  it('acepta el código como se copie a mano', () => {
    expect(normalizarCodigo(' k3v9 q2m8 zt4a p8zb s996 ')).toBe('K3V9Q2M8ZT4A-P8ZBS996')
    expect(normalizarCodigo('K3V9Q2M8ZT4A--P8ZBS996')).toBe('K3V9Q2M8ZT4A-P8ZBS996')
  })

  it('la firma del ejemplo del contrato se comprueba en el navegador con la clave pública', async () => {
    expect(await firmaEnElNavegador(verificacion.value, clavePublica.value)).toBe(true)
    const alterada = { ...verificacion.value, huella_registro: `sha256:${'1'.repeat(64)}` }
    expect(await firmaEnElNavegador(alterada, clavePublica.value)).toBe(false)
  })
})

describe('Verificación pública (T-58)', () => {
  it('se abre sin cuenta y dice que la constancia es auténtica, sin datos de la persona', async () => {
    renderPagina(`/verificacion/${CODIGO}`)

    expect(await screen.findByRole('heading', { name: 'La constancia es auténtica' })).toBeInTheDocument()
    expect(screen.getByText('Haber inicial')).toBeInTheDocument()
    expect(screen.getByText('Comprobada por el servidor y también en este navegador, con la clave pública.')).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Código de verificación' })).toHaveValue(CODIGO)
    expect(document.body.textContent).not.toMatch(/Pérez|1253182/)
  })

  it('avisa cuando el registro fue alterado', async () => {
    respuestas.verificacion = { status: 200, cuerpo: { ...verificacion.value, registro_integro: false } }

    renderPagina(`/verificacion/${CODIGO}`)

    expect(await screen.findByRole('heading', { name: 'La constancia no pasó la comprobación' })).toBeInTheDocument()
    expect(screen.getByText(/el registro fue alterado/)).toBeInTheDocument()
  })

  it('un código que no existe tiene su aviso', async () => {
    respuestas.verificacion = { status: 404, cuerpo: { codigo: 'NO_ENCONTRADO', mensaje: 'No hay.' } }
    renderPagina(`/verificacion/${CODIGO}`)
    expect(await screen.findByText(/No hay una constancia con el código/)).toBeInTheDocument()
  })

  it('el límite de consultas dice cuánto esperar', async () => {
    respuestas.verificacion = { status: 429, cuerpo: { codigo: 'DEMASIADOS_INTENTOS', mensaje: 'Esperá.' }, headers: { 'Retry-After': '20' } }
    renderPagina(`/verificacion/${CODIGO}`)
    expect(await screen.findByText(/Esperá 20 segundos/)).toBeInTheDocument()
  })

  it('desde el formulario, un código incompleto no se consulta', async () => {
    const user = userEvent.setup()
    renderPagina('/verificacion')

    await user.type(await screen.findByRole('textbox', { name: 'Código de verificación' }), 'K3V9Q2')
    await user.click(screen.getByRole('button', { name: 'Verificar' }))

    expect(screen.getByText(/El código tiene 20 caracteres/)).toBeInTheDocument()
    await user.clear(screen.getByRole('textbox', { name: 'Código de verificación' }))
    await user.type(screen.getByRole('textbox', { name: 'Código de verificación' }), CODIGO.toLowerCase())
    await user.click(screen.getByRole('button', { name: 'Verificar' }))
    expect(await screen.findByRole('heading', { name: 'La constancia es auténtica' })).toBeInTheDocument()
  })
})

describe('¿Es este el archivo? (T-120)', () => {
  it('sube el PDF tal cual y dice que es el que entregó Iusia', async () => {
    const user = userEvent.setup()
    renderPagina(`/verificacion/${CODIGO}`)
    const archivo = new File(['%PDF-1.7'], `iusia-${CODIGO}.pdf`, { type: 'application/pdf' })

    await user.upload(await screen.findByLabelText('Elegir el archivo'), archivo)

    expect(await screen.findByText(`iusia-${CODIGO}.pdf es el PDF que entregó Iusia`)).toBeInTheDocument()
    expect(screen.getByText(verificacionDocumento.value.huella)).toBeInTheDocument()
    expect(envios).toHaveLength(1)
    expect(envios[0].ruta).toBe('/v1/verificacion/{codigo}/documento')
    expect(new TextDecoder().decode(envios[0].opciones.body as ArrayBuffer)).toBe('%PDF-1.7')
    expect(envios[0].opciones.headers).toEqual({ 'Content-Type': 'application/pdf' })
  })

  it('un archivo distinto no coincide', async () => {
    const user = userEvent.setup()
    respuestas.documento = { status: 200, cuerpo: { codigo_verificacion: CODIGO, huella: `sha256:${'1'.repeat(64)}`, coincide: false } }
    renderPagina(`/verificacion/${CODIGO}`)

    await user.upload(await screen.findByLabelText('Elegir el archivo'), new File(['x'], 'cambiado.xlsx'))

    expect(await screen.findByText('cambiado.xlsx no es ninguno de los documentos que entregó Iusia')).toBeInTheDocument()
    expect(envios[0].opciones.headers).toEqual({ 'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
  })

  it('otro tipo de archivo no se manda', async () => {
    const user = userEvent.setup({ applyAccept: false })
    renderPagina(`/verificacion/${CODIGO}`)

    await user.upload(await screen.findByLabelText('Elegir el archivo'), new File(['x'], 'notas.txt'))

    expect(await screen.findByRole('alert')).toHaveTextContent('Subí el PDF o el Excel que descargaste de Iusia.')
    expect(envios).toHaveLength(0)
  })
})
