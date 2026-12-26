import '../../styles/entrega.css'
import { Scale } from 'lucide-react'
import type { ReactNode } from 'react'
import { apiEnv } from '../../api/client'
import { comoTextoCss } from '../../components/layout/textoCss'
import { AvisoResultadosDesactualizados } from '../../components/ui/PropuestaDeBase'
import { Vineta } from '../../components/brand/Vineta'
import type { ResultadoDesactualizado } from '../../lib/caso/estadoBase'
import type { ConstanciaCitada } from '../../lib/casos/resultados'
import { formatPeriodo } from '../../lib/format'
import { HaberInicialPage } from '../haber-inicial/HaberInicialPage'
import { RetiroResult } from '../prestaciones/RetiroPage'
import { PensionResult } from '../prestaciones/PensionResult'
import { MobilityResults } from '../movilidad/MobilityResults'
import { LiquidationResults } from '../liquidacion/LiquidationResults'
import { ComparativoResults } from '../comparativo/ComparativoResults'
import { ConstanciasCitadas } from './ConstanciaImpresa'
import { EnElExpediente } from '../../lib/enElExpediente'
import { tituloDe, type Documento } from './documentos'
import { dataVersionOf, parametrosDeSeccion, sectionTitles, type CaseFile, type SectionKey } from './expediente'
import { HojaDelCliente } from './HojaDelCliente'
import { ParametrosDelCalculo, RemuneracionesDelPromedio } from './ParametrosDelCalculo'
import { resumenCliente } from './resumenCliente'

/**
 * El resumen para el cliente y el expediente técnico (DESIGN.md §16.2 y §16.4), de un caso o de lo que se entregó de él
 * (E4-03). Los dos salen de los mismos resultados y llevan la misma versión del cálculo. Muestra lo que devolvió la API,
 * con los mismos componentes de cada pantalla.
 */
export function DocumentosDelCaso({ documento, file, secciones, nombre, estudio, emitido, codigo, recomendacion, avisos, constanciasDe, faltaSellar = false, copia }: {
  documento: Documento
  file: CaseFile
  secciones: SectionKey[]
  nombre: string
  estudio?: string
  /** El día que se emite, ya escrito. */
  emitido: string
  codigo?: string
  recomendacion: string
  avisos: readonly ResultadoDesactualizado[]
  constanciasDe: (key: SectionKey) => ConstanciaCitada[]
  /** El caso se puede guardar para que cada resultado lleve su constancia. */
  faltaSellar?: boolean
  /** Es lo que se entregó y no el caso abierto: `caso` es cómo se llamaba y `accion` va junto al título de cada sección. */
  copia?: { caso: string; accion: (key: SectionKey) => ReactNode }
}) {
  const version = dataVersionOf(file)
  // En una copia, el título de la pantalla es el de la entrega.
  const Titulo = copia ? 'h2' : 'h1'
  const body: Record<SectionKey, () => ReactNode> = {
    haber: () => <HaberInicialPage calculation={file.haber} embedded nombre={copia?.caso} />,
    retiro: () => <RetiroResult result={file.retiro!} focusResult={false} />,
    pension: () => <PensionResult result={file.pension!} focusResult={false} />,
    comparativo: () => (
      <ComparativoResults resultado={file.comparativo!} serieCobros={file.serieComparada} embedded
        desactualizado={avisos.some(({ etapa }) => etapa === 'comparacion')} />
    ),
    movilidad: () => <MobilityResults legal={file.movilidad!.legal} judicial={file.movilidad!.judicial} excepciones={file.excepcionesMovilidad} focusResult={false} />,
    liquidacion: () => <LiquidationResults result={file.liquidacion!} serieCobros={file.serieCobros} excepciones={file.excepcionesLiquidacion} focusResult={false} />,
  }

  const conConstancia = secciones.some((key) => constanciasDe(key).length > 0)
  return (
    <>
      {(documento === 'resumen' || documento === 'ambos') && (
        <HojaDelCliente resumen={resumenCliente(file)} titulo={documento === 'resumen' ? Titulo : 'h2'} caso={nombre} estudio={estudio}
          emitido={emitido} datos={version} version={codigo} recomendacion={recomendacion} avisos={avisos} demostracion={apiEnv.mode === 'mock'} copia={Boolean(copia)} />
      )}

      {(documento === 'expediente' || documento === 'ambos') && (
        <section className="entrega-portada con-vineta" aria-labelledby={copia ? 'entrega-caso' : 'main-heading'}>
          <div className="entrega-banda" aria-hidden="true" />
          <Vineta grabado="sello" />
          <p className="entrega-marca">
            <span className="marca-ficha" aria-hidden="true"><Scale size={16} strokeWidth={1.9} /></span>
            Iusia · Expediente previsional
          </p>
          <Titulo id={copia ? 'entrega-caso' : 'main-heading'} tabIndex={-1} className="display-heading m-0">{nombre}</Titulo>
          <p className="m-0 text-slate-700">{emitido}{version && <> · datos oficiales de {formatPeriodo(version)}</>}{codigo && <> · versión del cálculo {codigo}</>}</p>
          <nav aria-label="Índice del expediente">
            <ol className="entrega-indice">
              {secciones.map((key, index) => (
                <li key={key}><a href={`#entrega-${key}`}><span className="tabular-amount">{index + 1}.</span> {sectionTitles[key]}</a></li>
              ))}
            </ol>
          </nav>
          <p className="m-0 text-sm text-slate-600">
            Cada monto viene del motor de cálculo de Iusia, con su fórmula, su norma y su fuente oficial en la trazabilidad.
            {conConstancia && ' Los resultados con constancia se comprueban sin cuenta con su código, en la página de verificación que figura junto a cada uno.'}
          </p>
          {faltaSellar && secciones.some((key) => constanciasDe(key).length === 0) && (
            <p className="no-print callout-banner is-warning m-0 text-sm">
              Hay resultados sin constancia: guardá el caso para que el servidor los selle y el expediente lleve sus códigos.
            </p>
          )}
          <AvisoResultadosDesactualizados items={avisos} rutaActual="/entrega" sinEnlaces={Boolean(copia)} />
        </section>
      )}

      {documento !== 'resumen' && secciones.map((key, index) => (
        <section key={key} id={`entrega-${key}`} className="entrega-seccion" data-seccion={key} aria-labelledby={`entrega-${key}-titulo`}>
          <div className="entrega-seccion-encabezado">
            <h2 id={`entrega-${key}-titulo`} tabIndex={-1} className="entrega-seccion-titulo">{documento === 'resultado' ? '' : `${index + 1}. `}{sectionTitles[key]}</h2>
            {copia?.accion(key)}
          </div>
          <ConstanciasCitadas constancias={constanciasDe(key)} />
          <EnElExpediente.Provider value={true}>{body[key]()}</EnElExpediente.Provider>
          {key === 'haber' && <RemuneracionesDelPromedio detalle={file.haber!.result.detalle_promedio} solicitud={file.solicitudes?.haber} />}
          <ParametrosDeSeccion clave={key} file={file} />
        </section>
      ))}
      {/* Al final: arriba, contaría como el primer bloque impreso y sumaría su margen. */}
      <style>{margenesDe({ codigo, emitido, ...(copia ? { nombre, titulo: tituloDe(documento, secciones) } : {}) })}</style>
    </>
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

/**
 * Al pie de cada hoja, de qué cálculo es: un papel suelto se puede juntar con el otro. En una copia también cambia el
 * encabezado, que si no diría el caso que está abierto y la fecha de hoy.
 */
function margenesDe({ codigo, emitido, nombre, titulo }: { codigo?: string; emitido: string; nombre?: string; titulo?: string }) {
  const letra = 'font: 500 8pt "IBM Plex Sans", system-ui, sans-serif; color: #414868;'
  const pie = codigo ? `@bottom-left { content: "Versión del cálculo ${codigo}"; ${letra} }` : ''
  const encabezado = nombre
    ? `@top-left { content: "${comoTextoCss(`Iusia · ${nombre}`)}"; } @top-right { content: "${comoTextoCss(`${titulo} · copia de lo entregado el ${emitido}`)}"; }`
    : ''
  const delResumen = nombre ? '' : `@page iusia-resumen { @top-right { content: "Resumen para el cliente · emitido el ${emitido}"; } }`
  return `@media print { @page { ${encabezado} ${pie} } @page iusia-wide { ${encabezado} ${pie} } ${nombre ? `@page iusia-resumen { ${encabezado} }` : delResumen} }`
}
