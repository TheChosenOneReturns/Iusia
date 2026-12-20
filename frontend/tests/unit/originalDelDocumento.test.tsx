import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { HistoryDocumentInput } from '../../src/features/caso/HistoryDocumentInput'
import { parseDocumentHistory } from '../../src/features/caso/documentHistory'
import type { PaginaDelDocumento } from '../../src/lib/documentos/tipos'
import { historiaFicticia, lecturaFicticia } from './historiaFicticia'

const lectura = vi.hoisted(() => vi.fn())
const dibujar = vi.hoisted(() => vi.fn())
const cerrar = vi.hoisted(() => vi.fn())
vi.mock('../../src/lib/documentos/leerDocumento', () => ({ ReadingError: class extends Error {}, leerDocumento: lectura }))
vi.mock('../../src/lib/documentos/original', () => ({ Original: class { dibujar = dibujar; cerrar = cerrar } }))

beforeEach(() => {
  // jsdom no mide: sin ancho, el visor espera.
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(600)
  lectura.mockReset().mockResolvedValue(lecturaFicticia())
  dibujar.mockReset().mockImplementation(async () => document.createElement('canvas'))
  cerrar.mockReset()
})

async function abrirRevision(archivos = [new File(['%PDF'], 'ficticio.pdf', { type: 'application/pdf' })]) {
  const user = userEvent.setup()
  const onAdd = vi.fn()
  render(<HistoryDocumentInput existing={{ services: [], payments: [] }} onAdd={onAdd} />)
  await user.upload(screen.getByLabelText('Elegir el archivo'), archivos)
  const dialogo = await screen.findByRole('dialog', { name: 'Historia Laboral de ANSES' })
  return { user, onAdd, dialogo }
}
const visor = () => screen.findByRole('region', { name: /Empresa|EMPRESA|Documento original|Casas/ })

describe('De qué renglón sale cada dato (E2-01)', () => {
  const lineas = historiaFicticia()
  const doc = parseDocumentHistory(lineas)
  const textos = (indices: number[]) => indices.map((i) => lineas[i].text)

  it('cada remuneración apunta a su renglón y cada servicio, a los de sus meses', () => {
    for (const fila of [...doc.payments, ...doc.services, ...doc.omitidas]) {
      expect(fila.lineas.length).toBeGreaterThan(0)
      expect(lineas[fila.lineas[0]].page).toBe(fila.page)
    }
    const junio = doc.payments.find(({ row }) => row.periodo === '2026-06')!
    expect(textos(junio.lineas)).toEqual([expect.stringMatching(/06\/2026.*1\.500\.000,00.*500\.000,00$/)])
    const empresa = doc.services.find(({ row, cuit }) => cuit === '30-22222222-2' && row.con_aportes)!
    expect(textos(empresa.lineas).map((t) => t.match(/\d{2}\/2026/)?.[0])).toEqual(['02/2026', '03/2026', '04/2026', '05/2026', '06/2026', '07/2026', '08/2026', '09/2026', '10/2026'])
    const casas = doc.services.find(({ tipoEmpleo, row }) => tipoEmpleo === 'casas_particulares' && row.con_aportes)!
    expect(casas.page).toBe(3)
    expect(casas.lineas).toHaveLength(3)
  })
})

describe('El original al lado de lo leído (E2-01)', () => {
  it('abre la página del dato con el renglón resaltado y el texto leído, y vuelve al mismo lugar', async () => {
    const { user, dialogo } = await abrirRevision()
    await user.click(within(dialogo).getByRole('tab', { name: /Remuneraciones/ }))
    const boton = within(dialogo).getByRole('button', { name: /^Ver en el original: 06\/2026 de EMPRESA DOS.*página 2$/ })
    await user.click(boton)

    const original = await visor()
    expect(within(original).getByText('Página 2 de 3')).toBeVisible()
    expect(await within(original).findByRole('img', { name: 'Página 2 del documento, con el renglón leído resaltado' })).toBeInTheDocument()
    await waitFor(() => expect(original.querySelectorAll('.visor-marca')).toHaveLength(1))
    expect(within(original).getByText(/06\/2026.*1\.500\.000,00/)).toBeVisible()
    expect(boton).toHaveAttribute('aria-pressed', 'true')
    expect(dibujar.mock.calls[0][0]).toMatchObject({ numero: 2, giro: 0 } satisfies Partial<PaginaDelDocumento>)

    await user.click(within(original).getByRole('button', { name: 'Página siguiente' }))
    expect(within(original).getByText('El dato no está en esta página.')).toBeVisible()
    expect(original.querySelectorAll('.visor-marca')).toHaveLength(0)
    await user.click(within(original).getByRole('button', { name: 'página 2' }))
    expect(within(original).getByText('Renglón leído')).toBeVisible()

    await user.click(within(original).getByRole('button', { name: 'Volver a los datos' }))
    expect(boton).toHaveFocus()
    expect(cerrar).toHaveBeenCalled()
  })

  it('se puede recorrer entero sin elegir un dato', async () => {
    const { user, dialogo } = await abrirRevision()
    await user.click(within(dialogo).getByRole('button', { name: 'Ver el original' }))
    expect(within(await visor()).getByText('Página 1 de 3')).toBeVisible()
    await user.click(within(dialogo).getByRole('button', { name: 'Ocultar el original' }))
    expect(screen.queryByText('Página 1 de 3')).not.toBeInTheDocument()
  })

  it('con varias fotos, cada página sale de su archivo', async () => {
    const fotos = ['foto-1.jpg', 'foto-2.jpg', 'foto-3.jpg'].map((nombre) => new File(['x'], nombre, { type: 'image/jpeg' }))
    const todas = historiaFicticia()
    lectura.mockImplementation(async (file: File) => {
      const page = fotos.indexOf(file) + 1
      return { lines: todas.filter((l) => l.page === page).map((l) => ({ ...l, page: 1 })), paginas: [{ numero: 1, giro: page === 3 ? 90 : 0 }], problems: [] }
    })
    const { user, dialogo } = await abrirRevision(fotos)
    expect(within(dialogo).getByText(/3 páginas/)).toBeVisible()
    await user.click(within(dialogo).getByRole('tab', { name: /Servicios/ }))
    await user.click(within(dialogo).getByRole('button', { name: /Ver en el original: servicio de Casas particulares.*página 3/ }))
    await visor()
    expect(dibujar.mock.calls[0][0]).toEqual({ archivo: fotos[2], numero: 1, giro: 90 })
  })

  it('si la página no se puede dibujar, los datos leídos siguen', async () => {
    dibujar.mockRejectedValue(new Error('sin memoria'))
    const { user, onAdd, dialogo } = await abrirRevision()
    await user.click(within(dialogo).getByRole('button', { name: 'Ver el original' }))
    expect(await within(dialogo).findByRole('alert')).toHaveTextContent('No pudimos mostrar esta página. Los datos leídos siguen acá')
    await user.click(within(dialogo).getByRole('button', { name: 'Agregar al caso' }))
    expect(onAdd.mock.calls[0][1]).toHaveLength(10)
    // Nada del original ni de las posiciones entra al caso.
    expect(JSON.stringify(onAdd.mock.calls)).not.toMatch(/caja|lineas|ficticio\.pdf|giro/)
  })
})
