import '../../styles/entrega.css'
import { Scale, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { apiEnv } from '../../api/client'
import { AnimatedAsset } from '../../components/motion/AnimatedAsset'
import { useCaseStore } from '../../lib/caso/caseStore'
import { nombreCompleto, useSession } from '../../lib/casos/session'
import type { DatosDeEntrega } from '../../lib/casos/types'
import { formatPeriodo } from '../../lib/format'
import { showToast } from '../../lib/toast'
import { useDialogExit } from '../../lib/useDialogExit'
import { useRestoreFocus } from '../../lib/useRestoreFocus'
import { navigateWithTransition } from '../../lib/viewTransition'
import { downloadWorkbook } from './download'
import { avisosDelExpediente, caseFileWorkbook, dataVersionOf, readCaseFile, sectionsOf, sectionTitles } from './expediente'
import { conCaso, type WorkbookReport } from './reportData'
import { useEntregar } from './useEntregar'
import { versionDelCalculo } from './versionDelCalculo'

const fecha = new Intl.DateTimeFormat('es-AR', { dateStyle: 'long' })

const botones = { resultado: 'Imprimir o guardar PDF', resumen: 'Ver el resumen para imprimir', expediente: 'Ver el expediente para imprimir' }

/**
 * Panel de entrega (DESIGN.md §8 y §11.1): formato, alcance y vista previa de la portada. El resultado actual
 * se imprime o se descarga como siempre; el resumen para el cliente y el expediente técnico abren la vista para
 * imprimir (`/entrega`), y en Excel el expediente une las planillas en un libro. Al descargar, el momento G confirma la entrega.
 */
export function DeliveryPanel({ buildReport, seccion, onClose }: { buildReport: () => WorkbookReport; seccion?: DatosDeEntrega['seccion']; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useRestoreFocus()
  const { closing, requestClose } = useDialogExit(dialog, onClose)
  const navigate = useNavigate()
  const store = useCaseStore()
  const session = useSession()
  const entregar = useEntregar()
  const file = readCaseFile(store)
  const sections = sectionsOf(file)
  const [formato, setFormato] = useState<'pdf' | 'xlsx'>('pdf')
  const [alcance, setAlcance] = useState<'resultado' | 'resumen' | 'expediente'>(sections.length > 1 ? 'expediente' : 'resultado')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState('')
  const [error, setError] = useState('')
  const nombre = nombreCompleto(session.casoAbierto) ?? 'Caso sin guardar'
  const version = dataVersionOf(file)

  useEffect(() => {
    const element = dialog.current
    if (!element) return
    if (typeof element.showModal === 'function') {
      if (!element.open) element.showModal()
    } else {
      element.setAttribute('open', '')
    }
  }, [])

  async function generate() {
    if (busy) return
    setError('')
    if (formato === 'pdf') {
      // El resumen y el expediente se anotan al imprimirlos, en su pantalla.
      if (alcance === 'resultado') {
        entregar(alcance, formato, { seccion })
        requestClose()
        window.setTimeout(() => window.print(), 260)
      } else {
        navigateWithTransition((to) => void navigate(to), window.location.pathname, alcance === 'resumen' ? '/entrega?documento=resumen' : '/entrega')
      }
      return
    }
    setBusy(true)
    try {
      const report = conCaso(alcance === 'resultado'
        ? buildReport()
        : caseFileWorkbook(file, apiEnv.mode === 'mock', `iusia-expediente-${version ?? 'sin-datos'}.xlsx`, avisosDelExpediente(store)), nombreCompleto(session.casoAbierto), versionDelCalculo(store))
      await downloadWorkbook(report)
      entregar(alcance, formato, { seccion })
      showToast(`Planilla descargada: ${report.filename}`)
      setDone(report.filename)
    } catch {
      setError('No pudimos crear la planilla. Volvé a intentar.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <dialog ref={dialog} className="row-sheet delivery-panel" aria-labelledby="entrega-titulo" data-closing={closing || undefined}
      onCancel={(event) => { event.preventDefault(); requestClose() }}
      onClick={(event) => { if (event.target === event.currentTarget) requestClose() }}>
      <div className="row-sheet-body">
        <span aria-hidden="true" className="row-sheet-handle" />
        <header className="row-sheet-header">
          <h2 id="entrega-titulo" className="m-0 text-lg font-semibold text-slate-950">Entregar</h2>
          <button type="button" className="row-sheet-close" onClick={requestClose} aria-label="Cerrar la entrega">
            <X aria-hidden="true" size={18} strokeWidth={1.9} />
          </button>
        </header>

        {done ? (
          <div className="grid justify-items-center gap-3 p-4 text-center">
            {/* Momento G (DESIGN.md §9.7): el documento recibe su check. */}
            <AnimatedAsset name="exportado" state="entregado" />
            <p role="status" className="m-0 font-semibold text-slate-900">Planilla descargada</p>
            <p className="m-0 text-sm text-slate-700">{done}</p>
            <button type="button" className="inicio-secundario" onClick={requestClose}>Listo</button>
          </div>
        ) : (
          <div className="grid gap-4 p-4">
            <fieldset className="delivery-choice">
              <legend>Formato</legend>
              <label><input type="radio" name="formato" checked={formato === 'pdf'} onChange={() => setFormato('pdf')} /> PDF para imprimir o adjuntar</label>
              <label><input type="radio" name="formato" checked={formato === 'xlsx'} 
                onChange={() => { setFormato('xlsx'); if (alcance === 'resumen') setAlcance('expediente') }} /> Planilla de Excel</label>
            </fieldset>
            <fieldset className="delivery-choice">
              <legend>Alcance</legend>
              <label><input type="radio" name="alcance" checked={alcance === 'resultado'} onChange={() => setAlcance('resultado')} /> Este resultado</label>
              {formato === 'pdf' && (
                <label>
                  <input type="radio" name="alcance" checked={alcance === 'resumen'} disabled={sections.length === 0}
                    onChange={() => setAlcance('resumen')} aria-describedby="entrega-alcance-ayuda" /> Resumen para el cliente
                </label>
              )}
              <label>
                <input type="radio" name="alcance" checked={alcance === 'expediente'} disabled={sections.length === 0}
                  onChange={() => setAlcance('expediente')} aria-describedby="entrega-alcance-ayuda" /> Expediente técnico
              </label>
              <p id="entrega-alcance-ayuda" className="m-0 text-xs text-slate-600">
                {alcance === 'resumen'
                  ? 'Una hoja para leer sin saber de cálculo previsional, con la misma versión que el expediente técnico.'
                  : sections.length === 0 ? 'Este resultado no se guarda en el expediente.' : `El expediente incluye ${sections.map((key) => sectionTitles[key]).join(', ')}, con sus parámetros.`}
              </p>
            </fieldset>

            <div className="delivery-papeles">
            <figure key={`${formato}-${alcance}`} className="delivery-cover" aria-label="Vista previa de la portada">
              <div className="delivery-cover-band" aria-hidden="true" />
              <p className="delivery-cover-brand">
                <span className="marca-ficha is-chica" aria-hidden="true"><Scale size={11} strokeWidth={2} /></span>
                {alcance === 'resumen' ? 'Resumen para el cliente' : 'Iusia · Expediente previsional'}
              </p>
              <p className="delivery-cover-name">{nombre}</p>
              <p className="delivery-cover-meta">
                {fecha.format(new Date())}{version && <> · datos de {formatPeriodo(version)}</>}
              </p>
              <ol className="delivery-cover-index">
                {(alcance === 'resultado' ? sections.slice(0, 1) : sections).map((key) => <li key={key}>{sectionTitles[key]}</li>)}
              </ol>
            </figure>
            </div>

            {error && <p role="alert" className="callout-banner is-danger m-0">{error}</p>}
            <button type="button" className="inicio-primario justify-self-stretch justify-center" onClick={() => void generate()} aria-disabled={busy}>
              {busy ? 'Preparando…' : formato === 'pdf' ? botones[alcance] : 'Descargar la planilla'}
            </button>
          </div>
        )}
      </div>
    </dialog>
  )
}
