import { ArrowLeft, Printer, Scale } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { apiEnv } from '../../api/client'
import { useCaseField, useCaseStore } from '../../lib/caso/caseStore'
import { useResultadosDesactualizados } from '../../lib/caso/baseDelCaso'
import { AvisoResultadosDesactualizados } from '../../components/ui/PropuestaDeBase'
import { nombreCompleto, useSession } from '../../lib/casos/session'
import { selloVigente, separar, type Etapa } from '../../lib/casos/resultados'
import { formatPeriodo } from '../../lib/format'
import { StateIllustration } from '../../components/ui/StateIllustration'
import { ConstanciasCitadas } from './ConstanciaImpresa'
import { EnElExpediente } from './constanciasVigentes'
import { Vineta } from '../../components/brand/Vineta'
import { HaberInicialPage } from '../haber-inicial/HaberInicialPage'
import { RetiroResult } from '../prestaciones/RetiroPage'
import { PensionResult } from '../prestaciones/PensionResult'
import { MobilityResults } from '../movilidad/MobilityResults'
import { LiquidationResults } from '../liquidacion/LiquidationResults'
import { ComparativoResults } from '../comparativo/ComparativoResults'
import { avisosDelExpediente, dataVersionOf, parametrosDeSeccion, readCaseFile, sectionsOf, sectionTitles, type CaseFile, type SectionKey } from './expediente'
import { ParametrosDelCalculo, RemuneracionesDelPromedio } from './ParametrosDelCalculo'
import { HojaDelCliente } from './HojaDelCliente'
import { LARGO_DE_LA_NOTA, resumenCliente } from './resumenCliente'
import { useEntregar } from './useEntregar'
import { versionDelCalculo } from './versionDelCalculo'

const fecha = new Intl.DateTimeFormat('es-AR', { dateStyle: 'long' })

/** Las etapas guardadas que respaldan cada hoja del expediente. */
const etapasDeSeccion: Record<SectionKey, Etapa[]> = {
  haber: ['haber_inicial', 'comparacion'],
  retiro: ['retiro_invalidez'],
  pension: ['pension'],
  // Comparar escenarios no se sella: cada uno se liquida, y esa liquidación es la que lleva constancia.
  comparativo: [],
  movilidad: ['movilidad'],
  liquidacion: ['liquidacion'],
}

const documentos = { resumen: 'Resumen para el cliente', expediente: 'Expediente técnico', ambos: 'Los dos' } as const
type Documento = keyof typeof documentos

/**
 * Lo que se entrega de un caso (DESIGN.md §16.2 y §16.4), para imprimir: una hoja para el cliente y el expediente
 * técnico, con portada, índice y cada resultado con sus parámetros y su trazabilidad abierta. Los dos se arman en el
 * mismo momento con los mismos resultados y llevan la misma versión del cálculo. Muestra lo que devolvió la API, con
 * los mismos componentes de cada pantalla.
 */
export function EntregaPage() {
  const store = useCaseStore()
  const session = useSession()
  const entregar = useEntregar()
  const [parametros, setParametros] = useSearchParams()
  const [recomendacion, setRecomendacion] = useCaseField('entrega.recomendacion', '')
  const [emision] = useState(() => new Date())
  // Suscribe la pantalla al caso: la recomendación y los avisos cambian sin salir de acá.
  useResultadosDesactualizados()
  const desactualizados = avisosDelExpediente(store)
  // El caso no cambia mientras se mira el expediente: se lee una vez al render.
  const file = readCaseFile(store)
  const sections = sectionsOf(file)
  const desactualizadosEnExpediente = desactualizados.filter((item) => {
    if (item.etapa === 'haber') return sections.includes('haber') || Boolean(store?.get('haber.calculo'))
    if (item.etapa === 'movilidad') return sections.includes('movilidad') || Boolean(store?.get('movilidad.solicitud'))
    if (item.etapa === 'comparacion') return sections.includes('comparativo')
    if (item.etapa === 'liquidacion') return sections.includes('liquidacion') || Boolean(store?.get('liquidacion.solicitud'))
    return false
  })
  const nombre = nombreCompleto(session.casoAbierto) ?? 'Caso sin guardar'
  const version = dataVersionOf(file)
  const codigo = versionDelCalculo(store)
  const hoy = fecha.format(emision)
  const pedido = parametros.get('documento')
  const documento: Documento = pedido === 'resumen' || pedido === 'ambos' ? pedido : 'expediente'
  // Un código se imprime solo si el resultado en memoria es el que se selló al guardar.
  const sellos = session.casoAbierto?.sellos
  const actuales = store ? separar(store.snapshot()).resultados : {}
  const constanciasDe = (key: SectionKey) => etapasDeSeccion[key].flatMap((etapa) => selloVigente(sellos, etapa, actuales[etapa])?.constancias ?? [])

  if (sections.length === 0) {
    return (
      <div className="surface state-empty grid justify-items-start gap-3 p-6">
        <StateIllustration name="expediente-vacio" size={112} />
        <h1 id="main-heading" tabIndex={-1} className="surface-heading m-0">Todavía no hay resultados para entregar</h1>
        <Link to="/caso" className="inicio-primario">Ir a la carga del caso</Link>
      </div>
    )
  }

  const body: Record<SectionKey, () => ReactNode> = {
    haber: () => <HaberInicialPage calculation={file.haber} embedded />,
    retiro: () => <RetiroResult result={file.retiro!} focusResult={false} />,
    pension: () => <PensionResult result={file.pension!} focusResult={false} />,
    comparativo: () => (
      <ComparativoResults resultado={file.comparativo!} serieCobros={file.serieComparada} embedded
        desactualizado={desactualizados.some(({ etapa }) => etapa === 'comparacion')} />
    ),
    movilidad: () => <MobilityResults legal={file.movilidad!.legal} judicial={file.movilidad!.judicial} excepciones={file.excepcionesMovilidad} focusResult={false} />,
    liquidacion: () => <LiquidationResults result={file.liquidacion!} serieCobros={file.serieCobros} excepciones={file.excepcionesLiquidacion} focusResult={false} />,
  }

  return (
    <div className="entrega report-print grid min-w-0 gap-6">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <Link to="/inicio" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-link underline">
          <ArrowLeft aria-hidden="true" size={15} /> Volver
        </Link>
        <button type="button" className="inicio-primario" onClick={() => { entregar(documento, 'pdf', '/entrega'); window.print() }}>
          <Printer aria-hidden="true" size={16} /> Imprimir o guardar PDF
        </button>
      </div>

      <div className="no-print surface grid gap-4 p-4 sm:p-6">
        <div className="grid justify-items-start gap-2">
          <div role="group" aria-label="Qué se imprime" className="segmented-group">
            {(Object.keys(documentos) as Documento[]).map((clave) => (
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

      {documento !== 'expediente' && (
        <HojaDelCliente resumen={resumenCliente(file)} titulo={documento === 'resumen' ? 'h1' : 'h2'} caso={nombre} estudio={session.sesion?.estudio.nombre}
          emitido={hoy} datos={version} version={codigo} recomendacion={recomendacion} avisos={desactualizadosEnExpediente} demostracion={apiEnv.mode === 'mock'} />
      )}

      {documento !== 'resumen' && <>
      <section className="entrega-portada con-vineta" aria-labelledby="main-heading">
        <div className="entrega-banda" aria-hidden="true" />
        <Vineta grabado="sello" />
        <p className="entrega-marca">
          <span className="marca-ficha" aria-hidden="true"><Scale size={16} strokeWidth={1.9} /></span>
          Iusia · Expediente previsional
        </p>
        <h1 id="main-heading" tabIndex={-1} className="display-heading m-0">{nombre}</h1>
        <p className="m-0 text-slate-700">{hoy}{version && <> · datos oficiales de {formatPeriodo(version)}</>}{codigo && <> · versión del cálculo {codigo}</>}</p>
        <nav aria-label="Índice del expediente">
          <ol className="entrega-indice">
            {sections.map((key, index) => (
              <li key={key}><a href={`#entrega-${key}`}><span className="tabular-amount">{index + 1}.</span> {sectionTitles[key]}</a></li>
            ))}
          </ol>
        </nav>
        <p className="m-0 text-xs text-slate-600">
          Cada monto viene del motor de cálculo de Iusia, con su fórmula, su norma y su fuente oficial en la trazabilidad.
          {sections.some((key) => constanciasDe(key).length > 0) && ' Los resultados con constancia se comprueban sin cuenta con su código, en la página de verificación que figura junto a cada uno.'}
        </p>
        {sellos && sections.some((key) => constanciasDe(key).length === 0) && (
          <p className="no-print callout-banner is-warning m-0 text-sm">
            Hay resultados sin constancia: guardá el caso para que el servidor los selle y el expediente lleve sus códigos.
          </p>
        )}
        <AvisoResultadosDesactualizados items={desactualizadosEnExpediente} rutaActual="/entrega" />
      </section>

      {sections.map((key, index) => (
        <section key={key} id={`entrega-${key}`} className="entrega-seccion" data-seccion={key} aria-labelledby={`entrega-${key}-titulo`}>
          <h2 id={`entrega-${key}-titulo`} className="entrega-seccion-titulo">{index + 1}. {sectionTitles[key]}</h2>
          <ConstanciasCitadas constancias={constanciasDe(key)} />
          <EnElExpediente.Provider value={true}>{body[key]()}</EnElExpediente.Provider>
          {key === 'haber' && <RemuneracionesDelPromedio detalle={file.haber!.result.detalle_promedio} solicitud={file.solicitudes?.haber} />}
          <ParametrosDeSeccion clave={key} file={file} />
        </section>
      ))}
      </>}
      {/* Al final: arriba, contaría como el primer bloque impreso y sumaría su margen. */}
      <style>{margenesDe(codigo, hoy)}</style>
    </div>
  )
}

function ParametrosDeSeccion({ clave, file }: { clave: SectionKey; file: CaseFile }) {
  const { propios, caso } = parametrosDeSeccion(clave, file)
  return (
    <>
      <ParametrosDelCalculo id={`parametros-${clave}`} titulo="Parámetros del cálculo" parametros={propios} />
      {caso && <ParametrosDelCalculo id={`parametros-${clave}-caso`} titulo="Caso con que se comparó" parametros={caso} />}
    </>
  )
}

/** Al pie de cada hoja, de qué cálculo es: un papel suelto se puede juntar con el otro. */
function margenesDe(codigo: string | undefined, hoy: string) {
  const letra = 'font: 500 8pt "IBM Plex Sans", system-ui, sans-serif; color: #414868;'
  const pie = codigo ? `@bottom-left { content: "Versión del cálculo ${codigo}"; ${letra} }` : ''
  return `@media print { @page { ${pie} } @page iusia-wide { ${pie} } @page iusia-resumen { @top-right { content: "Resumen para el cliente · emitido el ${hoy}"; } } }`
}
