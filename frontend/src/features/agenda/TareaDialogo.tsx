import { CalendarDays, ChevronDown } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Dialogo } from '../../components/ui/Dialogo'
import { useSession } from '../../lib/casos/session'
import { CasosError, type CambiosDeTarea, type OrigenFecha, type Tarea, type VencimientoEntrada } from '../../lib/casos/types'
import { origenes } from './textos'

type Citado = { id: string; nombre: string }
type Campo = 'caso' | 'titulo' | 'fecha' | 'origen'

const control = 'wizard-control min-h-11 w-full min-w-0 rounded-md border px-3 py-2 text-base font-normal text-slate-950'

function Rotulo({ para, children, opcional, problema }: { para: string; children: [string, ReactNode]; opcional?: boolean; problema?: string }) {
  const [texto, campo] = children
  return (
    <div className="grid content-start gap-1 text-sm font-semibold text-slate-800">
      <label htmlFor={para}>{texto}{opcional && <span className="font-normal text-slate-600"> (opcional)</span>}</label>
      {campo}
      {problema && <span id={`${para}-problema`} className="text-sm font-normal text-rose-800">{problema}</span>}
    </div>
  )
}

function Desplegable({ children }: { children: ReactNode }) {
  return <span className="campo-desplegable">{children}<ChevronDown aria-hidden="true" size={17} className="campo-desplegable-chevron" /></span>
}

/**
 * Alta y edición de una tarea (E4-04, DESIGN.md §21.1bb). La fecha la escribe la persona y siempre dice de dónde
 * sale: Iusia no calcula ni propone plazos. Solo se ofrece como responsable a quien puede ver el caso.
 */
export function TareaDialogo({ tarea, revision = tarea?.tipo === 'revision', caso, hoy, onListo, onConflicto, onClose }: {
  /** Sin tarea, es una nueva. */
  tarea?: Tarea
  /** Una nueva puede ser un pedido de revisión (E4-05). El tipo no cambia después. */
  revision?: boolean
  /** Sin caso ni tarea, se elige entre los que la persona puede cambiar. */
  caso?: Citado
  hoy: string
  onListo: (tarea: Tarea) => void
  /** Otra persona la cambió o la borró: la lista tiene que volver a traerse. */
  onConflicto: () => void
  onClose: () => void
}) {
  const { conSesion, sesion } = useSession()
  const fijo = tarea?.caso ?? caso
  const [casos, setCasos] = useState<Citado[]>()
  const [casoId, setCasoId] = useState(fijo?.id ?? '')
  const [titulo, setTitulo] = useState(tarea?.titulo ?? (revision ? 'Revisar el cálculo' : ''))
  const [nota, setNota] = useState(tarea?.nota ?? '')
  const [responsable, setResponsable] = useState(tarea?.responsable?.id ?? '')
  const [fecha, setFecha] = useState(tarea?.vencimiento?.fecha ?? '')
  const [origen, setOrigen] = useState<OrigenFecha | ''>(tarea?.vencimiento?.origen ?? '')
  const [detalle, setDetalle] = useState(tarea?.vencimiento?.detalle ?? '')
  const [personas, setPersonas] = useState<{ de: string; lista: Citado[]; reservado: boolean }>()
  const [problemas, setProblemas] = useState<Partial<Record<Campo, string>>>({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const campoFecha = useRef<HTMLInputElement>(null)
  const eligeCaso = !fijo
  const nueva = !tarea
  const actual = tarea?.responsable
  const yo = sesion?.usuario.id

  useEffect(() => {
    if (!eligeCaso) return
    let vigente = true
    conSesion((repo) => repo.casos.listar()).then(
      (lista) => { if (vigente) setCasos(lista.filter(({ permisos }) => permisos.editar).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))) },
      (problem: unknown) => { if (vigente) setError(problem instanceof Error ? problem.message : 'No pudimos traer los casos.') },
    )
    return () => { vigente = false }
  }, [conSesion, eligeCaso])

  useEffect(() => {
    if (!casoId) return
    let vigente = true
    conSesion((repo) => Promise.all([repo.casos.accesos(casoId), repo.estudio.integrantes()])).then(
      ([{ reservado, responsable: lleva, accesos }, integrantes]) => {
        if (!vigente) return
        const lista: Citado[] = integrantes.filter(({ id, rol }) => !reservado || rol === 'titular' || id === lleva.id || accesos.some(({ usuario }) => usuario.id === id))
        // Una tarea hecha conserva a su responsable aunque ya no vea el caso.
        if (actual && !lista.some(({ id }) => id === actual.id)) lista.push(actual)
        setPersonas({ de: casoId, lista, reservado })
        // Una tarea nueva es, en principio, de quien lleva el caso; una revisión, de la otra persona si hay una sola.
        // Se puede cambiar o dejar sin nadie.
        const otras = lista.filter(({ id }) => id !== yo)
        if (nueva) setResponsable(!revision ? lleva.id : otras.length === 1 ? otras[0].id : '')
      },
      (problem: unknown) => { if (vigente) setError(problem instanceof Error ? problem.message : 'No pudimos traer a las personas del estudio.') },
    )
    return () => { vigente = false }
  }, [conSesion, casoId, nueva, actual, revision, yo])

  const listas = personas?.de === casoId ? personas : undefined

  function revisar(): Partial<Record<Campo, string>> {
    const sinTerminar = campoFecha.current && !campoFecha.current.validity.valid
    return {
      ...(casoId ? {} : { caso: 'Elegí el caso.' }),
      ...(titulo.trim() ? {} : { titulo: revision ? 'Escribí qué hay que revisar.' : 'Escribí qué hay que hacer.' }),
      ...(sinTerminar ? { fecha: 'Revisá la fecha: falta algo.' } : {}),
      ...(fecha && !origen ? { origen: 'Elegí de dónde sale la fecha.' } : {}),
    }
  }

  async function guardar(event: FormEvent<HTMLFormElement>, cerrar: () => void) {
    event.preventDefault()
    if (busy) return
    const encontrados = revisar()
    setProblemas(encontrados)
    const primero = Object.keys(encontrados)[0]
    if (primero) return document.getElementById(`tarea-${primero}`)?.focus()
    if (!listas) return
    const vencimiento: VencimientoEntrada | null = fecha && origen ? { fecha, origen, ...(detalle.trim() ? { detalle: detalle.trim() } : {}) } : null
    const escrito = { titulo: titulo.trim(), nota: nota.trim() || null, responsable_id: responsable || null, vencimiento }
    setBusy(true)
    setError('')
    try {
      const lista = await conSesion((repo) => {
        if (!tarea) {
          const datos = Object.fromEntries(Object.entries(escrito).filter(([, valor]) => valor !== null))
          return repo.tareas.crear(casoId, { ...datos, ...(revision ? { tipo: 'revision' } : {}), titulo: escrito.titulo })
        }
        const antes = tarea.vencimiento
        const misma = antes ? antes.fecha === vencimiento?.fecha && antes.origen === vencimiento.origen && (antes.detalle ?? '') === (vencimiento.detalle ?? '') : !vencimiento
        const cambios: CambiosDeTarea = {
          ...(escrito.titulo !== tarea.titulo ? { titulo: escrito.titulo } : {}),
          ...(escrito.nota !== (tarea.nota ?? null) ? { nota: escrito.nota } : {}),
          ...(escrito.responsable_id !== (tarea.responsable?.id ?? null) ? { responsable_id: escrito.responsable_id } : {}),
          ...(misma ? {} : { vencimiento }),
        }
        return Object.keys(cambios).length ? repo.tareas.modificar(tarea.id, { cambios, version: tarea.version }) : Promise.resolve(tarea)
      })
      onListo(lista)
      cerrar()
    } catch (problem) {
      const cambio = tarea && problem instanceof CasosError && ['CONFLICTO', 'NO_ENCONTRADO'].includes(problem.codigo)
      setError(cambio
        ? problem.codigo === 'CONFLICTO' ? 'Otra persona cambió esta tarea mientras la editabas. No se guardó nada: cerrá, mirá cómo quedó y volvé a editarla.' : 'Esta tarea ya no está: la borraron o dejaste de ver el caso.'
        : problem instanceof Error ? problem.message : 'No pudimos guardar la tarea.')
      if (cambio) onConflicto()
    } finally {
      setBusy(false)
    }
  }

  const limpiar = (campo: Campo) => setProblemas((antes) => ({ ...antes, [campo]: undefined }))
  const estado = (campo: Campo) => ({ 'aria-invalid': Boolean(problemas[campo]), 'aria-describedby': problemas[campo] ? `tarea-${campo}-problema` : undefined })

  return (
    <Dialogo id="tarea-dialogo" ancho onClose={onClose}>
      {(cerrar) => (
        <form method="dialog" noValidate className="grid gap-4" onSubmit={(event) => void guardar(event, cerrar)}>
          <div className="flex items-center gap-2.5">
            <span className="surface-icon"><CalendarDays aria-hidden="true" size={18} strokeWidth={1.75} /></span>
            <h2 id="tarea-dialogo-titulo" className="surface-heading m-0">{revision ? nueva ? 'Pedir una revisión' : 'Editar el pedido de revisión' : nueva ? 'Nueva tarea' : 'Editar tarea'}</h2>
          </div>
          <p id="tarea-dialogo-detalle" className="m-0 text-sm text-slate-700">
            {fijo && <>Caso: <strong>{fijo.nombre}</strong>. </>}
            {revision
              ? 'Le llega como una tarea de la agenda. Al completarla queda quién lo revisó y cuándo. No bloquea el caso ni valida el cálculo.'
              : 'Iusia no calcula plazos: la fecha la ponés vos, y queda tu nombre y de dónde sale.'}
          </p>
          {eligeCaso && (
            <Rotulo para="tarea-caso" problema={problemas.caso}>{['Caso', (
              <Desplegable key="caso">
                <select id="tarea-caso" value={casoId} disabled={!casos} {...estado('caso')} onChange={(event) => { setCasoId(event.target.value); limpiar('caso') }} className={control}>
                  <option value="">{casos?.length === 0 ? 'No hay casos que puedas cambiar' : 'Elegí el caso'}</option>
                  {casos?.map(({ id, nombre }) => <option key={id} value={id}>{nombre}</option>)}
                </select>
              </Desplegable>
            )]}</Rotulo>
          )}
          <Rotulo para="tarea-titulo" problema={problemas.titulo}>{[revision ? 'Qué hay que revisar' : 'Qué hay que hacer', (
            <input key="titulo" id="tarea-titulo" type="text" required maxLength={200} autoComplete="off" value={titulo} {...estado('titulo')}
              onChange={(event) => { setTitulo(event.target.value); limpiar('titulo') }} className={control} />
          )]}</Rotulo>
          <div className="cliente-campos">
            <Rotulo para="tarea-fecha" opcional problema={problemas.fecha}>{['Vence el', (
              // El calendario propio se dibuja fuera del diálogo y quedaría detrás: acá va el del navegador.
              <input key="fecha" ref={campoFecha} id="tarea-fecha" type="date" min="2000-01-01" max="2100-12-31" value={fecha} {...estado('fecha')}
                onChange={(event) => { setFecha(event.target.value); limpiar('fecha'); limpiar('origen') }} className={control} />
            )]}</Rotulo>
            {listas && listas.lista.length < 2 ? null : (
              <Rotulo para="tarea-responsable">{[revision ? 'Quién revisa' : 'Responsable', (
                <Desplegable key="responsable">
                  <select id="tarea-responsable" value={responsable} disabled={!listas} onChange={(event) => setResponsable(event.target.value)} className={control}>
                    <option value="">Sin responsable</option>
                    {listas?.lista.map(({ id, nombre }) => <option key={id} value={id}>{nombre}</option>)}
                  </select>
                </Desplegable>
              )]}</Rotulo>
            )}
          </div>
          {listas?.reservado && listas.lista.length > 1 && <p className="m-0 text-sm text-slate-700">Es un caso reservado: solo aparecen las personas que lo pueden ver.</p>}
          {fecha && (
            <div className="cliente-campos">
              <Rotulo para="tarea-origen" problema={problemas.origen}>{['De dónde sale la fecha', (
                <Desplegable key="origen">
                  <select id="tarea-origen" value={origen} required {...estado('origen')} onChange={(event) => { setOrigen(event.target.value as OrigenFecha | ''); limpiar('origen') }} className={control}>
                    <option value="">Elegí una opción</option>
                    {Object.entries(origenes).map(([valor, texto]) => <option key={valor} value={valor}>{texto}</option>)}
                  </select>
                </Desplegable>
              )]}</Rotulo>
              <Rotulo para="tarea-fuente" opcional>{['Detalle de la fecha', (
                <input key="fuente" id="tarea-fuente" type="text" maxLength={200} autoComplete="off" value={detalle} onChange={(event) => setDetalle(event.target.value)} className={control} />
              )]}</Rotulo>
            </div>
          )}
          {fecha && fecha < hoy && fecha !== tarea?.vencimiento?.fecha && <p role="status" className="callout-banner is-warning m-0">Esa fecha ya pasó: la tarea va a aparecer como vencida.</p>}
          <Rotulo para="tarea-nota" opcional>{['Nota', (
            <textarea key="nota" id="tarea-nota" rows={3} maxLength={1000} value={nota} onChange={(event) => setNota(event.target.value)} className={control} />
          )]}</Rotulo>
          {error && <p role="alert" className="callout-banner is-danger m-0">{error}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" className="inicio-secundario" onClick={cerrar}>Cancelar</button>
            <button type="submit" className="inicio-primario" aria-disabled={busy || (Boolean(casoId) && !listas)}>{busy ? 'Guardando…' : nueva ? revision ? 'Pedir revisión' : 'Crear tarea' : 'Guardar cambios'}</button>
          </div>
        </form>
      )}
    </Dialogo>
  )
}
