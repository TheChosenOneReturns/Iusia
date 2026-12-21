import { FileText } from 'lucide-react'
import { useRef, useState } from 'react'
import { ARCHIVOS_ACEPTADOS, useLectura, type Lectura } from '../../lib/documentos/useLectura'
import { secondaryButton } from '../caso/CaseFields'
import type { DetalleBorrador } from './conciliacionDraft'
import { DetalleDialog } from './DetalleDialog'
import type { DetalleLeido } from './leerDetalle'

/**
 * Leer el detalle del beneficio desde un PDF o una foto (E2-04). El archivo se lee en el navegador y la revisión se
 * confirma antes de completar el formulario. Sin un formato oficial, es una ayuda: todo se puede cargar a mano.
 */
export function DetalleInput({ mesesCargados, disabled, onUsar }: {
  mesesCargados: number
  disabled?: boolean
  onUsar: (borrador: DetalleBorrador, meses: boolean) => void
}) {
  const [revision, setRevision] = useState<{ leido: DetalleLeido; lectura: Lectura; avisos: string[] }>()
  const archivo = useRef<HTMLInputElement>(null)
  const { leyendo, mensaje, avance, error, setMensaje, leer, cancelar, reintentar, olvidar } = useLectura(async (lectura) => {
    const { leerDetalle } = await import('./leerDetalle')
    const leido = leerDetalle(lectura.lineas)
    const ocr = lectura.lineas.some(({ origen }) => origen === 'ocr')
    setRevision({
      leido, lectura,
      avisos: [
        ...leido.avisos, ...lectura.problemas,
        ...(ocr ? ['Se leyó de una imagen: comparalo con el original, dígito por dígito.'] : []),
      ],
    })
  })

  function cerrar(texto: string) {
    setRevision(undefined)
    olvidar()
    setMensaje(texto)
    archivo.current?.focus()
  }

  return (
    <section aria-labelledby="detalle-titulo" className="atajo-carga recibo-entrada">
      <span className="atajo-carga-icono" aria-hidden="true"><FileText size={18} strokeWidth={1.75} /></span>
      <div className="grid min-w-0 gap-0.5">
        <h3 id="detalle-titulo" className="m-0 text-sm font-semibold text-slate-900">Leer el detalle del beneficio (PRPA)</h3>
        <p id="detalle-ayuda" className="m-0 text-sm text-slate-700">
          Un PDF o una foto. El archivo se lee en tu navegador y no se guarda. ANSES no publica el formato: vas a poder decir qué es cada columna.
        </p>
      </div>
      <div className="recibo-botones">
        <input ref={archivo} id="detalle-archivo" type="file" multiple disabled={leyendo || disabled} accept={ARCHIVOS_ACEPTADOS}
          aria-describedby="detalle-ayuda" className="peer sr-only"
          onChange={(event) => {
            const files = Array.from(event.currentTarget.files ?? [])
            event.currentTarget.value = ''
            leer(files)
          }} />
        <label htmlFor="detalle-archivo" aria-disabled={leyendo || disabled}
          className={secondaryButton + ' inline-flex cursor-pointer items-center peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2'}>
          Elegir el documento
        </label>
        {leyendo && <button type="button" className={secondaryButton} onClick={cancelar}>Cancelar la lectura</button>}
      </div>
      <div className="recibo-lectura">
        {leyendo && avance && avance.total > 1 && (
          <progress className="historia-avance" max={avance.total} value={avance.pagina} aria-label="Páginas leídas">{avance.pagina} de {avance.total}</progress>
        )}
        <p role="status" className="m-0 text-sm text-slate-700">{mensaje}</p>
        {error && (
          <div className="callout-banner is-danger m-0 grid gap-2.5">
            <p role="alert" className="m-0">{error}</p>
            {reintentar && <button type="button" className={secondaryButton + ' justify-self-start'} onClick={reintentar}>Volver a intentar</button>}
          </div>
        )}
      </div>
      {revision && (
        <DetalleDialog {...revision} mesesCargados={mesesCargados} onCerrar={() => cerrar('No se cambió nada.')}
          onUsar={(borrador, meses) => {
            onUsar(borrador, meses)
            cerrar('Se completaron los datos. Revisalos y compará.')
          }} />
      )}
    </section>
  )
}
