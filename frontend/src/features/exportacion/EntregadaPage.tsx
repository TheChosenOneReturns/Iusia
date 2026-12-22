import { ArrowLeft, Download, Printer } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import { apiEnv } from '../../api/client'
import { CalculatingState, StateIllustration } from '../../components/ui/StateIllustration'
import { StatusPill } from '../../components/ui/StatusPill'
import { CaseStore, CaseStoreContext } from '../../lib/caso/caseStore'
import { nombreCompleto, SessionContext, useSession } from '../../lib/casos/session'
import { CasosError, type CaseSnapshot, type Entrega, type EntregaAbierta } from '../../lib/casos/types'
import { formatPesos } from '../../lib/format'
import { showToast } from '../../lib/toast'
import { CopiarEnlace } from './CopiarEnlace'
import { EsUnaCopia } from './constanciasVigentes'
import { constanciasDeSeccion, tituloDe, type Documento } from './documentos'
import { DocumentosDelCaso } from './DocumentosDelCaso'
import { downloadWorkbook } from './download'
import { avisosDeLasSecciones, caseFileWorkbook, readCaseFile, sectionsOf, type CaseFile } from './expediente'
import { conCaso } from './reportData'
import { importeDeSeccion, type Cifra } from './resumenCliente'
import { seccionDelContrato, sectionTitles, type SectionKey } from './secciones'
import { versionDelCalculo } from './versionDelCalculo'

const enArgentina = 'America/Argentina/Buenos_Aires'
const dia = new Intl.DateTimeFormat('es-AR', { dateStyle: 'long', timeZone: enArgentina })
const hora = new Intl.DateTimeFormat('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: enArgentina })

/** Lo que hay ahora en el caso, si después se volvió a calcular. */
interface Actual {
  file: CaseFile
  /** La última entrega del último cálculo, si ya se hizo. */
  ultima?: Entrega
}

function enMemoria(snapshot: CaseSnapshot) {
  const store = new CaseStore()
  store.restore(snapshot)
  return store
}

/**
 * Lo que se entregó, tal como estaba (E4-03, DESIGN.md §16.5): se llega con un enlace, pide la cuenta y respeta los
 * permisos del caso. Muestra la copia que guardó el servidor y dice si después se volvió a calcular. No toca el caso
 * que esté abierto: la copia vive en su propia memoria.
 */
export function EntregadaPage() {
  const { id = '', entregaId = '' } = useParams()
  const { hash } = useLocation()
  const session = useSession()
  const { conSesion } = session
  const [entrega, setEntrega] = useState<EntregaAbierta>()
  const [actual, setActual] = useState<Actual>()
  const [error, setError] = useState<{ texto: string; falta: boolean }>()
  const titulo = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    let activo = true
    conSesion((repo) => repo.entregas.abrir(id, entregaId)).then(
      async (abierta) => {
        if (!activo) return
        setEntrega(abierta)
        if (abierta.vigente || !abierta.caso) return
        // Lo de ahora es para comparar: si no llega, lo entregado se ve igual.
        const [caso, lista] = await Promise.all([conSesion((repo) => repo.casos.obtener(id)), conSesion((repo) => repo.entregas.delCaso(id))])
        if (activo) setActual({ file: readCaseFile(enMemoria(caso.snapshot)), ultima: lista.entregas.find(({ vigente, recuperable }) => vigente && recuperable) })
      },
    ).catch((problema: unknown) => {
      if (activo) {
        setError({
          texto: problema instanceof Error ? problema.message : 'No pudimos abrir la entrega.',
          falta: problema instanceof CasosError && problema.codigo === 'NO_ENCONTRADO',
        })
      }
    })
    return () => { activo = false }
  }, [conSesion, id, entregaId])

  // El enlace puede apuntar a una etapa: recién existe cuando llegó la copia.
  useEffect(() => {
    if (!entrega) return
    const seccion = hash.startsWith('#entrega-') ? document.getElementById(`${hash.slice(1)}-titulo`) : null
    if (seccion) seccion.scrollIntoView?.({ block: 'start' })
    ;(seccion ?? titulo.current)?.focus({ preventScroll: true })
  }, [entrega, hash])

  if (error && !entrega) {
    return (
      <div className="grid justify-items-start gap-3">
        <p role="alert" className="callout-banner is-danger m-0">{error.texto}</p>
        {error.falta && <p className="m-0 max-w-prose text-slate-700">Puede que el caso se haya borrado o que no tengas acceso. Si lo necesitás, pedíselo a quien te pasó el enlace o al titular del estudio.</p>}
        <Link to="/casos" className="text-sm font-semibold text-link underline">Ver tus casos</Link>
      </div>
    )
  }
  if (!entrega) return <CalculatingState label="Abriendo la entrega" />
  if (!entrega.caso) {
    return (
      <div className="surface state-empty grid justify-items-start gap-3 p-6">
        <StateIllustration name="expediente-vacio" size={112} />
        <h1 ref={titulo} id="main-heading" tabIndex={-1} className="surface-heading m-0">De esta entrega no quedó una copia</h1>
        <p className="m-0 max-w-prose text-slate-700">Se anotó el {dia.format(new Date(entrega.cuando))}, antes de que Iusia guardara lo que se entrega. Las nuevas sí se pueden abrir.</p>
        <Link to={`/casos/${id}`} className="inicio-primario">Ir al caso</Link>
      </div>
    )
  }
  return <Copia entrega={entrega} caso={entrega.caso} casoId={id} actual={actual} titulo={titulo} />
}

function Copia({ entrega, caso, casoId, actual, titulo }: {
  entrega: EntregaAbierta
  caso: NonNullable<EntregaAbierta['caso']>
  casoId: string
  actual?: Actual
  titulo: React.RefObject<HTMLHeadingElement | null>
}) {
  const session = useSession()
  const [descargando, setDescargando] = useState(false)
  const store = useMemo(() => enMemoria(caso.snapshot), [caso.snapshot])
  // Adentro no hay caso abierto: nada de lo que se muestre puede guardarlo ni anotarle otra entrega.
  const sinCaso = useMemo(() => ({ ...session, casoAbierto: null }), [session])
  const file = readCaseFile(store)
  const todas = sectionsOf(file)
  const suelta = entrega.alcance === 'resultado' && entrega.seccion ? seccionDelContrato[entrega.seccion] : undefined
  const secciones = suelta ? todas.filter((key) => key === suelta) : todas
  const documento: Documento = entrega.alcance
  const codigo = versionDelCalculo(store)
  const emitido = dia.format(new Date(entrega.cuando))
  const nombre = nombreCompleto({ id: casoId, version: 1, nombre: caso.nombre, cliente: caso.cliente ? { id: '', nombre: caso.cliente } : null })!
  const ruta = `/casos/${casoId}/entregas/${entrega.id}`

  async function descargar() {
    if (descargando) return
    setDescargando(true)
    try {
      const soloEsas = Object.fromEntries(Object.entries(file).filter(([key]) => !(key in sectionTitles) || secciones.includes(key as SectionKey))) as CaseFile
      const archivo = `iusia-entrega-${entrega.cuando.slice(0, 10)}.xlsx`
      await downloadWorkbook(conCaso(caseFileWorkbook(soloEsas, apiEnv.mode === 'mock', archivo, avisosDeLasSecciones(store, secciones)), nombre, codigo))
      showToast(`Planilla descargada: ${archivo}`)
    } catch {
      showToast('No pudimos crear la planilla. Volvé a intentar.', 'info')
    } finally {
      setDescargando(false)
    }
  }

  return (
    <div className="entrega report-print grid min-w-0 gap-6">
      <div className="no-print surface grid gap-4 p-4 sm:p-6">
        <Link to={`/casos/${casoId}`} className="inline-flex items-center gap-1.5 justify-self-start text-sm font-semibold text-link underline">
          <ArrowLeft aria-hidden="true" size={15} /> Ir al caso
        </Link>
        <div className="grid gap-1.5">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <h1 ref={titulo} id="main-heading" tabIndex={-1} className="surface-heading m-0">Lo entregado el {emitido}</h1>
            <StatusPill tone={entrega.vigente ? 'official' : 'prescribed'}>{entrega.vigente ? 'Del último cálculo' : 'De un cálculo anterior'}</StatusPill>
          </div>
          <p className="m-0 text-slate-700">
            {tituloDe(documento, secciones)}, {entrega.formato === 'pdf' ? 'impreso o en PDF' : 'en Excel'}. Lo generó{' '}
            {entrega.por?.nombre ?? 'alguien que ya no está en el estudio'} a las {hora.format(new Date(entrega.cuando))}.
            {entrega.version_calculo && <> Versión <strong className="tabular-amount">{entrega.version_calculo}</strong>.</>}
          </p>
        </div>

        {!entrega.vigente && <Despues file={file} secciones={secciones} actual={actual} casoId={casoId} />}
        {entrega.version_calculo && codigo !== entrega.version_calculo && (
          <p className="callout-banner is-warning m-0">
            El papel dice versión {entrega.version_calculo} y esta copia da {codigo}. Compará los importes con el documento antes de usarla.
          </p>
        )}
        {secciones.length === 0 && <p className="callout-banner is-warning m-0">La copia no trae ese resultado: el caso no lo tenía guardado.</p>}

        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="inicio-primario" onClick={() => window.print()}>
            <Printer aria-hidden="true" size={16} /> Volver a imprimir
          </button>
          {entrega.formato === 'xlsx' && (
            <button type="button" className="inicio-secundario" aria-disabled={descargando} onClick={() => void descargar()}>
              <Download aria-hidden="true" size={16} /> {descargando ? 'Preparando…' : 'Descargar en Excel'}
            </button>
          )}
          <CopiarEnlace ruta={ruta} de="esta entrega" />
        </div>
        <p className="m-0 max-w-[70ch] text-sm text-slate-700">
          El enlace lo abre quien tenga cuenta en el estudio y pueda ver el caso. Volver a imprimir no suma otra entrega.
        </p>
      </div>

      <EsUnaCopia value={true}><SessionContext value={sinCaso}><CaseStoreContext value={store}>
        <DocumentosDelCaso documento={documento} file={file} secciones={secciones} nombre={nombre} estudio={caso.estudio} emitido={emitido} codigo={codigo}
          recomendacion={entrega.recomendacion ?? ''} avisos={avisosDeLasSecciones(store, secciones)} constanciasDe={constanciasDeSeccion(store, caso.sellos)}
          copia={{ caso: caso.nombre, accion: (key) => secciones.length > 1 && <CopiarEnlace corto ruta={`${ruta}#entrega-${key}`} de={sectionTitles[key]} /> }} />
      </CaseStoreContext></SessionContext></EsUnaCopia>
    </div>
  )
}

/** Hay un cálculo más nuevo: lo entregado al lado de lo que dice hoy el caso, con los importes de la API y sin restar. */
function Despues({ file, secciones, actual, casoId }: { file: CaseFile; secciones: SectionKey[]; actual?: Actual; casoId: string }) {
  const importe = (cifra?: Cifra) => cifra ? <><strong className="tabular-amount">{formatPesos(cifra.monto)}</strong><small>{cifra.rotulo}</small></> : <small>Sin calcular</small>
  return (
    <section aria-labelledby="entrega-despues" className="entrega-despues">
      <h2 id="entrega-despues">Después se volvió a calcular</h2>
      <p>Abajo está lo que se entregó, no lo que dice hoy el caso.</p>
      {actual && (
        <>
          <table aria-labelledby="entrega-despues">
            <thead><tr><th scope="col">Resultado</th><th scope="col">Lo entregado</th><th scope="col">Hoy en el caso</th></tr></thead>
            <tbody>
              {secciones.map((key) => {
                const [entregado, hoy] = [importeDeSeccion(key, file), importeDeSeccion(key, actual.file)]
                return (
                  <tr key={key}>
                    <th scope="row">{sectionTitles[key]}</th>
                    <td>{importe(entregado)}</td>
                    <td>{hoy && hoy.monto === entregado?.monto && hoy.rotulo === entregado.rotulo ? <span>El mismo importe</span> : importe(hoy)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          <p>
            {actual.ultima
              ? <Link to={`/casos/${casoId}/entregas/${actual.ultima.id}`} className="font-semibold text-link underline">Abrir la entrega del último cálculo</Link>
              : 'El último cálculo todavía no se entregó.'}
          </p>
        </>
      )}
    </section>
  )
}
