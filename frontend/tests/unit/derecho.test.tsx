import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import derechoResultadoEjemplo from '../../../contracts/ejemplos/derecho.resultado.json'
import type { components } from '../../src/api/schema'
import { DerechoPage } from '../../src/features/derecho/DerechoPage'
import { CaseStore, CaseStoreContext } from '../../src/lib/caso/caseStore'

type DerechoResultado = components['schemas']['DerechoResultado']

const post = vi.hoisted(() => vi.fn())
vi.mock('../../src/api/client', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../src/api/client')>()
  return { ...original, apiClient: { ...original.apiClient, POST: post } }
})

function renderDerecho(store: CaseStore) {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <CaseStoreContext value={store}>
        <MemoryRouter initialEntries={['/derecho']}>
          <Routes>
            <Route path="/derecho" element={<DerechoPage />} />
            <Route path="/caso" element={<h1>Pantalla carga del caso</h1>} />
            <Route path="/moratoria" element={<h1>Pantalla moratoria</h1>} />
          </Routes>
        </MemoryRouter>
      </CaseStoreContext>
    </QueryClientProvider>,
  )
}

const ejemploCumple = derechoResultadoEjemplo.value as DerechoResultado

const ejemploSinDerecho: DerechoResultado = {
  ...ejemploCumple,
  estado_derecho: 'sin_derecho',
  tiene_derecho: false,
  cumple_prestacion: false,
  via_acceso: 'sin_requisitos',
  via_recomendada: undefined,
  resumen: 'Aún no tiene derecho a jubilación ordinaria: faltan 7 año(s) de edad (la cumple el 20/05/2033) y faltan 276 mes(es) con aportes.',
  edad_actual: 58,
  anios_faltantes_edad: 7,
  fecha_cumple_edad: '2033-05-20',
  servicios: {
    anios_con_aportes: 7,
    meses_con_aportes: 84,
    anios_pc: 0,
    anios_pap: 7,
    anios_por_hijos: 0,
    anios_por_exceso_edad: 0,
    anios_acreditados_total: 7,
    anios_exigidos: 30,
    anios_faltantes: 23,
    meses_faltantes: 276,
  },
  requisitos: [
    { requisito: 'Edad', cumple: false, detalle: '58 años al cese; se exigen 65 (varón).' },
    { requisito: 'Servicios con aportes', cumple: false, detalle: '7 años; se exigen 30.' },
  ],
  puede_analizar_moratoria: true,
}

const ejemploPuam: DerechoResultado = {
  ...ejemploCumple,
  estado_derecho: 'solo_alternativa',
  tiene_derecho: true,
  cumple_prestacion: false,
  via_acceso: 'sin_requisitos',
  via_recomendada: 'puam',
  resumen: 'No cumple jubilación ordinaria, pero califica para Pensión Universal para el Adulto Mayor (PUAM) con estos mismos datos.',
  edad_actual: 66,
  anios_faltantes_edad: 0,
  fecha_cumple_edad: undefined,
  servicios: {
    anios_con_aportes: 0,
    meses_con_aportes: 0,
    anios_pc: 0,
    anios_pap: 0,
    anios_por_hijos: 0,
    anios_por_exceso_edad: 0,
    anios_acreditados_total: 0,
    anios_exigidos: 30,
    anios_faltantes: 30,
    meses_faltantes: 360,
  },
  requisitos: [
    { requisito: 'Edad', cumple: true, detalle: '66 años al cese; se exigen 65 (varón).' },
    { requisito: 'Servicios con aportes', cumple: false, detalle: '0 años; se exigen 30.' },
  ],
  alternativas: [
    {
      prestacion: 'puam',
      disponible: true,
      requisitos: [
        { requisito: 'Edad', cumple: true, detalle: '66 años al 31/10/2026; se exigen 65 (Ley 27.260 art. 13).' },
        { requisito: 'Sin otra jubilación, pensión o retiro', cumple: true, detalle: 'No declara otras jubilaciones, pensiones ni retiros.' },
      ],
      a_confirmar: ['Residencia legal en el país.'],
      notas: ['Paga el 80 % del haber mínimo vigente.'],
      norma: 'Ley 27.260 arts. 13 a 16',
      fuente_url: 'https://biblioteca.arca.gob.ar/dcp/LEY_C_027260_2016_06_29',
    },
  ],
  puede_analizar_moratoria: true,
}

describe('Derecho a jubilarse (/derecho)', () => {
  it('muestra veredicto afirmativo, sincroniza CaseStore y lleva al primer haber al confirmar el derecho', async () => {
    const user = userEvent.setup()
    post.mockReset()
    post.mockResolvedValueOnce({ data: ejemploCumple })

    const store = new CaseStore()
    store.load({
      'derecho.fecha': '2026-10-31',
      'carga.datos': {
        periodo_alta: '',
        fecha_cese: '',
        prestacion: 'jubilacion_ordinaria',
        criterio_actualizacion: 'oficial',
        afiliado: { sexo: 'varon', fecha_nacimiento: '1961-05-20' },
      },
      'carga.servicios': [
        { id: 0, desde: '1988-01-01', hasta: '1994-06-30', tipo: 'dependencia', con_aportes: true },
        { id: 1, desde: '2001-11-01', hasta: '2026-06-30', tipo: 'dependencia', con_aportes: true },
      ],
    })
    renderDerecho(store)
    expect(document.querySelector('[data-grabado="escudo"]')).not.toBeNull()
    expect(document.querySelector('.derecho-svg[data-estado="preparando"]')).not.toBeNull()

    await user.click(screen.getByRole('button', { name: 'Evaluar derecho' }))
    expect(post).toHaveBeenCalledWith('/v1/derecho', expect.objectContaining({
      body: expect.objectContaining({
        fecha_evaluacion: '2026-10-31',
        prestacion: 'jubilacion_ordinaria',
      }),
    }))
    expect(await screen.findByText('Sí, tiene derecho')).toBeInTheDocument()
    expect(document.querySelector('.derecho-svg[data-estado="cumple"]')).not.toBeNull()
    expect(screen.getByRole('heading', { name: /Cumple el derecho a jubilación ordinaria/ })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Calcular primer haber con estos datos/ }))
    expect(await screen.findByRole('heading', { name: 'Pantalla carga del caso' })).toBeInTheDocument()
    expect(store.get<{ fecha_cese: string; periodo_alta: string }>('carga.datos')).toMatchObject({
      fecha_cese: '2026-10-31',
      periodo_alta: '2026-10',
    })
  })

  it('cuando no tiene derecho informa fecha de edad y ofrece ir directo a Moratoria', async () => {
    const user = userEvent.setup()
    post.mockReset()
    post.mockResolvedValueOnce({ data: ejemploSinDerecho })

    const store = new CaseStore()
    store.load({
      'derecho.fecha': '2026-10-31',
      'carga.datos': {
        periodo_alta: '',
        fecha_cese: '',
        prestacion: 'jubilacion_ordinaria',
        criterio_actualizacion: 'oficial',
        afiliado: { sexo: 'varon', fecha_nacimiento: '1968-05-20' },
      },
      'carga.servicios': [
        { id: 0, desde: '2018-01-01', hasta: '2024-12-31', tipo: 'dependencia', con_aportes: true },
      ],
    })
    renderDerecho(store)

    await user.click(screen.getByRole('button', { name: 'Evaluar derecho' }))
    expect(await screen.findByText('No tiene derecho aún')).toBeInTheDocument()
    expect(screen.getByText('20/05/2033')).toBeInTheDocument()
    expect(screen.getByText('Faltan 276 meses')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Analizar moratoria con estos datos/ }))
    expect(await screen.findByRole('heading', { name: 'Pantalla moratoria' })).toBeInTheDocument()
  })

  it('permite evaluar sin servicios cargados y muestra PUAM disponible por otra vía', async () => {
    const user = userEvent.setup()
    post.mockReset()
    post.mockResolvedValueOnce({ data: ejemploPuam })

    const store = new CaseStore()
    store.load({
      'derecho.fecha': '2026-10-31',
      'carga.datos': {
        periodo_alta: '',
        fecha_cese: '',
        prestacion: 'jubilacion_ordinaria',
        criterio_actualizacion: 'oficial',
        afiliado: { sexo: 'varon', fecha_nacimiento: '1960-01-15' },
      },
      'carga.servicios': [],
    })
    renderDerecho(store)

    await user.click(screen.getByRole('button', { name: 'Evaluar derecho' }))
    expect(post).toHaveBeenCalledWith('/v1/derecho', expect.objectContaining({
      body: expect.objectContaining({ servicios: [] }),
    }))
    expect(await screen.findByText('Derecho por otra vía')).toBeInTheDocument()
    expect(screen.getByText('Disponible')).toBeInTheDocument()
  })
})
