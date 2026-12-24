import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import solicitudDorada from '../../../contracts/ejemplos/comparativo-bono.solicitud.json'
import dorado from '../../../contracts/ejemplos/comparativo-bono.resultado.json'
import haberesAltos from '../../../contracts/ejemplos/comparativo.resultado.json'
import { ejemploDelComparativo, type ComparativoResultado, type ComparativoSolicitud } from '../../src/features/comparativo/comparativoDraft'
import { ComparativoResults } from '../../src/features/comparativo/ComparativoResults'
import { cambioContandoElBono } from '../../src/features/comparativo/importes'
import { EntregaPage } from '../../src/features/exportacion/EntregaPage'
import { comparisonReport } from '../../src/features/exportacion/reportData'
import { CaseStore, CaseStoreContext } from '../../src/lib/caso/caseStore'

const conBono = () => structuredClone(dorado.value) as unknown as ComparativoResultado
const solicitud = solicitudDorada.value as unknown as ComparativoSolicitud
const EN_2020 = 'Ley 27.426 en 2020'

const mostrar = (resultado: ComparativoResultado) => render(
  <QueryClientProvider client={new QueryClient()}>
    <CaseStoreContext value={new CaseStore()}>
      <MemoryRouter><ComparativoResults resultado={resultado} /></MemoryRouter>
    </CaseStoreContext>
  </QueryClientProvider>,
)
const entregar = (store: CaseStore) => render(
  <CaseStoreContext value={store}>
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/entrega?documento=resumen']}><EntregaPage /></MemoryRouter>
    </QueryClientProvider>
  </CaseStoreContext>,
)
const tabla = () => screen.getByRole('table', { name: 'El bono en las dos partes' })
const fila = (en: HTMLElement, nombre: string) => within(en).getByRole('rowheader', { name: new RegExp(`^${nombre}`) }).closest('tr')!
const veredicto = () => screen.getByRole('region', { name: 'El escenario que más paga' })
const plano = (texto: string) => texto.replace(/\s+/g, ' ')

describe('El bono en las dos partes del comparativo (T-223)', () => {
  it('muestra el de lo cobrado, el de cada escenario y lo que cambia en lo que se cobra', () => {
    mostrar(conBono())
    const anses = fila(tabla(), 'Lo que pagó ANSES')
    expect(anses).toHaveTextContent('$ 220.514,30')
    expect(anses).toHaveTextContent('$ 514.158,46')

    const en2020 = fila(tabla(), EN_2020)
    expect(en2020).toHaveTextContent('$ 60.429,01')
    expect(en2020).toHaveTextContent('-$ 160.085,29')
    // El haber sube y el bono baja lo mismo: se dice con palabras, no con $ 0,00.
    expect(en2020).toHaveTextContent('Sin cambiosSolo el haber: +$ 27.953,52')

    const legal = fila(tabla(), 'Cálculo legal')
    expect(within(legal).getAllByText('Sin cambios')).toHaveLength(2)
    expect(legal).not.toHaveTextContent('Solo el haber')
  })

  it('no toca la diferencia ni el retroactivo, y el veredicto avisa que lo que se cobra no cambia', () => {
    mostrar(conBono())
    const escenarios = screen.getByRole('table', { name: 'Escenarios' })
    expect(fila(escenarios, EN_2020)).toHaveTextContent('+$ 27.953,52')
    expect(fila(escenarios, EN_2020)).toHaveTextContent('$ 179.799,49')
    expect(veredicto()).toHaveTextContent('Contando el bono, lo que se cobra por mes no cambia.')
  })

  it('si con el bono el cambio es otro, el veredicto dice cuánto; si es el mismo, nada', () => {
    const otro = conBono()
    otro.escenarios[1].bono!.diferencia_total_mensual = '8705.48'
    const { unmount } = mostrar(otro)
    expect(plano(veredicto().textContent!)).toContain('Contando el bono, lo que se cobra por mes sube $ 8.705,48.')
    unmount()

    const igual = conBono()
    igual.escenarios[1].bono!.diferencia_total_mensual = igual.escenarios[1].diferencia_mensual
    mostrar(igual)
    expect(veredicto()).not.toHaveTextContent('Contando el bono')
  })

  it('en el detalle va cada mes, con los dos haberes y el decreto', () => {
    mostrar(conBono())
    const detalle = [...document.querySelectorAll('table')].find((t) => t.caption?.textContent === `El bono de cada mes en ${EN_2020}`)!
    expect(detalle.tBodies[0].rows).toHaveLength(6)
    const noviembre = detalle.tBodies[0].rows[5]
    expect(noviembre).toHaveTextContent('11/2026Decreto 1296/2026 arts. 1, 3 y 4: hasta $ 70.000,00')
    expect(noviembre).toHaveTextContent('$ 35.166,52Haber $ 478.991,94')
    expect(noviembre).toHaveTextContent('$ 7.213,00Haber $ 506.945,46')
    expect(noviembre).toHaveTextContent('-$ 27.953,52')
    expect(noviembre).toHaveTextContent('$ 514.158,46')
    expect(within(noviembre as HTMLElement).getByRole('link', { hidden: true })).toHaveAttribute('href', expect.stringMatching(/^https:\/\/www\.boletinoficial\.gob\.ar\//))
  })

  it('si el bono no cambia en ningún mes, el detalle lo dice en una frase', () => {
    mostrar(conBono())
    const legal = [...document.querySelectorAll('details.comparativo-detalle')].find((d) => d.querySelector('summary')!.textContent!.startsWith('Cálculo legal'))!
    expect(legal).toHaveTextContent('Con este escenario, el bono de cada mes es el mismo que con lo que pagó ANSES.')
    expect(legal).not.toHaveTextContent('El bono, mes por mes')
    expect(screen.getAllByText('El bono, mes por mes')).toHaveLength(1)
  })

  it('con haberes sobre el límite lo dice en una frase, sin tabla de ceros', () => {
    mostrar(haberesAltos.value as unknown as ComparativoResultado)
    expect(screen.getByRole('region', { name: 'El bono en las dos partes' })).toHaveTextContent(
      'En los 33 meses que se reclaman con bono, el haber pasa el límite del decreto, con lo que paga ANSES y con cada escenario.',
    )
    expect(screen.queryByRole('table', { name: 'El bono en las dos partes' })).not.toBeInTheDocument()
    expect(screen.queryByText('El bono, mes por mes')).not.toBeInTheDocument()
    expect(veredicto()).not.toHaveTextContent('Contando el bono')
  })

  it('sin el decreto del último mes no inventa lo que se cobra', () => {
    const sinDecreto = conBono()
    delete sinDecreto.bono!.total_mensual
    for (const { bono } of sinDecreto.escenarios) {
      delete bono!.total_mensual
      delete bono!.diferencia_total_mensual
    }
    mostrar(sinDecreto)
    expect(within(tabla()).getAllByText('Sin el decreto').length).toBeGreaterThan(3)
    expect(veredicto()).not.toHaveTextContent('Contando el bono')
  })

  it('un resultado guardado antes se abre igual, sin la sección', () => {
    const viejo = conBono()
    delete viejo.bono
    for (const escenario of viejo.escenarios) delete escenario.bono
    mostrar(viejo)
    expect(screen.queryByRole('heading', { name: 'El bono en las dos partes' })).not.toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Escenarios' })).toBeVisible()
    expect(cambioContandoElBono(viejo.escenarios[1])).toBeUndefined()
    expect(comparisonReport(viejo, false).sheets.map(({ name }) => name)).not.toContain('Bono')
  })
})

describe('El bono comparado en los documentos (T-223)', () => {
  it('la planilla lleva las dos partes, el resumen y cada mes con su cuenta', () => {
    const { sheets } = comparisonReport(conBono(), false)
    const [resumen, meses] = ['Bono', 'Bono por mes'].map((nombre) => sheets.find(({ name }) => name === nombre)!)
    expect(resumen.rows.map(([parte]) => parte)).toEqual(['Lo que pagó ANSES', 'Cálculo legal', EN_2020, 'Ley 27.426 hasta 06/2024'])
    const valores = (row: unknown[]) => row.map((celda) => (celda && typeof celda === 'object' && 'decimal' in celda ? celda.decimal : celda))
    expect(valores(resumen.rows[0]).slice(1, 6)).toEqual(['220514.30', '', '514158.46', '', ''])
    expect(valores(resumen.rows[2]).slice(1, 6)).toEqual(['60429.01', '-160085.29', '514158.46', '0.00', '27953.52'])
    expect(meses.rows).toHaveLength(6 * 4)
    for (const hoja of [resumen, meses]) {
      expect(hoja.widths).toHaveLength(hoja.headers!.length)
      for (const row of hoja.rows) expect(row).toHaveLength(hoja.headers!.length)
    }
    const ultimo = meses.rows.filter(([parte]) => parte === EN_2020).at(-1)!
    expect(valores(ultimo).slice(1, 7)).toEqual(['2026-11', '506945.46', '7213.00', '-27953.52', '70000.00', '514158.46'])
    expect(ultimo[7]).toBe('máx(0; mín($ 70.000,00; $ 444.158,46 + $ 70.000,00 − $ 506.945,46)) = $ 7.213,00')
    expect(ultimo[8]).toBe('Decreto 1296/2026 arts. 1, 3 y 4')
  })

  it('la hoja del cliente dice que lo que cobra por mes queda igual, y con haberes altos no dice nada', () => {
    const store = new CaseStore()
    store.load({ 'comparativo.resultado': conBono(), 'comparativo.solicitud': solicitud })
    const { unmount } = entregar(store)
    expect(plano(document.querySelector('.hoja-resumen')!.textContent!)).toContain(
      `Con «${EN_2020}», el haber sube $ 27.953,52 por mes, pero baja lo que se suma aparte, como el bono. En total, lo que cobra por mes queda igual.`,
    )
    unmount()
    const altos = new CaseStore()
    altos.load({ 'comparativo.resultado': haberesAltos.value, 'comparativo.solicitud': solicitud })
    entregar(altos)
    expect(document.querySelector('.hoja-resumen')).not.toHaveTextContent('como el bono')
  })
})

it('la demostración pide el ejemplo del bono con una simulación y pocos meses cobrados', () => {
  expect(ejemploDelComparativo(solicitud)).toBe('con_bono')
  expect(ejemploDelComparativo({ ...solicitud, cobrado: undefined })).toBeUndefined()
})
