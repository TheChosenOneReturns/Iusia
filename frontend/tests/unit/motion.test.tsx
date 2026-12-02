import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { AnimatedAsset } from '../../src/components/motion/AnimatedAsset'
import { registerRiveRuntime, resetRiveCache, type RiveAssetProps } from '../../src/components/motion/riveRuntime'
import { VerdictAmount } from '../../src/components/ui/VerdictAmount'
import { CaseThread } from '../../src/components/layout/CaseThread'
import { CaseStore, CaseStoreContext } from '../../src/lib/caso/caseStore'

afterEach(() => {
  registerRiveRuntime(undefined)
  resetRiveCache()
  vi.unstubAllGlobals()
  Reflect.deleteProperty(window, 'matchMedia')
})

describe('AnimatedAsset con SVG (DESIGN.md §10.5)', () => {
  it('el expediente muestra una hoja por paso completo y marca la del error', () => {
    const { container, rerender } = render(<AnimatedAsset name="expediente" state="paso-2" inputs={{ hojas: 2 }} />)
    expect(container.querySelector('[data-asset="expediente"]')).toHaveAttribute('aria-hidden', 'true')
    expect(container.querySelectorAll('.exp-hoja[data-visible]')).toHaveLength(2)

    rerender(<AnimatedAsset name="expediente" state="paso-2" inputs={{ hojas: 2, error: true }} />)
    expect(container.querySelector('.exp-hoja[data-error]')).toHaveAttribute('data-index', '1')

    rerender(<AnimatedAsset name="expediente" state="cerrado" inputs={{ hojas: 4 }} />)
    expect(container.querySelector('.asset-expediente')).toHaveAttribute('data-cerrado')
    expect(container.querySelectorAll('.exp-hoja[data-visible]')).toHaveLength(4)
  })

  it('el sello lleva el texto de la API y ningún monto', () => {
    const source = { version_datos: '2026-12' }
    const { container } = render(<VerdictAmount amount="1253182.22" source={source} seal="Datos de 12/2026" />)
    const seal = container.querySelector('[data-asset="sello"]')!
    expect(seal).toHaveTextContent('DATOS DE 12/2026')
    expect(seal.textContent).not.toMatch(/\$/)
    expect(container.querySelector('.verdict-amount')).toHaveAttribute('data-arrive')
  })

  it('con movimiento reducido avisa que terminó sin esperar una transición', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduce'), media: query }))
    window.matchMedia = globalThis.matchMedia
    const onSettled = vi.fn()
    render(<AnimatedAsset name="expediente" state="cerrado" inputs={{ hojas: 4 }} onSettled={onSettled} />)
    expect(onSettled).toHaveBeenCalled()
  })
})

describe('Rive preparado y apagado (DESIGN.md §10.5)', () => {
  it('sin runtime registrado no consulta archivos y usa el SVG', () => {
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)
    const { container } = render(<AnimatedAsset name="sello" state="impreso" text="Datos de 12/2026" />)
    expect(container.querySelector('.asset-sello')).toBeInTheDocument()
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('con runtime y archivo usa Rive con el artboard y la máquina del documento', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true })))
    const seen: RiveAssetProps[] = []
    registerRiveRuntime(async () => ({
      default: (props: RiveAssetProps) => {
        seen.push(props)
        return <canvas data-testid="rive" />
      },
    }))
    render(<AnimatedAsset name="expediente" state="paso-1" inputs={{ hojas: 1 }} />)
    expect(await screen.findByTestId('rive')).toBeInTheDocument()
    expect(seen.at(-1)).toMatchObject({
      src: '/rive/expediente.riv', artboard: 'Expediente', stateMachine: 'Legajo', state: 'paso-1', inputs: { hojas: 1 },
    })
  })

  it('si el archivo no carga, vuelve al SVG', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true })))
    registerRiveRuntime(async () => ({
      default: ({ onError }: RiveAssetProps) => {
        onError()
        return null
      },
    }))
    const { container } = render(<AnimatedAsset name="expediente" state="paso-1" inputs={{ hojas: 1 }} />)
    await waitFor(() => expect(container.querySelector('.asset-expediente')).toBeInTheDocument())
  })

  it('sin el archivo .riv no carga el runtime', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false })))
    const load = vi.fn()
    registerRiveRuntime(load)
    const { container } = render(<AnimatedAsset name="sello" state="impreso" text="Datos de 12/2026" />)
    await waitFor(() => expect(globalThis.fetch).toHaveBeenCalled())
    expect(load).not.toHaveBeenCalled()
    expect(container.querySelector('.asset-sello')).toBeInTheDocument()
  })
})

describe('Trazo del hilo (momento C)', () => {
  it('solo la etapa que se completa ahora dibuja su trazo; al montar no hay llegadas', () => {
    const store = new CaseStore()
    store.markStage('carga', { at: '2026-12-02T10:00:00-03:00', path: '/caso' })
    const { container } = render(
      <CaseStoreContext value={store}><MemoryRouter><CaseThread pathname="/haber-inicial" /></MemoryRouter></CaseStoreContext>,
    )
    expect(container.querySelector('[data-arrive]')).toBeNull()

    act(() => store.markStage('haber', { at: '2026-12-02T10:05:00-03:00', path: '/haber-inicial' }))
    const arrived = [...container.querySelectorAll('[data-arrive]')]
    expect(arrived).toHaveLength(1)
    expect(arrived[0]).toHaveTextContent('Haber inicial')
  })
})
