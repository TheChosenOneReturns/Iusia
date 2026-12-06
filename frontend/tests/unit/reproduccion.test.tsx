import { beforeAll, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import publishedAmounts from '../../../contracts/ejemplos/montos-2026-11.json'
import reproduccionEjemplo from '../../../contracts/ejemplos/reproduccion.json'
import diferenciasEjemplo from '../../../contracts/ejemplos/diferencias-constancias.json'
import { AppRoutes } from '../../src/App'
import { createMockRepositorio, MOCK_CUENTA } from '../../src/lib/casos/mock'
import { CasosError, type Constancia, type Diferencias, type Repositorio, type Reproduccion } from '../../src/lib/casos/types'
import { preloadRoute } from '../../src/routes'

vi.mock('../../src/api/client', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../src/api/client')>()
  return {
    ...original,
    getLatestPublishedAmounts: vi.fn(async () => publishedAmounts.value),
    apiClient: { ...original.apiClient, GET: vi.fn(async () => ({ data: { version_datos: '2026-12' } })) },
  }
})

const reproduccion = reproduccionEjemplo.value as Reproduccion
const diferencias = diferenciasEjemplo.value as Diferencias

function constancia(id: string, calculo: Constancia['calculo'], secuencia: number, creada: string): Constancia {
  const lado = [diferencias.a, diferencias.b, reproduccion.constancia].find((l) => l.id === id)!
  return {
    id, codigo_verificacion: lado.codigo_verificacion, verificacion_url: `https://iusia.test/verificacion/${lado.codigo_verificacion}`,
    calculo, secuencia, creada, calculado_por: { id: 'usr_4f8k2m9q', nombre: 'Laura Ficticia' },
    version_motor: '1.0.0', commit: '87d2d87', version_datos: '2026-12', huella_datos: lado.huella_datos, huella_registro: `sha256:${'b'.repeat(64)}`,
  }
}

/** La cuenta corriente del caso, de la más nueva a la más vieja: dos liquidaciones y un haber inicial. */
const cuenta = [
  constancia('cst_w8n3c5j6t2hv', 'liquidacion', 3, '2026-12-06T12:18:00-03:00'),
  constancia('cst_q7m2x9k4p1rd', 'liquidacion', 2, '2026-12-06T12:05:00-03:00'),
  constancia('cst_k3v9q2m8zt4a', 'haber_inicial', 1, '2026-12-06T11:40:00-03:00'),
]

async function conCuenta(cambios: Partial<Repositorio['constancias']> = {}) {
  const repo = createMockRepositorio({ latencia: [0, 0] })
  await repo.sesion.ingresar(MOCK_CUENTA.correo, MOCK_CUENTA.contrasena)
  const constancias = {
    ...repo.constancias,
    sellado: true,
    listar: vi.fn(async () => cuenta),
    reproducir: vi.fn(async () => reproduccion),
    comparar: vi.fn(async () => diferencias),
    ...cambios,
  }
  const conSello = { ...repo, constancias }
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/casos/caso-calculado']}>
        <AppRoutes repositorio={conSello} />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  const seccion = await screen.findByRole('region', { name: 'Constancias de cálculo' })
  await within(seccion).findByRole('link', { name: `Verificar la constancia ${cuenta[0].codigo_verificacion}` })
  return { seccion, constancias }
}

beforeAll(async () => {
  await Promise.all(['/casos', '/casos/caso-calculado'].map(preloadRoute))
})

describe('Reproducir y comparar constancias en la portada (T-63)', () => {
  it('reproducir una constancia con los mismos datos dice que da idéntico y Cerrar devuelve el foco', async () => {
    const user = userEvent.setup()
    const { seccion, constancias } = await conCuenta()
    const boton = within(seccion).getByRole('button', { name: 'Reproducir la constancia K3V9Q2M8ZT4A-P8ZBS996 con los datos de hoy' })

    await user.click(boton)

    const titulo = await within(seccion).findByRole('heading', { name: 'Reproducción de haber inicial · K3V9Q2M8ZT4A-P8ZBS996' })
    await waitFor(() => expect(titulo).toHaveFocus())
    expect(constancias.reproducir).toHaveBeenCalledWith('caso-calculado', 'cst_k3v9q2m8zt4a')
    expect(await within(seccion).findByText('Da idéntico')).toBeInTheDocument()
    expect(within(seccion).getByText(/la respuesta tiene la misma huella/)).toBeInTheDocument()
    expect(within(seccion).queryByRole('heading', { name: 'El resultado' })).not.toBeInTheDocument()

    await user.click(within(seccion).getByRole('button', { name: 'Cerrar' }))
    expect(within(seccion).queryByRole('heading', { name: /Reproducción de/ })).not.toBeInTheDocument()
    expect(boton).toHaveFocus()
  })

  it('una reproducción que da distinto explica qué cambió, con las cifras de la API', async () => {
    const user = userEvent.setup()
    const distinta: Reproduccion = {
      ...reproduccion,
      identica: false,
      actual: { ...reproduccion.actual, version_motor: '1.1.0' },
      motor: { igual: false, antes: '1.0.0', despues: '1.1.0' },
      respuesta: {
        ...reproduccion.respuesta,
        igual: false,
        total: { ruta: 'haber_inicial', antes: '1253182.22', despues: '1254182.22', diferencia: '1000.00' },
        campos: [{ ruta: 'haber_inicial', tipo: 'cambiado', antes: '1253182.22', despues: '1254182.22', diferencia: '1000.00' }],
      },
    }
    const { seccion } = await conCuenta({ reproducir: vi.fn(async () => distinta) })

    await user.click(within(seccion).getByRole('button', { name: /Reproducir la constancia K3V9Q2M8ZT4A/ }))

    expect(await within(seccion).findByText('Hoy da distinto')).toBeInTheDocument()
    expect(within(seccion).getByText(/cambiaron el motor \(de 1\.0\.0 a 1\.1\.0\)/)).toBeInTheDocument()
    const resumen = within(seccion).getByText('Haber inicial', { selector: 'dt' }).parentElement!
    expect(resumen).toHaveTextContent('$ 1.253.182,22')
    expect(resumen).toHaveTextContent('$ 1.254.182,22')
    expect(resumen).toHaveTextContent('+ $ 1.000,00')
    expect(within(seccion).getByText('El motor de cálculo pasó de la versión 1.0.0 a la 1.1.0.')).toBeInTheDocument()
  })

  it('si no se puede reproducir, muestra el motivo del servidor', async () => {
    const user = userEvent.setup()
    const { seccion } = await conCuenta({
      reproducir: vi.fn(async () => { throw new CasosError('SIN_DATOS', 'No hay movilidad cargada para 2026-11.') }),
    })

    await user.click(within(seccion).getByRole('button', { name: /Reproducir la constancia W8N3C5J6T2HV/ }))

    expect(await within(seccion).findByRole('alert')).toHaveTextContent('No se pudo reproducir: No hay movilidad cargada para 2026-11.')
  })

  it('comparar dos liquidaciones muestra el tramo que cambia y su efecto en el total', async () => {
    const user = userEvent.setup()
    const { seccion, constancias } = await conCuenta()
    expect(within(seccion).queryByRole('button', { name: /Comparar la constancia K3V9Q2M8ZT4A/ })).not.toBeInTheDocument()

    await user.click(within(seccion).getByRole('button', { name: 'Comparar la constancia W8N3C5J6T2HV-FFZ3CRWJ con otra de liquidación de sentencia' }))

    const titulo = await within(seccion).findByRole('heading', { name: 'Comparación de liquidación de sentencia' })
    await waitFor(() => expect(titulo).toHaveFocus())
    expect(constancias.comparar).toHaveBeenCalledWith('caso-calculado', 'cst_q7m2x9k4p1rd', 'cst_w8n3c5j6t2hv')
    expect(within(seccion).getByRole('combobox', { name: 'Constancia A' })).toHaveValue('cst_q7m2x9k4p1rd')
    expect(within(seccion).getByRole('combobox', { name: 'Constancia B' })).toHaveValue('cst_w8n3c5j6t2hv')

    const resumen = (await within(seccion).findByText('Totales › Total', { selector: 'dt' })).parentElement!
    expect(resumen).toHaveTextContent('$ 532.751,21')
    expect(resumen).toHaveTextContent('$ 779.682,78')
    expect(resumen).toHaveTextContent('+ $ 246.931,57')

    const solicitud = within(seccion).getByRole('table', { name: 'Datos de la solicitud que cambian' })
    const tramo = within(solicitud).getByRole('row', { name: /Tramos de la sentencia › 1\.º › Hasta/ })
    expect(tramo).toHaveTextContent('06/2024')
    expect(tramo).toHaveTextContent('12/2023')
    expect(within(seccion).getByText('6 meses cambian; 0 quedan iguales.')).toBeInTheDocument()
    expect(within(seccion).getByRole('table', { name: 'Meses que cambian' })).toBeInTheDocument()
    expect(within(seccion).getByText('Los mismos datos oficiales: las dos huellas coinciden.')).toBeInTheDocument()
    // Las advertencias que aparecen o desaparecen van como lista, no en la tabla de importes.
    expect(within(seccion).getAllByText('Ya no dice')).toHaveLength(2)
    expect(within(seccion).getByText('Ahora dice')).toBeInTheDocument()
    expect(within(seccion).getByRole('table', { name: 'Datos del resultado que cambian' })).not.toHaveTextContent('subsidios')
  })

  it('elegir la misma constancia en los dos lados no consulta al servidor', async () => {
    const user = userEvent.setup()
    const { seccion, constancias } = await conCuenta()
    await user.click(within(seccion).getByRole('button', { name: /Comparar la constancia W8N3C5J6T2HV/ }))
    await within(seccion).findByText('Totales › Total', { selector: 'dt' })

    await user.selectOptions(within(seccion).getByRole('combobox', { name: 'Constancia B' }), 'cst_q7m2x9k4p1rd')

    expect(await within(seccion).findByText('Elegí dos constancias distintas para compararlas.')).toBeInTheDocument()
    expect(constancias.comparar).toHaveBeenCalledTimes(1)
    expect(within(seccion).getByRole('combobox', { name: 'Constancia B' })).toHaveFocus()
  })
})
