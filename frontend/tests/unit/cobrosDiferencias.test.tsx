import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { describe, expect, it } from 'vitest'
import galletaResult from '../../../contracts/ejemplos/liquidacion-galleta.resultado.json'
import pagosResult from '../../../contracts/ejemplos/liquidacion-pagos.resultado.json'
import comparativoResult from '../../../contracts/ejemplos/comparativo.resultado.json'
import { ComparativoResults } from '../../src/features/comparativo/ComparativoResults'
import type { ComparativoResultado } from '../../src/features/comparativo/comparativoDraft'
import { caseFileWorkbook, readCaseFile } from '../../src/features/exportacion/expediente'
import { EntregaPage } from '../../src/features/exportacion/EntregaPage'
import { liquidationReport } from '../../src/features/exportacion/reportData'
import { LiquidationResults } from '../../src/features/liquidacion/LiquidationResults'
import { PaymentLedger } from '../../src/features/liquidacion/PaymentLedger'
import { liquidacionVacia, type LiquidationDraft, type LiquidationResult, type PaymentRow } from '../../src/features/liquidacion/liquidationDraft'
import {
  advertenciasDuplicacionDescuentos,
  clasificarSerieCobros,
  condicionCeroMes,
} from '../../src/features/liquidacion/serieCobros'
import { CaseStore, CaseStoreContext } from '../../src/lib/caso/caseStore'
import { separar, unir } from '../../src/lib/casos/resultados'

const recibo = (id: number, periodo: string, monto: string): PaymentRow => ({
  id,
  periodo,
  monto,
  procedencia: { version: 1, fuente: 'recibo', paginas: [1], documento: 1, lote: 1 },
})

const movilidad = (id: number, periodo: string, monto: string): PaymentRow => ({
  id,
  periodo,
  monto,
  procedencia: { version: 1, fuente: 'movilidad', versionDatos: '2026-12' },
})

const manual = (id: number, periodo: string, monto: string): PaymentRow => ({
  id,
  periodo,
  monto,
  procedencia: { version: 1, fuente: 'manual' },
})

describe('E3-03 · Clasificación de series de cobros', () => {
  it('marca documentada solo cuando todos los meses provienen de recibos confirmados sin huecos ni ediciones', () => {
    const res = clasificarSerieCobros([
      recibo(1, '2026-01', '349299.32'),
      recibo(2, '2026-02', '359254.35'),
    ])
    expect(res.estado).toBe('documentada')
    expect(res.esIntegramenteDocumentada).toBe(true)
    expect(res.confirmados).toBe(2)
    expect(res.huecos).toEqual([])
  })

  it('impide presentar una serie mixta (recibo + estimación por movilidad) como documentada', () => {
    const res = clasificarSerieCobros([
      recibo(1, '2026-01', '349299.32'),
      movilidad(2, '2026-02', '359254.35'),
    ])
    expect(res.estado).toBe('mixta')
    expect(res.esIntegramenteDocumentada).toBe(false)
    expect(res.confirmados).toBe(1)
    expect(res.estimados).toBe(1)
    expect(res.etiquetaCorta).toBe('Cobros mixtos (con estimación)')
  })

  it('un hueco interno o un recibo editado impiden presentar la serie como documentada', () => {
    const conHueco = clasificarSerieCobros([
      recibo(1, '2026-01', '349299.32'),
      recibo(2, '2026-03', '369600.88'),
    ])
    expect(conHueco.estado).toBe('incompleta')
    expect(conHueco.esIntegramenteDocumentada).toBe(false)
    expect(conHueco.huecos).toEqual(['02/2026'])

    const mixtaConHueco = clasificarSerieCobros([
      recibo(1, '2026-01', '349299.32'),
      movilidad(2, '2026-03', '369600.88'),
    ])
    expect(mixtaConHueco.estado).toBe('incompleta')
    expect(mixtaConHueco.esIntegramenteDocumentada).toBe(false)

    const editada = clasificarSerieCobros([
      { ...recibo(1, '2026-01', '349299.32'), procedencia: { version: 1, fuente: 'recibo', editado: true } },
    ])
    expect(editada.estado).toBe('informada')
    expect(editada.esIntegramenteDocumentada).toBe(false)
    expect(editada.porPeriodo['2026-01'].etiqueta).toBe('Edición manual')
  })

  it('detecta desajuste entre el borrador y los montos efectivamente liquidados por la API', () => {
    const res = clasificarSerieCobros(
      [
        recibo(1, '2026-01', '349299.32'),
        recibo(2, '2026-02', '999999.00'),
      ],
      {
        periodosResultado: [
          { periodo: '2026-01', haber_cobrado: '349299.32' },
          { periodo: '2026-02', haber_cobrado: '359254.35' },
        ],
      },
    )
    expect(res.estado).toBe('incompleta')
    expect(res.esIntegramenteDocumentada).toBe(false)
    expect(res.sinCoincidencia).toBe(1)
    expect(res.porPeriodo['2026-02'].etiqueta).toBe('Sin respaldo coincidente')
  })

  it('detecta duplicados y normaliza formatos decimales equivalentes al alinear con la API', () => {
    const duplicados = clasificarSerieCobros([
      recibo(1, '2026-01', '100'),
      manual(2, '2026-01', '100'),
    ])
    expect(duplicados.estado).toBe('incompleta')
    expect(duplicados.duplicados).toEqual(['01/2026'])

    const normalizado = clasificarSerieCobros(
      [recibo(1, '2026-01', '100,5')],
      { periodosResultado: [{ periodo: '2026-01', haber_cobrado: '100.50' }] },
    )
    expect(normalizado.estado).toBe('documentada')
    expect(normalizado.sinCoincidencia).toBe(0)
  })
})

describe('E3-03 · Detección no bloqueante de posibles descuentos duplicados', () => {
  it('avisa cuando coinciden períodos entre pagos reconocidos, pagos a cuenta, subsidios y suplemento', () => {
    const draft: LiquidationDraft = {
      ...liquidacionVacia,
      registrar: { suplemento: true, subsidios: true },
      fallo_abarca_subsidios: true,
      cobrado: [{ id: 1, periodo: '2026-06', monto: '400000', suplemento: '15000', subsidios: '20000' }],
      pagos_reconocidos: [{ id: 1, periodo: '2026-06', monto: '10000', concepto: 'Pago junio' }],
      pagos_a_cuenta: [{ id: 1, fecha: '2026-06-15', monto: '50000', concepto: 'Anticipo' }],
    }
    const avisos = advertenciasDuplicacionDescuentos(draft)
    expect(avisos).toHaveLength(3)
    expect(avisos.join(' ')).toContain('06/2026')
  })

  it('no genera falsos positivos cuando no hay solapamiento o cuando el fallo no abarca subsidios', () => {
    const draft: LiquidationDraft = {
      ...liquidacionVacia,
      registrar: { subsidios: true },
      fallo_abarca_subsidios: false,
      cobrado: [{ id: 1, periodo: '2026-06', monto: '400000', subsidios: '20000' }],
      pagos_reconocidos: [{ id: 1, periodo: '2026-06', monto: '10000', concepto: 'Pago junio' }],
      pagos_a_cuenta: [{ id: 1, fecha: '2026-07-15', monto: '50000', concepto: 'Anticipo' }],
    }
    expect(advertenciasDuplicacionDescuentos(draft)).toEqual([])
  })
})

describe('E3-03 · PaymentLedger, LiquidationResults y Excel', () => {
  it('muestra estado de serie mixta y huecos en PaymentLedger', () => {
    render(
      <PaymentLedger
        rows={[recibo(1, '2026-01', '100'), movilidad(2, '2026-03', '110')]}
        errors={{}}
        onEdit={() => undefined}
        onRemove={() => undefined}
        onRemoveAll={() => undefined}
      />,
    )
    expect(screen.getByRole('region', { name: 'Estado de la serie de cobros' })).toHaveTextContent('Serie incompleta (no documentada)')
    expect(screen.getByText(/Un faltante impide presentar la serie como íntegramente documentada/)).toBeInTheDocument()
  })

  it('muestra origen por período, filtro Estimados, piso $ 0 y control de conceptos en LiquidationResults y Excel', async () => {
    const user = userEvent.setup()
    const base = galletaResult.value as LiquidationResult
    const custom: LiquidationResult = {
      ...base,
      meses: base.meses.map((mes, idx) =>
        idx === 0
          ? {
              ...mes,
              haber_cobrado: '900000.00',
              haber_reajustado: '200000.00',
              diferencia: '0.00',
              interes: '0.00',
              total: '0.00',
              descuento_suplemento: undefined,
              descuento_subsidios: undefined,
            }
          : idx === base.meses.length - 1
            ? {
                ...mes,
                haber_cobrado: '100000.00',
                haber_reajustado: '101000.00',
                descuento_suplemento: '1000.00',
                diferencia: '0.00',
                interes: '0.00',
                total: '0.00',
              }
            : mes,
      ),
    }
    const serie = clasificarSerieCobros(
      custom.meses.map((mes, idx) => (idx === 0 ? recibo(idx, mes.periodo, mes.haber_cobrado) : movilidad(idx, mes.periodo, mes.haber_cobrado))),
      { periodosResultado: custom.meses },
    )
    expect(condicionCeroMes(custom.meses[0])).toBe('cobrado_superior')
    expect(condicionCeroMes(custom.meses.at(-1)!)).toBe('absorbido')

    render(<LiquidationResults result={custom} serieCobros={serie} focusResult={false} />)
    expect(screen.getByText('Cobros mixtos (con estimación)')).toBeInTheDocument()
    expect(screen.getByRole('note')).toHaveTextContent('No debe presentarse como una serie íntegramente documentada')

    const table = screen.getByRole('table', { name: 'Importes de la liquidación por mes' })
    expect(within(table).getByRole('columnheader', { name: 'Origen del cobro', hidden: true })).toBeInTheDocument()
    expect(within(table).getByText('Cobrado superior (piso $ 0)')).toBeInTheDocument()
    expect(within(table).getByText('Absorbida ($ 0)')).toBeInTheDocument()

    // Detalle de fila muestra origen y explicación de piso $ 0.
    const primerPeriodo = `${custom.meses[0].periodo.slice(5, 7)}/${custom.meses[0].periodo.slice(0, 4)}`
    await user.click(screen.getByRole('button', { name: `Ver detalle de ${primerPeriodo}` }))
    const dialog = screen.getByRole('dialog', { name: primerPeriodo })
    expect(within(dialog).getByText('Recibo confirmado')).toBeInTheDocument()
    expect(within(dialog).getByText(/piso \$ 0,00 \(sin saldo ni intereses negativos\)/)).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: /cerrar/i }))

    // Filtro Estimados y botón desde Control de conceptos.
    await user.click(screen.getByRole('button', { name: /Estimados/ }))
    expect(within(table).getByRole('row', { name: new RegExp(primerPeriodo) })).toHaveClass('screen-filtered')

    const conceptos = screen.getByRole('region', { name: 'Control de conceptos y descuentos' })
    expect(conceptos).toHaveTextContent('Aguinaldo (SAC)')
    expect(conceptos).toHaveTextContent('Suplemento 125 bis$ 15.129,03')
    expect(conceptos).toHaveTextContent('Subsidios y bonos$ 145.777,43')
    // Lo que no está se dice una vez, sin un recuadro por cada cosa.
    expect(conceptos).toHaveTextContent('No hay en esta liquidación: pagos reconocidos ni a cuenta, retenciones y aporte al INSSJP.')
    expect(conceptos).toHaveTextContent('cajas provinciales')
    await user.click(within(conceptos).getByRole('button', { name: 'Ver esos meses en la tabla' }))
    expect(within(table).getByRole('row', { name: new RegExp(primerPeriodo) })).not.toHaveClass('screen-filtered')

    // Excel con serieCobros suma columna Origen del cobro y resumen.
    const report = liquidationReport(custom, false, serie)
    expect(report.sheets[0].rows.some(([label]) => label === 'Origen de la serie de cobros')).toBe(true)
    expect(report.sheets[1].headers[2]).toBe('Origen del cobro')
    expect(report.sheets[1].widths).toHaveLength(report.sheets[1].headers.length)
  })

  it('muestra pagos a cuenta con excedente e INSSJP en Control de conceptos', () => {
    const base = pagosResult.value as LiquidationResult
    const conExcedente: LiquidationResult = {
      ...base,
      imputacion_pagos: { ...base.imputacion_pagos!, saldo: '0.00', excedente: '12500.50' },
    }
    render(<LiquidationResults result={conExcedente} focusResult={false} />)
    const conceptos = screen.getByRole('region', { name: 'Control de conceptos y descuentos' })
    expect(conceptos).toHaveTextContent('Excedente: $ 12.500,50')
    expect(conceptos).toHaveTextContent('Retenciones y aporte al INSSJP')
    expect(conceptos).toHaveTextContent('$ 85.124,00')
  })

  it('conserva la procedencia por período en ComparativoResults', () => {
    const resultadoComparativo: ComparativoResultado = {
      ...(comparativoResult.value as ComparativoResultado),
      cobrado: 'informado',
    }
    const serieMixta = clasificarSerieCobros([
      recibo(1, '2026-01', '349299.32'),
      movilidad(2, '2026-02', '359254.35'),
    ])
    render(
      <MemoryRouter>
        <ComparativoResults resultado={resultadoComparativo} serieCobros={serieMixta} />
      </MemoryRouter>,
    )
    expect(screen.getByText('Cobros mixtos (con estimación)')).toBeInTheDocument()
    expect(screen.getByText(/según una serie mixta/)).toBeInTheDocument()
    expect(screen.getByText(/se liquidan sin duplicaciones en Liquidación/)).toBeInTheDocument()
  })

  it('conserva la procedencia por período en EntregaPage y caseFileWorkbook tras reapertura', () => {
    // Reapertura mediante separar / unir en CaseStore.
    const liq = pagosResult.value as LiquidationResult
    const original = new CaseStore()
    original.load({
      'liquidacion.resultado': liq,
      'liquidacion.borrador': {
        ...liquidacionVacia,
        cobrado: liq.meses.map((mes, idx) => (idx === 0 ? recibo(idx, mes.periodo, mes.haber_cobrado) : movilidad(idx, mes.periodo, mes.haber_cobrado))),
      },
    })
    const { borrador, resultados } = separar(original.snapshot())
    const reabierto = new CaseStore()
    reabierto.restore(unir(JSON.parse(JSON.stringify(borrador)), JSON.parse(JSON.stringify(resultados))))

    const file = readCaseFile(reabierto)
    expect(file.serieCobros?.estado).toBe('mixta')
    const workbook = caseFileWorkbook(file, false, 'expediente.xlsx')
    const detalle = workbook.sheets.find((sheet) => sheet.name === 'Liquidación · Detalle mensual')!
    expect(detalle.headers[2]).toBe('Origen del cobro')

    render(
      <CaseStoreContext value={reabierto}>
        <QueryClientProvider client={new QueryClient()}>
          <MemoryRouter><EntregaPage /></MemoryRouter>
        </QueryClientProvider>
      </CaseStoreContext>,
    )
    expect(screen.getByText('Cobros mixtos (con estimación)')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Serie mixta (cobros e importes estimados)' })).toBeInTheDocument()
  })
})
