import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import ejemploResultado from '../../../contracts/ejemplos/conversion-moneda.resultado.json'
import ejemploSolicitud from '../../../contracts/ejemplos/conversion-moneda.solicitud.json'
import haberResultado from '../../../contracts/ejemplos/haber-inicial.resultado.json'
import casoSolicitud from '../../../contracts/ejemplos/haber-inicial-dos-promedios.solicitud.json'
import type { components } from '../../src/api/schema'
import { CalculadorasPage } from '../../src/features/calculadoras/CalculadorasPage'
import { CurrencyResults } from '../../src/features/calculadoras/ConversorDeMoneda'
import { importCurrencyRows, parseCurrency, type CurrencyResult, type CurrencyRow } from '../../src/features/calculadoras/calculatorDrafts'
import { currencyKeys } from '../../src/features/calculadoras/monedas'
import { CaseWizard } from '../../src/features/caso/CaseWizard'
import type { CaseRequest } from '../../src/features/caso/caseDraft'
import { currencyReport } from '../../src/features/exportacion/reportData'
import { HaberInicialPage } from '../../src/features/haber-inicial/HaberInicialPage'
import { loadIntoWizard } from '../../src/features/inicio/quickCase'
import { CaseStore, CaseStoreContext } from '../../src/lib/caso/caseStore'

/** T-236: importes en monedas anteriores, contra el ejemplo dorado de T-234. Datos ficticios. */

const RESULTADO = ejemploResultado.value as CurrencyResult

const convertir = vi.hoisted(() => vi.fn())
vi.mock('../../src/api/client', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../src/api/client')>()
  return {
    ...original, apiEnv: { mode: 'backend' },
    apiClient: { ...original.apiClient, GET: async () => ({ data: { version_datos: '2026-12' } }), POST: (ruta: string, { body }: { body: unknown }) => convertir(ruta, body) },
  }
})

function conCaso(pantalla: React.ReactNode, store = new CaseStore()) {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <CaseStoreContext value={store}><MemoryRouter>{pantalla}</MemoryRouter></CaseStoreContext>
    </QueryClientProvider>,
  )
  return userEvent.setup()
}

const fila = (cambios: Partial<CurrencyRow>): CurrencyRow => ({ id: 0, periodo: '', moneda: '', monto: '1000', concepto: '', ...cambios })
const problemas = (...filas: CurrencyRow[]) => {
  const parsed = parseCurrency({ importes: filas })
  return parsed.success ? [] : parsed.error.issues.map(({ path, message }) => [path.join('.'), message])
}

beforeEach(() => { convertir.mockReset().mockResolvedValue({ data: RESULTADO }) })

describe('La solicitud', () => {
  it('es la del ejemplo del contrato: sin moneda no viaja nada en su lugar', () => {
    const parsed = parseCurrency({ importes: ejemploSolicitud.value.importes.map((importe, id) => fila({ ...importe, id } as Partial<CurrencyRow>)) })
    expect(parsed.success && parsed.data).toEqual(ejemploSolicitud.value)
  })

  it('pide el mes o la moneda, y con una de las dos alcanza', () => {
    expect(problemas(fila({}))).toEqual([['importes.0.periodo', 'Ingresá el mes o elegí la moneda.']])
    expect(problemas(fila({ periodo: '1990-05' }), fila({ moneda: 'australes' }))).toEqual([])
    expect(problemas(fila({ periodo: '1990-05', monto: '0' }))).toEqual([['importes.0.monto', 'El importe debe ser mayor a cero.']])
  })

  it('lee una planilla con la moneda como la escribe una persona', () => {
    expect(importCurrencyRows('06/1991\t5.000.000,00\tSueldo de junio')).toEqual([
      { periodo: '1991-06', monto: '5000000.00', concepto: 'Sueldo de junio', moneda: '' },
    ])
    const escritas = ['Austral', '$a', 'Pesos Ley', 'm$n', 'pesos', '']
    expect(importCurrencyRows(escritas.map((moneda) => `03/1980\t100\t\t${moneda}`).join('\n')).map(({ moneda }) => moneda))
      .toEqual(['australes', 'pesos_argentinos', 'pesos_ley', 'pesos_moneda_nacional', 'pesos', ''])
    expect(() => importCurrencyRows('03/1980\t100\t\tpatacones')).toThrow('No reconocemos la moneda «patacones».')
  })
})

describe('La pestaña', () => {
  it('manda lo cargado y muestra la respuesta', async () => {
    const user = conCaso(<CalculadorasPage />)
    await user.click(screen.getByRole('button', { name: 'Monedas anteriores' }))
    const primera = screen.getByRole('group', { name: 'Fila 1' })
    const moneda = within(primera).getByLabelText(/^Moneda 1/)
    expect(within(moneda).getAllByRole('option')).toHaveLength(currencyKeys.length + 1)
    await user.selectOptions(moneda, 'australes')
    await user.type(within(primera).getByLabelText(/^Importe 1/), '5000000')
    await user.click(screen.getByRole('button', { name: 'Convertir a pesos' }))

    expect(convertir).toHaveBeenCalledWith('/v1/conversion-moneda', { importes: [{ monto: '5000000.00', moneda: 'australes' }] })
    expect(await screen.findByRole('table', { name: 'Cada importe en pesos' })).toBeInTheDocument()
  })

  it('marca la moneda que falta cuando la API la pide', async () => {
    const problema = 'En junio 1985 la moneda cambió el 15/06/1985: decí si el importe 1 está en pesos argentinos o en australes.'
    convertir.mockResolvedValue({ error: { codigo: 'SOLICITUD_INVALIDA', mensaje: problema, detalles: [{ campo: 'importes.0.moneda', problema }] } })
    const store = new CaseStore()
    store.load({ 'calculadoras.vista': 'monedas', 'calculadoras.monedas': { importes: [fila({ periodo: '1985-06' })] } })
    const user = conCaso(<CalculadorasPage />, store)
    await user.click(screen.getByRole('button', { name: 'Convertir a pesos' }))
    await user.click(await screen.findByRole('button', { name: /^Corregir/ }))
    expect(screen.getByLabelText(/^Moneda 1/)).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByLabelText(/^Importe 1/)).toHaveValue('1000')
  })
})

describe('El resultado', () => {
  it('muestra cada importe con su moneda, el valor exacto y el redondeado', () => {
    render(<MemoryRouter><CurrencyResults result={RESULTADO} /></MemoryRouter>)
    const filas = within(screen.getByRole('table', { name: 'Cada importe en pesos' })).getAllByRole('row')
    expect(filas).toHaveLength(1 + 5 + 1)
    expect(filas[1]).toHaveTextContent('45.000,00pesos moneda nacional')
    expect(filas[1]).toHaveTextContent('0,0000000045')
    expect(filas[5]).toHaveTextContent('5.000.000,00australes')
    expect(filas[5]).toHaveTextContent('$ 500,00')
    expect(filas[6]).toHaveTextContent('$ 500,13')
    expect(screen.getByText('De pesos argentinos a australes')).toBeInTheDocument()
    expect(screen.getByText(/3 importes dan menos de un centavo/)).toBeInTheDocument()
  })

  it('arma el Excel con el valor exacto y las paridades', () => {
    const { sheets } = currencyReport(RESULTADO, false)
    const importes = sheets.find(({ name }) => name === 'Importes')!
    expect(importes.rows).toHaveLength(6)
    expect(importes.rows[1]).toEqual(['1980-03', '', expect.objectContaining({ decimal: '1250000.00' }), 'pesos ley',
      expect.objectContaining({ decimal: '100000000000' }), expect.objectContaining({ decimal: '0.0000125' }), expect.objectContaining({ decimal: '0.00' })])
    expect(importes.rows[5].at(-1)).toMatchObject({ decimal: '500.13' })
    expect(sheets.map(({ name }) => name)).toContain('Trazabilidad')
  })
})

describe('El resultado del haber', () => {
  // El texto es el de motor/actualizacion.py. El recorrido contra FastAPI comprueba que siga siendo este.
  const AVISO = '24 remuneraciones anteriores a 1992 parecen estar en la moneda de su época: la primera, $ 5.000.000,00 en 01/1990.'
  const haber = haberResultado.value as components['schemas']['HaberInicialResultado']

  it('muestra el aviso arriba del importe, sin abrir nada, y lleva al conversor', async () => {
    const store = new CaseStore()
    const user = conCaso(<HaberInicialPage calculation={{ result: { ...haber, advertencias: [AVISO, ...haber.advertencias] } }} />, store)
    const enlace = screen.getByRole('link', { name: 'Abrir el conversor de monedas' })
    const importe = screen.getByRole('heading', { name: 'Haber inicial bruto informado' })
    expect(enlace.parentElement).toHaveTextContent(AVISO)
    expect(enlace.compareDocumentPosition(importe) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    await user.click(enlace)
    expect(store.get('calculadoras.vista')).toBe('monedas')
  })

  it('sin ese aviso no aparece', () => {
    conCaso(<HaberInicialPage calculation={{ result: haber }} />)
    expect(screen.queryByRole('link', { name: 'Abrir el conversor de monedas' })).not.toBeInTheDocument()
  })
})

describe('La carga del caso', () => {
  function enLasRemuneraciones(periodo: string, tipo = 'dependencia') {
    const store = new CaseStore()
    loadIntoWizard(store, casoSolicitud.value as CaseRequest)
    store.load({ ...store.snapshot(), 'carga.paso': 2, 'carga.modo': 'mensual', 'carga.remuneraciones': [{ id: 0, periodo, monto: '500.00', tipo }] })
    conCaso(<CaseWizard onCalculated={vi.fn()} />, store)
    return store
  }

  it('avisa que una remuneración anterior a 1992 va en pesos y lleva al conversor', async () => {
    const store = enLasRemuneraciones('1991-12')
    await userEvent.setup().click(screen.getByRole('link', { name: 'Pasá los importes a pesos en Calculadoras' }))
    expect(store.get('calculadoras.vista')).toBe('monedas')
  })

  it.each([['1992-01', 'dependencia'], ['1991-12', 'autonomo'], ['', 'dependencia']])('no avisa con %s como %s', (periodo, tipo) => {
    enLasRemuneraciones(periodo, tipo)
    expect(screen.queryByRole('link', { name: 'Pasá los importes a pesos en Calculadoras' })).not.toBeInTheDocument()
  })
})
