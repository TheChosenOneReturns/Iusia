import '../../styles/documentos.css'
import { AlertTriangle, FileSearch, FileUp, Info, Plus, Trash2, X } from 'lucide-react'
import { lazy, Suspense, useEffect, useId, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useVisor } from '../../components/documentos/useVisor'
import { StatusPill } from '../../components/ui/StatusPill'
import { ARCHIVOS_ACEPTADOS, useLectura, type Lectura } from '../../lib/documentos/useLectura'
import { useDialogExit } from '../../lib/useDialogExit'
import type { PayInput, ServiceInput } from './caseDraft'
import { CaseInput, CaseSelect, secondaryButton } from './CaseFields'
import { ESQUEMAS_AUTONOMOS, OPCIONES_CATEGORIA_SICAM, RESUMEN_COBERTURA_AUTONOMOS } from './catalogoAutonomos'
import { siguienteDocumento } from './certificados'
import {
  aplicarPropuestasSicam,
  BENEFICIOS_SICAM,
  combinarLecturasSicam,
  conciliarSicam,
  ESTADOS_PAGO_SICAM,
  formatearRangoMeses,
  leerSicam,
  PLANES_MORATORIA_SICAM,
  type BeneficioSicam,
  type ClasificacionPropuestaSicam,
  type EstadoPagoMes,
  type PropuestaServicioSicam,
  type RegistroPagoDeudaSicam,
  type TramoRevistaSicam,
} from './sicam'

const Visor = lazy(() => import('../../components/documentos/VisorDeDocumento').then((m) => ({ default: m.VisorDeDocumento })))

type TabId = 'cotejo' | 'revista' | 'pagos' | 'catalogo'

const ETIQUETA_CLASIFICACION: Record<ClasificacionPropuestaSicam, { texto: string; tono: 'positive' | 'official' | 'warning' | 'danger' | 'prescribed' }> = {
  listo_aportes: { texto: 'Con aportes', tono: 'positive' },
  listo_moratoria: { texto: 'Moratoria', tono: 'official' },
  revisar: { texto: 'Revisar', tono: 'warning' },
  bloqueado_deuda: { texto: 'Deuda impaga', tono: 'danger' },
  excluido_beneficio: { texto: 'Sin aportes / Excluido', tono: 'prescribed' },
}

const OPCIONES_BENEFICIO = BENEFICIOS_SICAM as Record<BeneficioSicam, string>
const OPCIONES_ESTADO_PAGO = ESTADOS_PAGO_SICAM as Record<EstadoPagoMes, string>

function claveSeleccionInicial(propuestas: readonly PropuestaServicioSicam[]) {
  return new Set(propuestas.filter((p) => p.seleccionInicial).map((p) => p.id))
}

function descripcionOrigen(p: PropuestaServicioSicam) {
  if (p.origenes.every((o) => o === 'manual')) return 'Manual'
  if (p.corregido) return 'Leído y corregido'
  if (p.origenes.includes('manual') && p.origenes.includes('leido')) return 'Leído + manual'
  return 'Leído sin confirmar'
}

export function DialogoSicam({
  lecturaInicial,
  serviciosExistentes,
  remuneracionesExistentes,
  onAgregar,
  cerrar,
}: {
  lecturaInicial: Lectura
  serviciosExistentes: readonly ServiceInput[]
  remuneracionesExistentes: readonly PayInput[]
  onAgregar: (filas: ServiceInput[], resumen: string) => void
  cerrar: (estado: string) => void
}) {
  const [lecturaAcumulada, setLecturaAcumulada] = useState<Lectura>(lecturaInicial)
  const parsedInicial = useMemo(() => leerSicam(lecturaInicial.lineas), [lecturaInicial.lineas])
  const [revista, setRevista] = useState<TramoRevistaSicam[]>(() => parsedInicial.revista)
  const [deudaOPagos, setDeudaOPagos] = useState<RegistroPagoDeudaSicam[]>(() => parsedInicial.deudaOPagos)
  const [formularios, setFormularios] = useState<string[]>(() => parsedInicial.formulariosDetectados)
  const [tab, setTab] = useState<TabId>('cotejo')
  const [revisado, setRevisado] = useState(false)
  const [manualTouched, setManualTouched] = useState(false)
  const [avisoExtra, setAvisoExtra] = useState('')
  const nextManualId = useRef(1)

  const conciliacion = useMemo(
    () => conciliarSicam(revista, deudaOPagos, serviciosExistentes, remuneracionesExistentes),
    [revista, deudaOPagos, serviciosExistentes, remuneracionesExistentes],
  )

  const [seleccion, setSeleccion] = useState<Set<string>>(() => claveSeleccionInicial(conciliacion.propuestas))

  // Si el usuario aún no tocó la selección manualmente, mantener sincronizada la preselección al sumar un archivo o editar tramos.
  const seleccionEfectiva = useMemo(() => {
    const validas = new Set(conciliacion.propuestas.map((p) => p.id))
    const actual = manualTouched
      ? new Set([...seleccion].filter((id) => validas.has(id)))
      : claveSeleccionInicial(conciliacion.propuestas)
    return actual
  }, [conciliacion.propuestas, manualTouched, seleccion])

  const propuestasElegidas = useMemo(
    () => conciliacion.propuestas.filter((p) => seleccionEfectiva.has(p.id)),
    [conciliacion.propuestas, seleccionEfectiva],
  )

  const sumaArchivo = useRef<HTMLInputElement>(null)
  const {
    leer: leerExtra,
    leyendo: leyendoExtra,
    error: errorExtra,
    cancelar: cancelarExtra,
    olvidar: olvidarExtra,
  } = useLectura((nuevaLectura) => {
    const desplazamientoPagina = lecturaAcumulada.paginas.length
    const desplazamientoLinea = lecturaAcumulada.lineas.length
    const baseParsed = {
      tieneRevista: revista.length > 0,
      tieneDeudaOPagos: deudaOPagos.length > 0,
      formulariosDetectados: formularios as ('F.558/A' | 'F.558/B' | 'F.558/C')[],
      revista,
      deudaOPagos,
      avisos: [],
    }
    const extraParsed = leerSicam(nuevaLectura.lineas)
    const combinado = combinarLecturasSicam(baseParsed, extraParsed, desplazamientoPagina, desplazamientoLinea)

    setLecturaAcumulada((prev) => ({
      lineas: [...prev.lineas, ...nuevaLectura.lineas.map((l) => ({ ...l, page: l.page + desplazamientoPagina }))],
      paginas: [...prev.paginas, ...nuevaLectura.paginas],
      problemas: [...prev.problemas, ...nuevaLectura.problemas],
    }))
    setRevista(combinado.revista)
    setDeudaOPagos(combinado.deudaOPagos)
    setFormularios(combinado.formulariosDetectados)
    setManualTouched(false)
    setRevisado(false)
    setTab('cotejo')
    setAvisoExtra(
      `Se sumó el archivo: ${extraParsed.revista.length} ${extraParsed.revista.length === 1 ? 'tramo de revista' : 'tramos de revista'} `
      + `y ${extraParsed.deudaOPagos.length} ${extraParsed.deudaOPagos.length === 1 ? 'registro de pago/deuda' : 'registros de pagos/deuda'}.`,
    )
    olvidarExtra()
  })

  const dialogo = useRef<HTMLDialogElement>(null)
  const tituloRef = useRef<HTMLHeadingElement>(null)
  const id = useId()
  const { closing, requestClose } = useDialogExit(dialogo, () => {
    olvidarExtra()
    cerrar('Cotejo SICAM cancelado. Los servicios siguen sin cambios.')
  })

  const conArchivo = lecturaAcumulada.paginas.length > 0
  const original = useVisor(lecturaAcumulada, false)

  useEffect(() => {
    const el = dialogo.current
    if (!el) return
    if (typeof el.showModal !== 'function') el.setAttribute('open', '')
    else if (!el.open) el.showModal()
    tituloRef.current?.focus()
  }, [])

  function invalidarConfirmacion() {
    setRevisado(false)
  }

  function alternarPropuesta(propId: string, checked: boolean) {
    setManualTouched(true)
    setSeleccion((prev) => {
      const base = manualTouched ? new Set(prev) : claveSeleccionInicial(conciliacion.propuestas)
      if (checked) base.add(propId)
      else base.delete(propId)
      return base
    })
    invalidarConfirmacion()
  }

  function agregarTramoRevista() {
    const nuevoId = `rev-man-${nextManualId.current++}`
    setRevista((prev) => [
      ...prev,
      { id: nuevoId, desde: '', hasta: '', categoria: '', beneficio: 'ninguno', origen: 'manual' },
    ])
    setManualTouched(false)
    invalidarConfirmacion()
  }

  function editarTramoRevista(tramoId: string, cambio: Partial<TramoRevistaSicam>) {
    setRevista((prev) => prev.map((t) => (
      t.id === tramoId
        ? { ...t, ...cambio, corregido: t.origen === 'leido' ? true : t.corregido }
        : t
    )))
    setManualTouched(false)
    invalidarConfirmacion()
  }

  function quitarTramoRevista(tramoId: string) {
    setRevista((prev) => prev.filter((t) => t.id !== tramoId))
    setManualTouched(false)
    invalidarConfirmacion()
  }

  function agregarRegistroPago() {
    const nuevoId = `pay-man-${nextManualId.current++}`
    setDeudaOPagos((prev) => [
      ...prev,
      { id: nuevoId, desde: '', hasta: '', estado: 'pagado', origen: 'manual' },
    ])
    setManualTouched(false)
    invalidarConfirmacion()
  }

  function editarRegistroPago(regId: string, cambio: Partial<RegistroPagoDeudaSicam>) {
    setDeudaOPagos((prev) => prev.map((r) => (
      r.id === regId
        ? { ...r, ...cambio, corregido: r.origen === 'leido' ? true : r.corregido }
        : r
    )))
    setManualTouched(false)
    invalidarConfirmacion()
  }

  function quitarRegistroPago(regId: string) {
    setDeudaOPagos((prev) => prev.filter((r) => r.id !== regId))
    setManualTouched(false)
    invalidarConfirmacion()
  }

  function confirmar() {
    if (!revisado || propuestasElegidas.length === 0 || closing) return
    const numeroDoc = siguienteDocumento(serviciosExistentes)
    const filas = aplicarPropuestasSicam(propuestasElegidas, numeroDoc)
    const sinRenta = conciliacion.contadores.mesesSinRentaTotal
    const mensaje = `Se agregaron ${filas.length} ${filas.length === 1 ? 'período SICAM' : 'períodos SICAM'} como autónomo.`
      + (sinRenta > 0 ? ` Recordá cargar las rentas al cese de ${sinRenta} ${sinRenta === 1 ? 'mes' : 'meses'} en Remuneraciones.` : '')
    olvidarExtra()
    onAgregar(filas, mensaje)
    cerrar(mensaje)
  }

  const tabs: { id: TabId; label: string; badge?: number }[] = [
    { id: 'cotejo', label: 'Cotejo y propuestas', badge: conciliacion.propuestas.length },
    { id: 'revista', label: 'Situación de Revista', badge: revista.length },
    { id: 'pagos', label: 'Pagos y deuda', badge: deudaOPagos.length },
    { id: 'catalogo', label: 'Catálogo y cobertura' },
  ]

  const { contadores, resumenFaltantes } = conciliacion

  return createPortal(
    <dialog
      ref={dialogo}
      className="historia-dialog"
      aria-labelledby={`${id}-titulo`}
      data-visor={original.visor ? '' : undefined}
      data-closing={closing || undefined}
      onCancel={(e) => {
        e.preventDefault()
        requestClose()
      }}
    >
      <div className="historia-dialog-shell">
        <header className="historia-dialog-header">
          <div className="flex items-start justify-between gap-3">
            <div className="grid gap-1">
              <h3 ref={tituloRef} id={`${id}-titulo`} tabIndex={-1} className="m-0 text-lg font-bold text-slate-950">
                Cotejar SICAM (autónomos y monotributo)
              </h3>
              <p className="m-0 text-sm text-slate-700">
                {[
                  formularios.length > 0 && formularios.join(', '),
                  conArchivo ? `${lecturaAcumulada.paginas.length} ${lecturaAcumulada.paginas.length === 1 ? 'página' : 'páginas'}` : 'Carga manual',
                  'sin claves ni envío de archivos',
                ].filter(Boolean).join(' · ')}
              </p>
            </div>
            <button type="button" className="historia-dialog-close" aria-label="Cerrar sin aplicar" onClick={requestClose}>
              <X aria-hidden="true" size={18} />
            </button>
          </div>

          <div className="historia-toolbar">
            <div role="tablist" aria-label="Secciones del cotejo SICAM" className="historia-tabs sicam-tabs">
              {tabs.map((item) => (
                <button
                  key={item.id}
                  id={`${id}-tab-${item.id}`}
                  type="button"
                  role="tab"
                  aria-selected={tab === item.id}
                  aria-controls={`${id}-panel-${item.id}`}
                  className="historia-tab"
                  onClick={() => setTab(item.id)}
                >
                  <span>{item.label}</span>
                  {item.badge !== undefined && <span className="historia-tab-badge tabular-amount">{item.badge}</span>}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={sumaArchivo}
                type="file"
                multiple
                className="hidden"
                tabIndex={-1}
                accept={ARCHIVOS_ACEPTADOS}
                aria-label="Sumar otro archivo SICAM"
                onChange={(e) => {
                  const files = Array.from(e.currentTarget.files ?? [])
                  e.currentTarget.value = ''
                  leerExtra(files)
                }}
              />
              {leyendoExtra ? (
                <button type="button" className={secondaryButton} onClick={cancelarExtra}>Cancelar lectura</button>
              ) : (
                <button type="button" className="historia-ver-original" onClick={() => sumaArchivo.current?.click()}>
                  <FileUp size={15} aria-hidden="true" /> Sumar PDF o foto
                </button>
              )}
              {conArchivo && (
                <button type="button" className="historia-ver-original" aria-pressed={Boolean(original.visor)} onClick={original.alternar}>
                  <FileSearch size={15} aria-hidden="true" /> {original.visor ? 'Ocultar el original' : 'Ver el original'}
                </button>
              )}
            </div>
          </div>
        </header>

        <div className="historia-dialog-partes">
          {original.visor && (
            <Suspense fallback={<p role="status" className="visor-documento visor-aviso m-0">Abriendo el original…</p>}>
              <Visor
                paginas={lecturaAcumulada.paginas}
                pagina={original.visor.pagina}
                lugar={original.visor.lugar}
                onPagina={original.irA}
                onCerrar={original.cerrar}
              />
            </Suspense>
          )}

          <div className="historia-dialog-body grid content-start gap-4">
            {lecturaAcumulada.problemas.map((p, i) => (
              <p key={i} className="historia-aviso m-0" data-nivel="advertencia">{p}</p>
            ))}
            {errorExtra && <p role="alert" className="callout-banner is-danger m-0 text-sm">{errorExtra}</p>}
            {avisoExtra && <p role="status" className="historia-aviso m-0" data-nivel="info">{avisoExtra}</p>}

            {tab === 'cotejo' && (
              <div id={`${id}-panel-cotejo`} role="tabpanel" aria-labelledby={`${id}-tab-cotejo`} className="grid gap-4">
                <div className="historia-contadores">
                  <div className="historia-contador">
                    <strong className="tabular-amount">{contadores.listosAportes}</strong>
                    <span>con aportes listos</span>
                  </div>
                  <div className="historia-contador">
                    <strong className="tabular-amount">{contadores.listosMoratoria}</strong>
                    <span>por moratoria</span>
                  </div>
                  <div className="historia-contador" data-tono={contadores.paraRevisar > 0 ? 'warning' : undefined}>
                    <strong className="tabular-amount">{contadores.paraRevisar}</strong>
                    <span>para revisar</span>
                  </div>
                  <div className="historia-contador" data-tono={(contadores.bloqueadosDeuda + contadores.excluidosBeneficio) > 0 ? 'warning' : undefined}>
                    <strong className="tabular-amount">{contadores.bloqueadosDeuda + contadores.excluidosBeneficio}</strong>
                    <span>deuda / excluidos</span>
                  </div>
                </div>

                {resumenFaltantes.length > 0 && (
                  <div className="callout-banner is-warning m-0 grid gap-1.5 text-sm sicam-faltantes" role="note">
                    <strong className="flex items-center gap-2">
                      <AlertTriangle size={16} aria-hidden="true" /> Qué falta para usar estos períodos
                    </strong>
                    <ul className="m-0 grid gap-1 ps-5">
                      {resumenFaltantes.map((linea) => <li key={linea}>{linea}</li>)}
                    </ul>
                  </div>
                )}

                {conciliacion.propuestas.length === 0 ? (
                  <div className="callout-banner m-0 grid gap-2 text-sm">
                    <p className="m-0">
                      Todavía no hay períodos cargados. Sumá el PDF o foto de Situación de Revista y Detalle de Deuda/Pagos,
                      o cargalos manualmente desde las pestañas superiores.
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <button type="button" className={secondaryButton} onClick={() => setTab('revista')}>Ir a Situación de Revista</button>
                      <button type="button" className={secondaryButton} onClick={() => setTab('pagos')}>Ir a Pagos y deuda</button>
                    </div>
                  </div>
                ) : (
                  <ul className="sicam-lista m-0 grid gap-2.5 p-0" aria-label="Períodos SICAM conciliados">
                    {conciliacion.propuestas.map((p) => {
                      const badge = ETIQUETA_CLASIFICACION[p.clasificacion]
                      const checked = seleccionEfectiva.has(p.id)
                      return (
                        <li key={p.id} className="sicam-fila" data-estado={p.clasificacion}>
                          <label className="flex items-start gap-3 cursor-pointer">
                            <input
                              type="checkbox"
                              className="mt-1 size-4 shrink-0 accent-primary"
                              checked={checked}
                              onChange={(e) => alternarPropuesta(p.id, e.target.checked)}
                            />
                            <div className="grid min-w-0 flex-1 gap-1.5">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="font-semibold text-slate-950 tabular-amount">
                                  {formatearRangoMeses(p.desdeMes, p.hastaMes)} · {p.meses} {p.meses === 1 ? 'mes' : 'meses'}
                                </span>
                                <div className="sicam-badges">
                                  <StatusPill tone={badge.tono}>{badge.texto}</StatusPill>
                                  <span className="wizard-chip">{descripcionOrigen(p)}</span>
                                </div>
                              </div>

                              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-700">
                                <span>Categoría: <strong>{p.categoriaEtiqueta}</strong></span>
                                <span>Pago/Deuda: <strong>{ESTADOS_PAGO_SICAM[p.estadoPago]}</strong></span>
                                {p.beneficio !== 'ninguno' && (
                                  <span>Beneficio: <strong>{BENEFICIOS_SICAM[p.beneficio]}</strong></span>
                                )}
                                {p.proponeMoratoria && (
                                  <span>Moratoria: <strong>{p.proponeMoratoria === 'ley_24476' ? 'Ley 24.476' : 'Ley 27.705'}</strong></span>
                                )}
                                {p.soloSinAportes && (
                                  <strong className="text-danger">Si se marca, entra sin aportes</strong>
                                )}
                              </div>

                              {(p.motivos.length > 0 || p.faltantes.length > 0) && (
                                <ul className="m-0 grid gap-0.5 ps-4 text-xs text-slate-700">
                                  {p.motivos.map((m) => <li key={m}>{m}</li>)}
                                  {p.faltantes.map((f) => <li key={f} className="sicam-faltante-linea">{f}</li>)}
                                </ul>
                              )}

                              {p.paginas.length > 0 && (() => {
                                const verOriginal = original.verDato({
                                  id: p.id,
                                  page: p.paginas[0],
                                  lineas: p.lineas,
                                  titulo: `SICAM ${formatearRangoMeses(p.desdeMes, p.hastaMes)}`,
                                })
                                if (!verOriginal) return null
                                return (
                                  <button
                                    type="button"
                                    className="justify-self-start text-xs font-semibold text-link underline"
                                    onClick={(e) => {
                                      e.preventDefault()
                                      verOriginal()
                                    }}
                                  >
                                    Ver en página {p.paginas.join(', ')}
                                  </button>
                                )
                              })()}
                            </div>
                          </label>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </div>
            )}

            {tab === 'revista' && (
              <div id={`${id}-panel-revista`} role="tabpanel" aria-labelledby={`${id}-tab-revista`} className="grid gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="m-0 text-sm text-slate-700">
                    Declaración de períodos, categorías y beneficios aplicados en SICAM. Editar un tramo leído lo marca como corregido.
                  </p>
                  <button type="button" className={secondaryButton + ' inline-flex items-center gap-1.5'} onClick={agregarTramoRevista}>
                    <Plus size={15} aria-hidden="true" /> Agregar tramo
                  </button>
                </div>

                {revista.length === 0 ? (
                  <p className="m-0 rounded-lg border border-dashed border-slate-300 px-4 py-3 text-sm text-slate-600">
                    Sin tramos en Situación de Revista. Podés sumar el PDF/foto arriba o agregar uno manualmente.
                  </p>
                ) : (
                  <div className="grid gap-3">
                    {revista.map((t, i) => (
                      <fieldset key={t.id} className="grid min-w-0 gap-3 rounded-lg border border-slate-200 bg-slate-50/40 p-3">
                        <legend className="px-1 text-xs font-bold text-slate-700">
                          Tramo {i + 1} · {t.origen === 'manual' ? 'Manual' : t.corregido ? 'Leído y corregido' : `Leído${t.page ? ` (pág. ${t.page})` : ''}`}
                        </legend>
                        <div className="grid min-w-0 gap-3 sm:grid-cols-2">
                          <CaseInput id={`${id}-rev-desde-${t.id}`} label="Desde (mes)" type="month" value={t.desde}
                            onChange={(desde) => editarTramoRevista(t.id, { desde })} />
                          <CaseInput id={`${id}-rev-hasta-${t.id}`} label="Hasta (mes)" type="month" value={t.hasta}
                            onChange={(hasta) => editarTramoRevista(t.id, { hasta })} />
                          <CaseSelect<string> id={`${id}-rev-cat-${t.id}`} label="Categoría / código" emptyLabel="Sin confirmar"
                            options={OPCIONES_CATEGORIA_SICAM} value={t.categoria}
                            onChange={(categoria) => editarTramoRevista(t.id, { categoria })} />
                          <CaseSelect<BeneficioSicam> id={`${id}-rev-ben-${t.id}`} label="Beneficio aplicado"
                            options={OPCIONES_BENEFICIO} value={t.beneficio}
                            onChange={(beneficio) => editarTramoRevista(t.id, { beneficio })} />
                        </div>
                        <button type="button" className={secondaryButton + ' justify-self-start inline-flex items-center gap-1.5'}
                          onClick={() => quitarTramoRevista(t.id)}>
                          <Trash2 size={14} aria-hidden="true" /> Quitar tramo {i + 1}
                        </button>
                      </fieldset>
                    ))}
                  </div>
                )}
              </div>
            )}

            {tab === 'pagos' && (
              <div id={`${id}-panel-pagos`} role="tabpanel" aria-labelledby={`${id}-tab-pagos`} className="grid gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="m-0 text-sm text-slate-700">
                    Contrastá el Detalle de Deuda y la Historia de Pagos. Los importes de deuda leídos no se guardan en el caso.
                  </p>
                  <button type="button" className={secondaryButton + ' inline-flex items-center gap-1.5'} onClick={agregarRegistroPago}>
                    <Plus size={15} aria-hidden="true" /> Agregar registro
                  </button>
                </div>

                {deudaOPagos.length === 0 ? (
                  <p className="m-0 rounded-lg border border-dashed border-slate-300 px-4 py-3 text-sm text-slate-600">
                    Sin registros de deuda ni pagos. Podés sumar el PDF/foto arriba o cargar un rango manualmente.
                  </p>
                ) : (
                  <div className="grid gap-3">
                    {deudaOPagos.map((r, i) => (
                      <fieldset key={r.id} className="grid min-w-0 gap-3 rounded-lg border border-slate-200 bg-slate-50/40 p-3">
                        <legend className="px-1 text-xs font-bold text-slate-700">
                          Registro {i + 1} · {r.origen === 'manual' ? 'Manual' : r.corregido ? 'Leído y corregido' : `Leído${r.page ? ` (pág. ${r.page})` : ''}`}
                        </legend>
                        <div className="grid min-w-0 gap-3 sm:grid-cols-2">
                          <CaseInput id={`${id}-pay-desde-${r.id}`} label="Desde (mes)" type="month" value={r.desde}
                            onChange={(desde) => editarRegistroPago(r.id, { desde })} />
                          <CaseInput id={`${id}-pay-hasta-${r.id}`} label="Hasta (mes)" type="month" value={r.hasta}
                            onChange={(hasta) => editarRegistroPago(r.id, { hasta })} />
                          <CaseSelect<EstadoPagoMes> id={`${id}-pay-estado-${r.id}`} label="Estado de pago / deuda"
                            options={OPCIONES_ESTADO_PAGO} value={r.estado}
                            onChange={(estado) => editarRegistroPago(r.id, { estado })} />
                          {r.estado === 'regularizado' && (
                            <CaseSelect<keyof typeof PLANES_MORATORIA_SICAM> id={`${id}-pay-plan-${r.id}`} label="Régimen del plan"
                              options={PLANES_MORATORIA_SICAM} value={r.plan ?? ''}
                              onChange={(plan) => editarRegistroPago(r.id, { plan: plan || undefined })} />
                          )}
                        </div>
                        {(r.saldoDeuda || r.pagoRegistrado) && (
                          <p className="m-0 text-xs text-slate-600 tabular-amount">
                            Referencia solo en pantalla (no se guarda):
                            {r.saldoDeuda ? ` saldo leído ${r.saldoDeuda}` : ''}
                            {r.pagoRegistrado ? ` pago leído ${r.pagoRegistrado}` : ''}
                          </p>
                        )}
                        <button type="button" className={secondaryButton + ' justify-self-start inline-flex items-center gap-1.5'}
                          onClick={() => quitarRegistroPago(r.id)}>
                          <Trash2 size={14} aria-hidden="true" /> Quitar registro {i + 1}
                        </button>
                      </fieldset>
                    ))}
                  </div>
                )}
              </div>
            )}

            {tab === 'catalogo' && (
              <div id={`${id}-panel-catalogo`} role="tabpanel" aria-labelledby={`${id}-tab-catalogo`} className="grid gap-3">
                <p className="historia-aviso m-0 text-sm" data-nivel="info">
                  <Info size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-slate-600" />
                  <span>{RESUMEN_COBERTURA_AUTONOMOS}</span>
                </p>
                <div className="sicam-catalogo-tabla-wrap">
                  <table className="sicam-catalogo-tabla text-sm">
                    <thead>
                      <tr>
                        <th>Esquema</th>
                        <th>Vigencia</th>
                        <th>Categorías</th>
                        <th>Cobertura de rentas al cese</th>
                        <th>Norma</th>
                      </tr>
                    </thead>
                    <tbody>
                      {ESQUEMAS_AUTONOMOS.map((e) => (
                        <tr key={e.id}>
                          <td className="font-semibold text-slate-950">{e.nombre}</td>
                          <td className="tabular-amount whitespace-nowrap">
                            {e.desde.slice(5, 7)}/{e.desde.slice(0, 4)} – {e.hasta ? `${e.hasta.slice(5, 7)}/${e.hasta.slice(0, 4)}` : 'Vigente'}
                          </td>
                          <td>{e.categorias}</td>
                          <td>{e.coberturaRenta}</td>
                          <td className="text-xs text-slate-700">{e.norma}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>

        <footer className="historia-dialog-footer grid gap-3">
          <div className="grid gap-2">
            <p className="m-0 text-xs text-slate-700">
              El caso guarda fechas, categoría, beneficio, estado de pago y referencias de página. Los archivos, importes de deuda y datos personales quedan solo en este equipo.
            </p>
            <label className="comparativo-opcion">
              <input
                type="checkbox"
                checked={revisado}
                disabled={propuestasElegidas.length === 0}
                onChange={(e) => setRevisado(e.target.checked)}
              />
              Revisé la Situación de Revista, los pagos y deudas, las categorías y las superposiciones. Entiendo que Iusia no infiere rentas de referencia sin fuente.
            </label>
          </div>

          <div className="historia-acciones w-full justify-end">
            <button type="button" className={secondaryButton} onClick={requestClose}>Cancelar</button>
            <button
              type="button"
              className="inicio-primario"
              disabled={!revisado || propuestasElegidas.length === 0 || closing}
              onClick={confirmar}
            >
              Agregar períodos elegidos ({propuestasElegidas.length})
            </button>
          </div>
        </footer>
      </div>
    </dialog>,
    document.body,
  )
}
