import { createEvent, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { HistoryDocumentInput } from '../../src/features/caso/HistoryDocumentInput'
import { historiaFicticia, lecturaFicticia } from './historiaFicticia'

const lectura = vi.hoisted(() => ({ fn: vi.fn() }))

vi.mock('../../src/lib/documentos/leerDocumento', () => {
  class ReadingError extends Error {
    override name = 'ReadingError'
  }
  return { ReadingError, leerDocumento: (...args: unknown[]) => lectura.fn(...args) }
})

const dibujar = vi.hoisted(() => vi.fn())
vi.mock('../../src/lib/documentos/original', () => ({
  Original: class {
    dibujar = dibujar
    cerrar = vi.fn()
  },
}))

const pdf = () => new File(['%PDF-1.7 ficticio'], 'historia-ficticia.pdf', { type: 'application/pdf' })
const vacio = { services: [], payments: [] }

beforeEach(() => {
  lectura.fn.mockReset()
  dibujar.mockReset().mockImplementation(async () => document.createElement('canvas'))
  lectura.fn.mockResolvedValue(lecturaFicticia())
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
    expect(afiliado).toEqual({ cese: '2026-10-31' })
    expect(JSON.stringify(onAdd.mock.calls)).not.toMatch(/Persona Ficticia|00000000|empresa|historia-ficticia|sexo/i)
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
    expect(onAdd.mock.calls[0][2]).toEqual({ cese: '2026-10-31' })
  })

  it('explica el destino del archivo y de la selección antes de confirmar', async () => {
    const user = userEvent.setup()
    render(<HistoryDocumentInput existing={vacio} onAdd={vi.fn()} />)
    const archivo = screen.getByLabelText('Elegir el archivo')
    expect(archivo).toHaveAccessibleDescription(/se lee en tu navegador.*no sube el original.*demostración/i)
    await user.click(screen.getByText('¿Qué datos se guardan?'))
    expect(screen.getByText(/Al calcular, Iusia envía/)).toBeVisible()
    await user.upload(archivo, pdf())
    expect(await screen.findByRole('checkbox', { name: /Nombrar el caso/ })).not.toBeChecked()
    expect(screen.getByRole('button', { name: 'Agregar al caso' })).toHaveAccessibleDescription(/solo los datos marcados.*temporal/)
    expect(screen.queryByRole('checkbox', { name: /Usar «Mujer»/ })).not.toBeInTheDocument()
  })

  it('al descartar o volver a elegir el PDF no conserva el permiso de usar el nombre', async () => {
    const user = userEvent.setup()
    const onAdd = vi.fn()
    render(<HistoryDocumentInput existing={vacio} onAdd={onAdd} />)
    const archivo = screen.getByLabelText('Elegir el archivo')
    await user.upload(archivo, pdf())
    await user.click(await screen.findByRole('checkbox', { name: /Nombrar el caso/ }))
    expect(screen.getByText(/visible como título/)).toBeVisible()
    await user.click(screen.getByRole('button', { name: 'Descartar la lectura' }))
    expect(onAdd).not.toHaveBeenCalled()
    expect(screen.queryByText(/Persona Ficticia/)).not.toBeInTheDocument()
    await user.upload(archivo, pdf())
    expect(await screen.findByRole('checkbox', { name: /Nombrar el caso/ })).not.toBeChecked()
  })

  it('cancelar descarta incluso la respuesta tardía de un lector', async () => {
    const user = userEvent.setup()
    const onAdd = vi.fn()
    let resolver!: (valor: unknown) => void
    lectura.fn.mockImplementationOnce(() => new Promise((resolve) => { resolver = resolve }))
    render(<HistoryDocumentInput existing={vacio} onAdd={onAdd} />)
    await user.upload(screen.getByLabelText('Elegir el archivo'), pdf())
    await vi.waitFor(() => expect(lectura.fn).toHaveBeenCalledOnce())
    await user.click(screen.getByRole('button', { name: 'Cancelar la lectura' }))
    resolver(lecturaFicticia())
    expect(await screen.findByText('Lectura cancelada.')).toBeVisible()
    expect(screen.queryByText(/Persona Ficticia/)).not.toBeInTheDocument()
    expect(onAdd).not.toHaveBeenCalled()
  })

  it('en retiro y pensión incorpora solo remuneraciones', async () => {
    const user = userEvent.setup()
    const onAdd = vi.fn()
    render(<HistoryDocumentInput existing={vacio} onAdd={onAdd} soloRemuneraciones />)
    await user.upload(screen.getByLabelText('Elegir el archivo'), pdf())
    const boton = await screen.findByRole('button', { name: 'Agregar las remuneraciones' })
    expect(boton).toHaveAccessibleDescription(/solo las remuneraciones elegidas/)
    expect(screen.queryByRole('checkbox', { name: /Nombrar el caso|como fecha de cese/ })).not.toBeInTheDocument()
    await user.click(boton)
    expect(onAdd).toHaveBeenCalledWith([], expect.any(Array), {})
    expect(onAdd.mock.calls[0][1]).toHaveLength(10)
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
    const { ReadingError } = await import('../../src/lib/documentos/leerDocumento')
    lectura.fn.mockRejectedValueOnce(new ReadingError('El PDF está protegido con contraseña. Descargalo de nuevo desde Mi ANSES o guardá una copia sin contraseña.'))
    render(<HistoryDocumentInput existing={vacio} onAdd={vi.fn()} />)

    await user.upload(screen.getByLabelText('Elegir el archivo'), pdf())

    expect(await screen.findByRole('alert')).toHaveTextContent('El PDF está protegido con contraseña.')
    expect(screen.getByLabelText('Elegir el archivo')).toBeEnabled()
  })

  it('un archivo que falla se puede volver a leer sin buscarlo, o dejar para cargar a mano', async () => {
    const user = userEvent.setup()
    const { ReadingError } = await import('../../src/lib/documentos/leerDocumento')
    const onAdd = vi.fn()
    lectura.fn.mockRejectedValueOnce(new ReadingError('El PDF está dañado o incompleto. Descargalo de nuevo y volvé a intentar.'))
    render(<HistoryDocumentInput existing={vacio} onAdd={onAdd} />)
    const archivo = pdf()
    await user.upload(screen.getByLabelText('Elegir el archivo'), archivo)
    await user.click(await screen.findByRole('button', { name: 'Volver a intentar' }))
    expect(await screen.findByRole('dialog', { name: 'Historia Laboral de ANSES' })).toBeVisible()
    expect(lectura.fn.mock.calls.map(([file]) => file)).toEqual([archivo, archivo])

    await user.click(screen.getByRole('button', { name: 'Descartar la lectura' }))
    lectura.fn.mockRejectedValueOnce(new ReadingError('El PDF está dañado o incompleto. Descargalo de nuevo y volvé a intentar.'))
    await user.upload(screen.getByLabelText('Elegir el archivo'), pdf())
    await user.click(await screen.findByRole('button', { name: 'Cargar los datos a mano' }))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Volver a intentar' })).not.toBeInTheDocument()
    expect(onAdd).not.toHaveBeenCalled()
  })

  it('muestra por qué página va la lectura', async () => {
    const user = userEvent.setup()
    let terminar!: (value: unknown) => void
    lectura.fn.mockImplementationOnce((_: File, avisar: (m: string, a: object) => void) => {
      avisar('Leyendo la página 2 de 3…', { pagina: 2, total: 3 })
      return new Promise((resolve) => { terminar = resolve })
    })
    render(<HistoryDocumentInput existing={vacio} onAdd={vi.fn()} />)
    await user.upload(screen.getByLabelText('Elegir el archivo'), pdf())
    expect(await screen.findByRole('progressbar', { name: 'Páginas leídas' })).toHaveAttribute('value', '2')
    terminar(lecturaFicticia())
    await screen.findByRole('dialog', { name: 'Historia Laboral de ANSES' })
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument()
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
    const { ReadingError } = await import('../../src/lib/documentos/leerDocumento')
    lectura.fn
      .mockResolvedValueOnce({ ...lecturaFicticia(), problems: ['No se pudo leer la página 2: revisala a mano en el original.'] })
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
      ...lecturaFicticia(),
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
