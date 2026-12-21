import { ReceiptText } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { ARCHIVOS_ACEPTADOS, useLectura, type Lectura } from '../../lib/documentos/useLectura'
import { formatPeriodo, formatPesos } from '../../lib/format'
import { secondaryButton } from '../caso/CaseFields'
import type { ProcedenciaCobro } from '../liquidacion/procedenciaCobros'
import { ReciboDialog } from './ReciboDialog'
import { borradorDe, reciboVacio, type HaberCobrado, type ReciboDraft } from './reciboDraft'

/**
 * Sumar lo cobrado en un mes desde su recibo (E2-02). El archivo se lee en el navegador; con la carga a mano se llega
 * a la misma revisión sin elegir ninguno.
 */
export function ReciboInput({ existentes, periodoAlta, destacado, disabled, onSumar }: {
  existentes: readonly { periodo: string; monto: string; suplemento?: string; subsidios?: string }[]
  periodoAlta?: string
  /** Se llega desde «Tengo un recibo». */
  destacado?: boolean
  disabled?: boolean
  onSumar: (cobrado: HaberCobrado, origen: ProcedenciaCobro) => void
}) {
  const [revision, setRevision] = useState<{ inicial: ReciboDraft; lectura?: Lectura; avisos: string[] }>()
  const archivo = useRef<HTMLInputElement>(null)
  const aMano = useRef<HTMLButtonElement>(null)
  const { leyendo, mensaje, avance, error, setMensaje, leer, cancelar, reintentar, olvidar } = useLectura(async (lectura) => {
    const { leerRenglones } = await import('./leerRenglones')
    const leido = leerRenglones(lectura.lineas)
    const ocr = lectura.lineas.some(({ origen }) => origen === 'ocr')
    setRevision({
      inicial: borradorDe(leido), lectura,
      avisos: [
        ...leido.avisos, ...lectura.problemas,
        ...(ocr && leido.conceptos.length ? ['Se leyó de una imagen: comparalo con el original, dígito por dígito.'] : []),
      ],
    })
  })

  useEffect(() => {
    if (destacado) archivo.current?.focus()
  }, [destacado])

  function cargarAMano() {
    olvidar()
    setMensaje('')
    setRevision({ inicial: reciboVacio(), avisos: [] })
  }

  function cerrar(texto: string) {
    const foco = revision?.lectura ? archivo.current : aMano.current
    setRevision(undefined)
    olvidar()
    setMensaje(texto)
    foco?.focus()
  }

  return (
    <section id="recibo" aria-labelledby="recibo-titulo" className="atajo-carga recibo-entrada" data-destacado={destacado || undefined}>
      <span className="atajo-carga-icono" aria-hidden="true"><ReceiptText size={18} strokeWidth={1.75} /></span>
      <div className="grid min-w-0 gap-0.5">
        <h3 id="recibo-titulo" className="m-0 text-sm font-semibold text-slate-900">Leer un recibo de ANSES</h3>
        <p id="recibo-ayuda" className="m-0 text-sm text-slate-700">
          Un PDF o una foto, de un mes por vez. El archivo se lee en tu navegador y no se guarda.
          Al guardar el caso quedan el cobro, su origen, las páginas y las categorías excluidas.
        </p>
      </div>
      <div className="recibo-botones">
        <input ref={archivo} id="recibo-archivo" type="file" multiple disabled={leyendo || disabled} accept={ARCHIVOS_ACEPTADOS}
          aria-describedby="recibo-ayuda" className="peer sr-only"
          onChange={(event) => {
            const files = Array.from(event.currentTarget.files ?? [])
            event.currentTarget.value = ''
            leer(files)
          }} />
        <label htmlFor="recibo-archivo" aria-disabled={leyendo || disabled}
          className={secondaryButton + ' inline-flex cursor-pointer items-center peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2'}>
          Elegir el recibo
        </label>
        {leyendo
          ? <button type="button" className={secondaryButton} onClick={cancelar}>Cancelar la lectura</button>
          : <button ref={aMano} type="button" className={secondaryButton} disabled={disabled} onClick={cargarAMano}>Cargarlo a mano</button>}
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
        <ReciboDialog {...revision} existentes={existentes} periodoAlta={periodoAlta}
          onCerrar={() => cerrar('No se sumó nada.')}
          onSumar={(cobrado, origen) => {
            onSumar(cobrado, origen)
            cerrar(`Se sumó ${formatPeriodo(cobrado.periodo)}: ${formatPesos(cobrado.monto)}.`)
          }} />
      )}
    </section>
  )
}
