import '../../styles/resultados.css'
import { ChevronDown, Download, FolderOutput, Printer, Send } from 'lucide-react'
import { lazy, Suspense, useContext, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { resultadosDesactualizadosPorBase } from '../../lib/caso/estadoBase'
import { conVigencia } from './expediente'
import { conCaso, type WorkbookReport } from './reportData'
import type { Etapa } from '../../lib/casos/resultados'
import { casosModo } from '../../lib/casos'
import { nombreCompleto, useSession } from '../../lib/casos/session'
import type { DatosDeEntrega } from '../../lib/casos/types'
import { EsUnaCopia, useConstanciasVigentes } from './constanciasVigentes'
import { showToast } from '../../lib/toast'
import { useCaseStore } from '../../lib/caso/caseStore'
import { downloadWorkbook } from './download'
import { useEntregar } from './useEntregar'

const DeliveryPanel = lazy(() => import('./DeliveryPanel').then((m) => ({ default: m.DeliveryPanel })))

const MARGEN_DEL_MENU = 12

/**
 * Una sola acción «Entregar», junto al título (DESIGN.md §11.6): abre el menú con imprimir, la planilla y el
 * expediente completo. Antes eran tres botones del mismo peso arriba del veredicto.
 *
 * `etapas`: las del caso guardado que respaldan este resultado. Con ellas, «Imprimir / Guardar PDF» dice si el papel
 * lleva el QR de su constancia o si falta guardar el caso para que el servidor lo selle.
 *
 * `seccion`: qué parte del caso es, para anotar la entrega. Sin ella (las calculadoras) no se anota nada en el caso.
 */
export function ExportToolbar({ buildReport, etapas = [], seccion }: {
  buildReport: () => WorkbookReport
  etapas?: readonly Etapa[]
  seccion?: DatosDeEntrega['seccion']
}) {
  const esUnaCopia = useContext(EsUnaCopia)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState(false)
  const [open, setOpen] = useState(false)
  const [panel, setPanel] = useState(false)
  const entregar = useEntregar()
  const store = useCaseStore()
  function planillaActual() {
    // La comparación ISBIC del haber es independiente de la pantalla Comparar escenarios.
    const aviso = resultadosDesactualizadosPorBase(store).find(({ etapa }) =>
      etapa !== 'comparacion' && etapas.includes(etapa === 'haber' ? 'haber_inicial' : etapa))
    return conVigencia(buildReport(), aviso)
  }
  const caso = nombreCompleto(useSession().casoAbierto)
  const constancias = useConstanciasVigentes(etapas)
  // La demostración no sella: ahí no se promete ni se pide nada.
  const detalleImpresion = etapas.length === 0 || casosModo !== 'api'
    ? 'Este resultado, en A4'
    : constancias.length > 0
      ? 'Este resultado, en A4, con el QR de su constancia'
      : 'Sin QR todavía: guardá el caso para que se selle'
  const menuId = useId()
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)

  // El botón queda a la izquierda o a la derecha según el ancho: el menú se alinea con su final y se corre lo justo para
  // no salirse de la pantalla.
  useLayoutEffect(() => {
    if (!open) return
    const ubicar = () => {
      const caja = menu.current
      if (!caja || !root.current || !trigger.current) return
      const ancho = caja.offsetWidth
      const tope = document.documentElement.clientWidth - ancho - MARGEN_DEL_MENU
      const izquierda = Math.max(MARGEN_DEL_MENU, Math.min(trigger.current.getBoundingClientRect().right - ancho, tope))
      caja.style.insetInlineStart = `${izquierda - root.current.getBoundingClientRect().left}px`
    }
    ubicar()
    window.addEventListener('resize', ubicar)
    return () => window.removeEventListener('resize', ubicar)
  }, [open])

  useEffect(() => {
    if (!open) return
    root.current?.querySelector<HTMLButtonElement>('[data-menu-item]')?.focus()
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false)
        trigger.current?.focus()
      }
    }
    const onPointer = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onPointer)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onPointer)
    }
  }, [open])

  async function download() {
    if (pending) return
    setPending(true)
    setError(false)
    try {
      const report = conCaso(planillaActual(), caso)
      await downloadWorkbook(report)
      showToast(`Planilla descargada: ${report.filename}`)
      entregar('resultado', 'xlsx', { seccion })
      setOpen(false)
    } catch {
      setError(true)
    } finally {
      setPending(false)
    }
  }

  // Lo entregado no se vuelve a entregar desde adentro: su página tiene con qué imprimirlo (E4-03).
  if (esUnaCopia) return null
  return (
    <div ref={root} className="entregar no-print">
      <button ref={trigger} type="button" className="entregar-boton" aria-expanded={open} aria-controls={menuId}
        onClick={() => setOpen(!open)}>
        <Send aria-hidden="true" size={15} />
        Entregar
        <ChevronDown aria-hidden="true" size={15} className="entregar-chevron" />
      </button>
      {open && (
        <div ref={menu} id={menuId} role="group" aria-label="Exportar informe" className="entregar-menu">
          <button type="button" data-menu-item className="entregar-opcion" aria-label="Imprimir / Guardar PDF" onClick={() => { setOpen(false); entregar('resultado', 'pdf', { seccion }); window.print() }}>
            <Printer aria-hidden="true" size={16} />
            <span className="grid text-start">
              <span>Imprimir / Guardar PDF</span>
              <small>{detalleImpresion}</small>
            </span>
          </button>
          <button type="button" data-menu-item className="entregar-opcion" aria-label={pending ? 'Preparando Excel…' : 'Descargar Excel'} aria-disabled={pending} onClick={() => void download()}>
            <Download aria-hidden="true" size={16} />
            <span className="grid text-start">
              <span>{pending ? 'Preparando Excel…' : 'Descargar Excel'}</span>
              <small>La planilla de este resultado</small>
            </span>
          </button>
          {/* El panel necesita el caso: fuera de la app (pruebas de una pantalla) no aparece. */}
          {store && (
            <button type="button" data-menu-item className="entregar-opcion" aria-label="Entregar el expediente" onClick={() => { setOpen(false); setPanel(true) }}>
              <FolderOutput aria-hidden="true" size={16} />
              <span className="grid text-start">
                <span>Entregar el expediente</span>
                <small>Con el resumen para el cliente</small>
              </span>
            </button>
          )}
        </div>
      )}
      <p role="status" className={error ? 'm-0 text-sm text-danger font-medium' : 'sr-only'}>
        {error ? 'No pudimos crear la planilla. Volvé a intentar.' : ''}
      </p>
      {panel && (
        <Suspense fallback={null}>
          <DeliveryPanel buildReport={planillaActual} seccion={seccion} onClose={() => setPanel(false)} />
        </Suspense>
      )}
    </div>
  )
}
