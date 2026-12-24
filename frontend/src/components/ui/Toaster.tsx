import { useEffect, useRef, useState } from 'react'
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react'
import { gestosPermitidos } from '../../lib/movimiento'
import { dismissToast, useToasts, type Toast } from '../../lib/toast'

const icons = { success: CheckCircle2, info: Info, error: AlertCircle }
const lifetimeMs = 5000

function ToastItem({ toast }: { toast: Toast }) {
  const [paused, setPaused] = useState(false)
  const remaining = useRef(lifetimeMs)
  const Icon = icons[toast.tone]
  const icono = useRef<SVGSVGElement>(null)

  // Lo que salió bien lo tilda la pluma, si no está con otra cosa.
  useEffect(() => {
    const tilde = icono.current
    if (toast.tone !== 'success' || !tilde || !gestosPermitidos()) return
    const reloj = window.setTimeout(() => {
      import('../../lib/pluma').then((p) => (p.vienePluma() && tilde.isConnected ? p.tildar([tilde]) : undefined)).catch(() => undefined)
    }, 260)
    return () => window.clearTimeout(reloj)
  }, [toast.tone])

  useEffect(() => {
    if (paused || toast.leaving) return
    const started = Date.now()
    const timer = window.setTimeout(() => dismissToast(toast.id), remaining.current)
    return () => {
      window.clearTimeout(timer)
      remaining.current -= Date.now() - started
    }
  }, [paused, toast.id, toast.leaving])

  return (
    <li
      className={`toast tone-${toast.tone}`}
      data-leaving={toast.leaving || undefined}
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <Icon ref={icono} aria-hidden="true" size={18} strokeWidth={1.9} className="toast-icon" />
      <p className="m-0">{toast.message}</p>
      {toast.action && (
        <button type="button" className="toast-action" onClick={() => { toast.action?.onClick(); dismissToast(toast.id) }}>
          {toast.action.label}
        </button>
      )}
      <button type="button" className="toast-close" onClick={() => dismissToast(toast.id)} aria-label="Cerrar aviso">
        <X aria-hidden="true" size={16} strokeWidth={1.9} />
      </button>
    </li>
  )
}

/** Pila de avisos: abajo en móvil, abajo a la derecha en escritorio. */
export function Toaster() {
  const toasts = useToasts()
  return (
    <div role="status" aria-live="polite" aria-label="Avisos" className="toaster no-print">
      <ol className="toaster-list">
        {toasts.map((toast) => <ToastItem key={toast.id} toast={toast} />)}
      </ol>
    </div>
  )
}
