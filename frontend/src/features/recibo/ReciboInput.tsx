import '../../styles/documentos.css'
import { ReceiptText } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { ARCHIVOS_ACEPTADOS, useLectura } from '../../lib/documentos/useLectura'
import { formatPeriodo, formatPesos } from '../../lib/format'
import { secondaryButton } from '../caso/CaseFields'
import type { ProcedenciaCobro } from '../liquidacion/procedenciaCobros'
import { ReciboDialog } from './ReciboDialog'
import { reciboVacio, type HaberCobrado, type MesCargado } from './reciboDraft'
import { prepararLote, type CobroConfirmado, type DocumentoDelLote, type ReciboParaRevisar } from './loteRecibos'
import { LoteRecibosDialog } from './LoteRecibosDialog'

/**
 * Sumar lo cobrado en un mes desde su recibo (E2-02). El archivo se lee en el navegador; con la carga a mano se llega
 * a la misma revisión sin elegir ninguno.
 */
export function ReciboInput({ existentes, periodoAlta, destacado, disabled, onSumar, onAplicarLote }: {
  existentes: readonly (MesCargado & { procedencia?: ProcedenciaCobro })[]
  periodoAlta?: string
  /** Se llega desde «Tengo un recibo». */
  destacado?: boolean
  disabled?: boolean
  onSumar: (cobrado: HaberCobrado, origen: ProcedenciaCobro) => void
  onAplicarLote: (confirmados: CobroConfirmado[]) => void
}) {
  const [revision, setRevision] = useState<ReciboParaRevisar>()
  const [lote, setLote] = useState<DocumentoDelLote[]>()
  const archivo = useRef<HTMLInputElement>(null)
  const archivos = useRef<HTMLInputElement>(null)
  const aMano = useRef<HTMLButtonElement>(null)
  const { leyendo, mensaje, avance, error, setMensaje, leer, leerLote, cancelar, reintentar, olvidar } = useLectura((lectura) => {
    const documentos = prepararLote([lectura])
    if (documentos.length > 1) setLote(documentos)
    else setRevision(documentos[0])
  }, (lecturas) => setLote(prepararLote(lecturas)))

  useEffect(() => {
    if (destacado) archivo.current?.focus()
  }, [destacado])

  function cargarAMano() {
    olvidar()
    setMensaje('')
    setRevision({ inicial: reciboVacio(), avisos: [] })
  }

  function cerrar(texto: string) {
    const foco = lote ? archivos.current : revision?.lectura ? archivo.current : aMano.current
    setLote(undefined)
    setRevision(undefined)
    olvidar()
    setMensaje(texto)
    foco?.focus()
  }

  return (
    <section id="recibo" aria-labelledby="recibo-titulo" className="atajo-carga recibo-entrada" data-destacado={destacado || undefined}>
      <span className="atajo-carga-icono" aria-hidden="true"><ReceiptText size={18} strokeWidth={1.75} /></span>
      <div className="grid min-w-0 gap-0.5">
        <h3 id="recibo-titulo" className="m-0 text-sm font-semibold text-slate-900">Recibos de ANSES</h3>
        <p id="recibo-ayuda" className="m-0 text-sm text-slate-700">
          Importá hasta 12 archivos por lote (25 MB en total). Para varias fotos de un mismo recibo, usá «Elegir el recibo».
          El original queda en tu navegador. El caso conserva los cobros, el origen y las categorías excluidas.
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
        <span className="inline-flex">
          <input ref={archivos} id="recibos-lote" type="file" multiple disabled={leyendo || disabled} accept={ARCHIVOS_ACEPTADOS}
            aria-describedby="recibo-ayuda" className="peer sr-only"
            onChange={(event) => {
              const files = Array.from(event.currentTarget.files ?? [])
              event.currentTarget.value = ''
              leerLote(files)
            }} />
          <label htmlFor="recibos-lote" aria-disabled={leyendo || disabled}
            className="inicio-primario inline-flex cursor-pointer items-center peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2">
            Importar lote
          </label>
        </span>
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
      {lote && (
        <LoteRecibosDialog documentos={lote} existentes={existentes} periodoAlta={periodoAlta}
          numero={existentes.reduce((max, fila) => Math.max(max, fila.procedencia?.lote ?? 0), 0) + 1}
          cancelar={() => cerrar('Lote cancelado. Los cobros siguen sin cambios.')}
          aplicar={(elegidos) => {
            onAplicarLote(elegidos)
            cerrar(elegidos.length === 1 ? 'Se incorporó un mes del lote.' : `Se incorporaron ${elegidos.length} meses del lote.`)
          }} />
      )}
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
