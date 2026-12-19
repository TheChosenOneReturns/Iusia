import { act, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CaseStore, CaseStoreContext } from '../../src/lib/caso/caseStore'
import {
  ESPERA_AUTOGUARDADO, reiniciarAutoguardado, tieneContenido, useAutoguardado, useEstadoAutoguardado,
} from '../../src/lib/casos/autoguardado'
import { createMockRepositorio, MOCK_CUENTA } from '../../src/lib/casos/mock'
import { SessionContext, type CasoAbierto, type SessionValue } from '../../src/lib/casos/session'
import type { Repositorio, Sesion } from '../../src/lib/casos/types'

const servicio = { id: 0, desde: '2000-01-01', hasta: '2010-12-31', tipo: 'dependencia', con_aportes: true }
const haberCalculado = { result: { haber_inicial: '1253182.22', version_datos: '2026-12' }, request: { fecha_cese: '2010-12-31' } }

let casoAbierto: CasoAbierto | null = null

function Gancho() {
  useAutoguardado()
  const estado = useEstadoAutoguardado()
  return <p data-testid="estado">{estado.estado}{'mensaje' in estado ? `: ${estado.mensaje}` : ''}</p>
}

function Arnes({ repo, sesion, store }: { repo: Repositorio; sesion: Sesion; store: CaseStore }) {
  const [abierto, setAbierto] = useState<CasoAbierto | null>(null)
  const value = {
    estado: 'activa', sesion, salio: false, privado: false, casoAbierto: abierto,
    setCasoAbierto: (caso: CasoAbierto | null) => { casoAbierto = caso; setAbierto(caso) },
    conSesion: (accion: (r: Repositorio) => Promise<unknown>) => accion(repo),
  } as unknown as SessionValue
  return (
    <MemoryRouter initialEntries={['/caso']}>
      <CaseStoreContext value={store}>
        <SessionContext value={value}><Gancho /></SessionContext>
      </CaseStoreContext>
    </MemoryRouter>
  )
}

async function montar() {
  const repo = createMockRepositorio({ latencia: [0, 0] })
  const sesion = await repo.sesion.ingresar(MOCK_CUENTA.correo, MOCK_CUENTA.contrasena)
  const store = new CaseStore()
  render(<Arnes repo={repo} sesion={sesion} store={store} />)
  return { repo, store }
}

/** Deja pasar la espera del autoguardado y la latencia del repositorio. */
async function esperar() {
  await act(() => vi.advanceTimersByTimeAsync(ESPERA_AUTOGUARDADO + 50))
}

const nombres = async (repo: Repositorio) => (await repo.casos.listar()).map(({ nombre }) => nombre)

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  reiniciarAutoguardado()
  casoAbierto = null
})
afterEach(() => vi.useRealTimers())

describe('Borrador automático de la carga (T-65)', () => {
  it('con datos crea el caso como borrador, con el nombre elegido de la Historia Laboral', async () => {
    const { repo, store } = await montar()
    const antes = (await repo.casos.listar()).length

    act(() => {
      store.set('carga.nombre', 'Persona Ficticia')
      store.set('carga.servicios', [servicio])
    })
    await esperar()

    expect(await nombres(repo)).toHaveLength(antes + 1)
    expect(await nombres(repo)).toContain('Persona Ficticia')
    expect(casoAbierto?.nombre).toBe('Persona Ficticia')
    expect(screen.getByTestId('estado')).toHaveTextContent('guardado')
  })

  it('sin un nombre elegido se llama «Borrador del …» y lo renombra cuando se elige uno', async () => {
    const { repo, store } = await montar()

    act(() => store.set('carga.servicios', [servicio]))
    await esperar()
    expect(casoAbierto?.nombre).toMatch(/^Borrador del \d{1,2} de \p{L}+$/u)

    act(() => store.set('carga.nombre', 'Persona Ficticia'))
    await esperar()
    expect(casoAbierto?.nombre).toBe('Persona Ficticia')
    expect(await nombres(repo)).not.toContain(expect.stringMatching(/^Borrador del/))
  })

  it('pasar de paso no crea nada, y el caso de ejemplo no se guarda', async () => {
    const { repo, store } = await montar()
    const antes = await nombres(repo)

    act(() => store.set('carga.paso', 2))
    await esperar()
    act(() => {
      store.set('carga.ejemplo', true)
      store.set('carga.servicios', [servicio])
    })
    await esperar()

    expect(await nombres(repo)).toEqual(antes)
    expect(casoAbierto).toBeNull()
  })

  it('guarda cada cambio del caso abierto solo como borrador: un resultado nuevo no se sella ni queda a medias', async () => {
    const { repo, store } = await montar()
    act(() => store.set('carga.servicios', [servicio]))
    await esperar()
    const creado = casoAbierto!

    act(() => {
      store.set('haber.calculo', haberCalculado)
      store.set('carga.datos', { fecha_cese: '2010-12-31' })
    })
    await esperar()

    const guardado = await repo.casos.obtener(creado.id)
    expect(guardado.version).toBe(creado.version + 1)
    expect(casoAbierto?.version).toBe(guardado.version)
    expect(guardado.snapshot.fields['carga.datos']).toEqual({ fecha_cese: '2010-12-31' })
    // El resultado se guarda y se sella con «Guardar»; sin él, el borrador no lleva su marca.
    expect(guardado.snapshot.fields).not.toHaveProperty('haber.calculo')
    expect(guardado.versiones).toEqual([])
  })

  it('un conflicto pausa el autoguardado y dice qué hacer', async () => {
    const { repo, store } = await montar()
    act(() => store.set('carga.servicios', [servicio]))
    await esperar()
    // Otra sesión guarda algo que acá no está: escribir encima lo borraría.
    const vigente = await repo.casos.obtener(casoAbierto!.id)
    await repo.casos.guardarBorrador(vigente.id, {
      version: vigente.version, snapshot: { ...vigente.snapshot, fields: { ...vigente.snapshot.fields, 'carga.promedio': '5000.00' } },
    })
    const espia = vi.spyOn(repo.casos, 'guardarBorrador')

    act(() => store.set('carga.remuneraciones', [{ id: 1, periodo: '2010-12', monto: '1000.00', tipo: 'dependencia' }]))
    await esperar()
    expect(screen.getByTestId('estado')).toHaveTextContent('pausado: Este caso cambió en otra sesión. Lo tuyo sigue en pantalla: revisá los cambios antes de guardar.')

    // Pausado, otro cambio no vuelve a intentar.
    act(() => store.set('carga.modo', 'simulacion'))
    await esperar()
    expect(espia).toHaveBeenCalledTimes(1)
  })
})

describe('Qué cuenta como datos para crear un borrador', () => {
  it('servicios, remuneraciones, fechas del caso o un resultado; el paso o el modo, no', () => {
    expect(tieneContenido({ 'carga.paso': 2, 'carga.modo': 'mensual', 'carga.servicios': [] })).toBe(false)
    expect(tieneContenido({ 'carga.servicios': [servicio] })).toBe(true)
    expect(tieneContenido({ 'carga.datos': { afiliado: { fecha_nacimiento: '1960-01-15' } } })).toBe(true)
    expect(tieneContenido({ 'haber.calculo': haberCalculado })).toBe(true)
  })
})
