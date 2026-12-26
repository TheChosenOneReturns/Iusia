import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Scale } from 'lucide-react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { Fichero } from '../../src/components/ui/Fichero'
import { RequisitosMedidos } from '../../src/components/ui/RequisitosMedidos'
import { Tablero, type Modulo } from '../../src/components/ui/Tablero'
import { Vistas } from '../../src/components/ui/Vistas'
import { EnElExpediente } from '../../src/lib/enElExpediente'
import { medidaDelRequisito } from '../../src/lib/requisitos'
import { mostrar, repartirFichas } from '../../src/lib/tablero'

const modulo = (id: string, nombre: string, resto: Partial<Modulo> = {}): Modulo => ({
  id, nombre, icono: Scale, resumen: `Qué dice ${nombre}`, contenido: <section aria-label={nombre}><p id={`${id}-adentro`}>El cuerpo de {nombre}</p></section>, ...resto,
})
const tres = [modulo('uno', 'Requisitos'), modulo('dos', 'Cobro del mes de alta', { corto: 'Cobro' }), modulo('tres', 'Trazabilidad')]
const ficha = (nombre: string) => within(screen.getByRole('navigation', { name: 'Secciones del informe' })).getByRole('button', { name: new RegExp(nombre) })
const abiertos = (raiz: HTMLElement) => [...raiz.querySelectorAll<HTMLElement>('[data-panel]:not([data-cerrado])')].map((panel) => panel.dataset.panel)

describe('El tablero de un resultado (T-255, DESIGN.md §21.1bu)', () => {
  // Las fichas, como las ve cualquiera la primera vez.
  beforeEach(() => window.localStorage.clear())

  it('empieza con las fichas y nada abierto; la que se toca ocupa el lugar y las demás quedan en la tira', async () => {
    const user = userEvent.setup()
    const { container } = render(<Tablero modulos={tres} />)
    expect(abiertos(container)).toEqual([])
    expect(ficha('Requisitos')).toHaveTextContent('Qué dice Requisitos')

    await user.click(ficha('Cobro del mes'))
    expect(abiertos(container)).toEqual(['dos'])
    expect(ficha('Cobro')).toHaveAttribute('aria-expanded', 'true')
    expect(ficha('Requisitos')).toHaveAttribute('aria-expanded', 'false')
    // Lo cerrado no recibe el foco.
    expect(container.querySelector('[data-panel="uno"]')).toHaveAttribute('inert')

    // Al pie se pasa a la siguiente, y «Fichas» vuelve con el foco en la que se estaba leyendo.
    await user.click(within(container.querySelector<HTMLElement>('.tablero-sigue')!).getByRole('button', { name: 'Trazabilidad' }))
    expect(abiertos(container)).toEqual(['tres'])
    await user.click(screen.getByRole('button', { name: 'Fichas' }))
    expect(abiertos(container)).toEqual([])
    expect(ficha('Trazabilidad')).toHaveFocus()
  })

  it('se recorre con las flechas y Escape vuelve a las fichas', async () => {
    const user = userEvent.setup()
    const { container } = render(<Tablero modulos={tres} />)
    ficha('Requisitos').focus()
    await user.keyboard('{ArrowRight}{Enter}')
    expect(abiertos(container)).toEqual(['dos'])
    await user.keyboard('{Escape}')
    expect(abiertos(container)).toEqual([])
  })

  it('«Ver todo junto» los pone uno debajo del otro y queda recordado en el equipo', async () => {
    const user = userEvent.setup()
    const { container, unmount } = render(<Tablero modulos={tres} />)
    await user.click(screen.getByRole('button', { name: 'Ver todo junto' }))
    expect(abiertos(container)).toEqual(['uno', 'dos', 'tres'])
    unmount()
    const otra = render(<Tablero modulos={tres} />)
    expect(abiertos(otra.container)).toEqual(['uno', 'dos', 'tres'])
    await user.click(screen.getByRole('button', { name: 'Volver a las fichas' }))
    expect(abiertos(otra.container)).toEqual([])
  })

  it('abre solo lo que hay que mirar primero, y lo que se pide desde otra parte', async () => {
    const user = userEvent.setup()
    const { container } = render(<><a href="#uno-adentro">Ver los requisitos</a><Tablero inicial="tres" modulos={tres} /></>)
    expect(abiertos(container)).toEqual(['tres'])
    act(() => mostrar('dos-adentro'))
    expect(abiertos(container)).toEqual(['dos'])
    await user.click(screen.getByRole('link', { name: 'Ver los requisitos' }))
    expect(abiertos(container)).toEqual(['uno'])
  })

  it('en el expediente van todos, y uno solo no necesita ficha', () => {
    const { container, rerender } = render(<EnElExpediente.Provider value={true}><Tablero modulos={tres} /></EnElExpediente.Provider>)
    expect(abiertos(container)).toEqual(['uno', 'dos', 'tres'])
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
    rerender(<Tablero modulos={[false, tres[0]]} />)
    expect(abiertos(container)).toEqual(['uno'])
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
  })

  it('sin módulos no muestra nada, tampoco si se recuerda «Ver todo junto»', () => {
    window.localStorage.setItem('iusia-tablero', 'todo')
    vi.stubGlobal('IntersectionObserver', class { observe() {} disconnect() {} })
    const { container } = render(<Tablero modulos={[false, undefined]} />)
    expect(container).toBeEmptyDOMElement()
    vi.unstubAllGlobals()
  })

  it('reparte las fichas sin dejar huecos', () => {
    for (const [pesos, columnas] of [[[3, 3, 3, 3, 3, 3, 6], 12], [[3, 3, 3], 12], [[3, 3, 3, 3, 3], 12], [[6, 3, 3, 3, 3, 3], 12], [[3, 3, 3, 3, 3], 6], [[1, 1, 1, 2], 2], [[1], 2]] as const) {
      const anchos = repartirFichas(pesos, columnas)
      expect(anchos).toHaveLength(pesos.length)
      let fila = 0
      for (const ancho of anchos) {
        fila += ancho
        expect(fila).toBeLessThanOrEqual(columnas)
        if (fila === columnas) fila = 0
      }
      expect(fila).toBe(0)
    }
  })
})

describe('Una lista y su lectura', () => {
  const hojas = ['Promedio', 'Años', 'Haber'].map((nombre) => ({ id: nombre, nombre, cuerpo: <p>La cuenta de {nombre}</p> }))

  it('lee de a una, pasa a la siguiente y las muestra todas a pedido', async () => {
    const user = userEvent.setup()
    render(<Fichero rotulo="Pasos" numerada hojas={hojas} verTodas={{ abrir: 'Ver todas las cuentas', cerrar: 'Ver de a una' }} />)
    const renglon = (nombre: string) => screen.getAllByRole('button', { name: new RegExp(nombre) }).find((boton) => boton.classList.contains('fichero-cabeza'))!
    expect(renglon('Promedio')).toHaveAttribute('aria-expanded', 'true')
    expect(renglon('Años')).toHaveAttribute('aria-expanded', 'false')
    await user.click(screen.getByRole('button', { name: /^Siguiente paso:\s*Años/ }))
    expect(renglon('Años')).toHaveAttribute('aria-expanded', 'true')
    await user.click(screen.getByRole('button', { name: 'Ver todas las cuentas' }))
    expect(screen.getByRole('button', { name: 'Ver de a una' })).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('list', { name: 'Pasos' }).querySelectorAll('.fichero-hoja[inert]')).toHaveLength(0)
  })

  it('cambia de vista en el mismo lugar', async () => {
    const user = userEvent.setup()
    render(<Vistas rotulo="Cómo verlo" vistas={[{ id: 'g', nombre: 'Gráfico', contenido: <p>Barras</p> }, { id: 't', nombre: 'Tabla', contenido: <p>Filas</p> }]} />)
    await user.click(screen.getByRole('button', { name: 'Tabla' }))
    expect(screen.getByRole('button', { name: 'Tabla' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('Barras').parentElement).toHaveAttribute('inert')
    expect(screen.getByText('Filas').parentElement).not.toHaveAttribute('inert')
  })
})

describe('Los requisitos medidos', () => {
  it('lee lo que tiene y lo que se exige solo si el texto trae los dos', () => {
    expect(medidaDelRequisito('36 años; se exigen 30.')).toMatchObject({ tiene: '36', exige: '30', unidad: 'años' })
    expect(medidaDelRequisito('60 años al cese; se exigen 70 (edad avanzada).')).toMatchObject({ tiene: '60', exige: '70' })
    expect(medidaDelRequisito('70 % de incapacidad; se exige 66 % o más.')).toMatchObject({ tiene: '70', exige: '66', unidad: '%' })
    expect(medidaDelRequisito('51 años a la invalidez; no alcanzó los 65 de la jubilación ordinaria (varón).')).toBeUndefined()
  })

  it('el texto va siempre y lo que no se cumple, primero', () => {
    render(<RequisitosMedidos requisitos={[{ requisito: 'Edad', cumple: true, detalle: '65 años al cese; se exigen 65 (varón).' }, { requisito: 'Servicios con aportes', cumple: false, detalle: '20 años; se exigen 30.' }]} />)
    const [primero, segundo] = screen.getAllByRole('listitem')
    expect(primero).toHaveTextContent(/Servicios con aportes.*No cumple.*20 años; se exigen 30/)
    expect(segundo).toHaveTextContent(/Edad.*Cumple.*65 años al cese/)
  })
})
