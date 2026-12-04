import { act, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { createElement } from 'react'
import { describe, expect, it } from 'vitest'
import { CaseStore, CaseStoreContext, useCaseField } from '../../src/lib/caso/caseStore'

function withStore(store: CaseStore) {
  return ({ children }: { children: ReactNode }) => createElement(CaseStoreContext, { value: store }, children)
}

describe('CaseStore y useCaseField', () => {
  it('no pisa un campo futuro si otro componente lo lee primero con valor inicial undefined', () => {
    const store = new CaseStore()
    const { result: lecturaOpcional, unmount } = renderHook(
      () => useCaseField<{ prestacion: string } | undefined>('carga.datos', undefined),
      { wrapper: withStore(store) },
    )
    expect(lecturaOpcional.current[0]).toBeUndefined()
    expect(store.snapshot().fields).toEqual({})
    unmount()

    const { result: wizard } = renderHook(
      () => useCaseField('carga.datos', { prestacion: 'jubilacion_ordinaria' }),
      { wrapper: withStore(store) },
    )
    expect(wizard.current[0]).toEqual({ prestacion: 'jubilacion_ordinaria' })
  })

  it('limpia la clave al asignar undefined y permite re-inicializar con un valor definido', () => {
    const store = new CaseStore()
    const wrapper = withStore(store)
    const { result: primero, unmount } = renderHook(
      () => useCaseField<{ id: number } | undefined>('carga.solicitud', undefined),
      { wrapper },
    )

    act(() => primero.current[1]({ id: 1 }))
    expect(primero.current[0]).toEqual({ id: 1 })

    act(() => primero.current[1](undefined))
    expect(primero.current[0]).toBeUndefined()
    expect(store.has('carga.solicitud')).toBe(false)
    expect(store.snapshot().fields).toEqual({})
    unmount()

    const { result: segundo } = renderHook(
      () => useCaseField('carga.solicitud', { id: 2 }),
      { wrapper },
    )
    expect(segundo.current[0]).toEqual({ id: 2 })
  })
})

