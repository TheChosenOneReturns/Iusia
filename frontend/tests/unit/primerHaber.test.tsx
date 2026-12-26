import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import dorado from '../../../contracts/ejemplos/haber-inicial.resultado.json'
import topes from '../../../contracts/ejemplos/haber-inicial-topes.resultado.json'
import vias from '../../../contracts/ejemplos/haber-inicial-vias.resultado.json'
import type { components } from '../../src/api/schema'
import { importPayRows, importServiceRows } from '../../src/features/caso/historyCsv'
import { initialReport } from '../../src/features/exportacion/reportData'
import { HaberInicialPage } from '../../src/features/haber-inicial/HaberInicialPage'

type Haber = components['schemas']['HaberInicialResultado']

function renderPage(result: Haber) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const ui: ReactNode = (
    <QueryClientProvider client={queryClient}>
      <MemoryRouter><HaberInicialPage calculation={{ result }} /></MemoryRouter>
    </QueryClientProvider>
  )
  return render(ui)
}

describe('T-84 · primer haber: neto, sustitución, otras vías y reclamos', () => {
  it('el veredicto va del cobro del mes al neto y muestra la tasa de sustitución', () => {
    renderPage(dorado.value as Haber)

    const cadena = screen.getByLabelText('Del cobro del mes a lo que llega al bolsillo')
    expect(within(cadena).getByText('Neto estimado')).toBeInTheDocument()
    expect(within(cadena).getAllByText('$ 1.191.316,04').length).toBeGreaterThan(0)
    expect(within(cadena).getByText('62,66 %')).toBeInTheDocument()
    expect(screen.queryByText('No cumple los requisitos')).not.toBeInTheDocument()
  })

  it('el cobro del mes suma el aporte al INSSJP con su fórmula y el neto', () => {
    renderPage(dorado.value as Haber)

    const cobro = screen.getByRole('region', { name: 'Cobro del mes de alta' })
    expect(within(cobro).getByRole('rowheader', { name: /Aporte al INSSJP \(PAMI\)/ })).toBeInTheDocument()
    expect(within(cobro).getByText(/3 % × \$ 444\.158,46 \+ 6 % × \$ 809\.023,76/)).toBeInTheDocument()
    const neto = within(cobro).getByRole('rowheader', { name: 'Neto estimado' }).closest('tr')!
    expect(within(neto).getByText('$ 1.191.316,04')).toBeInTheDocument()
  })

  it('sin los requisitos, avisa en el veredicto y muestra las otras vías', () => {
    renderPage(vias.value as Haber)

    expect(screen.getByText('No cumple los requisitos')).toBeInTheDocument()
    expect(screen.getByText(/Este importe no confirma el cobro/)).toBeVisible()
    const seccion = screen.getByRole('region', { name: 'Otras vías de acceso' })
    const puam = within(seccion).getByRole('article', { name: 'Pensión Universal para el Adulto Mayor' })
    expect(within(puam).getByText('A confirmar')).toBeInTheDocument()
    expect(within(puam).getByText('$ 355.326,77')).toBeInTheDocument()
    expect(within(puam).getByText(/No genera derecho a pensión/)).toBeInTheDocument()
    expect(within(puam).getByText('A confirmar ante ANSES')).toBeVisible()
    expect(within(puam).getByText(/Importe de referencia/)).toBeVisible()
    expect(within(puam).getByText('Residencia.').closest('li')).toHaveTextContent('art. 13 inc. 1')
    expect(within(puam).getByText('Otras prestaciones.').closest('li')).toHaveTextContent(/Falta saber si cobra.*art\. 13 inc\. 2/)
    expect(within(puam).queryByText(/No declara otras jubilaciones/)).not.toBeInTheDocument()
    expect(within(puam).queryByText('Disponible')).not.toBeInTheDocument()
    const edad = within(seccion).getByRole('article', { name: 'Prestación por edad avanzada' })
    expect(within(edad).getByText('$ 484.227,55')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Otras vías/ }).closest('[data-ficha]')).toHaveAttribute('data-ficha', 'vias-section')
  })

  it('sin requisitos evaluados no avala el cobro, ni siquiera en el resumen de Excel', () => {
    const result = { ...dorado.value, requisitos: [] } as Haber
    renderPage(result)
    expect(screen.getByText(/La respuesta no informa requisitos evaluados/)).toBeVisible()
    expect(screen.queryByText('No cumple los requisitos')).not.toBeInTheDocument()
    expect(initialReport({ result }, false).sheets[0].rows).toContainEqual(['Alcance', expect.stringContaining('Importe de referencia')])
  })

  it('omite el monto de PUAM si falla un requisito aunque el motor haya informado el importe', () => {
    const result = structuredClone(vias.value) as Haber
    const puam = result.alternativas!.find((via) => via.prestacion === 'puam')!
    puam.disponible = false
    puam.requisitos = [{ requisito: 'Vigencia', cumple: false, detalle: 'El alta es anterior.' }]
    renderPage(result)
    const seccion = screen.getByRole('region', { name: 'Otras vías de acceso' })
    const via = within(seccion).getByRole('article', { name: 'Pensión Universal para el Adulto Mayor' })
    expect(within(via).getByText('Vigencia.').closest('li')).toHaveTextContent('No cumple: Vigencia. El alta es anterior.')
    expect(within(via).queryByText(/Falta el importe de referencia/)).not.toBeInTheDocument()
    expect(within(seccion).queryByText('$ 355.326,77')).not.toBeInTheDocument()
    const hoja = initialReport({ result }, false).sheets.find(({ name }) => name === 'Otras vías')
    expect(hoja?.rows[1].slice(1, 3)).toEqual(['Faltan requisitos', ''])
  })

  it('una vía no disponible dice qué requisito falta y que su importe no se cobra así', () => {
    const result = structuredClone(vias.value) as Haber
    result.alternativas![0] = {
      ...result.alternativas![0],
      disponible: false,
      requisitos: [{ requisito: 'Edad', cumple: false, detalle: '66 años al cese; se exigen 70 (edad avanzada).' }],
    }
    renderPage(result)

    const seccion = screen.getByRole('region', { name: 'Otras vías de acceso' })
    const edad = within(seccion).getByRole('article', { name: 'Prestación por edad avanzada' })
    expect(within(edad).getByText('No disponible')).toBeInTheDocument()
    expect(within(edad).getByText('Si llegara a cumplirlos')).toBeInTheDocument()
    expect(within(edad).getByText('Edad.').closest('li')).toHaveTextContent('No cumple: Edad. 66 años al cese; se exigen 70 (edad avanzada).')
  })

  it('los reclamos muestran el haber sin el tope, la diferencia, la quita y el precedente', () => {
    renderPage(topes.value as Haber)

    const seccion = screen.getByRole('region', { name: 'Reclamos posibles' })
    const maximo = within(seccion).getByRole('article', { name: 'Sin el haber máximo' })
    expect(within(maximo).getByText('$ 3.939.531,82')).toBeInTheDocument()
    expect(within(maximo).getByText('+ $ 950.766,00')).toBeInTheDocument()
    expect(within(maximo).getByText('24,13 %')).toBeInTheDocument()
    expect(within(maximo).getByText('Llega al 15 %')).toBeInTheDocument()
    expect(within(maximo).getByText(/Rapisarda/, { selector: 'span' })).toBeInTheDocument()
  })

  it('sin reclamos ni otras vías, no hay secciones vacías', () => {
    renderPage(dorado.value as Haber)

    expect(screen.queryByRole('region', { name: 'Reclamos posibles' })).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Otras vías de acceso' })).not.toBeInTheDocument()
  })

  it('el Excel suma la tasa, el neto, las otras vías y los reclamos', () => {
    const resumen = initialReport({ result: dorado.value as Haber }, false).sheets[0]
    expect(resumen.rows.map(([label]) => label)).toContain('Tasa de sustitución')

    const conVias = initialReport({ result: vias.value as Haber }, false).sheets.find(({ name }) => name === 'Otras vías')
    expect(conVias?.rows.map(([prestacion]) => prestacion)).toEqual([
      'Prestación por edad avanzada', 'Pensión Universal para el Adulto Mayor',
    ])

    const puam = conVias!.rows[1]
    expect(puam[1]).toBe('A confirmar')
    expect(puam[3]).not.toContain('No declara otras')
    expect(puam[4]).toContain('si tiene derecho a una aunque no la cobre')
    expect(puam[4]).not.toContain('incluso sin cobrarlo')
    expect(puam[4]).toContain('art. 13 inc. 1')

    const reclamos = initialReport({ result: topes.value as Haber }, false).sheets.find(({ name }) => name === 'Reclamos')
    expect(reclamos?.rows[0][0]).toBe('Sin el haber máximo')
    expect(reclamos?.rows[0][reclamos.headers.indexOf('Llega al 15 %')]).toBe('Sí')
    expect(reclamos?.rows[0][reclamos.headers.indexOf('Respaldo')]).toBe('Corte Suprema')
  })
})

describe('T-84 · monotributo en las planillas', () => {
  it('«Monotributo» se carga como autónomo', () => {
    expect(importPayRows('10/2026\t50000,00\tMonotributo\n')[0].tipo).toBe('autonomo')
    const [servicio] = importServiceRows('desde,hasta,tipo,con_aportes\n01/01/2010,31/12/2020,Monotributista,sí\n')
    expect(servicio.tipo).toBe('autonomo')
  })
})
