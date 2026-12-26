import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import equivalencia from '../../../contracts/ejemplos/haber-inicial-equivalencia-diferencial.resultado.json'
import petrolero from '../../../contracts/ejemplos/haber-inicial-petrolero.resultado.json'
import topes from '../../../contracts/ejemplos/haber-inicial-topes.resultado.json'
import type { components } from '../../src/api/schema'
import { initialReport } from '../../src/features/exportacion/reportData'
import { HaberInicialPage } from '../../src/features/haber-inicial/HaberInicialPage'

type Haber = components['schemas']['HaberInicialResultado']

const treintaAnios = equivalencia.value as Haber
const TITULO = 'Años diferenciales equivalentes en la PC y la PAP'

function renderPage(result: Haber) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter><HaberInicialPage calculation={{ result }} /></MemoryRouter>
    </QueryClientProvider>,
  )
}

/** El dato de una tarjeta, por su rótulo. */
const dato = (tarjeta: HTMLElement, rotulo: string) =>
  within(tarjeta).getByText(rotulo, { selector: 'dt' }).nextElementSibling as HTMLElement

describe('T-129 · años diferenciales equivalentes', () => {
  it('muestra las dos lecturas, con los importes de la API', () => {
    renderPage(treintaAnios)

    const seccion = screen.getByRole('region', { name: TITULO })
    const todos = within(seccion).getByRole('article', { name: 'Todos los años diferenciales' })
    const excedente = within(seccion).getByRole('article', { name: 'Solo los años por encima del mínimo' })
    expect(dato(todos, 'Haber con esta lectura')).toHaveTextContent('$ 743.182,22')
    expect(dato(todos, 'Diferencia por mes')).toHaveTextContent('+ $ 90.000,00')
    expect(dato(todos, 'Años para la PC y la PAP')).toHaveTextContent('36 en lugar de 30')
    expect(dato(excedente, 'Haber con esta lectura')).toHaveTextContent('$ 668.182,22')
    expect(dato(excedente, 'Diferencia por mes')).toHaveTextContent('+ $ 15.000,00')
    expect(dato(excedente, 'Años para la PC y la PAP')).toHaveTextContent('31 en lugar de 30')
    expect(seccion).toHaveTextContent('se comparan, no se suman')
    expect(screen.getByRole('button', { name: /^Reclamos/ }).closest('[data-ficha]')).toHaveAttribute('data-ficha', 'reclamos-section')
  })

  it('el haber que paga ANSES no cambia', () => {
    renderPage(treintaAnios)

    expect(screen.getByRole('region', { name: 'Haber inicial bruto informado' })).toHaveTextContent('$ 653.182,22')
  })

  it('dice quién sostiene cada una y qué hay en contra', () => {
    renderPage(treintaAnios)

    const todos = screen.getByRole('article', { name: 'Todos los años diferenciales' })
    const excedente = screen.getByRole('article', { name: 'Solo los años por encima del mínimo' })
    expect(within(todos).getByText('Fallos de cámara')).toBeInTheDocument()
    expect(dato(todos, 'A favor')).toHaveTextContent(/López.*Nieva/)
    expect(within(excedente).getByText('Voto en disidencia')).toBeInTheDocument()
    expect(dato(excedente, 'A favor')).toHaveTextContent(/Von Diezelski.*disidencia/)
    for (const tarjeta of [todos, excedente]) {
      expect(dato(tarjeta, 'En contra')).toHaveTextContent('por mayoría rechazó la equivalencia')
      expect(within(tarjeta).getByRole('link', { name: /copia no oficial/ })).toHaveAttribute('href', expect.stringMatching(/^https:/))
    }
    expect(screen.getByRole('region', { name: 'Reclamos posibles' })).not.toHaveTextContent('la Corte Suprema declaró inconstitucionales')
  })

  it('la cuenta de cada lectura se abre aparte de los pasos del haber', () => {
    renderPage(treintaAnios)

    const pasos = screen.getByRole('list', { name: 'Pasos del reclamo: Todos los años diferenciales' })
    fireEvent.click(within(pasos).getByText('Años equivalentes para la PC y la PAP'))
    expect(within(pasos).getByText('Desde el 01/07/1994 (PAP): 30 años en el régimen × 30 / 25 = 36 años')).toBeInTheDocument()
    expect(within(pasos).getByText('$ 540.000,00')).toBeInTheDocument()
    expect(screen.getAllByRole('list', { name: 'Pasos del cálculo' })).toHaveLength(1)
  })

  it('con menos años que los del régimen hay una sola lectura y no habla de dos', () => {
    renderPage(petrolero.value as Haber)

    const seccion = screen.getByRole('region', { name: TITULO })
    expect(within(seccion).getAllByRole('article')).toHaveLength(1)
    expect(seccion).not.toHaveTextContent('se comparan, no se suman')
  })

  it('los topes de la Corte y la equivalencia van en grupos aparte', () => {
    const tope = (topes.value as Haber).criterios_judiciales![0]
    renderPage({ ...treintaAnios, criterios_judiciales: [tope, ...treintaAnios.criterios_judiciales!] })

    const reclamos = screen.getByRole('region', { name: 'Reclamos posibles' })
    expect(within(reclamos).getAllByRole('article')).toHaveLength(3)
    expect(reclamos).toHaveTextContent('la Corte Suprema declaró inconstitucionales')
    const equivalencias = within(reclamos).getByRole('region', { name: TITULO })
    expect(within(equivalencias).queryByRole('article', { name: 'Sin el haber máximo' })).not.toBeInTheDocument()
  })

  it('sin la equivalencia no hay grupo vacío', () => {
    renderPage(topes.value as Haber)

    expect(screen.queryByRole('region', { name: TITULO })).not.toBeInTheDocument()
  })

  it('el Excel lleva el respaldo, lo que hay en contra, los años y los pasos de cada lectura', () => {
    const { sheets } = initialReport({ result: treintaAnios }, false)
    const reclamos = sheets.find(({ name }) => name === 'Reclamos')!
    const columna = (nombre: string) => reclamos.rows.map((fila) => fila[reclamos.headers.indexOf(nombre)])

    expect(columna('Criterio')).toEqual([
      'Años diferenciales equivalentes: todos los años diferenciales',
      'Años diferenciales equivalentes: solo los años por encima del mínimo',
    ])
    expect(columna('Respaldo')).toEqual(['Fallos de cámara', 'Voto en disidencia'])
    expect(columna('Años para la PC y la PAP')).toEqual(['36', '31'])
    expect(columna('Haber del reclamo')).toEqual([
      { decimal: '743182.22', format: expect.any(String) }, { decimal: '668182.22', format: expect.any(String) },
    ])
    expect(columna('En contra').every((texto) => String(texto).includes('Von Diezelski'))).toBe(true)
    expect(sheets.map(({ name }) => name)).toEqual(expect.arrayContaining(['Equivalencia · todos', 'Equivalencia · excedente']))
    for (const { name, headers, rows } of sheets) {
      expect(name.length).toBeLessThanOrEqual(31)
      expect(rows.every((fila) => fila.length === headers.length)).toBe(true)
    }
  })
})
