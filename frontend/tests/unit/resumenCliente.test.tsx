import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { MemoryRouter } from 'react-router'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { DeliveryPanel } from '../../src/features/exportacion/DeliveryPanel'
import { EntregaPage } from '../../src/features/exportacion/EntregaPage'
import { avisosDelExpediente, caseFileWorkbook, readCaseFile } from '../../src/features/exportacion/expediente'
import { parametrosDe } from '../../src/features/exportacion/parametros'
import { conCaso } from '../../src/features/exportacion/reportData'
import { densidadDe, EN_PALABRAS_DEL_CLIENTE, resumenCliente } from '../../src/features/exportacion/resumenCliente'
import { versionDelCalculo } from '../../src/features/exportacion/versionDelCalculo'
import { borradorVacio } from '../../src/features/comparativo/comparativoDraft'
import { resumenExcepcionesLiquidacion, resumenExcepcionesMovilidad } from '../../src/features/movilidad/excepcionesCalculo'
import { CaseStore, CaseStoreContext } from '../../src/lib/caso/caseStore'

vi.mock('../../src/api/client', async (importOriginal) => ({
  ...await importOriginal<typeof import('../../src/api/client')>(), apiEnv: { mode: 'backend' },
}))

type Objeto = Record<string, unknown>
const ejemplo = (nombre: string): Objeto =>
  JSON.parse(readFileSync(resolve(__dirname, `../../../contracts/ejemplos/${nombre}.json`), 'utf8')).value
const resultado = (nombre: string) => ejemplo(`${nombre}.resultado`)
const solicitud = (nombre: string) => ejemplo(`${nombre}.solicitud`)

const haber = (nombre: string) => ({ 'haber.calculo': { result: resultado(nombre), criterion: 'oficial', request: solicitud(nombre) }, 'carga.solicitud': solicitud(nombre) })
const simple = (campo: string, nombre: string) => ({ [`${campo}.resultado`]: resultado(nombre), [`${campo}.solicitud`]: solicitud(nombre) })
const movilidad = { 'movilidad.resultado': { legal: resultado('movilidad') }, 'movilidad.solicitud': solicitud('movilidad') }
const conTope = { ...haber('haber-inicial-detalle'), ...simple('comparativo', 'comparativo-tope'), ...simple('liquidacion', 'liquidacion-tope') }

function caso(fields: Objeto) {
  const store = new CaseStore()
  store.load(structuredClone(fields))
  return store
}
function entregar(store: CaseStore, documento = '') {
  return render(
    <CaseStoreContext value={store}>
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter initialEntries={[`/entrega${documento && `?documento=${documento}`}`]}><EntregaPage /></MemoryRouter>
      </QueryClientProvider>
    </CaseStoreContext>,
  )
}
const hoja = () => document.querySelector<HTMLElement>('.hoja-resumen')!
const plano = (texto: string) => texto.replace(/\s+/g, ' ')

describe('El resumen y el expediente coinciden (E3-07)', () => {
  it.each([
    ['un haber simulado', haber('haber-inicial')],
    ['un haber con requisitos sin cumplir', haber('haber-inicial-vias')],
    ['retroactivo con pagos a cuenta y PAMI', { ...haber('haber-inicial'), ...simple('liquidacion', 'liquidacion-pagos') }],
    ['escenarios y topes', conTope],
    ['un docente con todo', { ...haber('haber-inicial-docente-compensacion'), ...simple('comparativo', 'comparativo-docente'), ...movilidad, ...simple('liquidacion', 'liquidacion-docente') }],
    ['subsidios y piso legal', simple('liquidacion', 'liquidacion-galleta')],
    ['una pensión', simple('pension', 'pension')],
    ['una pensión con bono', simple('pension', 'pension-bono')],
    ['un retiro en proporción', simple('retiro', 'retiro-invalidez-caja-profesional')],
    ['solo movilidad', movilidad],
  ])('%s: cada importe, fecha y advertencia del resumen está en el expediente', (_nombre, fields) => {
    const store = caso(fields)
    entregar(store, 'resumen')
    const resumen = plano(hoja().textContent!)
    const advertencias = resumenCliente(readCaseFile(store)).advertencias
    for (const advertencia of advertencias) expect(resumen).toContain(plano(advertencia))
    const datos = [...resumen.matchAll(/\$ [\d.]+,\d{2}|\d{2}\/\d{2}\/\d{4}|(?<!\/)\d{2}\/\d{4}|versión [0-9A-Z]{4}-[0-9A-Z]{4}/g)].map(([dato]) => dato.replace('versión ', ''))
    expect(datos.length).toBeGreaterThan(1)
    cleanup()

    entregar(store)
    expect(hoja()).toBeNull()
    const expediente = plano(document.querySelector('.entrega')!.textContent!)
    expect([...new Set(datos)].filter((dato) => !expediente.includes(dato))).toEqual([])
    expect(advertencias.filter((texto) => !expediente.includes(plano(texto)))).toEqual([])
  })

  it('«Los dos» pone la hoja del cliente primero y un solo título principal', () => {
    entregar(caso(conTope), 'ambos')
    expect(hoja().compareDocumentPosition(document.querySelector('.entrega-portada')!)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
  })
})

describe('Qué dice el resumen', () => {
  it('nombra el importe por lo que es: neto, saldo o total', () => {
    const titulo = (cambios: Objeto) => {
      const liquidacion = resultado('liquidacion-pagos') as { totales: Objeto }
      liquidacion.totales = { ...liquidacion.totales, ...cambios }
      const { principal } = resumenCliente(readCaseFile(caso({ 'liquidacion.resultado': liquidacion, 'liquidacion.solicitud': solicitud('liquidacion-pagos') })))
      return [principal!.titulo, principal!.monto]
    }
    expect(titulo({})).toEqual(['Retroactivo a cobrar, con los descuentos, al 30/11/2026', '788734.46'])
    expect(titulo({ neto: undefined })).toEqual(['Retroactivo que queda por cobrar, al 30/11/2026', '873858.46'])
    expect(titulo({ neto: undefined, saldo: undefined })).toEqual(['Retroactivo con intereses, al 30/11/2026', '1559497.36'])
  })

  it('si no se cumplen los requisitos, el haber va como referencia', () => {
    entregar(caso(haber('haber-inicial-vias')), 'resumen')
    expect(hoja()).toHaveTextContent(/Solo como referencia: no se cumple .+\./)
  })

  it('separa el mayor importe calculado de la recomendación, que escribe el estudio', async () => {
    const user = userEvent.setup()
    const store = caso(conTope)
    entregar(store, 'resumen')
    const tabla = screen.getByRole('table', { name: 'Alternativas comparadas' })
    expect(within(tabla).getByRole('rowheader', { name: /^Sin tope del haber máximo ?\(mayor importe\)$/ })).toBeInTheDocument()
    expect(hoja()).toHaveTextContent('El mayor importe no es una recomendación: cuál conviene reclamar lo define el profesional.')
    expect(hoja()).toHaveTextContent('Se comparan con lo que pagaría ANSES, $ 2.988.765,82 en 11/2026, estimado con «Cálculo legal».')
    expect(screen.queryByRole('heading', { name: 'Recomendación del estudio' })).not.toBeInTheDocument()

    const version = versionDelCalculo(store)
    await user.type(screen.getByLabelText('Recomendación del estudio (opcional)'), 'Reclamar la Ley 27.426 en 2020.')
    expect(screen.getByRole('region', { name: 'Recomendación del estudio' })).toHaveTextContent('Reclamar la Ley 27.426 en 2020.')
    expect(store.get('entrega.recomendacion')).toBe('Reclamar la Ley 27.426 en 2020.')
    expect(versionDelCalculo(store)).toBe(version)
  })

  it('dice qué le quita el haber máximo, y si la sentencia lo evita', () => {
    const nota = (aplicado: boolean) => {
      const liquidacion = resultado('liquidacion-tope') as { tope: Objeto }
      liquidacion.tope.aplicado = aplicado
      return resumenCliente(readCaseFile(caso({ 'liquidacion.resultado': liquidacion }))).principal!.notas.at(-1)
    }
    expect(nota(true)).toBe('El haber máximo le quita $ 290.028,17 en 07/2024 (16,66 %). Pasa en 6 meses.')
    expect(nota(false)).toMatch(/^La sentencia evita que el haber máximo le quite \$ 290\.028,17/)
  })

  it('lista solo los ajustes que cambian el resultado; el resto queda en el expediente (B19)', () => {
    const file = readCaseFile(caso(simple('liquidacion', 'liquidacion-tope')))
    const ajuste = (titulo: string) => ({ clave: titulo, titulo, valor: 'x', efecto: '', tono: 'official' as const })
    file.excepcionesLiquidacion = { activos: [ajuste('Tramos de sentencia')], restantes: [ajuste('Zona austral')] }
    expect(resumenCliente(file).aplicado).toEqual([{ titulo: 'Tramos de sentencia', valor: 'x' }])
  })

  it('dice cada ajuste en las palabras del cliente, sin siglas ni nombres de la pantalla', () => {
    const tramos_sentencia = [{ id: 1, desde: '2021-01', hasta: '2021-12', formula: 'ley_27426' as const }]
    const especial = { regimen: 'docente' as const }
    const liquidacion = resumenExcepcionesLiquidacion({
      incluir_aguinaldo: false, minimo_garantizado: true, tramos_sentencia, registrar: { suplemento: true, subsidios: true },
      fallo_abarca_subsidios: true, pagos_reconocidos: [{ periodo: '2024-01' }], pagos_a_cuenta: [{ fecha: '2024-01-01' }, { fecha: '2024-02-01' }],
      aporte_inssjp: 'general', tasa: 'pasiva_bcra', adicional: { activo: true, porcentaje: '1', sentencia: 'Ficticia', desde: '' }, zona_austral: 'chubut', especial,
    }, { serieCargoCount: 5 })
    const otra = resumenExcepcionesLiquidacion({ tramos_sentencia: [], tope_declarado_inconstitucional: true, tasa: 'arca_resarcitorio', registrar: { subsidios: true } })
    const movilidad = resumenExcepcionesMovilidad({ tramos_sentencia, treinta_anios_efectivos: true, minimo_garantizado: true, zona_austral: 'chubut', especial })
    const claves = new Set([liquidacion, otra, movilidad].flatMap(({ activos, restantes }) => [...activos, ...restantes]).map(({ clave }) => clave))
    expect([...claves].filter((clave) => !EN_PALABRAS_DEL_CLIENTE[clave])).toEqual([])
    // Todos los que se pueden activar están activos en alguno de los tres: ninguno queda sin leer.
    expect(new Set([liquidacion, otra, movilidad].flatMap(({ activos }) => activos).map(({ clave }) => clave))).toEqual(claves)

    const file = readCaseFile(caso(simple('liquidacion', 'liquidacion-tope')))
    const textos = (activos: typeof liquidacion) => resumenCliente({ ...file, excepcionesLiquidacion: activos }).aplicado.map(({ titulo, valor }) => `${titulo}: ${valor}`)
    const todos = [liquidacion, otra, movilidad].flatMap(textos)
    expect(todos.filter((texto) => /SMVM|SAC|INSSJP|\bart\.|\+|\(|Activo|columna|Inconstitucional/.test(texto))).toEqual(['Intereses que agrega la sentencia: +1 % mensual simple'])
    expect(todos).toContain('Años de aportes: 30 o más, sin contar los de moratoria')
    expect(todos).toContain('Régimen especial: Docente. El haber sigue la remuneración del cargo')
    expect(todos).toContain('Pagos a cuenta: 2 pagos, primero sobre los intereses y después sobre el capital')
    expect(todos.filter((texto) => texto.startsWith('Bonos y subsidios'))).toEqual([
      'Bonos y subsidios que ya cobró: se descuentan en los meses de la sentencia', 'Bonos y subsidios que ya cobró: no se descuentan',
    ])
  })

  it('cuenta cada criterio sin validar una vez y no repite la lista', () => {
    const { criteriosPendientes, advertencias } = resumenCliente(readCaseFile(caso(conTope)))
    const ids = [resultado('haber-inicial-detalle'), resultado('comparativo-tope'), resultado('liquidacion-tope')]
      .flatMap((r) => r.criterios as { id: string }[]).map(({ id }) => id)
    expect(criteriosPendientes).toBe(new Set(ids).size)
    expect(advertencias.join()).not.toContain('Usa ')
  })

  it('con más contenido achica la letra, y no saca advertencias', () => {
    const largo = { otros: [], aplicado: [], criteriosPendientes: 0, advertencias: Array.from({ length: 5 }, (_, i) => `${i} ` + 'a'.repeat(200)) }
    expect(densidadDe(largo, '')).toBeUndefined()
    expect(densidadDe({ ...largo, advertencias: Array(18).fill('a'.repeat(200)) }, '')).toBe('compacta')
    expect(densidadDe({ ...largo, advertencias: Array(30).fill('a'.repeat(200)) }, '')).toBe('corrida')
  })
})

describe('La versión del cálculo', () => {
  it('es la misma con las claves en otro orden y cambia si cambia un resultado o un dato', () => {
    const alReves = (valor: unknown): unknown => (Array.isArray(valor) ? valor.map(alReves)
      : valor && typeof valor === 'object' ? Object.fromEntries(Object.entries(valor).reverse().map(([k, v]) => [k, alReves(v)])) : valor)
    const version = versionDelCalculo(caso(conTope))
    expect(version).toMatch(/^[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/)
    expect(versionDelCalculo(caso(alReves(conTope) as Objeto))).toBe(version)
    const otra = structuredClone(conTope) as unknown as Objeto & { 'comparativo.solicitud': Objeto }
    otra['comparativo.solicitud'].fecha_reclamo = '2026-04-01'
    expect(versionDelCalculo(caso(otra))).not.toBe(version)
  })

  it('la llevan los dos documentos y la planilla', () => {
    const store = caso(conTope)
    const version = versionDelCalculo(store)!
    entregar(store, 'ambos')
    expect(hoja()).toHaveTextContent(`versión ${version}`)
    expect(document.querySelector('.entrega-portada')).toHaveTextContent(`versión del cálculo ${version}`)
    const { sheets } = conCaso(caseFileWorkbook(readCaseFile(store), false, 'x.xlsx'), 'Pérez Ficticio, Juan', version)
    expect(sheets.find(({ name }) => name === 'Escenarios · Resumen')!.rows).toContainEqual(['Versión del cálculo', version])
  })
})

describe('El expediente técnico', () => {
  it('lleva los parámetros de cada cálculo, los meses del promedio y los escenarios', () => {
    entregar(caso(conTope))
    const indice = screen.getByRole('navigation', { name: 'Índice del expediente' })
    expect(within(indice).getAllByRole('link').map(({ textContent }) => textContent)).toEqual(['1. Haber inicial', '2. Escenarios comparados', '3. Liquidación de sentencia'])
    const haberInicial = screen.getByRole('region', { name: '1. Haber inicial' })
    expect(within(haberInicial).getByRole('region', { name: 'Parámetros del cálculo' })).toHaveTextContent('Nacimiento20/05/1961')
    expect(within(haberInicial).getByRole('table', { name: 'Servicios' })).toHaveTextContent('Relación de dependencia')
    const meses = within(haberInicial).getByRole('table', { name: 'Remuneraciones del promedio, de 11/2023 a 10/2026' })
    expect(within(meses).getAllByRole('row')).toHaveLength(36 + 2)
    expect(meses).toHaveTextContent('sin el SAC ($ 425.000,00)')
    expect(within(screen.getByRole('region', { name: '3. Liquidación de sentencia' })).getByRole('region', { name: 'Parámetros del cálculo' }))
      .toHaveTextContent('Reclamo administrativo')
  })

  it('si el comparativo es de otro caso, imprime también con qué caso se comparó', () => {
    entregar(caso(conTope))
    expect(screen.getByRole('region', { name: 'Caso con que se comparó' })).toBeInTheDocument()
    cleanup()
    const mismo = structuredClone(conTope) as unknown as Objeto & { 'comparativo.solicitud': Objeto }
    mismo['comparativo.solicitud'].haber_inicial = solicitud('haber-inicial-detalle')
    entregar(caso(mismo))
    expect(screen.queryByRole('region', { name: 'Caso con que se comparó' })).not.toBeInTheDocument()
  })

  it('no imprime la fecha de un diagnóstico', () => {
    const { datos } = parametrosDe(solicitud('haber-inicial-ley-27675'))
    expect(datos.find(({ nombre }) => nombre === 'Diagnóstico')!.valor).toBe('Informado; no se imprime por ser un dato de salud')
    entregar(caso(haber('haber-inicial-ley-27675')))
    const [anio, mes, dia] = String(solicitud('haber-inicial-ley-27675').fecha_diagnostico).split('-')
    expect(document.querySelector('.entrega')).not.toHaveTextContent(`${dia}/${mes}/${anio}`)
  })

  it('sin el detalle de los meses, imprime las remuneraciones cargadas', () => {
    const viejo = haber('haber-inicial-detalle') as Objeto & { 'haber.calculo': { result: Objeto } }
    delete viejo['haber.calculo'].result.detalle_promedio
    entregar(caso(viejo))
    expect(screen.getByRole('region', { name: 'Remuneraciones cargadas' })).toHaveTextContent('$ 850.000,00')
  })

  it('avisa si cambiaron los escenarios después de comparar, en los dos documentos y en la planilla', () => {
    const store = caso({
      ...conTope, 'carga.solicitud': (solicitud('comparativo-tope') as { haber_inicial: Objeto }).haber_inicial, 'haber.calculo': undefined,
      'comparativo.borrador': {
        ...borradorVacio, fecha_reclamo: solicitud('comparativo-tope').fecha_reclamo, fecha_liquidacion: solicitud('comparativo-tope').fecha_liquidacion,
        modoEscenarios: 'personalizado', escenarios: [{ id: 1, nombre: 'Otro', descripcion: '', criterio_actualizacion: 'oficial', tope_haber_maximo: 'aplicar', tramos_sentencia: [] }],
      },
    })
    const aviso = 'Cambiaron los escenarios de la comparación.'
    const avisos = avisosDelExpediente(store)
    expect(avisos.map(({ motivo }) => motivo)).toEqual([aviso])
    expect(caseFileWorkbook(readCaseFile(store), false, 'x.xlsx', avisos).sheets.find(({ name }) => name === 'Escenarios · Resumen')!.rows[0]).toEqual(['Resultado desactualizado', aviso])
    entregar(store, 'ambos')
    expect(screen.getAllByText(aviso, { exact: false })).toHaveLength(2)
  })

  it('la planilla suma los escenarios y los parámetros, con filas del ancho de su encabezado', () => {
    const { sheets } = caseFileWorkbook(readCaseFile(caso(conTope)), false, 'x.xlsx')
    const nombres = sheets.map(({ name }) => name)
    expect(nombres).toEqual(expect.arrayContaining(['Escenarios · Escenarios', 'Escenarios · Topes del haber', 'Escenarios · Trazabilidad', 'Parámetros']))
    expect(nombres.every((nombre) => nombre.length <= 31) && new Set(nombres).size === nombres.length).toBe(true)
    for (const { headers, widths, rows } of sheets) {
      expect(widths).toHaveLength(headers.length)
      for (const row of rows) expect(row).toHaveLength(headers.length)
    }
  })
})

describe('El panel «Entregar»', () => {
  beforeAll(() => { HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.setAttribute('open', '') } })

  it('ofrece el resumen en PDF, y no en Excel', async () => {
    const user = userEvent.setup()
    render(
      <CaseStoreContext value={caso(haber('haber-inicial'))}>
        <MemoryRouter><DeliveryPanel buildReport={() => ({ filename: 'x.xlsx', sheets: [] })} onClose={() => undefined} /></MemoryRouter>
      </CaseStoreContext>,
    )
    await user.click(screen.getByRole('radio', { name: 'Resumen para el cliente' }))
    expect(screen.getByRole('button', { name: 'Ver el resumen para imprimir' })).toBeInTheDocument()
    await user.click(screen.getByRole('radio', { name: 'Planilla de Excel' }))
    expect(screen.queryByRole('radio', { name: 'Resumen para el cliente' })).not.toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'Expediente técnico' })).toBeChecked()
  })
})
