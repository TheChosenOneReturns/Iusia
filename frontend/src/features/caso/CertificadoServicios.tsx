import { FileCheck2, FileSearch, X } from 'lucide-react'
import { lazy, Suspense, useEffect, useId, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useVisor } from '../../components/documentos/useVisor'
import { ARCHIVOS_ACEPTADOS, useLectura, type Lectura } from '../../lib/documentos/useLectura'
import { formatIsoDate } from '../../lib/format'
import { useDialogExit } from '../../lib/useDialogExit'
import { CaseInput, CaseSelect, secondaryButton } from './CaseFields'
import { serviceTypes } from './caseLabels'
import type { ServiceInput } from './caseDraft'
import {
  coinciden, editado, fechas, leerCertificado, procedencia, superpuestos, textoFuente, valido,
  type Periodo, type Resolucion, type Servicio,
} from './certificados'

const Visor = lazy(() => import('../../components/documentos/VisorDeDocumento').then((m) => ({ default: m.VisorDeDocumento })))
const acciones = { conservar: 'Se conservó el servicio', usar: 'Se usaron las fechas certificadas', agregar: 'Se agregó un servicio separado' }
const vacia: Lectura = { lineas: [], paginas: [], problemas: [] }

export function FuenteServicio({ servicio }: { servicio: ServiceInput }) {
  const { origen, cotejos, inicial } = procedencia(servicio)
  const cambio = editado(servicio)
  return <div className="grid min-w-0 gap-1 text-xs text-slate-700">
    <span>{cambio && 'Edición manual · '}{textoFuente(origen)}</span>
    {cambio && valido(inicial) && <span>Período de origen · {fechas(inicial)}</span>}
    {!!cotejos.length && <details>
      <summary className="cursor-pointer font-semibold text-link">Ver cotejos con certificados ({cotejos.length})</summary>
      <ol className="m-0 grid gap-2 ps-4 pt-2">
        {cotejos.map((c, i) => <li key={i}>
          <strong>{acciones[c.accion]} · {formatIsoDate(c.fecha.slice(0, 10))}</strong>
          {c.anterior && <span className="block">Anterior · {fechas(c.anterior)} · {textoFuente(c.anterior.origen)}{c.anterior.editado && ' · Edición manual'}</span>}
          <span className="block">{textoFuente(c.certificado.origen)} · {fechas(c.certificado)}</span>
          {c.leido && <span className="block">Lectura antes de corregir · {fechas(c.leido)}</span>}
        </li>)}
      </ol>
    </details>}
  </div>
}

export interface CotejoServicios {
  filas: Servicio[]
  aplicar: (resolucion: Resolucion) => void
}

export function CertificadoServicios({ cotejo, disabled }: { cotejo: CotejoServicios; disabled?: boolean }) {
  const [lectura, revisar] = useState<Lectura>()
  const elegirArchivo = useRef<HTMLButtonElement>(null)
  const archivo = useRef<HTMLInputElement>(null)
  const { leer, leyendo, mensaje, setMensaje, error, reintentar, cancelar, olvidar } = useLectura(revisar)
  const cerrar = (estado: string) => {
    revisar(undefined)
    olvidar()
    setMensaje(estado)
    elegirArchivo.current?.focus()
  }
  return <section className="historia-compacta" aria-label="Certificación de servicios">
    <span className="historia-compacta-icono"><FileCheck2 size={17} aria-hidden="true" /></span>
    <div className="grid min-w-0 gap-1">
      <h3 className="m-0 text-sm font-semibold text-slate-950">Certificación de servicios</h3>
      <p className="m-0 text-xs text-slate-700">Compará un tramo con la carga. El PDF o la foto se lee en este equipo.</p>
      {mensaje && <span role="status" className="text-xs">{mensaje}</span>}
      {error && <span role="alert" className="text-sm text-danger">{error}</span>}
    </div>
    <div className="flex flex-wrap items-center gap-2">
      {leyendo ? <button type="button" className={secondaryButton} onClick={cancelar}>Cancelar lectura</button> : <>
        <input ref={archivo} type="file" className="hidden" tabIndex={-1} accept={ARCHIVOS_ACEPTADOS} aria-label="Archivo de certificación"
          onChange={(e) => { const archivos = Array.from(e.currentTarget.files ?? []); e.currentTarget.value = ''; leer(archivos) }} />
        <button ref={elegirArchivo} type="button" className={secondaryButton} disabled={disabled} onClick={() => archivo.current?.click()}>Elegir certificado</button>
        {reintentar && error && <button type="button" className={secondaryButton} disabled={disabled} onClick={reintentar}>Reintentar</button>}
        <button type="button" className="payment-ledger-ghost min-h-11" disabled={disabled} onClick={() => revisar(vacia)}>Transcribir tramo</button>
      </>}
    </div>
    {lectura && <DialogoCertificado lectura={lectura} cotejo={cotejo} cerrar={cerrar} />}
  </section>
}

export function DialogoCertificado({ lectura, cotejo, cerrar }: {
  lectura: Lectura; cotejo: CotejoServicios; cerrar: (estado: string) => void
}) {
  const { filas } = cotejo
  const [base] = useState(filas)
  const tramos = useMemo(() => leerCertificado(lectura.lineas), [lectura])
  const [indice, elegir] = useState(tramos.length === 1 ? '0' : tramos.length ? '' : 'manual')
  const leido = indice && indice !== 'manual' ? tramos[Number(indice)] : undefined
  const [periodo, editar] = useState<Periodo>(leido ?? { desde: '', hasta: '' })
  const [pagina, cambiarPagina] = useState(lectura.paginas.length > 1 ? '' : '1')
  const [destino, seleccionar] = useState(filas.length ? '' : 'nuevo')
  const [accion, decidir] = useState<Resolucion['accion']>()
  const [tipo, cambiarTipo] = useState<ServiceInput['tipo']>()
  const [aportes, cambiarAportes] = useState('')
  const [revisado, confirmar] = useState(false)
  const nuevo = destino === 'nuevo'
  const anterior = filas.find((f) => String(f.id) === destino)
  const igual = anterior && coinciden(anterior, periodo)
  const otros = filas.filter((s) => s !== anterior && superpuestos(s, periodo))
  const elegible = valido(periodo) && indice && (leido || pagina) && base === filas && (nuevo ? tipo && aportes : anterior && accion)
  const dialogo = useRef<HTMLDialogElement>(null)
  const titulo = useRef<HTMLHeadingElement>(null)
  const id = useId()
  const { closing, requestClose } = useDialogExit(dialogo, () => cerrar('Cotejo cancelado. Los servicios siguen sin cambios.'))
  const conArchivo = lectura.paginas.length > 0
  const ancho = typeof window.matchMedia === 'function' && window.matchMedia('(min-width: 62rem)').matches
  const original = useVisor(lectura, ancho && leido?.page === 1)
  useEffect(() => {
    const el = dialogo.current
    if (!el) return
    if (typeof el.showModal !== 'function') el.setAttribute('open', '')
    else if (!el.open) el.showModal()
    titulo.current?.focus()
  }, [])
  function reiniciar() {
    decidir(undefined)
    confirmar(false)
  }
  function guardar() {
    if (!elegible || !revisado || closing) return
    const resultado = nuevo ? 'agregar' : accion!
    cotejo.aplicar({
      accion: resultado, id: anterior?.id, periodo, leido,
      pagina: conArchivo ? leido?.page ?? Number(pagina) : undefined,
      nuevo: nuevo && tipo ? { tipo, con_aportes: aportes === 'si' } : undefined,
    })
    cerrar(acciones[resultado] + '. Tramo certificado del ' + fechas(periodo) + '.')
  }
  const opciones = Object.fromEntries(filas.map((s, i) => [String(s.id),
    'Servicio ' + (i + 1) + ' · ' + fechas(s) + ' · ' + (serviceTypes[s.tipo] ?? 'Tipo pendiente') + ' · ' + textoFuente(procedencia(s).origen)]))
  return createPortal(
    <dialog ref={dialogo} className="historia-dialog" aria-labelledby={id + '-titulo'} data-visor={original.visor ? '' : undefined}
      data-closing={closing || undefined} onCancel={(e) => { e.preventDefault(); requestClose() }}>
      <div className="historia-dialog-shell">
        <header className="historia-dialog-header">
          <div className="flex items-start justify-between gap-3">
            <div className="grid gap-1">
              <h3 ref={titulo} id={id + '-titulo'} tabIndex={-1} className="m-0 text-lg font-bold text-slate-950">Contrastar certificado</h3>
              <p className="m-0 text-sm text-slate-700">Revisá un tramo por vez. Las remuneraciones y el cese se conservan.</p>
            </div>
            <button type="button" className="historia-dialog-close" aria-label="Cerrar sin aplicar" onClick={requestClose}><X aria-hidden="true" size={18} /></button>
          </div>
          {conArchivo && <div className="historia-toolbar">
            <button type="button" className="historia-ver-original" aria-pressed={Boolean(original.visor)} onClick={original.alternar}>
              <FileSearch size={16} aria-hidden="true" /> {original.visor ? 'Ocultar el original' : 'Ver el original'}
            </button>
          </div>}
        </header>
        <div className="historia-dialog-partes">
          {original.visor && <Suspense fallback={<p className="visor-documento visor-aviso m-0">Abriendo el original…</p>}>
            <Visor paginas={lectura.paginas} pagina={original.visor.pagina} lugar={original.visor.lugar}
              enfocar={!ancho} onPagina={original.irA} onCerrar={original.cerrar} />
          </Suspense>}
          <div className="historia-dialog-body recibo-cuerpo">
            {lectura.problemas.map((p, i) => <p className="historia-aviso m-0" data-nivel="advertencia" key={i}>{p}</p>)}
            {conArchivo && !tramos.length && <p className="callout-banner is-warning m-0">No se reconoció un tramo completo. Transcribí ambas fechas mirando el original.</p>}
            {tramos.length > 0 && <CaseSelect<string> id={id + '-tramo'} label="Tramo del certificado" emptyLabel="Elegí un tramo"
              options={{ ...Object.fromEntries(tramos.map((t, i) => [i, fechas(t) + ' · pág. ' + t.page])), manual: 'Transcribir otro tramo' }}
              value={indice} onChange={(valor) => {
                const t = valor && valor !== 'manual' ? tramos[Number(valor)] : undefined
                elegir(valor)
                seleccionar(filas.length ? '' : 'nuevo')
                cambiarTipo(undefined)
                cambiarAportes('')
                cambiarPagina(lectura.paginas.length > 1 ? '' : '1')
                editar(t ?? { desde: '', hasta: '' })
                if (t) original.seguir({ ...t, id: valor, titulo: 'Tramo certificado' })
                reiniciar()
              }} />}
            {leido && <button type="button" className="justify-self-start text-sm font-semibold text-link underline"
              onClick={original.verDato({ ...leido, id: indice, titulo: 'Tramo certificado' })}>Ver fechas en la página {leido.page}</button>}
            {indice === 'manual' && lectura.paginas.length > 1 && <CaseSelect<string> id={id + '-pagina'} label="Página de origen" emptyLabel="Elegí la página del tramo" value={pagina}
              options={Object.fromEntries(lectura.paginas.map((_, i) => [i + 1, 'Página ' + (i + 1)]))}
              onChange={(v) => { cambiarPagina(v); if (v) original.irA(Number(v)); reiniciar() }} />}
            {indice && <>
              <div className="grid min-w-0 gap-2 sm:grid-cols-2">
                <CaseInput id={id + '-desde'} label="Certificado desde" type="date" value={periodo.desde}
                  onChange={(desde) => { editar({ ...periodo, desde }); reiniciar() }} />
                <CaseInput id={id + '-hasta'} label="Certificado hasta" type="date" value={periodo.hasta}
                  error={periodo.desde && periodo.hasta && !valido(periodo) ? 'Revisá las fechas y su orden.' : undefined}
                  onChange={(hasta) => { editar({ ...periodo, hasta }); reiniciar() }} />
              </div>
              {filas.length > 0 && <CaseSelect<string> id={id + '-destino'} label="Servicio a contrastar" value={destino}
                emptyLabel="Elegí el vínculo que corresponde" options={{ ...opciones, nuevo: 'Es un servicio distinto' }}
                onChange={(v) => { seleccionar(v); reiniciar() }} />}
              {anterior && <>
                <div className="recibo-detalle grid gap-2 text-sm">
                  <strong>{igual ? 'Las fechas coinciden' : 'Las fechas son distintas'}</strong>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <div><strong>Caso</strong><p className="tabular-amount m-0">{fechas(anterior)}</p><FuenteServicio servicio={anterior} /></div>
                    <div><strong>Certificado</strong><p className="tabular-amount m-0">{fechas(periodo)}</p>
                      <span className="text-xs">{leido ? 'Pág. ' + leido.page : 'Transcripción manual'}</span></div>
                  </div>
                  {valido(anterior) && valido(periodo) && !superpuestos(anterior, periodo) &&
                    <strong>Los tramos no comparten ningún día. Comprobá si corresponde a otro vínculo.</strong>}
                  <span>Se mantienen el tipo de servicio, la caja, el régimen y la condición de aportes. Revisalos por separado si también difieren.</span>
                </div>
                <fieldset className="grid min-w-0 gap-2">
                  <legend className="mb-1 text-sm font-semibold">Qué querés conservar</legend>
                  {(['conservar', 'usar'] as const).map((opcion) => <label key={opcion} className="comparativo-opcion">
                    <input type="radio" name={id} checked={accion === opcion} onChange={() => { decidir(opcion); confirmar(false) }} />
                    <span>{opcion === 'conservar' ? 'Conservar el servicio cargado' : 'Usar las fechas del certificado'}</span>
                  </label>)}
                </fieldset>
              </>}
              {nuevo && <div className="grid gap-2 sm:grid-cols-2">
                <CaseSelect id={id + '-tipo'} label="Tipo del nuevo servicio" value={tipo ?? ''} emptyLabel="Elegí el tipo" options={serviceTypes}
                  onChange={(v) => { cambiarTipo(v || undefined); reiniciar() }} />
                <CaseSelect id={id + '-aportes'} label="Aportes del nuevo servicio" value={aportes} emptyLabel="Revisá los aportes"
                  options={{ si: 'Con aportes', no: 'Sin aportes' }} onChange={(v) => { cambiarAportes(v); reiniciar() }} />
              </div>}
              {otros.length > 0 && <div className="callout-banner is-warning m-0 text-sm">
                <strong>Hay otros servicios en esas fechas</strong>
                <ul className="m-0 ps-5">{otros.map((s) => <li key={s.id}>{fechas(s)} · {textoFuente(procedencia(s).origen)}</li>)}</ul>
                Comprobá si son vínculos distintos. El solapamiento por sí solo no indica un duplicado.
              </div>}
              {base !== filas && <p role="alert" className="callout-banner is-danger m-0">La carga cambió. Cancelá y volvé a comparar.</p>}
              <p className="m-0 text-xs text-slate-700">El caso guarda fechas, referencias de origen y tu decisión. El archivo queda en este equipo.</p>
              <label className="comparativo-opcion">
                <input type="checkbox" checked={revisado} disabled={!elegible} onChange={(e) => confirmar(e.target.checked)} />
                Revisé la persona, el empleador, las fechas, las interrupciones y el carácter de las tareas.
              </label>
            </>}
          </div>
        </div>
        <footer className="historia-dialog-footer">
          <div className="historia-acciones justify-end">
            <button type="button" className={secondaryButton} onClick={requestClose}>Cancelar</button>
            <button type="button" className="inicio-primario" disabled={!elegible || !revisado || closing} onClick={guardar}>
              {nuevo ? 'Agregar servicio' : 'Confirmar cotejo'}
            </button>
          </div>
        </footer>
      </div>
    </dialog>, document.body,
  )
}
