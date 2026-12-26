import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import puamPorConfirmar from '../../../contracts/ejemplos/derecho-puam.resultado.json'
import derechoResultadoEjemplo from '../fixtures/derecho.resultado.json'
import type { components } from '../../src/api/schema'
import { DerechoPage } from '../../src/features/derecho/DerechoPage'
import { CaseStore, CaseStoreContext } from '../../src/lib/caso/caseStore'

type DerechoResultado = components['schemas']['DerechoResultado']

const get = vi.hoisted(() => vi.fn())
const post = vi.hoisted(() => vi.fn())
vi.mock('../../src/api/client', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../src/api/client')>()
  // `/v1/salud` es una consulta de toda la aplicación: acá solo interesan las de esta pantalla.
  const GET = (ruta: string, opciones: unknown) => ruta === '/v1/salud' ? Promise.resolve({ data: undefined }) : get(ruta, opciones)
  return { ...original, apiEnv: { mode: 'backend' }, apiClient: { ...original.apiClient, GET, POST: post } }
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

function consulta(otras?: string) {
  const store = new CaseStore()
  store.load({
    'derecho.fecha': '2026-10-31',
    'carga.datos': {
      periodo_alta: '', fecha_cese: '', prestacion: 'jubilacion_ordinaria', criterio_actualizacion: 'oficial',
      afiliado: { sexo: 'varon', fecha_nacimiento: '1960-01-15' }, otras_prestaciones: otras,
    },
    'carga.servicios': [],
  })
  return store
}

beforeEach(() => {
  post.mockReset()
  get.mockReset().mockResolvedValue({ data: undefined })
})

/** Sin trabajos cargados, primero se pasa por su paso. */
async function evaluar(user: ReturnType<typeof userEvent.setup>) {
  const continuar = screen.queryByRole('button', { name: 'Continuar' })
  if (continuar) await user.click(continuar)
  await user.click(screen.getByRole('button', { name: 'Evaluar derecho' }))
}

describe('Derecho a jubilarse (/derecho)', () => {
  it('acota los requisitos al caso evaluado y conserva los datos al ir al primer haber', async () => {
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

    await evaluar(user)
    expect(post).toHaveBeenCalledWith('/v1/derecho', expect.objectContaining({
      body: expect.objectContaining({
        fecha_evaluacion: '2026-10-31',
        prestacion: 'jubilacion_ordinaria',
      }),
    }))
    expect(await screen.findByText('Cumple lo evaluado')).toBeInTheDocument()
    expect(screen.getByText(/Para saber cuánto cobraría falta la base/)).toBeVisible()
    // El veredicto va en la placa de todas las pantallas, con lo que sigue adentro.
    const placa = screen.getByRole('region', { name: /Cumple los requisitos evaluados/ }).querySelector<HTMLElement>('.result-primary')
    expect(placa).not.toBeNull()
    expect(within(placa!).getByRole('button', { name: /Calcular primer haber/ })).toBeVisible()
    expect(screen.getByRole('heading', { name: /Cumple los requisitos evaluados para jubilación ordinaria/ })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Calcular primer haber con estos datos/ }))
    expect(await screen.findByRole('heading', { name: 'Pantalla carga del caso' })).toBeInTheDocument()
    expect(store.get<{ fecha_cese: string; periodo_alta: string }>('carga.datos')).toMatchObject({
      fecha_cese: '2026-10-31',
      // Cesa el último día del mes: cobra desde el siguiente.
      periodo_alta: '2026-11',
    })
  })

  it('contrasta un servicio desde Derecho y envía solo los campos del cálculo', async () => {
    const user = userEvent.setup()
    post.mockReset().mockResolvedValueOnce({ data: ejemploCumple })
    const store = new CaseStore()
    store.load({
      'derecho.fecha': '2026-10-31',
      'carga.datos': {
        periodo_alta: '', fecha_cese: '', prestacion: 'jubilacion_ordinaria', criterio_actualizacion: 'oficial',
        afiliado: { sexo: 'varon', fecha_nacimiento: '1961-05-20' },
      },
      'carga.servicios': [{ id: 0, desde: '1988-01-01', hasta: '1994-06-30', tipo: 'dependencia', con_aportes: true }],
    })
    renderDerecho(store)
    await user.click(screen.getByRole('button', { name: 'Revisar 1 servicio' }))
    await user.click(screen.getByRole('button', { name: 'Transcribir tramo' }))
    await user.type(screen.getByLabelText('Certificado desde'), '1988-01-01')
    await user.type(screen.getByLabelText('Certificado hasta'), '1994-05-31')
    await user.selectOptions(screen.getByLabelText('Servicio a contrastar'), '0')
    await user.click(screen.getByLabelText('Usar las fechas del certificado'))
    await user.click(screen.getByLabelText(/Revisé la persona/))
    await user.click(screen.getByRole('button', { name: 'Confirmar cotejo' }))
    expect(store.get('carga.servicios')).toMatchObject([{ procedencia: { origen: { fuente: 'certificado' } } }])
    await evaluar(user)
    expect(post.mock.calls[0][1].body.servicios).toEqual([
      { desde: '1988-01-01', hasta: '1994-05-31', tipo: 'dependencia', con_aportes: true },
    ])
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

    await evaluar(user)
    expect(await screen.findByText('Requiere revisión')).toBeInTheDocument()
    expect(screen.getByText('20/05/2033')).toBeInTheDocument()
    expect(screen.getByText('Faltan 276 meses')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Analizar moratoria con estos datos/ }))
    expect(await screen.findByRole('heading', { name: 'Pantalla moratoria' })).toBeInTheDocument()
  })

  it('permite evaluar sin servicios cargados y muestra los controles pendientes de PUAM sin habilitar el haber ordinario', async () => {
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
    // Con las fichas: la vía por confirmar se abre sola.
    window.localStorage.clear()
    renderDerecho(store)

    await evaluar(user)
    expect(post).toHaveBeenCalledWith('/v1/derecho', expect.objectContaining({
      body: expect.objectContaining({ servicios: [] }),
    }))
    expect(await screen.findByText('Posible alternativa')).toBeVisible()
    expect(screen.getByRole('heading', { name: /PUAM.*a confirmar/ })).toBeVisible()
    expect(screen.getByText('Residencia legal en el país.')).toBeVisible()
    expect(screen.getByText('Otras prestaciones.').closest('li')).toHaveTextContent('incluso sin cobrarlo')
    expect(screen.queryByText(/No declara otras jubilaciones/)).not.toBeInTheDocument()
    const modulo = screen.getByRole('button', { name: /Otras vías/ })
    await user.click(modulo)
    expect(modulo).toHaveAttribute('aria-expanded', 'false')
    await user.click(screen.getByRole('button', { name: 'Revisar condiciones de la PUAM' }))
    expect(modulo).toHaveAttribute('aria-expanded', 'true')
    expect(screen.queryByText('Disponible')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /primer haber/i })).not.toBeInTheDocument()
    expect(document.body.textContent).not.toMatch(/accede a|califica para|sí, tiene derecho/i)
    expect(await screen.findByText(/Sin importe de referencia verificable/)).toBeVisible()
  })

  it('con la respuesta de la API que lista lo que falta, no repite condiciones ni corrige citas', async () => {
    const user = userEvent.setup()
    post.mockResolvedValueOnce({ data: puamPorConfirmar.value })
    renderDerecho(consulta())
    await evaluar(user)
    expect(await screen.findByRole('heading', { name: /PUAM.*a confirmar/ })).toBeVisible()
    const via = document.querySelector<HTMLElement>('#derecho-via-puam')!
    const condiciones = [...via.querySelectorAll('li')].map((li) => li.textContent ?? '').filter((t) => /art\. 1[36]/.test(t) && !/años al/.test(t))
    expect(condiciones.map((t) => t.split('. ')[0])).toEqual([
      'Residencia', 'Otras prestaciones', 'Desempleo', 'Trabajo', 'Evaluación de ANSES',
    ])
    expect(via).not.toHaveTextContent('incluso sin cobrarlo')
    expect(document.body.textContent).not.toMatch(/califica para|accede a/i)
  })

  it('muestra como declaración, y no como un control cumplido, que no cobra otra prestación', async () => {
    const user = userEvent.setup()
    const [edad] = puamPorConfirmar.value.alternativas.filter((v) => v.prestacion === 'puam').flatMap((v) => v.requisitos)
    const declara = { requisito: 'Sin otra jubilación, pensión o retiro', cumple: true, detalle: 'Declara que no cobra otra (Ley 27.260 art. 13 inc. 2). Es una declaración, sin comprobar.' }
    post.mockResolvedValueOnce({ data: {
      ...puamPorConfirmar.value,
      alternativas: puamPorConfirmar.value.alternativas.map((v) => v.prestacion === 'puam' ? { ...v, requisitos: [edad, declara] } : v),
    } })
    renderDerecho(consulta('0'))
    await evaluar(user)
    expect(await screen.findByText(/Es una declaración, sin comprobar/)).toBeVisible()
  })

  it('muestra la referencia publicada del mes con su norma, separada de la decisión', async () => {
    const user = userEvent.setup()
    post.mockResolvedValueOnce({ data: ejemploPuam })
    get.mockResolvedValueOnce({ data: {
      periodo: '2026-10', puam: '320000.00',
      normas: { puam: { norma: 'Resolución de prueba', fuente_url: 'https://example.test/resolucion' } },
    } })
    renderDerecho(consulta())
    await evaluar(user)
    expect(await screen.findByText(/PUAM de referencia/)).toHaveTextContent('10/2026')
    expect(get).toHaveBeenCalledWith('/v1/montos/{periodo}', expect.objectContaining({ params: { path: { periodo: '2026-10' } } }))
    expect(screen.getByText('$ 320.000,00')).toBeVisible()
    expect(screen.getByText('Resolución de prueba')).toBeVisible()
    expect(screen.getByText(/El otorgamiento sigue sujeto/)).toBeVisible()
  })

  it('no toma importes de otro mes ni convierte una traza afirmativa en un otorgamiento', async () => {
    const user = userEvent.setup()
    post.mockResolvedValueOnce({ data: {
      ...ejemploPuam, alternativas: [{ ...ejemploPuam.alternativas[0], a_confirmar: [] }],
      trazabilidad: [{ paso: 'Evaluación final del derecho', valor: 'solo alternativa', unidad: 'texto', formula: ejemploPuam.resumen, norma: 'Ley 27.260' }],
    } })
    get.mockResolvedValueOnce({ data: { periodo: '2026-11', puam: '450000.00', normas: { puam: { norma: 'Otra norma' } } } })
    renderDerecho(consulta('0'))
    await evaluar(user)
    expect(await screen.findByText(/Sin importe de referencia verificable/)).toBeVisible()
    expect(screen.queryByText('$ 450.000,00')).not.toBeInTheDocument()
    expect(screen.getByText(/Verificá residencia/)).toBeVisible()
    expect(document.body.textContent).not.toContain(ejemploPuam.resumen)
  })

  it('otra prestación afecta el control y no se interpreta su importe como número de beneficios', async () => {
    const user = userEvent.setup()
    const puam = ejemploPuam.alternativas[0]
    post.mockResolvedValueOnce({ data: {
      ...ejemploSinDerecho,
      alternativas: [{ ...puam, disponible: false, requisitos: [{ requisito: 'Otras prestaciones', cumple: false, detalle: 'Declara otra prestación.' }] }],
    } })
    renderDerecho(consulta('200000'))
    expect(screen.getByText(/Puede afectar la evaluación de la PUAM/)).toBeVisible()
    expect(screen.queryByText(/Solo cambia el bono/)).not.toBeInTheDocument()
    await evaluar(user)
    expect(await screen.findByText('Faltan requisitos')).toBeVisible()
    expect(post.mock.calls[0][1].body.otras_prestaciones).toBe('200000.00')
    expect(screen.getByText(/Si cobra una única prestación/)).toBeVisible()
    expect(get).not.toHaveBeenCalled()
    expect(screen.queryByText('Posible alternativa')).not.toBeInTheDocument()
  })

  it('atenúa una evaluación anterior si cambia la fecha y permite volver a evaluar', async () => {
    const user = userEvent.setup()
    const store = consulta()
    post.mockResolvedValueOnce({ data: ejemploPuam })
    renderDerecho(store)
    await evaluar(user)
    expect(await screen.findByText('Posible alternativa')).toBeVisible()
    act(() => store.set('derecho.fecha', '2026-11-01'))
    // Lo de antes queda atenuado y sin poder usarse hasta que llega la evaluación de la fecha nueva.
    expect(screen.getByText('Cambiaste un dato')).toBeVisible()
    expect(screen.getByText('Posible alternativa').closest('[inert]')).not.toBeNull()
    post.mockResolvedValueOnce({ data: { ...ejemploPuam, fecha_evaluacion: '2026-11-01' } })
    await evaluar(user)
    expect(await screen.findByText(/Evaluado al 01\/11\/2026/)).toBeVisible()
  })

  it('una respuesta tardía tras una edición no habilita el pase al haber', async () => {
    const user = userEvent.setup()
    const store = consulta()
    let completar!: (value: unknown) => void
    post.mockImplementationOnce(() => new Promise((resolve) => { completar = resolve }))
    renderDerecho(store)
    await evaluar(user)
    act(() => store.set('carga.servicios', [{ id: 1, desde: '2001-01-01', hasta: '2020-01-01', tipo: 'dependencia', con_aportes: true }]))
    await act(async () => completar({ data: ejemploCumple }))
    expect(await screen.findByText(/Volvé a evaluar el derecho/)).toBeVisible()
    expect(screen.queryByRole('button', { name: /Calcular primer haber/ })).not.toBeInTheDocument()
  })

  it('no habilita el cálculo si los indicadores de derecho se contradicen', async () => {
    const user = userEvent.setup()
    post.mockResolvedValueOnce({ data: { ...ejemploCumple, tiene_derecho: false } })
    renderDerecho(consulta())
    await evaluar(user)
    const titulo = await screen.findByRole('heading', { name: 'Revisá los requisitos de jubilación ordinaria' })
    expect(titulo.closest('section')).toHaveTextContent('La respuesta no permite confirmar una vía')
    expect(screen.queryByRole('button', { name: /Calcular primer haber/ })).not.toBeInTheDocument()
  })

  it('no usa el monto del mes si falta la fuente y no deduce que cero descarta otro derecho', async () => {
    const user = userEvent.setup()
    post.mockResolvedValueOnce({ data: ejemploPuam })
    get.mockResolvedValueOnce({ data: { periodo: '2026-10', puam: '450000.00', normas: { puam: {} } } })
    renderDerecho(consulta('0'))
    await evaluar(user)
    expect(await screen.findByText(/Sin importe de referencia verificable/)).toBeVisible()
    expect(screen.getByText('Otras prestaciones.').closest('li')).toHaveTextContent('incluso sin cobrarlo')
    expect(screen.queryByText('$ 450.000,00')).not.toBeInTheDocument()
  })

  it('una evaluación no disponible no informa una denegación', async () => {
    const user = userEvent.setup()
    post.mockResolvedValueOnce({ response: new Response(null, { status: 404 }) })
    renderDerecho(consulta())
    await evaluar(user)
    expect(await screen.findByText(/No se pudo verificar el derecho/)).toBeVisible()
    expect(screen.queryByText('Requiere revisión')).not.toBeInTheDocument()
  })
})
