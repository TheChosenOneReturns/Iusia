import { AlertTriangle, FileUp, Info } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState, type DragEvent, type ReactNode } from 'react'
import { StatusPill } from '../../components/ui/StatusPill'
import { formatIsoDate, formatPeriodo, formatPesos } from '../../lib/format'
import type { PayInput, ServiceInput } from './caseDraft'
import { secondaryButton } from './CaseFields'
import type { DocumentLine, Estado, FilaDocumento, HistoryDocument, TipoEmpleo } from './documentHistory'

const fileLimit = 12
const uploadLimit = 25 * 1024 * 1024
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
type Seleccion = Record<Grupo, Set<string>>
interface Revision {
  doc: HistoryDocument
  seleccion: Seleccion
  paginas: number
  problemas: string[]
}

function pageNumber(file: File) {
  return Number(file.name.match(/(\d+)(?=\.[^.]+$)/)?.[1] ?? Infinity)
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

function Contador({ valor, children, tono }: { valor: number; children: ReactNode; tono?: 'warning' }) {
  return (
    <div className="historia-contador" data-tono={tono}>
      <strong className="tabular-amount">{valor}</strong>
      <span>{children}</span>
    </div>
  )
}

/** Lo que la importación propone además de las filas: cada dato con su casilla, y se aplica solo si queda marcado. */
export interface DatosImportados {
  sexo?: 'mujer' | 'varon'
  /** Nombre del caso, del encabezado del documento. */
  nombre?: string
  /** Fecha de cese (AAAA-MM-DD): el fin del último servicio con aportes. */
  cese?: string
}

/**
 * Importar la Historia Laboral: se arrastra o se elige el PDF (o fotos), se lee en el navegador y se revisa qué
 * entra al caso. Cada fila dice de dónde sale y por qué queda lista, para revisar o afuera. Con el caso ya cargado,
 * queda como una línea para importar otra (T-65).
 */
export function HistoryDocumentInput({ existing, onAdd, destacado = false, compacto = false, abierto = false, resumen, actual = {}, soloRemuneraciones = false }: {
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
   * ni sexo, porque esas pantallas no los usan.
   */
  soloRemuneraciones?: boolean
  onAdd: (services: ServiceInput[], payments: PayInput[], datos: DatosImportados) => void
}) {
  const [reading, setReading] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [dragging, setDragging] = useState(false)
  const [review, setReview] = useState<Revision>()
  const [soloRevisar, setSoloRevisar] = useState(false)
  const [usarSexo, setUsarSexo] = useState(true)
  const [usarNombre, setUsarNombre] = useState(true)
  const [usarCese, setUsarCese] = useState(true)
  const [expandido, setExpandido] = useState(abierto)
  const reader = useRef<AbortController | null>(null)
  const dragDepth = useRef(0)
  const fileInput = useRef<HTMLInputElement>(null)
  const reviewHeading = useRef<HTMLHeadingElement>(null)
  const wantsFocus = useRef(false)
  // Al cerrar la revisión en modo compacto, el foco va al botón de la línea (el campo del archivo ya no está).
  const compactButton = useRef<HTMLButtonElement>(null)
  const focusCompact = useRef(false)
  const helpId = useId()

  useEffect(() => () => reader.current?.abort(), [])
  useEffect(() => {
    if (focusCompact.current && compactButton.current) {
      focusCompact.current = false
      compactButton.current.focus()
    }
  })
  useEffect(() => {
    if (review && wantsFocus.current) {
      wantsFocus.current = false
      reviewHeading.current?.focus()
    }
  }, [review])

  async function readFiles(files: File[]) {
    if (files.length === 0 || reader.current) return
    setError('')
    setMessage('')
    setReview(undefined)
    if (files.length > fileLimit || files.reduce((total, file) => total + file.size, 0) > uploadLimit) {
      setError(`Elegí hasta ${fileLimit} archivos, con un máximo de 25 MB en total.`)
      return
    }
    // El selector del navegador no conserva el orden en todos los equipos: «página 2.jpg» va después de «página 1.jpg».
    if (files.every((file) => Number.isFinite(pageNumber(file)))) files.sort((a, b) => pageNumber(a) - pageNumber(b))

    const controller = new AbortController()
    reader.current = controller
    setReading(true)
    setMessage('Preparando la lectura…')
    try {
      const [{ readHistoryDocument, ReadingError }, { parseDocumentHistory }] = await Promise.all([
        import('./readHistoryDocument'),
        import('./documentHistory'),
      ])
      const lines: DocumentLine[] = []
      const problemas: string[] = []
      let paginas = 0
      for (const [index, file] of files.entries()) {
        controller.signal.throwIfAborted()
        const prefix = files.length > 1 ? `Archivo ${index + 1} de ${files.length}. ` : ''
        try {
          const leido = await readHistoryDocument(file, (status) => setMessage(prefix + status), controller.signal)
          const desplazamiento = paginas
          const ultima = Math.max(0, ...leido.lines.map(({ page }) => page))
          lines.push(...leido.lines.map((line) => ({ ...line, page: line.page + desplazamiento })))
          paginas += ultima
          problemas.push(...leido.problems.map((problema) => (files.length > 1 ? `«${file.name}»: ` : '') + problema))
        } catch (cause) {
          // Con varios archivos, uno que falla no tira los demás.
          if (controller.signal.aborted || files.length === 1 || !(cause instanceof ReadingError)) throw cause
          problemas.push(cause.message)
        }
      }
      controller.signal.throwIfAborted()
      if (!lines.length) {
        throw new ReadingError(problemas[0] ?? 'No encontramos texto en el archivo. Si es una foto, probá con más luz y la página completa.')
      }
      const doc = parseDocumentHistory(lines)
      marcarRepetidas(doc, existing)
      wantsFocus.current = true
      setSoloRevisar(false)
      setUsarSexo(true)
      // Un dato que el caso ya tiene distinto se propone sin marcar: no se pisa lo que la persona cargó.
      setUsarNombre(!actual.nombre)
      setUsarCese(!actual.cese)
      setReview({ doc, seleccion: seleccionInicial(doc), paginas, problemas })
      setMessage('Lectura terminada.')
    } catch (cause) {
      if (controller.signal.aborted) {
        setMessage('Lectura cancelada.')
      } else {
        setMessage('')
        // Solo se muestran los mensajes escritos para la persona; un error interno no dice nada útil.
        setError(cause instanceof Error && cause.name === 'ReadingError'
          ? cause.message
          : 'No pudimos leer este archivo. Probá de nuevo, con otro archivo, o cargá los datos a mano.')
      }
    } finally {
      reader.current = null
      setReading(false)
    }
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
    void readFiles(Array.from(event.dataTransfer.files))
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
  const porEmpleador = useMemo(() => {
    const grupos = new Map<string, FilaDocumento<PayInput>[]>()
    for (const fila of doc?.payments ?? []) {
      if (soloRevisar && fila.estado !== 'revisar') continue
      const clave = fila.cuit ?? fila.origen
      grupos.set(clave, [...(grupos.get(clave) ?? []), fila])
    }
    return [...grupos.values()]
  }, [doc, soloRevisar])

  const revisar = doc ? doc.services.filter((fila) => fila.estado === 'revisar').length + doc.payments.filter((fila) => fila.estado === 'revisar').length : 0
  const nombrePropuesto = !soloRemuneraciones && doc?.nombre && doc.nombre !== actual.nombre ? doc.nombre : undefined
  const cesePropuesto = !soloRemuneraciones && doc?.ceseSugerido && doc.ceseSugerido !== actual.cese ? doc.ceseSugerido : undefined
  const sexoPropuesto = soloRemuneraciones ? undefined : doc?.sexoSugerido
  const elegidos = soloRemuneraciones ? [] : servicios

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
          {destacado && <p className="historia-destacado-guia m-0">La forma más rápida de empezar: Iusia propone los servicios y las remuneraciones, y vos revisás cada fila.</p>}
          <p id={helpId} className="m-0 text-sm text-slate-700">
            {dragging
              ? 'Soltá el archivo para leerlo.'
              : 'Arrastrá acá el PDF de Mi ANSES, o fotos de sus páginas (JPG, PNG o WebP). Se lee en tu navegador: el archivo no sale de tu equipo.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input ref={fileInput} id="historia-laboral-archivo" type="file" multiple disabled={reading}
            accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp"
            aria-describedby={helpId} className="peer sr-only"
            onChange={(event) => {
              const files = Array.from(event.currentTarget.files ?? [])
              event.currentTarget.value = ''
              void readFiles(files)
            }} />
          <label htmlFor="historia-laboral-archivo" className={secondaryButton + ' inline-flex cursor-pointer items-center peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2'} aria-disabled={reading}>
            Elegir el archivo
          </label>
          {reading && <button type="button" className={secondaryButton} onClick={() => reader.current?.abort()}>Cancelar la lectura</button>}
        </div>
      </div>
      <p role="status" className="m-0 text-sm text-slate-700">{message}</p>
      {error && <p role="alert" className="callout-banner is-danger m-0">{error}</p>}

      {review && doc && (
        <div className="grid min-w-0 gap-4 rounded-lg border border-slate-300 bg-paper p-3 sm:p-4">
          <div className="grid gap-1">
            <h4 ref={reviewHeading} tabIndex={-1} className="m-0 text-base font-bold">
              {doc.formato === 'anses' ? 'Historia Laboral de ANSES' : doc.formato === 'generico' ? 'Documento con formato no reconocido' : 'No reconocimos el documento'}
            </h4>
            <p className="m-0 text-sm text-slate-700">
              {[
                doc.emitido && `Emitida el ${formatIsoDate(doc.emitido)}`,
                review.paginas && `${review.paginas} ${review.paginas === 1 ? 'página' : 'páginas'}`,
                doc.ocr ? 'leída en parte con OCR' : 'texto digital',
              ].filter(Boolean).join(' · ')}
            </p>
          </div>

          <div className="historia-contadores">
            {!soloRemuneraciones && <Contador valor={doc.services.filter((fila) => fila.estado === 'lista').length}>servicios listos</Contador>}
            <Contador valor={doc.payments.filter((fila) => fila.estado === 'lista').length}>remuneraciones listas</Contador>
            <Contador valor={revisar} tono={revisar ? 'warning' : undefined}>para revisar</Contador>
            <Contador valor={doc.omitidas.length}>no se incorporan</Contador>
          </div>

          {(doc.avisos.length > 0 || review.problemas.length > 0) && (
            <ul className="m-0 grid gap-1.5 p-0 text-sm" aria-label="Avisos de la lectura">
              {[...review.problemas.map((texto) => ({ nivel: 'advertencia' as const, texto })), ...doc.avisos].map(({ nivel, texto }) => (
                <li key={texto} className="flex items-start gap-2">
                  {nivel === 'advertencia'
                    ? <AlertTriangle aria-hidden="true" size={16} className="mt-0.5 shrink-0 text-amber-700" />
                    : <Info aria-hidden="true" size={16} className="mt-0.5 shrink-0 text-slate-500" />}
                  <span><span className="sr-only">{nivel === 'advertencia' ? 'Atención: ' : ''}</span>{texto}</span>
                </li>
              ))}
            </ul>
          )}

          {(nombrePropuesto || cesePropuesto) && (
            <div className="grid gap-1">
              {nombrePropuesto && (
                <label className="flex min-h-10 items-start gap-2 text-sm">
                  <input type="checkbox" className={checkStyle + ' mt-0.5'} checked={usarNombre} onChange={(event) => setUsarNombre(event.target.checked)} />
                  <span>
                    Nombrar el caso «{nombrePropuesto}»
                    <span className="block text-xs text-slate-600">{actual.nombre ? `Hoy se llama «${actual.nombre}».` : 'Es el apellido y nombre del documento. El CUIL y el DNI no se guardan.'}</span>
                  </span>
                </label>
              )}
              {cesePropuesto && (
                <label className="flex min-h-10 items-start gap-2 text-sm">
                  <input type="checkbox" className={checkStyle + ' mt-0.5'} checked={usarCese} onChange={(event) => setUsarCese(event.target.checked)} />
                  <span>
                    Usar el {formatIsoDate(cesePropuesto)} como fecha de cese
                    <span className="block text-xs text-slate-600">
                      Es el fin del último servicio con aportes. El promedio toma las últimas 120 remuneraciones hasta el cese{actual.cese ? `; hoy está el ${formatIsoDate(actual.cese)}` : ''}.
                    </span>
                  </span>
                </label>
              )}
            </div>
          )}

          {sexoPropuesto && (
            <label className="flex min-h-10 items-start gap-2 text-sm">
              <input type="checkbox" className={checkStyle + ' mt-0.5'} checked={usarSexo} onChange={(event) => setUsarSexo(event.target.checked)} />
              <span>
                Usar «{sexoPropuesto === 'mujer' ? 'Mujer' : 'Varón'}» en los datos del afiliado
                <span className="block text-xs text-slate-600">El CUIL empieza con {sexoPropuesto === 'mujer' ? '27' : '20'}.</span>
              </span>
            </label>
          )}

          {doc.empleos.length > 0 && (
            <div className="grid gap-2">
              <h5 className="m-0 text-sm font-semibold">Qué figura en el documento</h5>
              <div tabIndex={0} role="region" aria-label="Empleos y actividades" className="max-h-72 overflow-auto">
                <table className="w-full border-collapse text-sm">
                  <caption className="sr-only">Empleos y actividades de la Historia Laboral</caption>
                  <thead className="sticky top-0 bg-paper"><tr>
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

          {revisar > 0 && (
            <label className="flex min-h-10 items-center gap-2 text-sm">
              <input type="checkbox" className={checkStyle} checked={soloRevisar} onChange={(event) => setSoloRevisar(event.target.checked)} />
              Mostrar solo lo que hay que revisar
            </label>
          )}

          {!soloRemuneraciones && doc.services.length > 0 && (
            <details open className="min-w-0 rounded-lg border border-slate-200 p-3">
              <summary className="cursor-pointer font-semibold">Servicios ({servicios.length} de {doc.services.length} elegidos)</summary>
              <p className="my-2 text-sm text-slate-700">Salen de los meses con aportes del documento. Las fechas y los aportes se pueden corregir en el paso Servicios.</p>
              <label className="mb-2 flex min-h-10 items-center gap-2 text-sm">
                <input type="checkbox" className={checkStyle} checked={servicios.length === doc.services.length}
                  onChange={(event) => select('services', doc.services.map((fila) => fila.id), event.target.checked)} />
                Elegir todos los servicios
              </label>
              <div tabIndex={0} role="region" aria-label="Servicios reconocidos" className="max-h-96 overflow-auto">
                <table className="w-full border-collapse text-sm">
                  <caption className="sr-only">Servicios reconocidos en el documento</caption>
                  <thead className="sticky top-0 bg-paper"><tr>{['Elegir', 'Origen', 'Desde', 'Hasta', 'Aportes', 'Estado'].map((title) => <th scope="col" key={title} className={cell}>{title}</th>)}</tr></thead>
                  <tbody>{doc.services.filter((fila) => !soloRevisar || fila.estado === 'revisar').map((fila) => (
                    <tr key={fila.id} data-estado={fila.estado}>
                      <td className={cell}><input type="checkbox" className={checkStyle} aria-label={`Elegir el servicio de ${fila.origen} desde ${formatIsoDate(fila.row.desde)}`}
                        checked={review.seleccion.services.has(fila.id)} onChange={(event) => select('services', [fila.id], event.target.checked)} /></td>
                      <th scope="row" className={cell + ' font-medium'}>
                        {fila.origen}
                        <span className="block text-xs font-normal text-slate-600">{tipoLabels[fila.tipoEmpleo]} · pág. {fila.page}</span>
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
            </details>
          )}

          {doc.payments.length > 0 && (
            <details open className="min-w-0 rounded-lg border border-slate-200 p-3">
              <summary className="cursor-pointer font-semibold">Remuneraciones ({pagos.length} de {doc.payments.length} elegidas)</summary>
              <p className="my-2 text-sm text-slate-700">
                {doc.formato === 'anses'
                  ? 'REM. IMP. SS de cada mes, por empleador. Si el mes trae aguinaldo en la columna S.A.C., va aparte y la API lo descuenta del promedio.'
                  : 'Revisá cada importe contra el original: el formato no dice qué columna es la remuneración sujeta a aportes.'}
              </p>
              <label className="mb-2 flex min-h-10 items-center gap-2 text-sm">
                <input type="checkbox" className={checkStyle} checked={pagos.length === doc.payments.length}
                  onChange={(event) => select('payments', doc.payments.map((fila) => fila.id), event.target.checked)} />
                Elegir todas las remuneraciones
              </label>
              <div tabIndex={0} role="region" aria-label="Remuneraciones reconocidas" className="max-h-96 overflow-auto">
                <table className="w-full border-collapse text-sm">
                  <caption className="sr-only">Remuneraciones reconocidas en el documento, por empleador</caption>
                  <thead className="sticky top-0 bg-paper"><tr>{['Elegir', 'Período', 'Remuneración', 'Aguinaldo incluido', 'Estado'].map((title) => <th scope="col" key={title} className={cell}>{title}</th>)}</tr></thead>
                  {porEmpleador.map((filas) => {
                    const ids = filas.map((fila) => fila.id)
                    const todas = ids.every((id) => review.seleccion.payments.has(id))
                    return (
                      <tbody key={filas[0].cuit ?? filas[0].origen}>
                        <tr>
                          <th colSpan={5} scope="colgroup" className={cell + ' bg-slate-50'}>
                            <label className="flex items-center gap-2">
                              <input type="checkbox" className={checkStyle} checked={todas} onChange={(event) => select('payments', ids, event.target.checked)} />
                              <span>{filas[0].origen} <span className="font-normal text-slate-600">· {filas.length} {filas.length === 1 ? 'mes' : 'meses'}</span></span>
                            </label>
                          </th>
                        </tr>
                        {filas.map((fila) => (
                          <tr key={fila.id} data-estado={fila.estado}>
                            <td className={cell}><input type="checkbox" className={checkStyle} aria-label={`Elegir ${formatPeriodo(fila.row.periodo)} de ${fila.origen}`}
                              checked={review.seleccion.payments.has(fila.id)} onChange={(event) => select('payments', [fila.id], event.target.checked)} /></td>
                            <th scope="row" className={cell + ' whitespace-nowrap font-medium tabular-amount'}>
                              {formatPeriodo(fila.row.periodo)}
                              <span className="block text-xs font-normal text-slate-600">pág. {fila.page}</span>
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
                    )
                  })}
                </table>
              </div>
            </details>
          )}

          {doc.omitidas.length > 0 && !soloRevisar && (
            <details className="min-w-0 rounded-lg border border-slate-200 p-3">
              <summary className="cursor-pointer font-semibold">No se incorporan ({doc.omitidas.length})</summary>
              <div tabIndex={0} role="region" aria-label="Lo que no se incorpora" className="mt-2 max-h-64 overflow-auto">
                <table className="w-full border-collapse text-sm">
                  <caption className="sr-only">Renglones del documento que no se incorporan, con el motivo</caption>
                  <thead className="sticky top-0 bg-paper"><tr>{['Sección', 'Renglón', 'Motivo'].map((title) => <th scope="col" key={title} className={cell}>{title}</th>)}</tr></thead>
                  <tbody>{doc.omitidas.map((omitida, index) => (
                    <tr key={index}>
                      <td className={cell}>{omitida.seccion}<span className="block text-xs text-slate-600">pág. {omitida.page}</span></td>
                      <th scope="row" className={cell + ' font-normal'}>{omitida.texto}</th>
                      <td className={cell}>{omitida.motivo}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            </details>
          )}

          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={elegidos.length + pagos.length === 0 && !(sexoPropuesto && usarSexo) && !(nombrePropuesto && usarNombre) && !(cesePropuesto && usarCese)} className="inicio-primario" onClick={() => {
              const datos: DatosImportados = {
                ...(usarSexo && sexoPropuesto ? { sexo: sexoPropuesto } : {}),
                ...(usarNombre && nombrePropuesto ? { nombre: nombrePropuesto } : {}),
                ...(usarCese && cesePropuesto ? { cese: cesePropuesto } : {}),
              }
              onAdd(elegidos.map((fila) => fila.row), pagos.map((fila) => fila.row), datos)
              setReview(undefined)
              setExpandido(false)
              focusCompact.current = true
              fileInput.current?.focus()
              setMessage(soloRemuneraciones
                ? `Se agregaron ${pagos.length} ${pagos.length === 1 ? 'remuneración' : 'remuneraciones'}.`
                : `Se agregaron ${servicios.length} ${servicios.length === 1 ? 'servicio' : 'servicios'} y ${pagos.length} ${pagos.length === 1 ? 'remuneración' : 'remuneraciones'} al caso.`
                  + (datos.cese ? ` La fecha de cese quedó en el ${formatIsoDate(datos.cese)}.` : ''))
            }}>
              {soloRemuneraciones ? 'Agregar las remuneraciones' : 'Agregar al caso'}
            </button>
            <button type="button" className={secondaryButton} onClick={() => {
              setReview(undefined)
              setExpandido(false)
              focusCompact.current = true
              fileInput.current?.focus()
              setMessage('Se descartó la lectura.')
            }}>Descartar la lectura</button>
          </div>
        </div>
      )}
    </section>
  )
}
