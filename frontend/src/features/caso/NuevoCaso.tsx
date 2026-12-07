import { FilePlus2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useCaseStore } from '../../lib/caso/caseStore'
import { enOrden } from '../../lib/casos/autoguardado'
import { useSession } from '../../lib/casos/session'
import { useDialogExit } from '../../lib/useDialogExit'
import { showToast } from '../../lib/toast'

function Confirmar({ onConfirmar, onClose }: { onConfirmar: (archivar: boolean) => Promise<void>; onClose: () => void }) {
  const session = useSession()
  const dialog = useRef<HTMLDialogElement>(null)
  const [archivar, setArchivar] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const { closing, requestClose } = useDialogExit(dialog, onClose)
  const caso = session.casoAbierto

  useEffect(() => {
    const element = dialog.current
    if (!element) return
    if (typeof element.showModal === 'function') {
      if (!element.open) element.showModal()
    } else {
      element.setAttribute('open', '')
    }
  }, [])

  async function confirmar() {
    setBusy(true)
    setError('')
    try {
      await onConfirmar(archivar)
      requestClose()
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'No pudimos archivar el caso.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <dialog ref={dialog} className="reauth-dialog" aria-labelledby="nuevo-caso-titulo" aria-describedby="nuevo-caso-detalle"
      data-closing={closing || undefined} onCancel={(event) => { event.preventDefault(); requestClose() }}>
      <div className="grid gap-4">
        <h2 id="nuevo-caso-titulo" className="surface-heading m-0">¿Empezar un caso nuevo?</h2>
        <p id="nuevo-caso-detalle" className="m-0 text-sm text-slate-700">
          {caso
            ? <>«{caso.nombre}» queda en Casos guardados, con lo último que cargaste. La pantalla queda vacía para el próximo.</>
            : <>Se borra lo que cargaste: este caso no está guardado.</>}
        </p>
        {caso && (
          <label className="flex min-h-10 items-start gap-2 text-sm">
            <input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-primary" checked={archivar} onChange={(event) => setArchivar(event.target.checked)} />
            <span>
              Archivarlo también
              <span className="block text-xs text-slate-600">Deja de aparecer en la lista. Lo recuperás desde los archivados.</span>
            </span>
          </label>
        )}
        {error && <p role="alert" className="callout-banner is-danger m-0">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className="inicio-secundario" onClick={requestClose}>Cancelar</button>
          <button type="button" className="inicio-primario" aria-disabled={busy} onClick={() => void confirmar()}>
            {busy ? 'Un momento…' : caso ? 'Empezar un caso nuevo' : 'Descartar y empezar'}
          </button>
        </div>
      </div>
    </dialog>
  )
}

/**
 * «Caso nuevo» (T-65): vacía la carga para empezar otro. Un caso guardado queda guardado (y se puede archivar); uno
 * sin guardar se descarta. Corre después de cualquier autoguardado en curso, así no vuelve a abrir el anterior.
 */
export function NuevoCaso({ onNuevo }: { onNuevo: () => void }) {
  const store = useCaseStore()
  const session = useSession()
  const [abierto, setAbierto] = useState(false)
  if (!store) return null

  async function empezar(archivar: boolean) {
    await enOrden(async () => {
      const caso = session.casoAbierto
      if (archivar && caso) await session.conSesion((repo) => repo.casos.archivar(caso.id, true))
      store!.restore({ fields: {}, stages: {} })
      session.setCasoAbierto(null)
    })
    onNuevo()
    showToast(archivar ? 'Caso archivado. La carga está vacía para el próximo.' : 'La carga está vacía para el próximo caso.')
  }

  return (
    <>
      <button type="button" className="inicio-secundario inline-flex items-center gap-2" onClick={() => setAbierto(true)}>
        <FilePlus2 aria-hidden="true" size={16} strokeWidth={1.9} /> Caso nuevo
      </button>
      {abierto && <Confirmar onConfirmar={empezar} onClose={() => setAbierto(false)} />}
    </>
  )
}
