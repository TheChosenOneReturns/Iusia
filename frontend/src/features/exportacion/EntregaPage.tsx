import { ArrowLeft, Printer } from 'lucide-react'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useCaseField, useCaseStore } from '../../lib/caso/caseStore'
import { useResultadosDesactualizados } from '../../lib/caso/baseDelCaso'
import { nombreCompleto, useSession } from '../../lib/casos/session'
import { StateIllustration } from '../../components/ui/StateIllustration'
import { constanciasDeSeccion, documentos } from './documentos'
import { DocumentosDelCaso } from './DocumentosDelCaso'
import { avisosDeLasSecciones, readCaseFile, sectionsOf } from './expediente'
import { LARGO_DE_LA_NOTA } from './resumenCliente'
import { useEntregar } from './useEntregar'
import { versionDelCalculo } from './versionDelCalculo'

const fecha = new Intl.DateTimeFormat('es-AR', { dateStyle: 'long' })

/** Lo que se entrega del caso abierto, para imprimir: una hoja para el cliente, el expediente técnico o los dos. */
export function EntregaPage() {
  const store = useCaseStore()
  const session = useSession()
  const entregar = useEntregar()
  const [parametros, setParametros] = useSearchParams()
  const [recomendacion, setRecomendacion] = useCaseField('entrega.recomendacion', '')
  const [emision] = useState(() => new Date())
  // Suscribe la pantalla al caso: la recomendación y los avisos cambian sin salir de acá.
  useResultadosDesactualizados()
  // El caso no cambia mientras se mira el expediente: se lee una vez al render.
  const file = readCaseFile(store)
  const sections = sectionsOf(file)
  const nombre = nombreCompleto(session.casoAbierto) ?? 'Caso sin guardar'
  const codigo = versionDelCalculo(store)
  const pedido = parametros.get('documento')
  const documento = pedido === 'resumen' || pedido === 'ambos' ? pedido : 'expediente'
  const sellos = session.casoAbierto?.sellos

  if (sections.length === 0) {
    return (
      <div className="surface state-empty grid justify-items-start gap-3 p-6">
        <StateIllustration name="expediente-vacio" size={112} />
        <h1 id="main-heading" tabIndex={-1} className="surface-heading m-0">Todavía no hay resultados para entregar</h1>
        <Link to="/caso" className="inicio-primario">Ir a la carga del caso</Link>
      </div>
    )
  }

  return (
    <div className="entrega report-print grid min-w-0 gap-6">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <Link to="/inicio" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-link underline">
          <ArrowLeft aria-hidden="true" size={15} /> Volver
        </Link>
        <button type="button" className="inicio-primario" onClick={() => { entregar(documento, 'pdf', { ruta: '/entrega' }); window.print() }}>
          <Printer aria-hidden="true" size={16} /> Imprimir o guardar PDF
        </button>
      </div>

      <div className="no-print surface grid gap-4 p-4 sm:p-6">
        <div className="grid justify-items-start gap-2">
          <div role="group" aria-label="Qué se imprime" className="segmented-group">
            {(Object.keys(documentos) as (keyof typeof documentos)[]).map((clave) => (
              <button key={clave} type="button" className="segmented-btn" aria-pressed={documento === clave}
                onClick={() => setParametros(clave === 'expediente' ? {} : { documento: clave }, { replace: true })}>
                {documentos[clave]}
              </button>
            ))}
          </div>
          <p className="m-0 text-sm text-slate-700">
            {documento === 'resumen' ? 'Una hoja para leer sin saber de cálculo previsional.'
              : documento === 'expediente' ? 'Cada resultado con sus parámetros, sus meses, su norma y su fuente.'
                : 'Primero la hoja para el cliente y después el expediente técnico.'}
            {codigo && <> Versión del cálculo: <strong className="tabular-amount">{codigo}</strong>. Los dos documentos llevan la misma.</>}
          </p>
        </div>
        {documento !== 'expediente' && (
          <div className="grid gap-1.5">
            <label htmlFor="entrega-recomendacion" className="text-sm font-semibold text-slate-900">Recomendación del estudio (opcional)</label>
            <textarea id="entrega-recomendacion" rows={3} maxLength={LARGO_DE_LA_NOTA} value={recomendacion} aria-describedby="entrega-recomendacion-ayuda"
              className="w-full rounded-lg border border-slate-400 bg-paper px-3 py-2 text-base text-slate-900"
              onChange={(event) => setRecomendacion(event.target.value)} />
            <p id="entrega-recomendacion-ayuda" className="m-0 text-xs text-slate-600">
              Sale en el resumen, separada de lo que calcula Iusia. Se guarda con el caso. Hasta {LARGO_DE_LA_NOTA} caracteres.
            </p>
          </div>
        )}
      </div>

      <DocumentosDelCaso documento={documento} file={file} secciones={sections} nombre={nombre} estudio={session.sesion?.estudio.nombre}
        emitido={fecha.format(emision)} codigo={codigo} recomendacion={recomendacion} avisos={avisosDeLasSecciones(store, sections)}
        constanciasDe={constanciasDeSeccion(store, sellos)} faltaSellar={Boolean(sellos)} />
    </div>
  )
}
