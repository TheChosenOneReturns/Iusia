import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { components } from '../../src/api/schema'
import { StepTraceList } from '../../src/components/ui/StepTraceList'
import { cambiosDeValores } from '../../src/features/casos/diferencias'
import { initialReport, liquidationReport, movementReport } from '../../src/features/exportacion/reportData'
import badaro from '../../../contracts/ejemplos/movilidad-badaro.resultado.json'
import detalle from '../../../contracts/ejemplos/haber-inicial-detalle.resultado.json'
import galleta from '../../../contracts/ejemplos/liquidacion-galleta.resultado.json'
import pagos from '../../../contracts/ejemplos/liquidacion-pagos.resultado.json'

type S = components['schemas']
type Paso = S['Paso']
const haber = detalle.value as unknown as S['HaberInicialResultado']
const conGalleta = galleta.value as unknown as S['LiquidacionResultado']
const paso = (pasos: Paso[], comienzo: string) => pasos.find((p) => p.paso.startsWith(comienzo))!

/** El dato del paso, con sus valores. */
const dato = (concepto: string) => screen.getByText(concepto).closest<HTMLElement>('.valor-oficial')!

describe('los valores oficiales de cada paso (B-12)', () => {
  it('muestra cada valor con su mes, y la norma común una sola vez', () => {
    render(<StepTraceList steps={[paso(haber.trazabilidad, 'Promedio de remuneraciones')]} />)

    const indice = dato('Índice de remuneraciones')
    expect(within(indice).getByText('12/2023 a 02/2024').nextElementSibling).toHaveTextContent('46.462,0265625426')
    expect(within(indice).getAllByRole('link', { hidden: true })).toHaveLength(1)
    expect(within(indice).getByRole('link', { hidden: true })).toHaveAttribute('href', expect.stringMatching(/^https:\/\//))
  })

  it('con una norma distinta por valor, la escribe al lado de cada uno', () => {
    render(<StepTraceList steps={[paso(haber.trazabilidad, 'Promedio de remuneraciones')]} />)

    const base = dato('Base imponible máxima')
    const marzo = within(base).getByText('03/2026').parentElement!
    expect(marzo).toHaveTextContent('$ 4.045.590,45')
    expect(within(marzo).getByRole('link', { hidden: true, name: 'Res. ANSES 38/2026' })).toBeInTheDocument()
  })

  it('con muchos valores muestra los primeros y el resto a pedido; en papel van todos', async () => {
    const p = paso(conGalleta.trazabilidad, 'Meses en que rige el piso legal')
    const [movilidad] = p.insumos!
    render(<StepTraceList steps={[p]} />)
    const caja = dato(movilidad.concepto)

    expect(caja.querySelectorAll('dl > div')).toHaveLength(12)
    expect(caja.querySelector('.solo-impresion')!.textContent!.match(/\d\d\/\d{4}: /g)).toHaveLength(movilidad.valores.length)

    await userEvent.click(within(caja).getByText(`Ver los ${movilidad.valores.length} valores`))

    expect(caja.querySelectorAll('dl > div')).toHaveLength(movilidad.valores.length)
    expect(within(caja).getByText('Ver menos')).toHaveAttribute('aria-expanded', 'true')
  })

  it('un paso sin valores oficiales no muestra el bloque', () => {
    render(<StepTraceList steps={[paso(haber.trazabilidad, 'Años computados')]} />)
    expect(screen.queryByText('Valores oficiales que usó')).not.toBeInTheDocument()
  })
})

describe('las planillas', () => {
  const hoja = (libro: ReturnType<typeof liquidationReport>) => libro.sheets.find(({ name }) => name === 'Valores oficiales')

  it('llevan un renglón por valor, con su norma o su fuente', () => {
    for (const libro of [liquidationReport(pagos.value as unknown as S['LiquidacionResultado'], false), initialReport({ result: haber } as never, false)]) {
      const { rows } = hoja(libro)!
      expect(rows.every((fila) => fila[5] || fila[6])).toBe(true)
    }
    const esperados = haber.trazabilidad.flatMap((p) => p.insumos ?? []).flatMap((i) => i.valores).length
    expect(hoja(initialReport({ result: haber } as never, false))!.rows).toHaveLength(esperados)
  })

  it('en la movilidad, los índices de cada mes recalculado', () => {
    const resultado = badaro.value as unknown as S['MovilidadResultado']
    const { rows } = hoja(movementReport(resultado, undefined, false))!
    expect(new Set(rows.map(([nombre]) => nombre))).toEqual(new Set(['Movilidad de 2006-01', 'Movilidad de 2007-01']))
  })

  it('sin valores oficiales no agrega la hoja', () => {
    const resultado = badaro.value as unknown as S['MovilidadResultado']
    const sin = { ...resultado, meses: resultado.meses.map((mes) => ({ ...mes, insumos: undefined })) }
    expect(hoja(movementReport(sin, undefined, false))).toBeUndefined()
  })
})

describe('la comparación de dos constancias', () => {
  const rotulos = { a: 'Sellada', b: 'Hoy' }
  const conIpc = (...valores: S['ValorOficial'][]): Paso => ({
    paso: 'X', valor: '1', unidad: 'coeficiente', formula: '', norma: '',
    insumos: [{ dato: 'ipc', concepto: 'IPC', unidad: 'indice', fuente: 'INDEC', valores }],
  })

  it('nombra el valor que cambió y los que están de un solo lado', () => {
    const texto = cambiosDeValores(
      conIpc({ desde: '2026-09', valor: '100.5' }, { desde: '2026-10', valor: '110' }),
      conIpc({ desde: '2026-09', valor: '100.6' }, { desde: '2026-11', valor: '120' }), rotulos)
    expect(texto).toBe('Valores oficiales que cambian: IPC de 09/2026: 100,5 → 100,6. Solo en «Sellada»: IPC de 10/2026. Solo en «Hoy»: IPC de 11/2026.')
  })

  it('una constancia anterior a este cambio no los tiene, y lo dice', () => {
    const viejo = { ...conIpc(), insumos: undefined }
    expect(cambiosDeValores(viejo, conIpc({ desde: '2026-10', valor: '110' }), rotulos))
      .toBe('«Sellada» no informa los valores oficiales que usó: es de una versión anterior.')
  })
})
