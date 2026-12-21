import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import ejemploResultado from '../../../contracts/ejemplos/encuadre.resultado.json'
import ejemploSolicitud from '../../../contracts/ejemplos/encuadre.solicitud.json'
import ejemploDosRegimenes from '../../../contracts/ejemplos/encuadre-dos-regimenes.resultado.json'
import { apiClient } from '../../src/api/client'
import { serviceSchema } from '../../src/features/caso/caseDraft'
import { importServiceRows } from '../../src/features/caso/historyCsv'
import { serviceClassChange, serviceClassOf } from '../../src/features/caso/serviceClass'
import { initialRegimeDraft } from '../../src/features/caso/specialRegime'
import {
  armarEncuadre, estadoDeVia, regimenDeLaVia, regimenesDelCaso, type Caso, type EncuadreResultado, type Via,
} from '../../src/features/encuadre/encuadreDraft'
import { EncuadrePage } from '../../src/features/encuadre/EncuadrePage'
import { CaseStore, CaseStoreContext } from '../../src/lib/caso/caseStore'

/** T-171: marcar el régimen de cada servicio y comparar todas las vías, sin elegir antes ninguna. */

vi.mock('../../src/api/client', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../src/api/client')>(),
  apiEnv: { baseUrl: 'http://localhost:8000', mode: 'backend' },
  apiClient: { GET: vi.fn(), POST: vi.fn() },
}))
const calculateInitial = vi.fn()
vi.mock('../../src/features/haber-inicial/initialCalculation', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../src/features/haber-inicial/initialCalculation')>(),
  calculateInitial: (...args: unknown[]) => calculateInitial(...args),
}))

const { regimenes, ...comun } = ejemploSolicitud.value
const caso = { ...comun, prestacion: 'jubilacion_ordinaria' } as Caso
const resultado = ejemploResultado.value as unknown as EncuadreResultado
const [docente, general] = resultado.vias
const dosRegimenes = ejemploDosRegimenes.value as unknown as EncuadreResultado
const responder = (value: unknown) => vi.mocked(apiClient.POST).mockResolvedValue(value as never)

beforeEach(() => { vi.mocked(apiClient.POST).mockReset(); calculateInitial.mockReset() })

describe('La clase de cada servicio', () => {
  const servicio = { desde: '2000-01-01', hasta: '2010-12-31', tipo: 'dependencia', con_aportes: true } as const

  it('es una sola: elegir un régimen saca el otro y lo que era solo docente', () => {
    const marcado = { ...servicio, regimen_especial: 'docente', frente_a_alumnos: true, escuela_desfavorable: true } as const
    expect(serviceClassOf(marcado)).toBe('docente')
    expect({ ...marcado, ...serviceClassChange('rural') }).toEqual({
      ...servicio, regimen_diferencial: 'rural', regimen_especial: undefined, frente_a_alumnos: undefined, escuela_desfavorable: undefined,
    })
    expect({ ...marcado, ...serviceClassChange('docente_universitario') }).toMatchObject({ frente_a_alumnos: true, escuela_desfavorable: undefined })
  })

  it('marca antes de enviar lo que la API rechaza', () => {
    const problema = (cambio: object) => serviceSchema.safeParse({ ...servicio, regimen_especial: 'docente', ...cambio }).error?.issues[0]
    expect(problema({})).toBeUndefined()
    expect(problema({ moratoria: true })).toMatchObject({ path: ['regimen_especial'] })
    expect(problema({ tipo: 'autonomo' })?.message).toBe('Los servicios de un régimen especial son en relación de dependencia.')
  })

  it('entra desde una planilla', () => {
    expect(importServiceRows('desde;hasta;tipo;con_aportes;regimen_especial;frente_a_alumnos\n2000-01-01;2010-12-31;dependencia;sí;docente;sí'))
      .toEqual([{ ...servicio, regimen_especial: 'docente', frente_a_alumnos: true }])
  })
})

describe('La solicitud del encuadre', () => {
  it('arma exacta la del ejemplo, sin la prestación ni el régimen', () => {
    expect(armarEncuadre({ ...caso, detalle_promedio: true }, { docente: { base: '1.600.000,00', pais: '' } }).solicitud).toEqual(ejemploSolicitud.value)
  })

  it('sin la base igual se puede comparar, y un importe mal escrito se marca', () => {
    expect(armarEncuadre(caso, {}).solicitud).not.toHaveProperty('regimenes')
    expect(armarEncuadre(caso, { docente: { base: 'mucho', pais: '' } })).toMatchObject({ errores: { 'base.docente': expect.stringContaining('Ingresá un importe') } })
    expect(armarEncuadre(caso, { docente: { base: '0', pais: '' } }).errores).toEqual({ 'base.docente': 'Ingresá un importe mayor que cero.' })
  })

  it('usa los datos del régimen que ya está en la carga', () => {
    const conRegimen = { ...caso, regimen: 'docente', regimen_especial: { remuneracion_cargo: '2000000.00', anios_servicios_regimen: 12, anios_frente_a_alumnos: 10 } } as Caso
    expect(armarEncuadre(conRegimen, { docente: { base: '1', pais: '' } }).solicitud?.regimenes).toEqual([{ regimen: 'docente', datos: conRegimen.regimen_especial }])
    expect(regimenesDelCaso(conRegimen)).toEqual(['docente'])
  })
})

describe('Elegir una vía', () => {
  it('deja en la carga el régimen con los años contados, y conserva lo que ya estaba', () => {
    expect(regimenDeLaVia(undefined, docente)).toMatchObject({
      regimen: 'docente', remuneracion_cargo: '1600000.00', anios_servicios_regimen: '12', anios_frente_a_alumnos: '10', ultimo_cese_en_regimen: '',
    })
    const previo = { ...initialRegimeDraft, regimen: 'docente' as const, anios_servicios_regimen: '12' }
    expect(regimenDeLaVia(previo, general)).toEqual({ ...previo, regimen: 'general' })
  })

  it('un requisito del que falta el dato no se lee como «no cumple»', () => {
    const investigador = {
      ...general, codigo: 'investigador', disponible: false, requisitos: [{ requisito: 'Últimos 5 años en el país', cumple: false, detalle: 'Falta el dato.' }],
      faltan: [{ campo: 'ultimos_cinco_anios_en_el_pais', texto: 'Si los 5 años previos al cese fueron en el país.' }],
    } as Via
    expect(estadoDeVia(investigador)).toBe('falta_dato')
    expect(estadoDeVia({ ...investigador, faltan: [] })).toBe('no_cumple')
  })
})

function mostrar(store = new CaseStore()) {
  const onCalculated = vi.fn()
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <CaseStoreContext value={store}><MemoryRouter><EncuadrePage onCalculated={onCalculated} /></MemoryRouter></CaseStoreContext>
    </QueryClientProvider>,
  )
  return { store, onCalculated, user: userEvent.setup() }
}
function conCaso(cambio: Partial<Caso> = {}) {
  const store = new CaseStore()
  store.load({ 'carga.solicitud': { ...caso, ...cambio } })
  return store
}

describe('La pantalla', () => {
  it('sin un caso lleva a la carga', () => {
    mostrar()
    expect(screen.getByRole('link', { name: 'Ir a la carga del caso' })).toHaveAttribute('href', '/caso')
  })

  it('compara, ordena las vías y dice cuál paga más', async () => {
    responder({ data: resultado })
    const { user } = mostrar(conCaso())
    await user.type(screen.getByLabelText(/^Remuneración del cargo al cese/), '1600000')
    await user.click(screen.getByRole('button', { name: 'Comparar regímenes' }))

    expect(vi.mocked(apiClient.POST)).toHaveBeenCalledWith('/v1/encuadre', { body: { ...ejemploSolicitud.value, regimenes } })
    expect(await screen.findByText(resultado.resumen)).toBeVisible()
    expect(screen.getByRole('heading', { name: 'Vías posibles' })).toHaveFocus()
    const tarjeta = screen.getByRole('article', { name: 'Régimen docente' })
    expect(within(tarjeta).getByText('La que más paga')).toBeInTheDocument()
    expect(within(tarjeta).getByText('$ 1.312.000,00')).toBeInTheDocument()
    expect(within(screen.getByRole('article', { name: 'Jubilación ordinaria del régimen general' })).queryByText('La que más paga')).not.toBeInTheDocument()
    expect(within(screen.getByRole('list', { name: 'Servicios por clase' })).getAllByRole('listitem').map((x) => x.textContent))
      .toEqual(['Docente · 12 años', 'Tareas penosas o insalubres · 10 años', 'Comunes · 8 años'])
  })

  it('informa aparte el reclamo por dos regímenes, con lo que hay en contra (T-189)', async () => {
    responder({ data: dosRegimenes })
    const { user } = mostrar(conCaso())
    await user.click(screen.getByRole('button', { name: 'Comparar regímenes' }))

    const reclamo = await screen.findByRole('region', { name: /^Reclamo posible/ })
    expect(reclamo).not.toHaveTextContent(/se cumplen los dos/i)
    expect(reclamo).toHaveTextContent('Haber si prospera el reclamo')
    expect(reclamo).toHaveTextContent('La vía universitaria no está disponible')
    expect(reclamo).toHaveTextContent('Último cese en la universidad')
    expect(reclamo).toHaveTextContent('Fallos de cámara')
    for (const importe of ['$ 2.550.000,00', '$ 984.000,00', '$ 81.785,13', '$ 3.452.214,87', '+ $ 902.214,87']) {
      expect(within(reclamo).getAllByText(importe).length).toBeGreaterThan(0)
    }
    expect(within(reclamo).getByText('En contra').nextElementSibling).toHaveTextContent('Ley 26.508 art. 1 inc. b')
    expect(within(reclamo).getByText(/El último cese no fue en la universidad/)).toBeInTheDocument()
    // No es una vía: la que más paga sigue siendo la del investigador.
    expect(within(screen.getByRole('article', { name: /investigad/i })).getByText('La que más paga')).toBeInTheDocument()
  })

  it('con el cese cumplido mantiene la hipótesis sin advertir que falta el cese', async () => {
    const data = structuredClone(dosRegimenes)
    const via = data.vias.find(({ codigo }) => codigo === 'docente_universitario')!
    via.disponible = true
    via.requisitos = via.requisitos.map((r) => r.cumple ? r : { ...r, cumple: true, detalle: 'Cese universitario.' })
    data.integracion!.notas = ['El último cese fue en la universidad.']
    responder({ data })
    const { user } = mostrar(conCaso())
    await user.click(screen.getByRole('button', { name: 'Comparar regímenes' }))
    const reclamo = await screen.findByRole('region', { name: /^Reclamo posible/ })
    expect(reclamo).toHaveTextContent('Haber si prospera el reclamo')
    expect(reclamo).not.toHaveTextContent('La vía universitaria no está disponible')
    expect(reclamo).not.toHaveTextContent(/se cumplen los dos/i)
  })

  it('distingue la analogía cuando el otro régimen es docente', async () => {
    const data = structuredClone(dosRegimenes)
    data.integracion!.regimenes[0].regimen = 'docente'
    responder({ data })
    const { user } = mostrar(conCaso())
    await user.click(screen.getByRole('button', { name: 'Comparar regímenes' }))
    const reclamo = await screen.findByRole('region', { name: /^Reclamo posible/ })
    expect(reclamo).toHaveTextContent('Analogía con fallos de investigadores')
    expect(reclamo).not.toHaveTextContent('Fallos de cámara')
  })

  it('sin dos regímenes simultáneos no hay reclamo', async () => {
    responder({ data: resultado })
    const { user } = mostrar(conCaso())
    await user.click(screen.getByRole('button', { name: 'Comparar regímenes' }))
    await screen.findByText(resultado.resumen)
    expect(screen.queryByText(/^Reclamo posible/)).not.toBeInTheDocument()
  })

  it('elegir una vía calcula su solicitud y la deja como el caso en curso', async () => {
    responder({ data: resultado })
    calculateInitial.mockResolvedValue({ calculation: { result: {} } })
    const { store, onCalculated, user } = mostrar(conCaso())
    await user.click(screen.getByRole('button', { name: 'Comparar regímenes' }))
    const tarjeta = await screen.findByRole('article', { name: 'Régimen docente' })
    await user.click(within(tarjeta).getByRole('button', { name: 'Ver el cálculo completo' }))

    await waitFor(() => expect(onCalculated).toHaveBeenCalled())
    expect(calculateInitial).toHaveBeenCalledWith(docente.solicitud, false)
    expect(store.get('carga.solicitud')).toEqual(docente.solicitud)
    expect(store.get('carga.regimen')).toMatchObject({ regimen: 'docente', anios_servicios_regimen: '12' })
  })

  it('un rechazo de la base se corrige en el campo de su régimen', async () => {
    responder({ error: { codigo: 'SOLICITUD_INVALIDA', mensaje: 'La base no vale.', detalles: [{ campo: 'regimenes.0.datos.remuneracion_cargo', problema: 'La base no vale.' }] } })
    const { user } = mostrar(conCaso())
    await user.type(screen.getByLabelText(/^Remuneración del cargo al cese/), '5')
    await user.click(screen.getByRole('button', { name: 'Comparar regímenes' }))
    await user.click(await screen.findByRole('button', { name: /^Corregir/ }))
    expect(screen.getByLabelText(/^Remuneración del cargo al cese/)).toHaveAttribute('aria-invalid', 'true')
  })

  it('nombra en castellano el dato del régimen que falta', async () => {
    responder({ error: { codigo: 'SOLICITUD_INVALIDA', mensaje: 'Faltan los años.', detalles: [{ campo: 'regimenes.0.datos.anios_servicios_regimen', problema: 'Los regímenes docentes exigen los años.' }] } })
    const { user } = mostrar(conCaso())
    await user.click(screen.getByRole('button', { name: 'Comparar regímenes' }))
    expect(await screen.findByText('Regímenes › 1.º › Datos › Años de servicios en el régimen')).toBeVisible()
  })

  it('sin servicios marcados explica cómo aparecen las demás vías', () => {
    mostrar(conCaso({ servicios: [{ desde: '1990-01-01', hasta: '2026-10-31', tipo: 'dependencia', con_aportes: true }] }))
    expect(screen.getByText(/Ningún servicio está marcado en un régimen especial/)).toBeVisible()
  })
})
