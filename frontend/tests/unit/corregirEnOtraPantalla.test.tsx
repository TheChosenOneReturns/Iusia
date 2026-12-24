import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import haberRequest from '../../../contracts/ejemplos/haber-inicial.solicitud.json'
import { apiClient } from '../../src/api/client'
import { CaseWizard } from '../../src/features/caso/CaseWizard'
import { ComparativoPage } from '../../src/features/comparativo/ComparativoPage'
import { InicioPage } from '../../src/features/inicio/InicioPage'
import { LiquidacionPage } from '../../src/features/liquidacion/LiquidacionPage'
import { liquidacionVacia } from '../../src/features/liquidacion/liquidationDraft'
import { MoratoriaPage } from '../../src/features/moratoria/MoratoriaPage'
import { CaseStore, CaseStoreContext } from '../../src/lib/caso/caseStore'

/** Un rechazo del motor dice qué dato corregir y lleva a él, aunque se cargue en otra pantalla. */

vi.mock('../../src/api/client', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../src/api/client')>()
  return { ...original, apiClient: { ...original.apiClient, GET: vi.fn(async () => ({ data: { version_datos: '2026-12' } })), POST: vi.fn() } }
})

const { servicios, promedio_actualizado, ...datos } = haberRequest.value

function rechazar(mensaje: string, detalles: { campo: string; problema: string }[]) {
  vi.mocked(apiClient.POST).mockResolvedValue({
    error: { codigo: 'SOLICITUD_INVALIDA', mensaje, detalles }, response: new Response(null, { status: 422 }),
  } as never)
}

function Estado() {
  const { pathname, state } = useLocation()
  return <output data-testid="donde">{pathname} {JSON.stringify(state)}</output>
}

function abrir(ruta: string, campos: Record<string, unknown>) {
  const store = new CaseStore()
  store.load(campos)
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={[ruta]}>
        <CaseStoreContext value={store}>
          <main>
            <Routes>
              <Route path="/inicio" element={<InicioPage onCalculated={() => undefined} />} />
              <Route path="/caso" element={<CaseWizard onCalculated={() => undefined} />} />
              <Route path="/comparativo" element={<ComparativoPage />} />
              <Route path="/liquidacion" element={<LiquidacionPage />} />
              <Route path="/moratoria" element={<MoratoriaPage />} />
            </Routes>
          </main>
          <Estado />
        </CaseStoreContext>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return { store, user: userEvent.setup() }
}

const carga = {
  'carga.paso': 3, 'carga.datos': datos, 'carga.modo': 'simulacion', 'carga.promedio': promedio_actualizado, 'carga.solicitud': haberRequest.value,
}

beforeEach(() => vi.mocked(apiClient.POST).mockReset())

describe('Corregir en otra pantalla', () => {
  it('un mes cobrado repetido lleva de Comparar escenarios a su fila en Liquidación', async () => {
    const problema = 'Los haberes cobrados repiten el período 2026-10.'
    rechazar(problema, [{ campo: 'cobrado.1.periodo', problema }])
    const { store, user } = abrir('/comparativo', {
      ...carga,
      'carga.servicios': servicios.map((s, id) => ({ ...s, id })),
      'comparativo.borrador': { fecha_reclamo: '', fecha_liquidacion: '', cobrado: 'liquidacion' },
      'liquidacion.borrador': { ...liquidacionVacia, cobrado: [
        { id: 4, periodo: '2026-10', monto: '700000.00' }, { id: 9, periodo: '2026-10', monto: '650000.00' },
      ] },
    })
    await user.click(screen.getByRole('button', { name: 'Comparar escenarios' }))
    const enlace = await screen.findByRole('link', { name: 'Corregir «Haberes cobrados › 2.º › Período» en Liquidación' })
    // El motivo ya está en el mensaje: no se lee dos veces.
    expect(screen.getAllByText(problema)).toHaveLength(1)
    await user.click(enlace)

    const fila = await screen.findByRole('group', { name: 'Haber percibido 2' })
    await waitFor(() => expect(fila.querySelector('#cobrado-periodo-9, [id$="-periodo-9"]')).toHaveFocus())
    expect(within(fila).getByText(problema)).toBeInTheDocument()
    expect(store.snapshot().fields['liquidacion.borrador']).toMatchObject({ cobrado: [{ monto: '700000.00' }, { monto: '650000.00' }] })
    // El aviso se usa una vez: volver atrás no marca de nuevo algo ya corregido.
    expect(screen.getByTestId('donde')).toHaveTextContent('/liquidacion null')
  })

  it('un servicio al revés lleva de Moratoria a su fila en la carga, sin contar las que están a medio cargar', async () => {
    const problema = 'El servicio termina (2009-05-01) antes de empezar (2010-05-01).'
    rechazar(problema, [{ campo: 'servicios.0.hasta', problema }])
    const { user } = abrir('/moratoria', {
      ...carga,
      'carga.servicios': [
        { ...servicios[0], id: 0, desde: '2001-01-01', hasta: '' },
        { ...servicios[0], id: 1, desde: '2010-05-01', hasta: '2009-05-01' },
      ],
    })
    await user.click(screen.getByRole('button', { name: 'Ver la moratoria' }))
    await user.click(await screen.findByRole('link', { name: 'Corregir «Servicios › 2.º › Hasta» en la carga' }))

    expect(await screen.findByRole('heading', { name: 'Servicios' })).toBeInTheDocument()
    await waitFor(() => expect(document.activeElement).toHaveValue('2009-05-01'))
    expect(document.activeElement).toHaveAttribute('aria-invalid', 'true')
    expect(document.activeElement).toHaveAccessibleDescription(new RegExp('El servicio termina'))
  })

  it('en Comparar escenarios, un dato del caso lleva a la carga, y uno que nadie muestra no ofrece un enlace', async () => {
    rechazar('La solicitud no cumple el contrato.', [
      { campo: 'haber_inicial.fecha_cese', problema: 'Debe ser una fecha válida.' },
      { campo: 'haber_inicial.detalle_promedio', problema: 'El valor no es válido.' },
    ])
    const { user } = abrir('/comparativo', { ...carga, 'carga.servicios': servicios.map((s, id) => ({ ...s, id })) })
    await user.click(screen.getByRole('button', { name: 'Comparar escenarios' }))
    await user.click(await screen.findByRole('link', { name: /^Corregir «.*» en la carga$/ }))
    await waitFor(() => expect(screen.getByLabelText(/^Fecha de cese/)).toHaveFocus())
  })
})

describe('Abrir una solicitud guardada', () => {
  const abrirArchivo = async (user: ReturnType<typeof userEvent.setup>) => {
    await screen.findByRole('button', { name: 'Abrir solicitud descargada' })
    await user.upload(document.querySelector<HTMLInputElement>('input[type="file"]')!, new File([JSON.stringify(haberRequest.value)], 'caso.json', { type: 'application/json' }))
  }

  it('dice qué dato no aceptó el motor y por qué', async () => {
    const problema = 'El servicio termina (2019-05-01) antes de empezar (2020-05-01).'
    rechazar(problema, [{ campo: 'servicios.0.hasta', problema }])
    const { user } = abrir('/inicio', {})
    await abrirArchivo(user)
    const aviso = await screen.findByRole('alert')
    expect(aviso).toHaveTextContent('No se puede calcular con un dato de «caso.json». Corregilo en el archivo y volvé a abrirlo.')
    expect(aviso).toHaveTextContent(`Servicios › 1.º › Hasta: ${problema}`)
  })

  it('con muchos rechazos muestra los primeros y cuántos quedan', async () => {
    rechazar('La solicitud no cumple el contrato.', Array.from({ length: 8 }, (_, i) => ({ campo: `remuneraciones.${i}.monto`, problema: 'Falta este dato.' })))
    const { user } = abrir('/inicio', {})
    await abrirArchivo(user)
    const aviso = await screen.findByRole('alert')
    expect(aviso).toHaveTextContent('No se puede calcular con 8 datos de «caso.json».')
    expect(within(aviso).getAllByRole('listitem')).toHaveLength(5)
    expect(aviso).toHaveTextContent('Y 3 más.')
  })
})
