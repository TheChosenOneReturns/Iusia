import { useState } from 'react'
import { Files, X } from 'lucide-react'
import { Dialogo } from '../../components/ui/Dialogo'
import { StatusPill } from '../../components/ui/StatusPill'
import { formatPeriodo, formatPesos } from '../../lib/format'
import { secondaryButton } from '../caso/CaseFields'
import { huecosDeCobros, textoProcedencia } from '../liquidacion/procedenciaCobros'
import { ReciboDialog } from './ReciboDialog'
import { useClasificarLote } from './useClasificarLote'
import type { MesCargado } from './reciboDraft'
import { cobrosPrevistos, confirmados, decidir, type CobroConfirmado, type Decision, type DocumentoDelLote } from './loteRecibos'

function referencia(doc: DocumentoDelLote, i: number) {
  const fin = doc.pagina + (doc.lectura?.paginas.length ?? 1) - 1
  return `Recibo ${i + 1} · Archivo ${doc.archivo}` + (doc.lectura ? ` · pág. ${doc.pagina}${fin > doc.pagina ? '–' + fin : ''}` : '')
}

export function LoteRecibosDialog({ documentos, existentes, numero, periodoAlta, aplicar, cancelar }: {
  documentos: DocumentoDelLote[]
  existentes: readonly MesCargado[]
  numero: number
  periodoAlta?: string
  aplicar: (elegidos: CobroConfirmado[]) => void
  cancelar: () => void
}) {
  const [decisiones, setDecisiones] = useState<Decision[]>(() => Array.from({ length: documentos.length }))
  const [indice, setIndice] = useState<number>()
  const clasificacion = useClasificarLote(documentos, decisiones)
  const elegidos = confirmados(decisiones)
  const pendientes = decisiones.filter((d) => !d).length
  const omitidos = decisiones.length - pendientes - elegidos.length
  const previstos = cobrosPrevistos(existentes, elegidos)
  const periodos = documentos.map((doc, i) => {
    const d = decisiones[i]
    return d === 'omitido' ? '' : d?.cobrado.periodo ?? doc.inicial.periodo
  })
  const huecos = huecosDeCobros([...existentes, ...periodos.map((periodo) => ({ periodo }))])
  const [base] = useState(existentes)
  const cambioExterno = base !== existentes

  function resolver(i: number, decision: Decision) {
    setDecisiones((previas) => decidir(previas, i, decision))
    setIndice(undefined)
  }

  return <>
    <Dialogo id="lote-recibos" ancho onClose={cancelar}>{(cerrar) => (
      <div className="grid min-w-0 gap-4">
        <header className="flex items-start justify-between gap-2">
          <div className="grid gap-1">
            <h3 id="lote-recibos-titulo" className="surface-heading m-0 inline-flex items-center gap-2">
              <Files aria-hidden="true" size={20} /> Revisar lote de recibos
            </h3>
            <p id="lote-recibos-detalle" className="m-0 text-sm text-slate-700">
              Verificá que sean del mismo beneficio. Solo los meses confirmados pasarán a Liquidación al aplicar el lote.
            </p>
          </div>
          <button type="button" className="historia-dialog-close" aria-label="Cerrar sin aplicar el lote" onClick={() => { clasificacion.cancelar(); cerrar() }}>
            <X aria-hidden="true" size={18} />
          </button>
        </header>
        <div role="status" className="flex flex-wrap gap-2">
          <StatusPill tone="positive">Confirmados · {elegidos.length}</StatusPill>
          <StatusPill tone={pendientes ? 'warning' : 'positive'}>Pendientes · {pendientes}</StatusPill>
          <StatusPill tone="prescribed">Omitidos · {omitidos}</StatusPill>
        </div>
        {clasificacion.hayPendientes && (
          <div className="flex flex-wrap items-center gap-2">
            <p className="m-0 flex-[1_1_15rem] text-xs text-slate-700">
              Al clasificar se envían al motor los conceptos, el mes y el neto de los recibos completos.
              También podés revisarlos de a uno.
            </p>
            <button type="button" className={secondaryButton} disabled={Boolean(clasificacion.avance)} onClick={clasificacion.clasificar}>
              {clasificacion.avance || 'Clasificar lote'}
            </button>
          </div>
        )}
        {cambioExterno && <p role="alert" className="callout-banner is-warning m-0">Los cobros cambiaron. Cancelá y volvé a abrir el lote para compararlos.</p>}
        {huecos.length > 0 && <p className="callout-banner is-warning m-0 text-sm">
          <strong>{pendientes ? 'Posibles períodos sin cargar' : 'Períodos sin cargar'}</strong>{huecos.join(' · ')}
        </p>}
        <ol aria-label="Recibos del lote" className="m-0 grid max-h-[45dvh] min-w-0 list-none gap-2 overflow-y-auto overscroll-contain p-1">
          {documentos.map((doc, i) => {
            const d = decisiones[i]
            const mes = periodos[i] || doc.inicial.periodo
            const repetido = mes && periodos.some((p, j) => p === mes && i !== j)
            const cargado = mes && existentes.some((fila) => fila.periodo === mes)
            const ilegible = !doc.inicial.filas.some(({ monto }) => monto)
            const resultado = clasificacion.resultados[i]
            return (
              <li key={i} className="recibo-detalle flex flex-wrap items-center justify-between gap-2">
                <div className="grid min-w-0 flex-[1_1_14rem] gap-1 text-sm">
                  <span className="text-xs text-slate-600">{referencia(doc, i)}</span>
                  <strong className="tabular-amount">{mes ? formatPeriodo(mes) : 'Mes pendiente'}
                    {d === 'omitido' ? ' · Omitido' : d ? ` · ${formatPesos(d.cobrado.monto)} · Confirmado` : ''}
                  </strong>
                  {d && d !== 'omitido' && <span className="text-xs text-slate-700">{textoProcedencia(d.origen)}</span>}
                  {!d && <>
                    {resultado === null && <span>Falló la clasificación. Reintentá o revisá este recibo.</span>}
                    {resultado?.cobrado && <span className="tabular-amount">Haber del mes · {formatPesos(resultado.cobrado.monto)}</span>}
                    {resultado && (!resultado.cobrado || resultado.a_confirmar.length > 0) && <span>Hay datos por confirmar.</span>}
                    {ilegible && <span>Sin lectura útil. Podés cargarlo a mano.</span>}
                    {!ilegible && doc.avisos.length > 0 && <span>Hay avisos de lectura para revisar.</span>}
                    {doc.duplicadoDe && <span>Posible duplicado del recibo {doc.duplicadoDe}.</span>}
                    {repetido && !doc.duplicadoDe && <span>Hay otro recibo del mismo mes.</span>}
                    {cargado && <span>Mes ya cargado en Liquidación.</span>}
                  </>}
                </div>
                <fieldset disabled={Boolean(clasificacion.avance)} className="m-0 flex min-w-0 flex-wrap items-center gap-2 border-0 p-0">
                  {d ? <button type="button" className={secondaryButton} onClick={() => resolver(i, undefined)}
                    aria-label={`Deshacer decisión del recibo ${i + 1}`}>Deshacer</button> : <>
                    <button type="button" className="payment-ledger-ghost min-h-11" onClick={() => resolver(i, 'omitido')}
                      aria-label={`Omitir recibo ${i + 1}`}>Omitir</button>
                    <button type="button" className={secondaryButton} onClick={() => setIndice(i)}
                      aria-label={`Revisar recibo ${i + 1}`}>Revisar</button>
                  </>}
                </fieldset>
              </li>
            )
          })}
        </ol>
        <footer className="historia-acciones justify-end">
          <button type="button" className={secondaryButton} onClick={() => { clasificacion.cancelar(); cerrar() }}>Cancelar lote</button>
          <button type="button" className="inicio-primario" disabled={pendientes > 0 || !elegidos.length || cambioExterno}
            onClick={() => aplicar(elegidos)}>Aplicar lote</button>
        </footer>
      </div>
    )}</Dialogo>
    {indice !== undefined && (
      <ReciboDialog {...documentos[indice]} existentes={previstos} periodoAlta={periodoAlta}
        enLote={{ referencia: referencia(documentos[indice], indice), omitir: () => resolver(indice, 'omitido'), resultado: clasificacion.resultados[indice] }}
        onCerrar={() => setIndice(undefined)}
        onSumar={(cobrado, origen) => {
          const doc = documentos[indice]
          resolver(indice, { cobrado, origen: {
            ...origen, documento: doc.archivo, lote: numero,
            ...(origen.paginas && { paginas: origen.paginas.map((p) => p + doc.pagina - 1) }),
          } })
        }} />
    )}
  </>
}
