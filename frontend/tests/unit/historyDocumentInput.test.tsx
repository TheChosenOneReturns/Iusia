import { createEvent, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { HistoryDocumentInput } from '../../src/features/caso/HistoryDocumentInput'
import { historiaFicticia } from './historiaFicticia'

const lectura = vi.hoisted(() => ({ fn: vi.fn() }))

vi.mock('../../src/features/caso/readHistoryDocument', () => {
  class ReadingError extends Error {
    override name = 'ReadingError'
  }
  return { ReadingError, readHistoryDocument: (...args: unknown[]) => lectura.fn(...args) }
})

const pdf = () => new File(['%PDF-1.7 ficticio'], 'historia-ficticia.pdf', { type: 'application/pdf' })
const vacio = { services: [], payments: [] }

beforeEach(() => {
  lectura.fn.mockReset()
  lectura.fn.mockResolvedValue({ lines: historiaFicticia(), problems: [] })
})

describe('Importar la Historia Laboral', () => {
  it('lee el PDF elegido, explica lo reconocido y agrega solo lo que está listo', async () => {
    const user = userEvent.setup()
    const onAdd = vi.fn()
    render(<HistoryDocumentInput existing={vacio} onAdd={onAdd} />)

    await user.upload(screen.getByLabelText('Elegir el archivo'), pdf())

    expect(await screen.findByRole('heading', { name: 'Historia Laboral de ANSES' })).toHaveFocus()
    expect(screen.getByText('Emitida el 15/11/2026 · 3 páginas · texto digital')).toBeVisible()
    expect(screen.getByText('servicios listos').previousSibling).toHaveTextContent('4')
    expect(screen.getByText('remuneraciones listas').previousSibling).toHaveTextContent('10')
    expect(screen.getByText('para revisar').previousSibling).toHaveTextContent('5')
    const empleos = screen.getByRole('region', { name: 'Empleos y actividades' })
    expect(within(empleos).getByRole('rowheader', { name: /EMPRESA DOS FICTICIA SRL/ })).toBeVisible()
    expect(screen.getByText(/1 mes de junio o diciembre parece incluir el aguinaldo sin separar/)).toBeVisible()

    await user.click(screen.getByRole('button', { name: 'Agregar al caso' }))

    const [servicios, pagos, afiliado] = onAdd.mock.calls[0]
    expect(servicios).toHaveLength(4)
    expect(pagos).toHaveLength(10)
    expect(pagos).toContainEqual({ periodo: '2026-06', monto: '1500000.00', tipo: 'dependencia', sac: '500000.00' })
    // T-65: con el caso sin nombre ni cese, la importación los propone marcados.
    expect(afiliado).toEqual({ sexo: 'mujer', nombre: 'Persona Ficticia', cese: '2026-10-31' })
    expect(screen.getByRole('status')).toHaveTextContent('Se agregaron 4 servicios y 10 remuneraciones al caso. La fecha de cese quedó en el 31/10/2026.')
    // Las remuneraciones entran directo al caso: no hay que bajar un CSV para volver a subirlo.
    expect(screen.queryByRole('button', { name: /CSV/ })).not.toBeInTheDocument()
  })

  it('un nombre o un cese que el caso ya tiene distinto se propone sin marcar', async () => {
    const user = userEvent.setup()
    const onAdd = vi.fn()
    render(<HistoryDocumentInput existing={vacio} onAdd={onAdd} actual={{ nombre: 'Gómez Ficticia, Ana', cese: '2020-03-31' }} />)

    await user.upload(screen.getByLabelText('Elegir el archivo'), pdf())

    const nombre = await screen.findByRole('checkbox', { name: /Nombrar el caso «Persona Ficticia»/ })
    expect(nombre).not.toBeChecked()
    expect(screen.getByText('Hoy se llama «Gómez Ficticia, Ana».')).toBeVisible()
    const cese = screen.getByRole('checkbox', { name: /Usar el 31\/10\/2026 como fecha de cese/ })
    expect(cese).not.toBeChecked()
    await user.click(cese)
    await user.click(screen.getByRole('button', { name: 'Agregar al caso' }))
    expect(onAdd.mock.calls[0][2]).toEqual({ sexo: 'mujer', cese: '2026-10-31' })
  })

  it('con el caso cargado es una línea con lo importado, que se abre para importar otra', async () => {
    const user = userEvent.setup()
    render(<HistoryDocumentInput existing={vacio} onAdd={vi.fn()} compacto resumen="Importaste 4 servicios y 10 remuneraciones." />)

    expect(screen.getByRole('status')).toHaveTextContent('Importaste 4 servicios y 10 remuneraciones.')
    expect(screen.queryByLabelText('Elegir el archivo')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Importar otra' }))
    await user.upload(screen.getByLabelText('Elegir el archivo'), pdf())
    await user.click(await screen.findByRole('button', { name: 'Agregar al caso' }))

    // Al agregar vuelve a ser una línea, con el foco en su botón.
    expect(screen.getByRole('button', { name: 'Importar otra' })).toHaveFocus()
    expect(screen.queryByLabelText('Elegir el archivo')).not.toBeInTheDocument()
  })

  it('acepta un archivo arrastrado y soltado', async () => {
    render(<HistoryDocumentInput existing={vacio} onAdd={vi.fn()} />)
    const zona = screen.getByText('Importar la Historia Laboral').closest('.historia-drop')!
    const dataTransfer = { files: [pdf()], types: ['Files'], dropEffect: 'none' }

    fireEvent(zona, Object.assign(createEvent.dragEnter(zona), { dataTransfer }))
    expect(zona).toHaveAttribute('data-activo')
    expect(screen.getByText('Soltá el archivo para leerlo.')).toBeVisible()
    fireEvent(zona, Object.assign(createEvent.drop(zona), { dataTransfer }))

    expect(await screen.findByRole('heading', { name: 'Historia Laboral de ANSES' })).toBeVisible()
    expect(zona).not.toHaveAttribute('data-activo')
    expect(lectura.fn).toHaveBeenCalledOnce()
  })

  it('lo que el caso ya tiene queda para revisar y se puede ver solo lo pendiente', async () => {
    const user = userEvent.setup()
    const existing = { services: [], payments: [{ periodo: '2026-03', monto: '1000000.00', tipo: 'dependencia' as const }] }
    render(<HistoryDocumentInput existing={existing} onAdd={vi.fn()} />)

    await user.upload(screen.getByLabelText('Elegir el archivo'), pdf())
    await user.click(await screen.findByRole('checkbox', { name: 'Mostrar solo lo que hay que revisar' }))

    const pagos = screen.getByRole('region', { name: 'Remuneraciones reconocidas' })
    expect(within(pagos).getByText('Ya está en el borrador del caso.')).toBeVisible()
    expect(within(pagos).queryByRole('rowheader', { name: /07\/2026/ })).not.toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: /Elegir 03\/2026/ })).not.toBeChecked()
  })

  it('muestra el error de lectura tal cual y deja elegir otro archivo', async () => {
    const user = userEvent.setup()
    const { ReadingError } = await import('../../src/features/caso/readHistoryDocument')
    lectura.fn.mockRejectedValueOnce(new ReadingError('El PDF está protegido con contraseña. Descargalo de nuevo desde Mi ANSES o guardá una copia sin contraseña.'))
    render(<HistoryDocumentInput existing={vacio} onAdd={vi.fn()} />)

    await user.upload(screen.getByLabelText('Elegir el archivo'), pdf())

    expect(await screen.findByRole('alert')).toHaveTextContent('El PDF está protegido con contraseña.')
    expect(screen.getByLabelText('Elegir el archivo')).toBeEnabled()
  })

  it('un error interno no se muestra crudo', async () => {
    const user = userEvent.setup()
    lectura.fn.mockRejectedValueOnce(new TypeError('Cannot read properties of undefined'))
    render(<HistoryDocumentInput existing={vacio} onAdd={vi.fn()} />)

    await user.upload(screen.getByLabelText('Elegir el archivo'), pdf())

    expect(await screen.findByRole('alert')).toHaveTextContent('No pudimos leer este archivo.')
    expect(screen.getByRole('alert')).not.toHaveTextContent('undefined')
  })

  it('con varios archivos, uno que falla no tira los demás', async () => {
    const user = userEvent.setup()
    const { ReadingError } = await import('../../src/features/caso/readHistoryDocument')
    lectura.fn
      .mockResolvedValueOnce({ lines: historiaFicticia(), problems: ['No se pudo leer la página 2: revisala a mano en el original.'] })
      .mockRejectedValueOnce(new ReadingError('«foto-2.jpg» no es un PDF ni una imagen JPG, PNG o WebP.'))
    render(<HistoryDocumentInput existing={vacio} onAdd={vi.fn()} />)

    await user.upload(screen.getByLabelText('Elegir el archivo'), [
      new File(['x'], 'foto-1.jpg', { type: 'image/jpeg' }),
      new File(['y'], 'foto-2.jpg', { type: 'image/jpeg' }),
    ])

    const avisos = await screen.findByRole('list', { name: 'Avisos de la lectura' })
    expect(within(avisos).getByText(/«foto-1.jpg»: No se pudo leer la página 2/)).toBeVisible()
    expect(within(avisos).getByText(/«foto-2.jpg» no es un PDF/)).toBeVisible()
  })

  it('navega entre las pestañas del diálogo modal y permite minimizar y volver a abrir', async () => {
    const user = userEvent.setup()
    render(<HistoryDocumentInput existing={vacio} onAdd={vi.fn()} />)

    await user.upload(screen.getByLabelText('Elegir el archivo'), pdf())
    const dialog = await screen.findByRole('dialog', { name: 'Historia Laboral de ANSES' })
    expect(dialog).toBeInTheDocument()

    await user.click(within(dialog).getByRole('tab', { name: /Servicios/ }))
    expect(within(dialog).getByRole('region', { name: 'Servicios reconocidos' })).toBeVisible()

    await user.click(within(dialog).getByRole('tab', { name: /Remuneraciones/ }))
    expect(within(dialog).getByRole('region', { name: 'Remuneraciones reconocidas' })).toBeVisible()

    await user.click(within(dialog).getByRole('button', { name: 'Minimizar revisión' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Historia Laboral de ANSES' })).not.toBeInTheDocument())
    const abrir = await screen.findByRole('button', { name: 'Abrir revisión' })
    await user.click(abrir)
    expect(await screen.findByRole('dialog', { name: 'Historia Laboral de ANSES' })).toBeInTheDocument()
  })

  it('muestra un único menú de navegación en el encabezado y maneja muchos empleadores con expandir/contraer', async () => {
    const user = userEvent.setup()
    const base = historiaFicticia()
    const muchos = Array.from({ length: 6 }, (_, empIdx) => {
      const cuit = `30-4444444${empIdx}-1`
      const anio = 2010 + empIdx
      return Array.from({ length: 6 }, (_, mIdx) => ({
        page: 2,
        text: `EMPRESA FICTICIA ${empIdx + 1}  ${cuit}  C  0${mIdx + 1}/${anio}  30  0  500.000,00  500.000,00  0,00  0,00`,
        origen: 'texto' as const,
      }))
    }).flat()
    const headerIdx = base.findIndex((l) => l.page === 2 && l.text.startsWith('EMPRESA DOS FICTICIA'))
    lectura.fn.mockResolvedValueOnce({
      lines: [...base.slice(0, headerIdx), ...muchos, ...base.slice(headerIdx)],
      problems: [],
    })

    render(<HistoryDocumentInput existing={vacio} onAdd={vi.fn()} />)
    await user.upload(screen.getByLabelText('Elegir el archivo'), pdf())
    const dialog = await screen.findByRole('dialog', { name: 'Historia Laboral de ANSES' })

    const header = dialog.querySelector('.historia-dialog-header')!
    expect(within(header as HTMLElement).getAllByRole('tablist')).toHaveLength(1)
    expect(header.querySelector('.historia-contadores')).toBeNull()
    expect(dialog.querySelectorAll('.historia-resumen-cards')).toHaveLength(0)

    await user.click(within(dialog).getByRole('tab', { name: /Remuneraciones/ }))
    const region = within(dialog).getByRole('region', { name: 'Remuneraciones reconocidas' })
    expect(region).toHaveClass('historia-empleadores-lista')

    const grupos = Array.from(region.querySelectorAll('details.historia-empleador')) as HTMLDetailsElement[]
    expect(grupos.length).toBeGreaterThanOrEqual(7)
    expect(grupos[0].open).toBe(true)
    expect(grupos[1].open).toBe(false)

    await user.click(within(dialog).getByRole('button', { name: /Expandir todos/ }))
    expect(grupos.every((g) => g.open)).toBe(true)

    await user.click(within(dialog).getByRole('button', { name: 'Contraer todos' }))
    expect(grupos.every((g) => !g.open)).toBe(true)

    const buscar = within(dialog).getByLabelText('Filtrar remuneraciones por empleador o período')
    await user.type(buscar, '2012')
    expect(within(dialog).getByRole('button', { name: /Quitar visibles \(6\)/ })).toBeInTheDocument()
  })
})
