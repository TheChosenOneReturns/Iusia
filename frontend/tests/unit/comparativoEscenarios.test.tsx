import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import solicitud from '../../../contracts/ejemplos/comparativo.solicitud.json'
import resultadoDorado from '../../../contracts/ejemplos/comparativo.resultado.json'
import { apiClient } from '../../src/api/client'
import { ComparativoPage } from '../../src/features/comparativo/ComparativoPage'
import {
  MAX_ESCENARIOS,
  MAX_NOMBRE_ESCENARIO,
  agregarEscenario,
  armarSolicitud,
  borradorVacio,
  duplicarEscenario,
  escenariosDesdeResultado,
  escenariosDesactualizados,
  estadoBaseEstimada,
  fijarComoBase,
  moverEscenario,
  quitarEscenario,
  sugerirNombreUnico,
  validarBorrador,
  type ComparativoBorrador,
  type ComparativoResultado,
  type ComparativoSolicitud,
  type EscenarioBorrador,
  type HaberInicialSolicitud,
} from '../../src/features/comparativo/comparativoDraft'
import { liquidacionVacia } from '../../src/features/liquidacion/liquidationDraft'
import { CaseStore, CaseStoreContext } from '../../src/lib/caso/caseStore'
import { separar, unir } from '../../src/lib/casos/resultados'

vi.mock('../../src/api/client', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../src/api/client')>(),
  apiEnv: { mode: 'backend' },
  apiClient: { GET: vi.fn(async () => ({ data: undefined })), POST: vi.fn() },
}))

const caso = solicitud.value.haber_inicial as unknown as HaberInicialSolicitud
const resultado = resultadoDorado.value as unknown as ComparativoResultado

function renderComparativo(store: CaseStore) {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <CaseStoreContext value={store}>
        <MemoryRouter>
          <ComparativoPage />
        </MemoryRouter>
      </CaseStoreContext>
    </QueryClientProvider>,
  )
}

function crearEscenario(id: number, overrides: Partial<EscenarioBorrador> = {}): EscenarioBorrador {
  return {
    id,
    nombre: `Escenario ${id}`,
    criterio_actualizacion: 'oficial',
    tope_haber_maximo: true,
    tramos_sentencia: [],
    ...overrides,
  }
}

describe('Modelo de escenarios personalizados (E3-01)', () => {
  it('parte de la propuesta automática conservando orden, criterios, topes y tramos', () => {
    const lista = escenariosDesdeResultado(resultado)
    expect(lista.map((e) => e.nombre)).toEqual(resultado.escenarios.map((e) => e.nombre))
    expect(lista[2]).toMatchObject({
      nombre: 'ISBIC y Ley 27.426 en 2020',
      criterio_actualizacion: 'judicial_isbic',
      tope_haber_maximo: true,
      tramos_sentencia: [{ id: 1, desde: '2020-01', hasta: '2020-12', formula: 'ley_27426' }],
    })
  })

  it('duplica con nombres únicos, respeta 80 caracteres y no desplaza la base', () => {
    const inicial = [crearEscenario(1, { nombre: 'Cálculo legal' }), crearEscenario(2, { nombre: 'Elliff' })]
    const unaCopia = duplicarEscenario(inicial, 1)
    expect(unaCopia.map((e) => e.nombre)).toEqual(['Cálculo legal', 'Cálculo legal (copia)', 'Elliff'])
    const dosCopias = duplicarEscenario(unaCopia, 1)
    expect(dosCopias.map((e) => e.nombre)).toEqual([
      'Cálculo legal',
      'Cálculo legal (copia 2)',
      'Cálculo legal (copia)',
      'Elliff',
    ])

    const largo = 'A'.repeat(MAX_NOMBRE_ESCENARIO)
    const sugerido = sugerirNombreUnico(largo, [{ nombre: largo }])
    expect(sugerido.length).toBeLessThanOrEqual(MAX_NOMBRE_ESCENARIO)
    expect(sugerido).not.toBe(largo)
  })

  it('reordena, fija base y evita quedar sin escenarios', () => {
    const lista = [crearEscenario(1), crearEscenario(2), crearEscenario(3)]
    expect(moverEscenario(lista, 0, 2).map((e) => e.id)).toEqual([2, 3, 1])
    expect(fijarComoBase(lista, 3).map((e) => e.id)).toEqual([3, 1, 2])
    expect(quitarEscenario([crearEscenario(1)], 1)).toHaveLength(1)
  })

  it('valida nombres únicos (sin distinguir mayúsculas ni espacios), vacío y largo máximo', () => {
    const errores = validarBorrador({
      ...borradorVacio,
      modoEscenarios: 'personalizado',
      escenarios: [
        crearEscenario(1, { nombre: '  Elliff  ' }),
        crearEscenario(2, { nombre: 'elliff' }),
        crearEscenario(3, { nombre: '   ' }),
        crearEscenario(4, { nombre: 'X'.repeat(MAX_NOMBRE_ESCENARIO + 1) }),
      ],
    })
    expect(errores['escenarios.0.nombre']).toMatch(/Ya existe otro escenario/)
    expect(errores['escenarios.1.nombre']).toMatch(/Ya existe otro escenario/)
    expect(errores['escenarios.2.nombre']).toMatch(/Ingresá un nombre/)
    expect(errores['escenarios.3.nombre']).toMatch(/80 caracteres/)
  })

  it('valida tramos con courtIntervalSchema y restricciones del régimen especial', () => {
    const errores = validarBorrador(
      {
        ...borradorVacio,
        modoEscenarios: 'personalizado',
        escenarios: [
          crearEscenario(1, {
            tramos_sentencia: [{ id: 1, desde: '2010-01', hasta: '2011-12', formula: 'badaro' }],
          }),
          crearEscenario(2, {
            movilidad_regimen_especial: true,
            tope_haber_maximo: false,
            tramos_sentencia: [{ id: 1, desde: '2020-01', hasta: '2020-12', formula: 'ley_27426' }],
          }),
        ],
      },
      { permiteRegimenEspecial: true, tieneSerieCargo: false },
    )
    expect(errores['escenarios.0.tramos_sentencia.0.hasta']).toMatch(/Badaro rige solo/)
    expect(errores['escenarios.1.movilidad_regimen_especial']).toMatch(/remuneración del cargo/)
    expect(errores['escenarios.1.tramos_sentencia']).toMatch(/No se puede combinar/)
    expect(errores['escenarios.1.tope_haber_maximo']).toMatch(/no lleva el tope/)
  })

  it('acepta 1, 2 y 8 escenarios y rechaza el noveno', () => {
    const con = (n: number): ComparativoBorrador => ({
      ...borradorVacio,
      modoEscenarios: 'personalizado',
      escenarios: Array.from({ length: n }, (_, i) => crearEscenario(i + 1)),
    })

    expect(validarBorrador(con(1))).toEqual({})
    expect(validarBorrador(con(2))).toEqual({})
    expect(validarBorrador(con(8))).toEqual({})
    expect(validarBorrador(con(9)).escenarios).toMatch(/hasta 8 escenarios/)

    // Los helpers de UI no permiten pasar de 8.
    const ocho = con(8).escenarios!
    expect(agregarEscenario(ocho)).toHaveLength(MAX_ESCENARIOS)
    expect(duplicarEscenario(ocho, 1)).toHaveLength(MAX_ESCENARIOS)

    // Serialización estricta sin `id` internos.
    const payload = armarSolicitud(caso, con(2))
    expect(payload.escenarios).toEqual([
      { nombre: 'Escenario 1', criterio_actualizacion: 'oficial', tope_haber_maximo: true, tramos_sentencia: [] },
      { nombre: 'Escenario 2', criterio_actualizacion: 'oficial', tope_haber_maximo: true, tramos_sentencia: [] },
    ])
  })

  it('advierte el cambio de base solo cuando lo cobrado es estimado', () => {
    const baseOriginal = {
      ...borradorVacio,
      modoEscenarios: 'personalizado' as const,
      base_inicial: 'Cálculo legal',
      escenarios: [crearEscenario(1, { nombre: 'Cálculo legal' }), crearEscenario(2, { nombre: 'ISBIC', criterio_actualizacion: 'judicial_isbic' })],
    }
    expect(estadoBaseEstimada(baseOriginal).cambioDeBase).toBe(false)

    const reordenado = { ...baseOriginal, escenarios: fijarComoBase(baseOriginal.escenarios, 2) }
    const estadoEstimado = estadoBaseEstimada(reordenado)
    expect(estadoEstimado.cambioDeBase).toBe(true)
    expect(estadoEstimado.aviso).toMatch(/pasó de «Cálculo legal» a «ISBIC»/)
    expect(estadoEstimado.aviso).toMatch(/ISBIC/)

    const estadoConRecibos = estadoBaseEstimada({ ...reordenado, cobrado: 'liquidacion' })
    expect(estadoConRecibos.cambioDeBase).toBe(false)
    expect(estadoConRecibos.nota).toMatch(/recibos/)
  })
})

describe('Flujo de editor y reapertura en ComparativoPage (E3-01)', () => {
  it('parte de la propuesta, duplica, edita, cambia la base y envía el pedido exacto', async () => {
    const user = userEvent.setup()
    const respuestaCustom: ComparativoResultado = {
      ...resultado,
      escenarios: [
        { ...resultado.escenarios[1], nombre: 'Base ISBIC' },
        { ...resultado.escenarios[0], nombre: 'Legal copia' },
      ],
      no_aplican: [],
      mayor_total: 'Legal copia',
    }
    vi.mocked(apiClient.POST).mockResolvedValueOnce({ data: respuestaCustom, response: new Response() } as never)

    const store = new CaseStore()
    store.load({
      'haber.calculo': { result: { haber_inicial: '7106.29' }, request: caso },
      'comparativo.solicitud': { haber_inicial: caso },
      'comparativo.resultado': resultado,
    })
    renderComparativo(store)

    await user.click(screen.getByRole('button', { name: 'Duplicar o editar estos escenarios' }))
    expect(screen.getByText('4 de 8 escenarios')).toBeInTheDocument()

    // Duplica el primer escenario y quita los dos últimos para dejar una comparación clara de 2 alternativas.
    await user.click(screen.getByRole('button', { name: 'Duplicar escenario Cálculo legal' }))
    expect(screen.getByText('5 de 8 escenarios')).toBeInTheDocument()

    // Cambiar la base al escenario con ISBIC dispara la advertencia explícita.
    await user.click(screen.getByRole('button', { name: 'Quitar escenario ISBIC y Ley 27.426 hasta 06/2024' }))
    await user.click(screen.getByRole('button', { name: 'Quitar escenario ISBIC y Ley 27.426 en 2020' }))
    await user.click(screen.getByRole('button', { name: 'Quitar escenario Cálculo legal' }))
    expect(screen.getByText('2 de 8 escenarios')).toBeInTheDocument()

    const lista = screen.getByRole('list', { name: 'Lista de escenarios personalizados' })
    const items = within(lista).getAllByRole('listitem')
    await user.click(within(items[1]).getByRole('button', { name: 'Usar como base' }))
    expect(screen.getByText(/La base estimada pasó de «Cálculo legal» a «ISBIC hasta 02\/2009»/)).toBeVisible()

    // Edita nombres antes de comparar.
    const inputsNombre = screen.getAllByLabelText(/^Nombre/)
    await user.clear(inputsNombre[0])
    await user.type(inputsNombre[0], 'Base ISBIC')
    await user.clear(inputsNombre[1])
    await user.type(inputsNombre[1], 'Legal copia')

    vi.mocked(apiClient.POST).mockClear()
    await user.click(screen.getByRole('button', { name: 'Comparar escenarios' }))

    expect(apiClient.POST).toHaveBeenCalledTimes(1)
    expect(apiClient.POST).toHaveBeenCalledWith('/v1/comparativo', {
      body: {
        haber_inicial: caso,
        escenarios: [
          { nombre: 'Base ISBIC', criterio_actualizacion: 'judicial_isbic', tope_haber_maximo: true, tramos_sentencia: [] },
          { nombre: 'Legal copia', criterio_actualizacion: 'oficial', tope_haber_maximo: true, tramos_sentencia: [] },
        ],
      },
    })

    // Verifica que el resultado muestra la base estimada y la separación respecto de una recomendación profesional.
    expect(await screen.findByText(/estimado con «Base ISBIC»/)).toBeVisible()
    expect(screen.getByText(/No constituye recomendación profesional/)).toBeVisible()
    const tabla = screen.getByRole('table', { name: 'Escenarios' })
    expect(within(tabla).getByRole('row', { name: /Base ISBIC/ })).toHaveTextContent('Base estimada')

    // Verifica persistencia y reapertura mediante separar/unir.
    const { borrador, resultados } = separar(store.snapshot())
    const reabierto = new CaseStore()
    reabierto.restore(unir(borrador, resultados))
    const borradorReabierto = reabierto.get<ComparativoBorrador>('comparativo.borrador')
    const solicitudReabierta = reabierto.get<ComparativoSolicitud>('comparativo.solicitud')
    expect(borradorReabierto.modoEscenarios).toBe('personalizado')
    expect(borradorReabierto.escenarios?.map((e) => e.nombre)).toEqual(['Base ISBIC', 'Legal copia'])
    expect(escenariosDesactualizados(borradorReabierto, solicitudReabierta)).toBe(false)
  })

  it('bloquea el envío con 9 escenarios cargados y deshabilita agregar/duplicar al llegar a 8', async () => {
    const user = userEvent.setup()
    const store = new CaseStore()
    const nueve = Array.from({ length: 9 }, (_, i) => crearEscenario(i + 1))
    store.load({
      'carga.solicitud': caso,
      'comparativo.borrador': {
        ...borradorVacio,
        propio: true,
        modoEscenarios: 'personalizado',
        escenarios: nueve,
      },
    })
    vi.mocked(apiClient.POST).mockClear()
    renderComparativo(store)

    expect(screen.getByText('9 de 8 escenarios')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Agregar escenario' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: 'Comparar escenarios' }))
    expect(apiClient.POST).not.toHaveBeenCalled()
    expect(screen.getAllByText(/Podés comparar hasta 8 escenarios/).length).toBeGreaterThan(0)
  })

  it('al reabrir con escenarios guardados y luego cambiar el orden, marca desactualizado y oculta el pase a Liquidación', async () => {
    const user = userEvent.setup()
    const escenarios = [
      crearEscenario(1, { nombre: 'Legal' }),
      crearEscenario(2, { nombre: 'ISBIC', criterio_actualizacion: 'judicial_isbic' }),
    ]
    const solicitudGuardada: ComparativoSolicitud = {
      haber_inicial: caso,
      escenarios: [
        { nombre: 'Legal', criterio_actualizacion: 'oficial', tope_haber_maximo: true, tramos_sentencia: [] },
        { nombre: 'ISBIC', criterio_actualizacion: 'judicial_isbic', tope_haber_maximo: true, tramos_sentencia: [] },
      ],
    }
    const resultadoGuardado: ComparativoResultado = {
      ...resultado,
      escenarios: [
        { ...resultado.escenarios[0], nombre: 'Legal' },
        { ...resultado.escenarios[1], nombre: 'ISBIC' },
      ],
      mayor_total: 'ISBIC',
    }
    const store = new CaseStore()
    store.load({
      'carga.solicitud': caso,
      'liquidacion.borrador': liquidacionVacia,
      'comparativo.borrador': {
        ...borradorVacio,
        propio: true,
        modoEscenarios: 'personalizado',
        base_inicial: 'Legal',
        escenarios,
      },
      'comparativo.solicitud': solicitudGuardada,
      'comparativo.resultado': resultadoGuardado,
    })

    renderComparativo(store)
    expect(screen.queryByText(/Cambiaron los escenarios/)).not.toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: /Liquidar este escenario/ })).toHaveLength(2)

    await user.click(screen.getByRole('button', { name: 'Usar como base' }))
    expect(screen.getByText(/Cambiaron los escenarios de la comparación/)).toBeVisible()
    expect(screen.queryAllByRole('link', { name: /Liquidar este escenario/ })).toHaveLength(0)
  })
})
