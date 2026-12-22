import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { KeyRound } from 'lucide-react'
import { BotonGoogle } from '../../components/ui/BotonGoogle'
import { useDialogExit } from '../useDialogExit'
import type { Sesion } from './types'

/** `confirmar`: una cuenta sin contraseña vuelve a ingresar con Google antes de una acción delicada (T-88). */
export type Motivo = 'vencida' | 'confirmar'

/**
 * Diálogo de reingreso: aparece encima de la pantalla y no la desmonta, así el borrador queda intacto. Con contraseña,
 * la pide; con Google, lo abre en una ventana aparte, porque ir y volver recargaría la pantalla.
 */
export function ReauthDialog({ sesion, motivo, onSubmit, onGoogle, onCancel }: {
  sesion: Sesion
  motivo: Motivo
  onSubmit: (contrasena: string) => Promise<string | null>
  onGoogle: (cancelar: AbortSignal) => Promise<string | null>
  onCancel: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [contrasena, setContrasena] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [esperando, setEsperando] = useState(false)
  const espera = useRef<AbortController | null>(null)
  const cancelar = useCallback(() => {
    espera.current?.abort()
    onCancel()
  }, [onCancel])
  const { closing, requestClose } = useDialogExit(dialog, cancelar)
  const metodos = sesion.metodos ?? ['contrasena']
  const conContrasena = motivo === 'vencida' && (metodos.includes('contrasena') || !metodos.includes('google'))
  const conGoogle = metodos.includes('google')

  useEffect(() => () => espera.current?.abort(), [])

  async function google() {
    espera.current?.abort()
    const controlador = new AbortController()
    espera.current = controlador
    setError('')
    setEsperando(true)
    const problem = await onGoogle(controlador.signal)
    if (controlador.signal.aborted) return
    setEsperando(false)
    if (problem) setError(problem)
  }

  useEffect(() => {
    const element = dialog.current
    if (!element) return
    if (typeof element.showModal === 'function') {
      if (!element.open) element.showModal()
    } else {
      element.setAttribute('open', '')
    }
  }, [])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || !conContrasena) return
    setBusy(true)
    const problem = await onSubmit(contrasena)
    setBusy(false)
    if (problem) setError(problem)
  }

  return (
    <dialog ref={dialog} className="reauth-dialog" aria-labelledby="reauth-titulo" data-closing={closing || undefined}
      onCancel={(event) => { event.preventDefault(); requestClose() }}>
      <form method="dialog" onSubmit={(event) => void submit(event)} className="grid gap-4">
        <div className="flex items-center gap-2.5">
          <span className="surface-icon"><KeyRound aria-hidden="true" size={18} strokeWidth={1.75} /></span>
          <h2 id="reauth-titulo" className="surface-heading m-0">{motivo === 'vencida' ? 'Tu sesión venció' : 'Confirmá que sos vos'}</h2>
        </div>
        <p className="m-0 text-sm text-slate-700">
          {motivo === 'vencida'
            ? 'Volvé a ingresar para seguir. Lo que cargaste queda como está y la acción se reintenta sola.'
            : 'Tu cuenta no tiene contraseña: para esta acción, volvé a ingresar con Google. La acción se reintenta sola.'}
        </p>
        <p className="m-0 text-sm text-slate-700">Cuenta: <strong>{sesion.usuario.correo}</strong></p>
        {conContrasena && (
          <label className="grid gap-1 text-sm font-semibold text-slate-800" htmlFor="reauth-contrasena">
            Contraseña
            <input id="reauth-contrasena" type="password" autoComplete="current-password" required value={contrasena}
              aria-invalid={Boolean(error)} aria-describedby={error ? 'reauth-error' : undefined}
              onChange={(event) => { setContrasena(event.target.value); setError('') }}
              className="wizard-control min-h-11 rounded-md border px-3 py-2 text-base font-normal text-slate-950" />
          </label>
        )}
        {conGoogle && (
          <div className="grid gap-2">
            {conContrasena && <p className="acceso-separador m-0"><span>o</span></p>}
            <BotonGoogle onClick={() => void google()} ocupado={esperando} />
            {esperando && <p role="status" className="m-0 text-sm text-slate-700">Se abrió una ventana de Google. Elegí tu cuenta ahí; esta pantalla te espera.</p>}
          </div>
        )}
        {error && <p id="reauth-error" role="alert" className="callout-banner is-danger m-0">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className="inicio-secundario" onClick={requestClose}>Cancelar</button>
          {conContrasena && <button type="submit" className="inicio-primario" aria-disabled={busy}>{busy ? 'Ingresando…' : 'Volver a ingresar'}</button>}
        </div>
      </form>
    </dialog>
  )
}
