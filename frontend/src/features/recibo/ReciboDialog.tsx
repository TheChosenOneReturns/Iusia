import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Check, FileSearch, Plus, Trash2, TriangleAlert, X } from 'lucide-react'
import { lazy, Suspense, useEffect, useId, useRef, useState } from 'react'
import { apiClient } from '../../api/client'
import { useVisor } from '../../components/documentos/useVisor'
import { VerEnElOriginal } from '../../components/documentos/VerEnElOriginal'
import { CodigoSolicitud } from '../../components/ui/CodigoSolicitud'
import { CriteriosAplicados } from '../../components/ui/CriteriosAplicados'
import { StepTraceList } from '../../components/ui/TraceabilityPrimitives'
import type { Lectura } from '../../lib/documentos/useLectura'
import { mensajeLegible } from '../../lib/erroresDelMotor'
import { formatPeriodo, formatPesos } from '../../lib/format'
import { useDialogExit } from '../../lib/useDialogExit'
import { origenRecibo, type ProcedenciaCobro } from '../liquidacion/procedenciaCobros'
import { CaseInput, CaseSelect, secondaryButton } from '../caso/CaseFields'
import {
  choqueCon, destinos, filaVacia, parseRecibo,
  type DestinoElegible, type FilaRecibo, type HaberCobrado, type ReciboDraft, type ReciboResultado, type ReciboSolicitud,
} from './reciboDraft'

const VisorDeDocumento = lazy(() => import('../../components/documentos/VisorDeDocumento').then((m) => ({ default: m.VisorDeDocumento })))

const signos = { suma: 'Suma', resta: 'Resta' }
const ESPERA_MS = 450

/** El mismo valor, cuando deja de cambiar: no se consulta la API en cada tecla. */
function useQuieto<T>(valor: T, clave: string) {
  const [quieto, setQuieto] = useState(valor)
  const ultimo = useRef(valor)
  ultimo.current = valor
  useEffect(() => {
    const espera = window.setTimeout(() => setQuieto(ultimo.current), ESPERA_MS)
    return () => window.clearTimeout(espera)
  }, [clave])
  return quieto
}

async function consultar(body: ReciboSolicitud) {
  const { data, error } = await apiClient.POST('/v1/recibo', { body })
  return { data, error }
}

/**
 * Revisar un recibo contra el original (E2-02): a la izquierda la página y a la derecha los conceptos. La primera
 * consulta a la API la pide la persona, después de mirar qué renglones se leyeron; desde ahí, cada corrección se
 * vuelve a controlar sola. Nada entra a los haberes percibidos hasta confirmar.
 */
export function ReciboDialog({ inicial, lectura, avisos, existentes, periodoAlta, onSumar, onCerrar, enLote }: {
  inicial: ReciboDraft
  /** Sin lectura, es la carga a mano. */
  lectura?: Lectura
  avisos: readonly string[]
  existentes: readonly { periodo: string; monto: string; suplemento?: string; subsidios?: string }[]
  periodoAlta?: string
  onSumar: (cobrado: HaberCobrado, origen: ProcedenciaCobro) => void
  onCerrar: () => void
  enLote?: { referencia: string; omitir: () => void; resultado?: ReciboResultado | null }
}) {
  const [draft, setDraft] = useState(inicial)
  const [consultado, setConsultado] = useState(Boolean(enLote?.resultado))
  const [intentado, setIntentado] = useState(false)
  const [comparado, setComparado] = useState(false)
  const siguienteId = useRef(Math.max(-1, ...inicial.filas.map(({ id }) => id)) + 1)
  const dialog = useRef<HTMLDialogElement>(null)
  const titulo = useRef<HTMLHeadingElement>(null)
  const { closing, requestClose } = useDialogExit(dialog, onCerrar)
  const id = useId()
  const paginas = lectura?.paginas ?? []
  const ancho = typeof window.matchMedia === 'function' && window.matchMedia('(min-width: 62rem)').matches
  const original = useVisor({ lineas: lectura?.lineas ?? [], paginas }, ancho)

  const { body, errores } = parseRecibo(draft)
  const firma = JSON.stringify(body ?? null)
  const quieto = useQuieto(body, firma)
  const consulta = useQuery({
    queryKey: ['recibo', quieto],
    queryFn: () => consultar(quieto!),
    initialData: enLote?.resultado && draft === inicial ? { data: enLote.resultado, error: undefined } : undefined,
    enabled: consultado && quieto !== undefined,
    placeholderData: keepPreviousData,
    staleTime: Infinity,
    gcTime: 0,
    retry: false,
  })
  // Lo que se ve tiene que ser la respuesta a lo que está cargado, no a lo de hace un momento.
  const alDia = consultado && body !== undefined && JSON.stringify(quieto ?? null) === firma && !consulta.isFetching && !consulta.isPlaceholderData
  const resultado = consultado && body ? consulta.data?.data : undefined
  const errorApi = alDia ? consulta.data?.error : undefined
  const sinConexion = consultado && consulta.isError
  const cobrado = alDia ? resultado?.cobrado : undefined
  const pendientes = resultado?.a_confirmar ?? []
  const choque = cobrado && choqueCon(existentes, cobrado)
  const mes = cobrado && formatPeriodo(cobrado.periodo)
  const admiteCambio = !choque || choque.tipo === 'distinto'
  const otroPeriodo = alDia && resultado && (resultado.periodo !== body?.periodo || (cobrado && cobrado.periodo !== body?.periodo))
  const omitir = enLote && choque && !otroPeriodo ? enLote.omitir : undefined
  const volver = enLote ? 'Volver al lote' : 'Cancelar'
  const accionSecundaria = !choque || otroPeriodo ? volver
    : choque.tipo === 'distinto' ? 'Conservar lo cargado' : omitir ? 'Omitir recibo' : 'Cerrar'
  const puedeSumar = Boolean(!closing && cobrado && !otroPeriodo && admiteCambio && (pendientes.length === 0 || comparado))

  useEffect(() => {
    const elemento = dialog.current
    if (!elemento) return
    if (typeof elemento.showModal === 'function') {
      if (!elemento.open) elemento.showModal()
    } else {
      elemento.setAttribute('open', '')
    }
    titulo.current?.focus()
  }, [])

  const editar = (cambio: Partial<ReciboDraft>) => {
    setDraft((actual) => ({ ...actual, ...cambio }))
    setComparado(false)
  }
  const editarFila = (fila: FilaRecibo, cambio: Partial<FilaRecibo>) =>
    editar({ filas: draft.filas.map((otra) => (otra.id === fila.id ? { ...otra, ...cambio } : otra)) })

  function clasificar() {
    setIntentado(true)
    if (!body) {
      window.setTimeout(() => dialog.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus())
      return
    }
    setConsultado(true)
  }

  const dato = (fila: FilaRecibo) => ({
    id: `c-${fila.id}`, titulo: fila.descripcion || 'Concepto', page: fila.page ?? 0, lineas: fila.lineas ?? [],
  })
  const error = (campo: string) => (intentado ? errores[campo] : undefined)

  return (
    <dialog ref={dialog} className="historia-dialog" aria-labelledby={id + '-titulo'} data-visor={original.visor ? '' : undefined}
      data-closing={closing || undefined} onCancel={(event) => { event.preventDefault(); requestClose() }}>
      <div className="historia-dialog-shell">
        <header className="historia-dialog-header">
          <div className="flex items-start justify-between gap-3">
            <div className="grid gap-0.5">
              <h4 id={id + '-titulo'} ref={titulo} tabIndex={-1} className="m-0 text-lg font-bold text-slate-950">Revisar el recibo</h4>
              {enLote && <p className="m-0 text-sm font-semibold text-slate-900">{enLote.referencia}</p>}
              <p className="m-0 text-sm text-slate-700">
                {lectura ? 'Compará cada renglón con el original y corregí lo que esté mal leído.' : 'Cargá los renglones como figuran en el recibo, sin los totales.'}
              </p>
            </div>
            <button type="button" className="historia-dialog-close" onClick={requestClose} aria-label="Cerrar sin sumar">
              <X aria-hidden="true" size={18} strokeWidth={1.9} />
            </button>
          </div>
          {paginas.length > 0 && (
            <div className="historia-toolbar">
              <button type="button" className="historia-ver-original" aria-pressed={Boolean(original.visor)} onClick={original.alternar}>
                <FileSearch aria-hidden="true" size={15} strokeWidth={1.9} /> {original.visor ? 'Ocultar el original' : 'Ver el original'}
              </button>
            </div>
          )}
        </header>

        <div className="historia-dialog-partes">
          {original.visor && (
            <Suspense fallback={<p role="status" className="visor-documento visor-aviso m-0">Abriendo el original…</p>}>
              <VisorDeDocumento paginas={paginas} pagina={original.visor.pagina} lugar={original.visor.lugar}
                enfocar={!ancho} onPagina={original.irA} onCerrar={original.cerrar} />
            </Suspense>
          )}
          <div className="historia-dialog-body recibo-cuerpo">
            {avisos.map((aviso) => (
              <p key={aviso} className="historia-aviso m-0 text-sm" data-nivel="advertencia">{aviso}</p>
            ))}
            <div className="grid min-w-0 gap-4 sm:grid-cols-2">
              <CaseInput id="recibo-periodo" label="Mes del recibo" type="month" required value={draft.periodo}
                error={error('periodo')} onChange={(periodo) => editar({ periodo })} />
              <CaseInput id="recibo-neto" label="Neto a cobrar" inputMode="decimal" value={draft.neto}
                hint="El que dice el recibo: con él se controla la lectura." error={error('neto')} onChange={(neto) => editar({ neto })} />
            </div>

            <section aria-labelledby={id + '-conceptos'} className="grid min-w-0 gap-2.5">
              <h5 id={id + '-conceptos'} className="m-0 text-sm font-bold text-slate-900">Conceptos</h5>
              {error('conceptos') && <p className="m-0 text-sm font-medium text-rose-900">{error('conceptos')}</p>}
              <ul role="list" className="recibo-filas">
                {draft.filas.map((fila, i) => {
                  const leida = resultado?.conceptos[i]
                  // La respuesta puede ser de antes de agregar o quitar un renglón: se muestra solo si es de este.
                  const clasificada = leida && leida.descripcion === fila.descripcion.trim() ? leida : undefined
                  const pendiente = clasificada?.destino === 'sin_clasificar'
                  const n = i + 1
                  return (
                    <li key={fila.id} className="recibo-fila" data-pendiente={pendiente || undefined}
                      data-elegida={original.visor?.id === `c-${fila.id}` || undefined}
                      onFocus={() => { if (fila.page) original.seguir(dato(fila)) }}>
                      <fieldset className="recibo-campos">
                        <legend className="sr-only">Concepto {n}</legend>
                        <CaseInput id={`recibo-concepto-${fila.id}`} label={`Concepto ${n}`} value={fila.descripcion}
                          error={error(`conceptos.${i}.descripcion`)} onChange={(descripcion) => editarFila(fila, { descripcion })} />
                        <CaseInput id={`recibo-importe-${fila.id}`} label={`Importe ${n}`} inputMode="decimal" value={fila.monto}
                          error={error(`conceptos.${i}.monto`)} onChange={(monto) => editarFila(fila, { monto })} />
                        <CaseSelect id={`recibo-signo-${fila.id}`} label={`En el recibo ${n}`} options={signos} value={fila.signo}
                          onChange={(signo) => editarFila(fila, { signo })} />
                        {consultado && (
                          <CaseSelect<DestinoElegible> id={`recibo-destino-${fila.id}`} label={`Va a ${n}`} options={destinos}
                            emptyLabel={pendiente ? 'Elegí adónde va' : 'Como lo propone Iusia'}
                            value={fila.destino || (clasificada && !pendiente ? clasificada.destino : '')}
                            onChange={(destino) => editarFila(fila, { destino })} />
                        )}
                      </fieldset>
                      <div className="recibo-pie">
                        <p className="m-0 text-xs text-slate-700">
                          {pendiente && <TriangleAlert aria-hidden="true" size={13} className="recibo-alerta" />}
                          {clasificada?.motivo ?? fila.aviso ?? ''}
                          {clasificada?.norma && <span className="recibo-norma"> {clasificada.norma}</span>}
                        </p>
                        <span className="recibo-acciones">
                          {fila.page !== undefined && (
                            <VerEnElOriginal pagina={fila.page} elegido={original.visor?.id === `c-${fila.id}`}
                              dato={`${fila.descripcion || `concepto ${n}`}, importe ${fila.monto}`} onVer={original.verDato(dato(fila))} />
                          )}
                          <button type="button" className="recibo-quitar" aria-label={`Quitar el concepto ${n}${fila.descripcion ? `, ${fila.descripcion}` : ''}`}
                            onClick={() => editar({ filas: draft.filas.filter((otra) => otra.id !== fila.id) })}>
                            <Trash2 aria-hidden="true" size={14} /> Quitar
                          </button>
                        </span>
                      </div>
                    </li>
                  )
                })}
              </ul>
              <button type="button" className={secondaryButton + ' inline-flex items-center gap-2 justify-self-start'}
                onClick={() => editar({ filas: [...draft.filas, filaVacia(siguienteId.current++)] })}>
                <Plus aria-hidden="true" size={16} /> Agregar un renglón
              </button>
            </section>

            {resultado && (
              <details className="recibo-detalle">
                <summary>Cómo se arma y qué queda afuera</summary>
                <div className="grid min-w-0 gap-3 pt-3">
                  {resultado.advertencias.map((aviso) => <p key={aviso} className="m-0 text-sm text-slate-700">{aviso}</p>)}
                  <StepTraceList steps={resultado.trazabilidad} label="Cómo se arma el haber cobrado" />
                  <CriteriosAplicados criterios={resultado.criterios} />
                </div>
              </details>
            )}
          </div>
        </div>

        <footer className="historia-dialog-footer grid gap-2.5">
          <div role="status" className="recibo-estado" data-ocupado={(consultado && Boolean(body) && !alDia && !sinConexion) || undefined}>
            {otroPeriodo && <p role="alert" className="callout-banner is-danger m-0">
              El resultado corresponde a otro período. Revisá el mes antes de continuar.
            </p>}
            {!consultado && (
              <p className="m-0 text-sm text-slate-700">
                Para clasificarlos, Iusia envía a su servidor solo los conceptos, el mes y el neto. El archivo, el nombre y el CUIL no salen del navegador.
              </p>
            )}
            {consultado && !body && <p className="m-0 text-sm font-semibold text-rose-900">Completá los datos marcados para volver a clasificar.</p>}
            {sinConexion && <p className="m-0 text-sm font-semibold text-rose-900">No pudimos clasificar los conceptos. Verificá la conexión y volvé a intentar.</p>}
            {errorApi && (
              <>
                <p className="m-0 text-sm font-semibold text-rose-900">{mensajeLegible(errorApi.mensaje)}</p>
                <CodigoSolicitud error={errorApi} />
              </>
            )}
            {cobrado && (
              <p className="recibo-total m-0">
                <span>Haber cobrado en {mes}</span>
                <strong className="tabular-amount">{formatPesos(cobrado.monto)}</strong>
                {cobrado.suplemento !== undefined && <span>más {formatPesos(cobrado.suplemento)} de suplemento</span>}
                {cobrado.subsidios !== undefined && <span>más {formatPesos(cobrado.subsidios)} de bono</span>}
              </p>
            )}
            {resultado && resultado.control_neto?.coincide && alDia && (
              <p className="recibo-control m-0"><Check aria-hidden="true" size={15} /> Los importes dan el neto del recibo: {formatPesos(resultado.control_neto.informado)}.</p>
            )}
            {alDia && pendientes.length > 0 && (
              <div className="grid gap-1">
                <p className="m-0 text-sm font-semibold text-slate-900">{cobrado ? 'Antes de sumarlo' : 'Falta resolver'}</p>
                <ul className="recibo-pendientes">{pendientes.map((texto) => <li key={texto}>{texto}</li>)}</ul>
              </div>
            )}
            {cobrado && periodoAlta && cobrado.periodo < periodoAlta && (
              <p className="m-0 text-sm text-slate-700">{mes} es anterior al alta del beneficio ({formatPeriodo(periodoAlta)}): la liquidación empieza en el alta.</p>
            )}
            {enLote && choque && !otroPeriodo && <p className="m-0 text-sm">
              Si son pagos complementarios, omití los recibos de ese mes y revisá cómo corresponde cargarlos.
            </p>}
            {choque?.tipo === 'igual' && <p className="m-0 text-sm font-semibold">{mes} ya está cargado con los mismos importes.</p>}
            {choque?.tipo === 'varios' && (
              <p className="callout-banner is-warning m-0">
                Hay {choque.cantidad} filas para {mes}. Revisalas en Haberes percibidos antes de importar este recibo. Se conservan todas.
              </p>
            )}
            {choque?.tipo === 'distinto' && (
              <div className="grid gap-1 text-sm">
                <p className="m-0 font-semibold">Si reemplazás {mes}, cambian estos importes</p>
                <ul className="recibo-pendientes tabular-amount">
                  {choque.cambios.map(({ campo, antes, ahora }) => (
                    <li key={campo}>
                      <strong>{nombresDeImporte[campo]}</strong> · Cargado {formatoLibre(antes)} · Recibo {formatoLibre(ahora)}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {cobrado && pendientes.length > 0 && admiteCambio && (
              <label className="inline-flex min-h-9 items-center gap-2 text-sm font-semibold">
                <input type="checkbox" className="size-4 accent-accent" checked={comparado} onChange={(event) => setComparado(event.target.checked)} />
                Comparé los importes con el recibo
              </label>
            )}
          </div>
          <div className="historia-acciones justify-end">
            <button type="button" className={secondaryButton} onClick={omitir ?? requestClose}>
              {accionSecundaria}
            </button>
            {!consultado || sinConexion ? (
              <button type="button" className="inicio-primario" onClick={() => (sinConexion ? void consulta.refetch() : clasificar())}>
                {sinConexion ? 'Volver a intentar' : 'Clasificar los conceptos'}
              </button>
            ) : admiteCambio && (
              <button type="button" className="inicio-primario" disabled={!puedeSumar} onClick={() => {
                if (cobrado && resultado && puedeSumar) onSumar(cobrado, origenRecibo(draft, resultado, draft !== inicial, Boolean(choque)))
              }}>
                {choque ? `Reemplazar ${mes}` : enLote ? 'Confirmar para el lote' : 'Sumar a los haberes percibidos'}
              </button>
            )}
          </div>
        </footer>
      </div>
    </dialog>
  )
}

const nombresDeImporte = { monto: 'Haber', suplemento: 'Suplemento', subsidios: 'Bono o subsidio' }
function formatoLibre(monto?: string) {
  if (!monto) return 'sin importe'
  return /^-?\d+\.\d{2}$/.test(monto) ? formatPesos(monto) : 'importe inválido'
}
