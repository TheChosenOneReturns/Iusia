import '../../styles/documentos.css'
import {
  AlertTriangle,
  ChevronDown,
  FileSearch,
  FileUp,
  Info,
  Search,
  X,
} from 'lucide-react'
import { lazy, Suspense, useEffect, useId, useMemo, useRef, useState, type DragEvent, type ReactNode } from 'react'
import { useVisor } from '../../components/documentos/useVisor'
import { VerEnElOriginal } from '../../components/documentos/VerEnElOriginal'
import { StatusPill } from '../../components/ui/StatusPill'
import { ARCHIVOS_ACEPTADOS, useLectura, type Lectura } from '../../lib/documentos/useLectura'
import { contar, formatIsoDate, formatPeriodo, formatPesos } from '../../lib/format'
import { useDialogExit } from '../../lib/useDialogExit'
import type { PayInput, ServiceInput } from './caseDraft'
import { secondaryButton } from './CaseFields'
import { desdeHistoria, pareceCertificado, siguienteDocumento } from './certificados'
import { DialogoCertificado, type CotejoServicios } from './CertificadoServicios'
import { DialogoSicamLazy } from './SicamServicios'
import { HistoryConfirmation, HistoryPrivacyHelp } from './HistoryPrivacy'
import type { Estado, FilaDocumento, HistoryDocument, TipoEmpleo } from './documentHistory'

// El visor trae el dibujo de PDF y fotos: se pide al abrir el original por primera vez.
const VisorDeDocumento = lazy(() => import('../../components/documentos/VisorDeDocumento').then((m) => ({ default: m.VisorDeDocumento })))

const cell = 'border-b border-slate-200 px-2 py-2 text-start align-top'
const checkStyle = 'size-4 shrink-0 accent-primary'

const tipoLabels: Record<TipoEmpleo, string> = {
  dependencia: 'Relación de dependencia',
  casas_particulares: 'Casas particulares',
  autonomo: 'Autónomo',
  moratoria: 'Moratoria',
}
const estadoLabels: Record<Estado, string> = { lista: 'Lista', revisar: 'Revisar' }

type Grupo = 'services' | 'payments'
type TabId = 'resumen' | 'servicios' | 'remuneraciones' | 'omitidas'
type Seleccion = Record<Grupo, Set<string>>
interface Revision {
  doc: HistoryDocument
  seleccion: Seleccion
  /** Lo leído y las páginas del original, solo mientras dura la revisión. */
  lineas: Lectura['lineas']
  paginas: Lectura['paginas']
  problemas: string[]
}

/** Marca para revisar lo que el borrador ya tiene, así una segunda importación no duplica filas. */
function marcarRepetidas(doc: HistoryDocument, existentes: { services: readonly ServiceInput[]; payments: readonly PayInput[] }) {
  const servicios = new Set(existentes.services.map((row) => `${row.desde}|${row.hasta}|${row.tipo}`))
  const pagos = new Set(existentes.payments.map((row) => `${row.periodo}|${row.monto}`))
  const repetida = 'Ya está en el borrador del caso.'
  for (const fila of doc.services) {
    if (servicios.has(`${fila.row.desde}|${fila.row.hasta}|${fila.row.tipo}`)) Object.assign(fila, { estado: 'revisar', nota: repetida })
  }
  for (const fila of doc.payments) {
    if (pagos.has(`${fila.row.periodo}|${fila.row.monto}`)) Object.assign(fila, { estado: 'revisar', nota: repetida })
  }
}

function seleccionInicial(doc: HistoryDocument): Seleccion {
  const listas = (filas: FilaDocumento<unknown>[]) => new Set(filas.filter((fila) => fila.estado === 'lista').map((fila) => fila.id))
  return { services: listas(doc.services), payments: listas(doc.payments) }
}

function Contador({
  valor,
  children,
  tono,
}: {
  valor: number
  children: ReactNode
  tono?: 'warning'
}) {
  return (
    <div className="historia-contador" data-tono={tono}>
      <strong className="tabular-amount">{valor}</strong>
      <span>{children}</span>
    </div>
  )
}

/** Lo que la importación propone además de las filas: cada dato con su casilla, y se aplica solo si queda marcado. */
export interface DatosImportados {
  /** Compatibilidad con consumidores anteriores. El importador nunca infiere este dato. */
  sexo?: never
  /** Nombre del caso, del encabezado del documento. */
  nombre?: string
  /** Fecha de cese (AAAA-MM-DD): el fin del último servicio con aportes. */
  cese?: string
}

function HistoriaReviewDialog({
  review,
  actual,
  soloRemuneraciones,
  soloRevisar,
  onSoloRevisarChange,
  usarNombre,
  onUsarNombreChange,
  usarCese,
  onUsarCeseChange,
  confirmId,
  onSelect,
  onConfirm,
  onDiscard,
  onMinimize,
}: {
  review: Revision
  actual: { nombre?: string; cese?: string }
  soloRemuneraciones: boolean
  soloRevisar: boolean
  onSoloRevisarChange: (checked: boolean) => void
  usarNombre: boolean
  onUsarNombreChange: (checked: boolean) => void
  usarCese: boolean
  onUsarCeseChange: (checked: boolean) => void
  confirmId: string
  onSelect: (grupo: Grupo, ids: string[], checked: boolean) => void
  onConfirm: () => void
  onDiscard: () => void
  onMinimize: () => void
}) {
  const { doc, seleccion } = review
  const dialog = useRef<HTMLDialogElement>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const titleId = useId()
  const panelBaseId = useId()
  const { closing, requestClose } = useDialogExit(dialog, onMinimize)

  const [tab, setTab] = useState<TabId>('resumen')
  const [busquedaServicios, setBusquedaServicios] = useState('')
  const [busquedaPagos, setBusquedaPagos] = useState('')
  const [empleadoresAbiertos, setEmpleadoresAbiertos] = useState<Record<string, boolean>>({})
  const original = useVisor(review)
  const { visor } = original

  useEffect(() => {
    const element = dialog.current
    if (!element) return
    if (typeof element.showModal === 'function') {
      if (!element.open) element.showModal()
    } else {
      element.setAttribute('open', '')
    }
    headingRef.current?.focus()
  }, [])

  const serviciosElegidos = useMemo(
    () => (soloRemuneraciones ? [] : doc.services.filter((fila) => seleccion.services.has(fila.id))),
    [doc.services, seleccion.services, soloRemuneraciones],
  )
  const pagosElegidos = useMemo(
    () => doc.payments.filter((fila) => seleccion.payments.has(fila.id)),
    [doc.payments, seleccion.payments],
  )

  const serviciosRevisar = doc.services.filter((f) => f.estado === 'revisar').length
  const pagosRevisar = doc.payments.filter((f) => f.estado === 'revisar').length
  const revisar = (soloRemuneraciones ? 0 : serviciosRevisar) + pagosRevisar
  const nombrePropuesto = !soloRemuneraciones && doc.nombre && doc.nombre !== actual.nombre ? doc.nombre : undefined
  const cesePropuesto = !soloRemuneraciones && doc.ceseSugerido && doc.ceseSugerido !== actual.cese ? doc.ceseSugerido : undefined

  const serviciosVisibles = useMemo(() => {
    const q = busquedaServicios.trim().toLowerCase()
    return doc.services.filter((fila) => {
      if (soloRevisar && fila.estado !== 'revisar') return false
      if (!q) return true
      return fila.origen.toLowerCase().includes(q)
        || formatIsoDate(fila.row.desde).includes(q)
        || formatIsoDate(fila.row.hasta).includes(q)
    })
  }, [doc.services, soloRevisar, busquedaServicios])

  const porEmpleador = useMemo(() => {
    const q = busquedaPagos.trim().toLowerCase()
    const grupos = new Map<string, FilaDocumento<PayInput>[]>()
    for (const fila of doc.payments) {
      if (soloRevisar && fila.estado !== 'revisar') continue
      if (q) {
        const coincide = fila.origen.toLowerCase().includes(q)
          || formatPeriodo(fila.row.periodo).includes(q)
          || fila.row.periodo.includes(q)
        if (!coincide) continue
      }
      const clave = fila.cuit ?? fila.origen
      grupos.set(clave, [...(grupos.get(clave) ?? []), fila])
    }
    return [...grupos.values()]
  }, [doc.payments, soloRevisar, busquedaPagos])

  const clavesEmpleador = useMemo(
    () => porEmpleador.map((filas) => filas[0].cuit ?? filas[0].origen),
    [porEmpleador],
  )
  const visiblesPagosIds = useMemo(
    () => porEmpleador.flatMap((filas) => filas.map((fila) => fila.id)),
    [porEmpleador],
  )
  const todosVisiblesPagosElegidos = visiblesPagosIds.length > 0
    && visiblesPagosIds.every((id) => seleccion.payments.has(id))
  const todosExpandidos = porEmpleador.length > 0 && porEmpleador.every((filas, index) => {
    const clave = filas[0].cuit ?? filas[0].origen
    const abiertoPorDefecto = porEmpleador.length <= 2 || soloRevisar || Boolean(busquedaPagos.trim()) || index === 0
    return empleadoresAbiertos[clave] ?? abiertoPorDefecto
  })

  function toggleExpandirTodos() {
    const siguiente = !todosExpandidos
    setEmpleadoresAbiertos((prev) => {
      const next = { ...prev }
      for (const clave of clavesEmpleador) next[clave] = siguiente
      return next
    })
  }

  const tabs: { id: TabId; label: string; badge?: number }[] = [
    { id: 'resumen', label: 'Resumen' },
    ...(!soloRemuneraciones && doc.services.length > 0 ? [{ id: 'servicios' as const, label: 'Servicios', badge: doc.services.length }] : []),
    ...(doc.payments.length > 0 ? [{ id: 'remuneraciones' as const, label: 'Remuneraciones', badge: doc.payments.length }] : []),
    ...(doc.omitidas.length > 0 ? [{ id: 'omitidas' as const, label: 'No incorporadas', badge: doc.omitidas.length }] : []),
  ]

  function toggleSoloRevisar(checked: boolean) {
    onSoloRevisarChange(checked)
    if (checked && tab === 'resumen') {
      if (pagosRevisar > 0) setTab('remuneraciones')
      else if (!soloRemuneraciones && serviciosRevisar > 0) setTab('servicios')
    }
  }

  const nothingSelected = serviciosElegidos.length + pagosElegidos.length === 0
    && !(nombrePropuesto && usarNombre)
    && !(cesePropuesto && usarCese)

  return (
    <dialog
      ref={dialog}
      className="historia-dialog"
      aria-labelledby={titleId}
      data-visor={visor ? '' : undefined}
      data-closing={closing || undefined}
      onCancel={(event) => {
        event.preventDefault()
        requestClose()
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) requestClose()
      }}
    >
      <div className="historia-dialog-shell">
        <header className="historia-dialog-header">
          <div className="flex items-start justify-between gap-3">
            <div className="grid gap-0.5">
              <h4 id={titleId} ref={headingRef} tabIndex={-1} className="m-0 text-lg font-bold text-slate-950">
                {doc.formato === 'anses' ? 'Historia Laboral de ANSES' : doc.formato === 'generico' ? 'Documento con formato no reconocido' : 'No reconocimos el documento'}
              </h4>
              <p className="m-0 text-sm text-slate-700">
                {[
                  doc.emitido && `Emitida el ${formatIsoDate(doc.emitido)}`,
                  review.paginas.length > 0 && `${review.paginas.length} ${review.paginas.length === 1 ? 'página' : 'páginas'}`,
                  doc.ocr ? 'leída en parte con OCR' : 'texto digital',
                ].filter(Boolean).join(' · ')}
              </p>
            </div>
            <button type="button" className="historia-dialog-close" onClick={requestClose} aria-label="Minimizar revisión">
              <X aria-hidden="true" size={18} strokeWidth={1.9} />
            </button>
          </div>

          <div className="historia-toolbar">
            <div role="tablist" aria-label="Vistas de la lectura" className="historia-tabs">
              {tabs.map((item) => (
                <button
                  key={item.id}
                  id={`${panelBaseId}-tab-${item.id}`}
                  type="button"
                  role="tab"
                  aria-selected={tab === item.id}
                  aria-controls={`${panelBaseId}-panel-${item.id}`}
                  className="historia-tab"
                  onClick={() => setTab(item.id)}
                >
                  <span>{item.label}</span>
                  {item.badge !== undefined && <span className="historia-tab-badge tabular-amount">{item.badge}</span>}
                </button>
              ))}
            </div>

            {review.paginas.length > 0 && (
              <button type="button" className="historia-ver-original" aria-pressed={Boolean(visor)}
                onClick={original.alternar}>
                <FileSearch aria-hidden="true" size={15} strokeWidth={1.9} /> {visor ? 'Ocultar el original' : 'Ver el original'}
              </button>
            )}
            {revisar > 0 && (
              <label className="historia-revisar-toggle">
                <input type="checkbox" className={checkStyle} checked={soloRevisar} onChange={(event) => toggleSoloRevisar(event.target.checked)} />
                <span>Mostrar solo lo que hay que revisar</span>
                <span aria-hidden="true" className="historia-revisar-badge tabular-amount">{revisar}</span>
              </label>
            )}
          </div>
        </header>

        <div className="historia-dialog-partes">
        {visor && (
          <Suspense fallback={<p role="status" className="visor-documento visor-aviso m-0">Abriendo el original…</p>}>
            <VisorDeDocumento paginas={review.paginas} pagina={visor.pagina} lugar={visor.lugar}
              onPagina={original.irA} onCerrar={original.cerrar} />
          </Suspense>
        )}
        <div className="historia-dialog-body">
          {tab === 'resumen' && (
            <div id={`${panelBaseId}-panel-resumen`} role="tabpanel" aria-labelledby={`${panelBaseId}-tab-resumen`} className="grid gap-4">
              <div className="historia-contadores">
                {!soloRemuneraciones && (
                  <Contador valor={doc.services.filter((fila) => fila.estado === 'lista').length}>
                    servicios listos
                  </Contador>
                )}
                <Contador valor={doc.payments.filter((fila) => fila.estado === 'lista').length}>
                  remuneraciones listas
                </Contador>
                <Contador valor={revisar} tono={revisar ? 'warning' : undefined}>
                  para revisar
                </Contador>
                <Contador valor={doc.omitidas.length}>
                  no se incorporan
                </Contador>
              </div>

              {(doc.avisos.length > 0 || review.problemas.length > 0) && (
                <ul className="historia-avisos m-0 grid gap-2 p-0 text-sm" aria-label="Avisos de la lectura">
                  {[...review.problemas.map((texto) => ({ nivel: 'advertencia' as const, texto })), ...doc.avisos].map(({ nivel, texto }) => (
                    <li key={texto} className="historia-aviso" data-nivel={nivel}>
                      {nivel === 'advertencia'
                        ? <AlertTriangle aria-hidden="true" size={16} className="mt-0.5 shrink-0 text-amber-700" />
                        : <Info aria-hidden="true" size={16} className="mt-0.5 shrink-0 text-slate-500" />}
                      <span><span className="sr-only">{nivel === 'advertencia' ? 'Atención: ' : ''}</span>{texto}</span>
                    </li>
                  ))}
                </ul>
              )}

              {(nombrePropuesto || cesePropuesto) && (
                <div className="historia-propuestas">
                  <h5 className="m-0 text-xs font-semibold uppercase tracking-wide text-slate-600">Datos del caso detectados</h5>
                  {nombrePropuesto && (
                    <label className="flex min-h-10 items-start gap-2.5 text-sm">
                      <input type="checkbox" className={checkStyle + ' mt-0.5'} checked={usarNombre} onChange={(event) => onUsarNombreChange(event.target.checked)} />
                      <span>
                        <strong className="font-semibold text-slate-900">Nombrar el caso «{nombrePropuesto}»</strong>
                        <span className="block text-xs text-slate-600">{actual.nombre ? `Hoy se llama «${actual.nombre}».` : 'Es opcional. Para identificar el caso sin exponer el nombre, podés usar una referencia interna.'}</span>
                      </span>
                    </label>
                  )}
                  {cesePropuesto && (
                    <label className="flex min-h-10 items-start gap-2.5 text-sm">
                      <input type="checkbox" className={checkStyle + ' mt-0.5'} checked={usarCese} onChange={(event) => onUsarCeseChange(event.target.checked)} />
                      <span>
                        <strong className="font-semibold text-slate-900">Usar el {formatIsoDate(cesePropuesto)} como fecha de cese</strong>
                        <span className="block text-xs text-slate-600">
                          Fin del último servicio con aportes{actual.cese ? `; hoy está el ${formatIsoDate(actual.cese)}` : ''}.
                        </span>
                      </span>
                    </label>
                  )}
                </div>
              )}

              {!soloRemuneraciones && (
                <p className="m-0 text-sm text-slate-700">
                  Revisá el sexo en los datos del afiliado. El prefijo del CUIL no lo determina.
                </p>
              )}

              {doc.empleos.length > 0 && (
                <div className="grid gap-2">
                  <h5 className="m-0 text-sm font-semibold text-slate-900">Qué figura en el documento ({doc.empleos.length})</h5>
                  <div tabIndex={0} role="region" aria-label="Empleos y actividades" className="historia-tabla-wrap">
                    <table className="w-full border-collapse text-sm">
                      <caption className="sr-only">Empleos y actividades de la Historia Laboral</caption>
                      <thead className="bg-slate-50/80"><tr>
                        {['Empleador o actividad', 'Tipo', 'Período', 'Meses con aportes', 'Remuneraciones'].map((title) => <th scope="col" key={title} className={cell}>{title}</th>)}
                      </tr></thead>
                      <tbody>{doc.empleos.map((empleo) => (
                        <tr key={empleo.clave}>
                          <th scope="row" className={cell + ' font-medium'}>{empleo.nombre}{empleo.cuit && <span className="block text-xs font-normal text-slate-600 tabular-amount">{empleo.cuit}</span>}</th>
                          <td className={cell}>{tipoLabels[empleo.tipo]}</td>
                          <td className={cell + ' whitespace-nowrap tabular-amount'}>{empleo.desde ? `${formatPeriodo(empleo.desde)} a ${empleo.hasta ? formatPeriodo(empleo.hasta) : 'hoy'}` : '—'}</td>
                          <td className={cell + ' tabular-amount'}>{empleo.mesesConAportes || <span className="text-slate-600">Sin detalle</span>}</td>
                          <td className={cell + ' tabular-amount'}>{empleo.remuneraciones || '—'}</td>
                        </tr>
                      ))}</tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === 'servicios' && !soloRemuneraciones && doc.services.length > 0 && (
            <div id={`${panelBaseId}-panel-servicios`} role="tabpanel" aria-labelledby={`${panelBaseId}-tab-servicios`} className="grid gap-3">
              <div className="historia-panel-sticky">
                <div className="historia-panel-filtros">
                  <label className="flex min-h-10 items-center gap-2 text-sm font-medium">
                    <input type="checkbox" className={checkStyle} checked={serviciosElegidos.length === doc.services.length}
                      onChange={(event) => onSelect('services', doc.services.map((fila) => fila.id), event.target.checked)} />
                    Elegir todos los servicios ({serviciosElegidos.length} de {doc.services.length})
                  </label>
                  <label className="historia-buscar">
                    <Search aria-hidden="true" size={14} className="text-slate-500" />
                    <input
                      type="search"
                      value={busquedaServicios}
                      onChange={(event) => setBusquedaServicios(event.target.value)}
                      placeholder="Filtrar por empleador o fecha…"
                      aria-label="Filtrar servicios por empleador o fecha"
                      className="wizard-control min-h-9 rounded-md border px-2.5 py-1 text-sm"
                    />
                  </label>
                </div>
                <p className="m-0 text-xs text-slate-600">Salen de los meses con aportes del documento. Podés corregir fechas luego en el paso Servicios.</p>
              </div>
              <div tabIndex={0} role="region" aria-label="Servicios reconocidos" className="historia-tabla-wrap">
                <table className="w-full border-collapse text-sm">
                  <caption className="sr-only">Servicios reconocidos en el documento</caption>
                  <thead className="bg-slate-50/80"><tr>{['Elegir', 'Origen', 'Desde', 'Hasta', 'Aportes', 'Estado'].map((title) => <th scope="col" key={title} className={cell}>{title}</th>)}</tr></thead>
                  <tbody>{serviciosVisibles.map((fila) => (
                    <tr key={fila.id} data-estado={fila.estado}>
                      <td className={cell}><input type="checkbox" className={checkStyle} aria-label={`Elegir el servicio de ${fila.origen} desde ${formatIsoDate(fila.row.desde)}`}
                        checked={seleccion.services.has(fila.id)} onChange={(event) => onSelect('services', [fila.id], event.target.checked)} /></td>
                      <th scope="row" className={cell + ' font-medium'}>
                        {fila.origen}
                        <span className="flex flex-wrap items-center gap-x-1.5 text-xs font-normal text-slate-600">
                          {tipoLabels[fila.tipoEmpleo]} ·{' '}
                          <VerEnElOriginal pagina={fila.page} elegido={visor?.id === fila.id} dato={`servicio de ${fila.origen} desde ${formatIsoDate(fila.row.desde)}`}
                            onVer={original.verDato({ ...fila, titulo: `${fila.origen}, ${formatIsoDate(fila.row.desde)} a ${formatIsoDate(fila.row.hasta)}` })} />
                        </span>
                        {fila.nota && <span className="block text-xs font-normal text-slate-700">{fila.nota}</span>}
                      </th>
                      <td className={cell + ' whitespace-nowrap tabular-amount'}>{formatIsoDate(fila.row.desde)}</td>
                      <td className={cell + ' whitespace-nowrap tabular-amount'}>{formatIsoDate(fila.row.hasta)}</td>
                      <td className={cell}>{fila.row.moratoria ? 'Por moratoria' : fila.row.con_aportes ? 'Con aportes' : 'Sin aportes'}</td>
                      <td className={cell}><StatusPill tone={fila.estado === 'lista' ? 'positive' : 'warning'}>{estadoLabels[fila.estado]}</StatusPill></td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'remuneraciones' && doc.payments.length > 0 && (
            <div id={`${panelBaseId}-panel-remuneraciones`} role="tabpanel" aria-labelledby={`${panelBaseId}-tab-remuneraciones`} className="grid gap-3">
              <div className="historia-panel-sticky">
                <div className="historia-panel-filtros">
                  <label className="flex min-h-10 items-center gap-2 text-sm font-medium">
                    <input type="checkbox" className={checkStyle} checked={pagosElegidos.length === doc.payments.length}
                      onChange={(event) => onSelect('payments', doc.payments.map((fila) => fila.id), event.target.checked)} />
                    Elegir todas las remuneraciones ({pagosElegidos.length} de {doc.payments.length})
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="historia-buscar">
                      <Search aria-hidden="true" size={14} className="text-slate-500" />
                      <input
                        type="search"
                        value={busquedaPagos}
                        onChange={(event) => setBusquedaPagos(event.target.value)}
                        placeholder="Filtrar por empleador, mes o año…"
                        aria-label="Filtrar remuneraciones por empleador o período"
                        className="wizard-control min-h-9 rounded-md border px-2.5 py-1 text-sm"
                      />
                    </label>
                    {visiblesPagosIds.length > 0 && visiblesPagosIds.length < doc.payments.length && (
                      <button
                        type="button"
                        className={secondaryButton + ' min-h-9 px-3 py-1 text-xs'}
                        onClick={() => onSelect('payments', visiblesPagosIds, !todosVisiblesPagosElegidos)}
                      >
                        {todosVisiblesPagosElegidos ? `Quitar visibles (${visiblesPagosIds.length})` : `Elegir visibles (${visiblesPagosIds.length})`}
                      </button>
                    )}
                    {porEmpleador.length > 1 && (
                      <button
                        type="button"
                        className={secondaryButton + ' min-h-9 px-3 py-1 text-xs'}
                        onClick={toggleExpandirTodos}
                      >
                        {todosExpandidos ? 'Contraer todos' : `Expandir todos (${porEmpleador.length})`}
                      </button>
                    )}
                  </div>
                </div>
                <p className="m-0 text-xs text-slate-600">
                  {doc.formato === 'anses'
                    ? 'REM. IMP. SS de cada mes, agrupada por empleador. El S.A.C. va aparte y no entra en el promedio.'
                    : 'Revisá cada importe contra el original.'}
                </p>
              </div>
              <div tabIndex={0} role="region" aria-label="Remuneraciones reconocidas" className="historia-empleadores-lista">
                {porEmpleador.map((filas, index) => {
                  const clave = filas[0].cuit ?? filas[0].origen
                  const ids = filas.map((fila) => fila.id)
                  const elegidasGrupo = ids.filter((id) => seleccion.payments.has(id)).length
                  const todas = elegidasGrupo === ids.length
                  const pendientes = filas.filter((f) => f.estado === 'revisar').length
                  const abiertoPorDefecto = porEmpleador.length <= 2 || soloRevisar || Boolean(busquedaPagos.trim()) || index === 0
                  const abierto = empleadoresAbiertos[clave] ?? abiertoPorDefecto
                  const periodosOrdenados = filas.map((f) => f.row.periodo).sort()
                  const rango = periodosOrdenados.length > 1
                    ? `${formatPeriodo(periodosOrdenados[0])} a ${formatPeriodo(periodosOrdenados[periodosOrdenados.length - 1])}`
                    : formatPeriodo(periodosOrdenados[0])
                  return (
                    <details
                      key={clave}
                      open={abierto}
                      className="historia-empleador"
                      onToggle={(event) => {
                        const isOpen = event.currentTarget.open
                        setEmpleadoresAbiertos((prev) => ({ ...prev, [clave]: isOpen }))
                      }}
                    >
                      <summary className="historia-empleador-resumen">
                        <label
                          className="flex min-w-0 items-center gap-2"
                          onClick={(event) => event.stopPropagation()}
                        >
                          <input
                            type="checkbox"
                            className={checkStyle}
                            checked={todas}
                            aria-label={`Elegir remuneraciones de ${filas[0].origen}`}
                            onChange={(event) => onSelect('payments', ids, event.target.checked)}
                          />
                          <span className="truncate font-semibold text-slate-900">{filas[0].origen}</span>
                        </label>
                        <span className="historia-empleador-meta tabular-amount">
                          {rango} · {elegidasGrupo}/{filas.length} {filas.length === 1 ? 'mes' : 'meses'}
                        </span>
                        {pendientes > 0 && (
                          <StatusPill tone="warning">{pendientes} revisar</StatusPill>
                        )}
                        <ChevronDown aria-hidden="true" size={16} className="campo-opcional-chevron" />
                      </summary>
                      <div className="historia-empleador-tabla border-t border-slate-200">
                        <table className="w-full border-collapse text-sm">
                          <caption className="sr-only">Remuneraciones reconocidas de {filas[0].origen}</caption>
                          <thead className="bg-slate-50/80">
                            <tr>{['Elegir', 'Período', 'Remuneración', 'Aguinaldo', 'Estado'].map((title) => <th scope="col" key={title} className={cell}>{title}</th>)}</tr>
                          </thead>
                          <tbody>
                            {filas.map((fila) => (
                              <tr key={fila.id} data-estado={fila.estado}>
                                <td className={cell}><input type="checkbox" className={checkStyle} aria-label={`Elegir ${formatPeriodo(fila.row.periodo)} de ${fila.origen}`}
                                  checked={seleccion.payments.has(fila.id)} onChange={(event) => onSelect('payments', [fila.id], event.target.checked)} /></td>
                                <th scope="row" className={cell + ' whitespace-nowrap font-medium tabular-amount'}>
                                  {formatPeriodo(fila.row.periodo)}
                                  <span className="block">
                                    <VerEnElOriginal pagina={fila.page} elegido={visor?.id === fila.id} dato={`${formatPeriodo(fila.row.periodo)} de ${fila.origen}`}
                                      onVer={original.verDato({ ...fila, titulo: `${formatPeriodo(fila.row.periodo)} de ${fila.origen}` })} />
                                  </span>
                                </th>
                                <td className={cell + ' whitespace-nowrap tabular-amount'}>{formatPesos(fila.row.monto)}</td>
                                <td className={cell + ' whitespace-nowrap tabular-amount'}>{fila.row.sac ? formatPesos(fila.row.sac) : '—'}</td>
                                <td className={cell}>
                                  <StatusPill tone={fila.estado === 'lista' ? 'positive' : 'warning'}>{estadoLabels[fila.estado]}</StatusPill>
                                  {fila.estado === 'revisar' && fila.nota && <span className="mt-1 block text-xs text-slate-700">{fila.nota}</span>}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </details>
                  )
                })}
                {porEmpleador.length === 0 && (
                  <p className="m-0 rounded-lg border border-slate-200 p-4 text-center text-sm text-slate-600">
                    Ninguna remuneración coincide con el filtro actual.
                  </p>
                )}
              </div>
            </div>
          )}

          {tab === 'omitidas' && doc.omitidas.length > 0 && (
            <div id={`${panelBaseId}-panel-omitidas`} role="tabpanel" aria-labelledby={`${panelBaseId}-tab-omitidas`} className="grid gap-2">
              <p className="m-0 text-sm text-slate-700">Renglones detectados en el PDF que no se agregan al caso y su motivo:</p>
              <div tabIndex={0} role="region" aria-label="Lo que no se incorpora" className="historia-tabla-wrap">
                <table className="w-full border-collapse text-sm">
                  <caption className="sr-only">Renglones del documento que no se incorporan, con el motivo</caption>
                  <thead className="bg-slate-50/80"><tr>{['Sección', 'Renglón', 'Motivo'].map((title) => <th scope="col" key={title} className={cell}>{title}</th>)}</tr></thead>
                  <tbody>{doc.omitidas.map((omitida, index) => (
                    <tr key={index}>
                      <td className={cell}>
                        {omitida.seccion}
                        <span className="block">
                          <VerEnElOriginal pagina={omitida.page} elegido={visor?.id === `o-${index}`} dato={`${omitida.seccion}, ${omitida.texto}`}
                            onVer={original.verDato({ ...omitida, id: `o-${index}`, titulo: omitida.texto })} />
                        </span>
                      </td>
                      <th scope="row" className={cell + ' font-normal'}>{omitida.texto}</th>
                      <td className={cell}>{omitida.motivo}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        </div>

        <footer className="historia-dialog-footer grid gap-2.5">
          <HistoryConfirmation id={confirmId} soloRemuneraciones={soloRemuneraciones} conNombre={Boolean(nombrePropuesto && usarNombre)} />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="m-0 text-xs font-medium text-slate-700 tabular-amount">
              {soloRemuneraciones
                ? contar(pagosElegidos.length, 'remuneración elegida', 'remuneraciones elegidas')
                : `${contar(serviciosElegidos.length, 'servicio', 'servicios')} · ${contar(pagosElegidos.length, 'remuneración elegida', 'remuneraciones elegidas')}`}
            </p>
            <div className="historia-acciones">
              <button type="button" className={secondaryButton} onClick={onDiscard}>
                Descartar la lectura
              </button>
              <button type="button" aria-describedby={confirmId} disabled={nothingSelected} className="inicio-primario" onClick={onConfirm}>
                {soloRemuneraciones ? 'Agregar las remuneraciones' : 'Agregar al caso'}
              </button>
            </div>
          </div>
        </footer>
      </div>
    </dialog>
  )
}

/**
 * Importar la Historia Laboral: se arrastra o se elige el PDF (o fotos), se lee y se abre una revisión guiada en modal
 * por pestañas para elegir qué entra al caso sin saturar la pantalla de carga (T-65).
 */
export function HistoryDocumentInput({ existing, onAdd, cotejo, onSicam, destacado = false, compacto = false, abierto = false, resumen, actual = {}, soloRemuneraciones = false }: {
  cotejo?: CotejoServicios
  onSicam?: (filas: ServiceInput[], resumen: string) => void
  existing: { services: readonly ServiceInput[]; payments: readonly PayInput[] }
  /** Con el caso vacío, la importación es la primera opción y ocupa el lugar principal (DESIGN.md §11.5). */
  destacado?: boolean
  /** El caso ya tiene datos: se muestra una línea con lo importado y el botón para importar otra. */
  compacto?: boolean
  /** Abre la zona de importación aunque sea compacta, por ejemplo al llegar desde «Importar la Historia Laboral». */
  abierto?: boolean
  /** Lo que se importó antes, para la línea compacta. */
  resumen?: string
  /** Lo que el caso ya tiene: un dato igual no se vuelve a proponer, y uno distinto se propone sin marcar. */
  actual?: { nombre?: string; cese?: string }
  /**
   * Retiro por invalidez y pensión (T-66): solo se toman las remuneraciones. No se proponen servicios, nombre, cese
   * ni otros datos de la persona.
   */
  soloRemuneraciones?: boolean
  onAdd: (services: ServiceInput[], payments: PayInput[], datos: DatosImportados) => void
}) {
  const [dragging, setDragging] = useState(false)
  const [review, setReview] = useState<Revision>()
  const [certificado, setCertificado] = useState<Lectura>()
  const [sicam, setSicam] = useState<Lectura>()
  const [modalOpen, setModalOpen] = useState(false)
  const [soloRevisar, setSoloRevisar] = useState(false)
  const [usarNombre, setUsarNombre] = useState(false)
  const [usarCese, setUsarCese] = useState(true)
  const [expandido, setExpandido] = useState(abierto)
  const dragDepth = useRef(0)
  const fileInput = useRef<HTMLInputElement>(null)
  // Al cerrar la revisión en modo compacto, el foco va al botón de la línea (el campo del archivo ya no está).
  const compactButton = useRef<HTMLButtonElement>(null)
  const focusCompact = useRef(false)
  const helpId = useId()
  const confirmId = useId()

  useEffect(() => {
    if (focusCompact.current && compactButton.current) {
      focusCompact.current = false
      compactButton.current.focus()
    }
  })

  const {
    leyendo: reading, mensaje: message, avance, error, setMensaje: setMessage, leer, cancelar, reintentar, olvidar,
  } = useLectura(async ({ lineas, paginas, problemas }) => {
    const { parseDocumentHistory } = await import('./documentHistory')
    const doc = parseDocumentHistory(lineas)
    if (cotejo && !soloRemuneraciones && doc.formato !== 'anses' && pareceCertificado(lineas)) {
      setCertificado({ lineas, paginas, problemas })
      return
    }
    if (onSicam && !soloRemuneraciones && doc.formato !== 'anses') {
      const { pareceSicam } = await import('./sicam')
      if (pareceSicam(lineas)) {
        setSicam({ lineas, paginas, problemas })
        return
      }
    }
    marcarRepetidas(doc, existing)
    setSoloRevisar(false)
    // Un dato que el caso ya tiene distinto se propone sin marcar: no se pisa lo que la persona cargó.
    setUsarNombre(false)
    setUsarCese(!actual.cese)
    setReview({ doc, seleccion: seleccionInicial(doc), lineas, paginas, problemas })
    setModalOpen(true)
  })

  function readFiles(files: File[]) {
    if (files.length === 0 || reading) return
    setReview(undefined)
    setModalOpen(false)
    leer(files)
  }

  /** Dejar la importación y cargar en los campos: nada de lo leído queda. */
  function seguirAMano() {
    olvidar()
    setMessage('Podés cargar los datos a mano en los campos de esta pantalla.')
    setExpandido(false)
    focusCompact.current = true
    fileInput.current?.focus()
  }

  function onDrag(event: DragEvent<HTMLDivElement>) {
    if (!Array.from(event.dataTransfer.types).includes('Files')) return
    event.preventDefault()
    if (event.type === 'dragenter') dragDepth.current += 1
    if (event.type === 'dragleave') dragDepth.current = Math.max(0, dragDepth.current - 1)
    if (event.type === 'dragover') event.dataTransfer.dropEffect = reading ? 'none' : 'copy'
    setDragging(dragDepth.current > 0)
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    if (!event.dataTransfer.files.length) return
    event.preventDefault()
    dragDepth.current = 0
    setDragging(false)
    readFiles(Array.from(event.dataTransfer.files))
  }

  function select(grupo: Grupo, ids: string[], checked: boolean) {
    setReview((current) => {
      if (!current) return current
      const elegidas = new Set(current.seleccion[grupo])
      for (const id of ids) {
        if (checked) elegidas.add(id)
        else elegidas.delete(id)
      }
      return { ...current, seleccion: { ...current.seleccion, [grupo]: elegidas } }
    })
  }

  const doc = review?.doc
  const servicios = useMemo(() => doc?.services.filter((fila) => review?.seleccion.services.has(fila.id)) ?? [], [doc, review])
  const pagos = useMemo(() => doc?.payments.filter((fila) => review?.seleccion.payments.has(fila.id)) ?? [], [doc, review])
  const nombrePropuesto = !soloRemuneraciones && doc?.nombre && doc.nombre !== actual.nombre ? doc.nombre : undefined
  const cesePropuesto = !soloRemuneraciones && doc?.ceseSugerido && doc.ceseSugerido !== actual.cese ? doc.ceseSugerido : undefined
  const elegidos = soloRemuneraciones ? [] : servicios

  function confirmReview() {
    if (!review) return
    olvidar()
    const datos: DatosImportados = {
      ...(usarNombre && nombrePropuesto ? { nombre: nombrePropuesto } : {}),
      ...(usarCese && cesePropuesto ? { cese: cesePropuesto } : {}),
    }
    const filas = desdeHistoria(elegidos, siguienteDocumento(existing.services), review.lineas, review.doc.formato === 'anses')
    onAdd(filas, pagos.map((fila) => fila.row), datos)
    setReview(undefined)
    setModalOpen(false)
    setUsarNombre(false)
    setExpandido(false)
    focusCompact.current = true
    fileInput.current?.focus()
    setMessage(soloRemuneraciones
      ? `Se agregaron ${pagos.length} ${pagos.length === 1 ? 'remuneración' : 'remuneraciones'}.`
      : `Se agregaron ${servicios.length} ${servicios.length === 1 ? 'servicio' : 'servicios'} y ${pagos.length} ${pagos.length === 1 ? 'remuneración' : 'remuneraciones'} al caso.`
        + (datos.cese ? ` La fecha de cese quedó en el ${formatIsoDate(datos.cese)}.` : ''))
  }

  function discardReview() {
    olvidar()
    setReview(undefined)
    setModalOpen(false)
    setUsarNombre(false)
    setExpandido(false)
    focusCompact.current = true
    fileInput.current?.focus()
    setMessage('Se descartó la lectura.')
  }

  if (certificado && cotejo) return (
    <DialogoCertificado lectura={certificado} cotejo={cotejo} cerrar={(mensaje) => {
      olvidar()
      setCertificado(undefined)
      setExpandido(false)
      focusCompact.current = true
      setMessage(mensaje)
    }} />
  )

  if (sicam && onSicam) return (
    <DialogoSicamLazy
      lectura={sicam}
      servicios={existing.services}
      remuneraciones={existing.payments}
      onAgregar={onSicam}
      cerrar={(mensaje) => {
        olvidar()
        setSicam(undefined)
        setExpandido(false)
        focusCompact.current = true
        setMessage(mensaje)
      }}
    />
  )

  if (compacto && !expandido && !review && !reading && !error) {
    return (
      <section id="historia-laboral" aria-labelledby="historia-laboral-titulo" className="historia-compacta">
        <span className="historia-compacta-icono"><FileUp aria-hidden="true" size={16} strokeWidth={1.8} /></span>
        <div className="grid min-w-0 gap-0.5">
          <h3 id="historia-laboral-titulo" className="m-0 text-sm font-semibold text-slate-900">Historia Laboral</h3>
          <p role="status" className="m-0 text-xs text-slate-700">{message || resumen || (soloRemuneraciones ? 'Importala para sumar las remuneraciones sin cargarlas a mano.' : 'Importala para sumar servicios y remuneraciones sin cargarlos a mano.')}</p>
        </div>
        <button ref={compactButton} type="button" className={secondaryButton + ' shrink-0'} onClick={() => setExpandido(true)}>
          {resumen ? 'Importar otra' : 'Importar la Historia Laboral'}
        </button>
      </section>
    )
  }

  return (
    <section id="historia-laboral" aria-labelledby="historia-laboral-titulo" className="grid min-w-0 scroll-mt-5 gap-3">
      <div
        className="historia-drop"
        data-destacado={destacado || undefined}
        data-activo={dragging || undefined}
        data-leyendo={reading || undefined}
        onDragEnter={onDrag}
        onDragOver={onDrag}
        onDragLeave={onDrag}
        onDrop={onDrop}
      >
        <span className="surface-icon"><FileUp aria-hidden="true" size={20} strokeWidth={1.75} /></span>
        <div className="grid min-w-0 gap-1">
          <h3 id="historia-laboral-titulo" className="m-0 font-semibold text-slate-900">Importar la Historia Laboral</h3>
          <HistoryPrivacyHelp id={helpId} dragging={dragging} soloRemuneraciones={soloRemuneraciones} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input ref={fileInput} id="historia-laboral-archivo" type="file" multiple disabled={reading}
            accept={ARCHIVOS_ACEPTADOS}
            aria-describedby={helpId} className="peer sr-only"
            onChange={(event) => {
              const files = Array.from(event.currentTarget.files ?? [])
              event.currentTarget.value = ''
              readFiles(files)
            }} />
          <label htmlFor="historia-laboral-archivo" className={secondaryButton + ' inline-flex cursor-pointer items-center peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2'} aria-disabled={reading}>
            Elegir el archivo
          </label>
          {reading && <button type="button" className={secondaryButton} onClick={cancelar}>Cancelar la lectura</button>}
        </div>
      </div>
      {reading && avance && avance.total > 1 && (
        <progress className="historia-avance" max={avance.total} value={avance.pagina} aria-label="Páginas leídas">{avance.pagina} de {avance.total}</progress>
      )}
      <p role="status" className="m-0 text-sm text-slate-700">{message}</p>
      {error && (
        <div className="callout-banner is-danger m-0 grid gap-2.5">
          <p role="alert" className="m-0">{error}</p>
          <div className="flex flex-wrap gap-2">
            {reintentar && <button type="button" className={secondaryButton} onClick={reintentar}>Volver a intentar</button>}
            <button type="button" className={secondaryButton} onClick={seguirAMano}>Cargar los datos a mano</button>
          </div>
        </div>
      )}

      {review && doc && !modalOpen && (
        <div className="historia-pendiente-bar">
          <span className="text-sm font-medium text-slate-900">
            Historia Laboral lista · {soloRemuneraciones ? `${pagos.length} remuneraciones elegidas` : `${servicios.length} servicios y ${pagos.length} remuneraciones elegidos`}
          </span>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="inicio-primario" onClick={() => setModalOpen(true)}>Abrir revisión</button>
            <button type="button" className={secondaryButton} onClick={discardReview}>Descartar</button>
          </div>
        </div>
      )}

      {review && doc && modalOpen && (
        <HistoriaReviewDialog
          review={review}
          actual={actual}
          soloRemuneraciones={soloRemuneraciones}
          soloRevisar={soloRevisar}
          onSoloRevisarChange={setSoloRevisar}
          usarNombre={usarNombre}
          onUsarNombreChange={setUsarNombre}
          usarCese={usarCese}
          onUsarCeseChange={setUsarCese}
          confirmId={confirmId}
          onSelect={select}
          onConfirm={confirmReview}
          onDiscard={discardReview}
          onMinimize={() => setModalOpen(false)}
        />
      )}
    </section>
  )
}
