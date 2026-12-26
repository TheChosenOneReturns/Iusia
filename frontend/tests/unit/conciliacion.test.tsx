import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import ejemploResultado from '../../../contracts/ejemplos/conciliacion.resultado.json'
import ejemploSolicitud from '../../../contracts/ejemplos/conciliacion.solicitud.json'
import ejemploSimulado from '../../../contracts/ejemplos/conciliacion-simulado.resultado.json'
import solicitudSimulada from '../../../contracts/ejemplos/conciliacion-simulado.solicitud.json'
import { apiClient } from '../../src/api/client'
import {
  baseDe, cambioDesde, casoParaComparar, coeficienteDe, completar, detalleVacio, editarDato, editarMes, filasDePlanilla, importeNoNegativo,
  leerBorrador, textoDeProcedencia, type Caso, type ConciliacionResultado, type ConciliacionSolicitud, type DetalleBorrador,
} from '../../src/features/conciliacion/conciliacionDraft'
import { ConciliacionPage } from '../../src/features/conciliacion/ConciliacionPage'
import { conciliacionReport } from '../../src/features/conciliacion/conciliacionWorkbook'
import { DetalleDialog } from '../../src/features/conciliacion/DetalleDialog'
import { leerDetalle, reconocerColumnas } from '../../src/features/conciliacion/leerDetalle'
import { CaseStore, CaseStoreContext } from '../../src/lib/caso/caseStore'
import { estadoDelCotejo } from '../../src/features/traspasos/datos'
import type { DocumentLine } from '../../src/lib/documentos/tipos'

/** T-192: el detalle del beneficio de ANSES contra el caso. Los documentos son inventados: ANSES no publica el formato. */

vi.mock('../../src/api/client', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../src/api/client')>(),
  apiEnv: { baseUrl: 'http://localhost:8000', mode: 'backend' },
  apiClient: { GET: vi.fn(), POST: vi.fn() },
}))

const solicitud = ejemploSolicitud.value as unknown as ConciliacionSolicitud
const resultado = ejemploResultado.value as unknown as ConciliacionResultado
const caso = solicitud.haber_inicial as Caso
const responder = (value: unknown) => vi.mocked(apiClient.POST).mockResolvedValue(value as never)
const hoja = (...filas: string[]): DocumentLine[] => filas.map((text, i) => ({
  page: 1 + Math.floor(i / 40), text, origen: 'texto', caja: { izquierda: 0.1, arriba: 0.05 + (i % 40) * 0.02, ancho: 0.7, alto: 0.015 },
}))

beforeEach(() => { vi.mocked(apiClient.POST).mockReset() })

/** El borrador que da la solicitud del ejemplo. */
function borradorDelEjemplo(): DetalleBorrador {
  const { meses = [], ...datos } = solicitud.detalle_beneficio
  return completar({
    datos: { ...detalleVacio.datos, ...Object.fromEntries(Object.entries(datos).map(([k, v]) => [k, String(v)])) },
    meses: meses.map((m, i) => ({
      id: i + 1, periodo: m.periodo, tipo: 'dependencia', monto: m.remuneracion ?? '', coeficiente: m.coeficiente ?? '', actualizada: m.actualizada ?? '',
    })),
  })
}

it('E2-08 · una excepción sin justificar o desactualizada sigue pendiente en los traspasos', () => {
  const store = new CaseStore()
  const base = baseDe(solicitud)
  const documento = borradorDelEjemplo()
  const decision = { base, estado: 'excepcion', motivo: '' }
  store.load({ 'carga.solicitud': caso, 'conciliacion.borrador': documento, 'conciliacion.base': base,
    'conciliacion.resultado': resultado, 'conciliacion.decision': decision })
  expect(estadoDelCotejo(store)?.pendiente).toBe(true)
  store.set('conciliacion.decision', { ...decision, motivo: 'Comparación controlada con documento ficticio' })
  expect(estadoDelCotejo(store)).toEqual({ pendiente: false, texto: 'Excepción justificada' })
  store.set('conciliacion.borrador', { ...documento, meses: [] })
  expect(estadoDelCotejo(store)).toEqual({ pendiente: true, texto: 'Comparación desactualizada' })
})

describe('Leer el detalle del beneficio', () => {
  const encabezado = ['DETALLE DEL BENEFICIO', 'Fecha de cese: 31/10/2026', 'Fecha de alta: 01/11/2026']

  it('reconoce las columnas por la cuenta, aunque vengan en otro orden', () => {
    const leido = leerDetalle(hoja(
      ...encabezado,
      'PRESTACIÓN BÁSICA UNIVERSAL  203.182,22', 'PRESTACIÓN COMPENSATORIA  131.280,83', 'PRESTACIÓN ADICIONAL POR PERMANENCIA  1.017.426,46',
      'HABER INICIAL  $ 1.351.889,51', 'Años PC: 4  Años PAP: 31', 'PROMEDIO DE REMUNERACIONES  2.188.013,89',
      'PERÍODO  COEFICIENTE  REMUNERACIÓN  ACTUALIZADA',
      '11/2023  2,000000  850.000,00  1.700.000,00', '12/2023  1,500000  900.000,00  1.350.000,00', '01/2024  1,250000  1.000.000,00  1.250.000,00',
    ))

    expect(leido.columnas).toEqual(['coeficiente', 'remuneracion', 'actualizada'])
    expect(leido.comprobadas).toBe(true)
    expect(leido.filas.map(({ periodo, valores }) => [periodo, ...valores])).toEqual([
      ['2023-11', '2.000000', '850000.00', '1700000.00'], ['2023-12', '1.500000', '900000.00', '1350000.00'], ['2024-01', '1.250000', '1000000.00', '1250000.00'],
    ])
    expect(Object.fromEntries(Object.entries(leido.datos).map(([k, v]) => [k, v.valor]))).toEqual({
      fecha_cese: '2026-10-31', periodo_alta: '2026-11', pbu: '203182.22', pc: '131280.83', pap: '1017426.46', haber_inicial: '1351889.51',
      anios_pc: '4', anios_pap: '31', promedio_dependencia: '2188013.89',
    })
    expect(leido.datos.pbu).toMatchObject({ page: 1, lineas: [3] })
    expect(leido.avisos).toEqual([])
  })

  it('admite que en algunos meses rija un tope', () => {
    const filas = [['100.00', '3', '300.00'], ['200.00', '2', '400.00'], ['900.00', '5', '1000.00']].map((valores) => ({ valores }))
    expect(reconocerColumnas(filas)).toEqual({ columnas: ['remuneracion', 'coeficiente', 'actualizada'], comprobadas: true })
  })

  it('sin una cuenta que lo pruebe, propone y lo dice', () => {
    expect(reconocerColumnas([{ valores: ['850000.00', '1.405108'] }, { valores: ['900000.00', '1.305108'] }]))
      .toEqual({ columnas: ['remuneracion', 'coeficiente'], comprobadas: false })
    expect(reconocerColumnas([{ valores: ['850000.00', '1700000.00'] }])).toEqual({ columnas: ['remuneracion', 'actualizada'], comprobadas: false })
    expect(reconocerColumnas([{ valores: ['850000.00'] }])).toEqual({ columnas: ['remuneracion'], comprobadas: false })
    expect(reconocerColumnas([])).toEqual({ columnas: [], comprobadas: false })
  })

  it('separa los meses como autónomo y lee otras formas de escribir el mes', () => {
    const leido = leerDetalle(hoja(
      'SERVICIOS EN RELACIÓN DE DEPENDENCIA', 'Mayo 2019  50.000,00', '2019/06  51.000,00', '201907  52.000,00',
      'SERVICIOS AUTÓNOMOS', 'AGO-2019  1,234,567.89',
    ))
    expect(leido.filas.map(({ periodo, tipo, valores }) => [periodo, tipo, valores[0]])).toEqual([
      ['2019-05', 'dependencia', '50000.00'], ['2019-06', 'dependencia', '51000.00'], ['2019-07', 'dependencia', '52000.00'], ['2019-08', 'autonomo', '1234567.89'],
    ])
  })

  it('no toma como dato un número que no tiene su forma, ni un renglón de otra tabla', () => {
    const leido = leerDetalle(hoja(
      'Ley 24.241 PC art. 24', 'CUIL 20-00000000-0', 'Expediente 024-20-00000000-0-007-1',
      '11/2023  850.000,00  1,5  1.275.000,00', '12/2023  850.000,00  1,5  1.275.000,00', '01/2024  12,00',
    ))
    expect(leido.datos).toEqual({})
    expect(leido.filas).toHaveLength(2)
    expect(leido.avisos).toEqual([expect.stringContaining('No se tomó 01/2024 (pág. 1): el renglón trae otra cantidad de números')])
    expect(leerDetalle(hoja('Una carta cualquiera.')).avisos[0]).toContain('¿Es el detalle del beneficio?')
  })
})

describe('Los datos del documento', () => {
  it('arma exacta la solicitud del ejemplo', () => {
    expect(leerBorrador(borradorDelEjemplo())).toEqual({ detalle: solicitud.detalle_beneficio, errores: {} })
    expect(casoParaComparar({ ...caso, criterio_actualizacion: 'judicial_isbic', detalle_promedio: true })).toEqual(caso)
  })

  it('acepta los importes como los escribe una planilla', () => {
    expect(importeNoNegativo('$ 1.253.182,22')).toBe('1253182.22')
    expect(importeNoNegativo('850000')).toBe('850000.00')
    expect(importeNoNegativo('-1')).toBeUndefined()
    expect(coeficienteDe('1,405108')).toBe('1.405108')
    expect(coeficienteDe('x')).toBeUndefined()
    expect(filasDePlanilla('periodo\tremuneracion\tcoeficiente\tactualizada\n08/2026\t$ 1.250.000,00\t1,12\t1.400.000,00', 5)).toEqual([
      { id: 5, periodo: '2026-08', tipo: 'dependencia', monto: '1250000.00', coeficiente: '1,12', actualizada: '1400000.00', procedencia: { fuente: 'planilla' } },
    ])
  })

  it('marca cada dato que falta o está mal escrito', () => {
    const { errores } = leerBorrador(completar({
      datos: { ...detalleVacio.datos, pbu: 'mucho', anios_pap: '90' },
      meses: [{ id: 1, periodo: '', tipo: '', monto: '', coeficiente: 'x', actualizada: '' }],
    }))
    expect(errores).toEqual({
      pbu: expect.stringContaining('Ingresá un importe'), anios_pap: expect.stringContaining('de 0 a 70'),
      'meses.0.periodo': 'Ingresá el mes.', 'meses.0.tipo': 'Elegí el tipo.', 'meses.0.monto': 'Falta la remuneración o la actualizada.',
      'meses.0.coeficiente': expect.stringContaining('Ingresá el coeficiente'),
    })
    expect(leerBorrador(detalleVacio).errores).toEqual({ detalle: expect.stringContaining('al menos un dato') })
  })

  it('un dato leído y después corregido deja de ser del documento', () => {
    const leido = completar({
      datos: { ...detalleVacio.datos, pbu: '1.00' }, procedencias: { pbu: { fuente: 'documento', pagina: 2 } },
      meses: [{ id: 1, periodo: '2026-01', tipo: 'dependencia', monto: '1.00', coeficiente: '', actualizada: '', procedencia: { fuente: 'planilla' } }],
    })
    expect(textoDeProcedencia(leido.procedencias.pbu)).toBe('Documento, pág. 2')
    expect(textoDeProcedencia(editarDato(leido, 'pbu', '2.00').procedencias.pbu)).toBe('Documento, pág. 2 · corregido a mano')
    expect(editarDato(leido, 'pbu', '').procedencias).toEqual({})
    expect(textoDeProcedencia(editarMes(leido, 1, { monto: '3.00' }).meses[0].procedencia)).toBe('Planilla · corregido a mano')
    expect(textoDeProcedencia(undefined)).toBe('Cargado a mano')
  })

  it('sabe qué cambió desde que se comparó', () => {
    const borrador = borradorDelEjemplo()
    const base = baseDe(solicitud)
    expect(cambioDesde(base, caso, borrador)).toBeUndefined()
    // Cambiar el criterio o pedir el detalle no cambia lo que se compara.
    expect(cambioDesde(base, { ...caso, detalle_promedio: true, criterio_actualizacion: 'judicial_isbic' }, borrador)).toBeUndefined()
    const otroMes = { ...caso, remuneraciones: caso.remuneraciones!.slice(1) }
    expect(cambioDesde(base, otroMes, borrador)).toBe('Cambió la carga del caso.')
    expect(cambioDesde(base, caso, editarDato(borrador, 'pbu', '1'))).toBe('Cambiaron los datos del documento.')
    expect(cambioDesde(base, otroMes, editarDato(borrador, 'pbu', '1'))).toBe('Cambiaron la carga del caso y los datos del documento.')
  })
})

function mostrar(campos: Record<string, unknown> = {}) {
  const store = new CaseStore()
  store.load(campos)
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <CaseStoreContext value={store}><MemoryRouter><ConciliacionPage /></MemoryRouter></CaseStoreContext>
    </QueryClientProvider>,
  )
  return { store, user: userEvent.setup() }
}
const comparado = () => ({
  'carga.solicitud': caso, 'conciliacion.borrador': borradorDelEjemplo(), 'conciliacion.base': baseDe(solicitud), 'conciliacion.resultado': resultado,
})

describe('La pantalla', () => {
  it('sin un caso lleva a la carga', () => {
    mostrar()
    expect(screen.getByRole('link', { name: 'Ir a la carga del caso' })).toHaveAttribute('href', '/caso')
  })

  it('compara y muestra la diferencia, sus causas y los meses que difieren', async () => {
    responder({ data: resultado })
    const { user, store } = mostrar({ 'carga.solicitud': caso, 'conciliacion.borrador': borradorDelEjemplo() })
    await user.click(screen.getByRole('button', { name: 'Comparar con ANSES' }))

    expect(vi.mocked(apiClient.POST)).toHaveBeenCalledWith('/v1/conciliacion', { body: solicitud })
    const titulo = await screen.findByRole('heading', { name: 'Iusia calcula más que lo que otorgó ANSES' })
    expect(titulo).toHaveFocus()
    expect(store.get('conciliacion.base')).toEqual(baseDe(solicitud))
    const causas = within(screen.getByRole('region', { name: 'De dónde sale la diferencia' })).getAllByRole('listitem').map((x) => x.textContent)
    expect(causas).toHaveLength(resultado.explicacion!.causas.length)
    expect(causas[0]).toContain('Meses que el documento no toma+$ 20.838,89')
    expect(causas[1]).toContain('SAC sin restar-$ 10.705,27')

    // Con diferencias, la tabla empieza por ellas.
    const tabla = screen.getByRole('table', { name: /^Cada mes en las dos cuentas/ })
    expect(within(tabla).getAllByRole('row')).toHaveLength(3)
    await user.click(screen.getByRole('button', { name: /^Todos/ }))
    expect(within(tabla).getAllByRole('row')).toHaveLength(25)
    await user.click(screen.getByRole('button', { name: 'Mostrar los 12 meses restantes' }))
    expect(within(tabla).getAllByRole('row')).toHaveLength(37)
    await user.click(screen.getAllByRole('button', { name: /^SAC/ }).find((boton) => boton.hasAttribute('aria-pressed'))!)
    expect(within(tabla).getAllByRole('row')[1]).toHaveTextContent('06/2025')
  }, 15_000)

  it('distingue el promedio informado, el reconstruido y el simulado', () => {
    mostrar(comparado())
    const fila = screen.getByRole('row', { name: /^Promedio de remuneraciones/ })
    expect(fila).toHaveTextContent('Reconstruido con las remuneraciones del caso')
    // Si todo lo informado salió del mismo lugar, se dice una vez.
    expect(fila).not.toHaveTextContent('Cargado a mano')
    expect(screen.getByText('Origen de los datos del documento: Cargado a mano.')).toBeInTheDocument()
  })

  it('con el promedio simulado lo dice y muestra qué quedó sin conciliar', () => {
    const simulada = solicitudSimulada.value as unknown as ConciliacionSolicitud
    const { meses: _, ...datos } = simulada.detalle_beneficio
    void _
    mostrar({
      'carga.solicitud': simulada.haber_inicial,
      'conciliacion.borrador': completar({ datos: { ...detalleVacio.datos, ...datos } as DetalleBorrador['datos'] }),
      'conciliacion.base': baseDe(simulada), 'conciliacion.resultado': ejemploSimulado.value,
    })
    expect(screen.getByRole('row', { name: /^Promedio de remuneraciones/ })).toHaveTextContent('Simulado: cargado a mano en el caso')
    expect(screen.getByText(/^Sin conciliar:/).closest('p')).toHaveTextContent('Años de la PC, Años de la PAP, Mes de alta, Fecha de cese')
    expect(screen.queryByRole('heading', { name: 'Mes por mes' })).not.toBeInTheDocument()
    expect(screen.queryByText('Esta comparación quedó desactualizada')).not.toBeInTheDocument()
  })

  it('si cambia un mes del caso, la comparación queda desactualizada y sin decidir', async () => {
    const otro = { ...caso, remuneraciones: caso.remuneraciones!.map((r, i) => (i ? r : { ...r, monto: '1.00' })) }
    mostrar({ ...comparado(), 'carga.solicitud': otro })
    expect(screen.getByText('Esta comparación quedó desactualizada')).toBeVisible()
    expect(screen.getByText('Cambió la carga del caso. Lo que ves es de antes: volvé a comparar.')).toBeVisible()
    expect(screen.getByText('Desactualizada')).toBeVisible()
    expect(screen.queryByRole('radio')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Entregar' })).not.toBeInTheDocument()
  })

  it('editar un dato del documento también la desactualiza, y volver atrás no', async () => {
    const { user } = mostrar(comparado())
    const pbu = screen.getByLabelText('PBU')
    await user.type(pbu, '9')
    expect(await screen.findByText('Esta comparación quedó desactualizada')).toBeVisible()
    await user.type(pbu, '{Backspace}')
    await waitFor(() => expect(screen.queryByText('Esta comparación quedó desactualizada')).not.toBeInTheDocument())
  })

  it('para aceptar una diferencia pide el motivo, y una decisión vieja no vale para la nueva', async () => {
    const { user, store } = mostrar(comparado())
    await user.click(screen.getByRole('radio', { name: /^Diferencia pendiente/ }))
    expect(screen.getByLabelText('Una nota (opcional)')).toBeVisible()
    await user.click(screen.getByRole('radio', { name: /^Conciliada/ }))
    expect(screen.getByText('Todavía hay datos que difieren. Escribí por qué se da por conciliada.')).toBeVisible()
    await user.click(screen.getByLabelText('Por qué se acepta la diferencia'))
    await user.paste('ANSES lo reconoció.')
    expect(screen.queryByText(/^Todavía hay datos que difieren/)).not.toBeInTheDocument()
    expect(store.get('conciliacion.decision')).toMatchObject({ estado: 'conciliada', motivo: 'ANSES lo reconoció.' })

    await user.type(screen.getByLabelText('PBU'), '9')
    expect(await screen.findByText(/^La decisión «Conciliada» \(ANSES lo reconoció\.\) es de una comparación anterior/)).toBeVisible()
  }, 15_000)

  it('un rechazo deja los datos y marca el campo', async () => {
    responder({ error: { codigo: 'SOLICITUD_INVALIDA', mensaje: 'La solicitud tiene datos inválidos.', detalles: [{ campo: 'detalle_beneficio.pbu', problema: 'Debe ser un importe.' }] } })
    const { user } = mostrar({ 'carga.solicitud': caso })
    await user.type(screen.getByLabelText('PBU'), '1')
    await user.click(screen.getByRole('button', { name: 'Comparar con ANSES' }))
    expect(await screen.findByText('La solicitud tiene datos inválidos.', undefined, { timeout: 8_000 })).toBeVisible()
    expect(screen.getByLabelText('PBU')).toHaveValue('1')
  }, 15_000)

  it('sin ningún dato no consulta la API', async () => {
    const { user } = mostrar({ 'carga.solicitud': caso })
    await user.click(screen.getByRole('button', { name: 'Comparar con ANSES' }))
    expect(screen.getAllByText('Cargá al menos un dato del documento para comparar.').length).toBeGreaterThan(0)
    expect(apiClient.POST).not.toHaveBeenCalled()
  })
})

describe('Revisar lo leído', () => {
  const lineas = hoja('PBU  203.182,22', '11/2023  850.000,00  2  1.700.000,00', '12/2023  900.000,00  2  1.800.000,00')
  const abrir = (mesesCargados = 0) => {
    const onUsar = vi.fn()
    const onCerrar = vi.fn()
    render(<DetalleDialog leido={leerDetalle(lineas)} lectura={{ lineas, paginas: [], problemas: [] }} avisos={[]} mesesCargados={mesesCargados} onUsar={onUsar} onCerrar={onCerrar} />)
    return { onUsar, onCerrar, user: userEvent.setup() }
  }

  it('pasa los datos con su página, y lo corregido queda marcado', async () => {
    const { onUsar, user } = abrir()
    await user.type(screen.getByLabelText('PBU'), '{Backspace}3')
    await user.click(screen.getByRole('button', { name: 'Usar estos datos' }))
    expect(onUsar).toHaveBeenCalledWith({
      datos: { pbu: '203182.23' }, procedencias: { pbu: { fuente: 'documento', pagina: 1, corregido: true } },
      meses: [
        { id: 1, periodo: '2023-11', tipo: 'dependencia', monto: '850000.00', coeficiente: '2', actualizada: '1700000.00', procedencia: { fuente: 'documento', pagina: 1 } },
        { id: 2, periodo: '2023-12', tipo: 'dependencia', monto: '900000.00', coeficiente: '2', actualizada: '1800000.00', procedencia: { fuente: 'documento', pagina: 1 } },
      ],
    }, true)
  })

  it('no deja seguir con dos columnas iguales ni sin un importe', async () => {
    const { user } = abrir()
    await user.selectOptions(screen.getByLabelText('Columna 3'), 'remuneracion')
    expect(screen.getByText(/^Hay dos columnas marcadas como «remuneración»/)).toBeVisible()
    expect(screen.getByRole('button', { name: 'Usar estos datos' })).toBeDisabled()
    await user.selectOptions(screen.getByLabelText('Columna 3'), 'ignorar')
    await user.selectOptions(screen.getByLabelText('Columna 1'), 'ignorar')
    expect(screen.getByText(/^Marcá al menos la columna/)).toBeVisible()
  })

  it('avisa que reemplaza los meses, y cancelar no cambia nada', async () => {
    const { onUsar, onCerrar, user } = abrir(3)
    await user.click(screen.getByLabelText('Reemplazar los 3 meses que ya están cargados'))
    await user.click(screen.getByRole('button', { name: 'Usar estos datos' }))
    expect(onUsar).toHaveBeenLastCalledWith(expect.objectContaining({ meses: [] }), false)
    onUsar.mockClear()
    await user.click(screen.getByRole('button', { name: 'Cancelar' }))
    await waitFor(() => expect(onCerrar).toHaveBeenCalled())
    expect(onUsar).not.toHaveBeenCalled()
  })
})

describe('La planilla', () => {
  it('lleva los datos, las causas y los meses como los dio la API', () => {
    const libro = conciliacionReport(resultado, false)
    expect(libro.filename).toBe('iusia-comparacion-anses-2026-11.xlsx')
    expect(libro.sheets.map(({ name }) => name).slice(0, 4)).toEqual(['Resumen', 'Datos', 'Causas', 'Meses'])
    const [resumen, datos, causas, meses] = libro.sheets
    expect(resumen.rows).toContainEqual(['Diferencia (Iusia menos el documento)', { decimal: '43020.12', format: '"$" #,##0.00' }])
    expect(datos.rows).toHaveLength(resultado.conceptos.length)
    expect(causas.rows[0]).toEqual(['Meses que el documento no toma', { decimal: '20838.89', format: '"$" #,##0.00' }, expect.any(String), '05/2024'])
    expect(meses.rows).toHaveLength(36)
    expect(meses.rows.every((fila) => fila.length === meses.headers.length)).toBe(true)
  })
})
