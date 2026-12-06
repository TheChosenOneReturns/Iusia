import { ArrowLeft, Printer, Scale, ShieldCheck } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { useCaseStore, useMarkStage } from '../../lib/caso/caseStore'
import { useSession } from '../../lib/casos/session'
import { selloVigente, separar, type ConstanciaCitada, type Etapa } from '../../lib/casos/resultados'
import { formatPeriodo } from '../../lib/format'
import { StateIllustration } from '../../components/ui/StateIllustration'
import { CodigoQr } from '../../components/ui/CodigoQr'
import { Vineta } from '../../components/brand/Vineta'
import { HaberInicialPage } from '../haber-inicial/HaberInicialPage'
import { RetiroResult } from '../prestaciones/RetiroPage'
import { PensionResult } from '../prestaciones/PensionResult'
import { MobilityResults } from '../movilidad/MobilityResults'
import { LiquidationResults } from '../liquidacion/LiquidationResults'
import { dataVersionOf, readCaseFile, sectionsOf, sectionTitles, type SectionKey } from './expediente'

const fecha = new Intl.DateTimeFormat('es-AR', { dateStyle: 'long' })

/** Las etapas guardadas que respaldan cada hoja del expediente. */
const etapasDeSeccion: Record<SectionKey, Etapa[]> = {
  haber: ['haber_inicial', 'comparacion'],
  retiro: ['retiro_invalidez'],
  pension: ['pension'],
  movilidad: ['movilidad'],
  liquidacion: ['liquidacion'],
}

/**
 * El código de cada constancia, su QR y dónde verificarla, para que quien reciba el papel lo compruebe sin cuenta:
 * con el teléfono, escaneando, o escribiendo la dirección.
 */
function Constancias({ constancias }: { constancias: ConstanciaCitada[] }) {
  if (constancias.length === 0) return null
  return (
    <div className="entrega-constancia">
      <ShieldCheck aria-hidden="true" size={16} strokeWidth={1.9} className="shrink-0" />
      <div className="grid min-w-0 gap-2">
        <span className="font-semibold">{constancias.length === 1 ? 'Constancia de cálculo' : 'Constancias de cálculo'}</span>
        {constancias.map((constancia) => (
          <div key={constancia.id} className="entrega-constancia-fila">
            <CodigoQr valor={constancia.verificacion_url} etiqueta={`QR para verificar la constancia ${constancia.codigo_verificacion}`} />
            <span className="grid min-w-0 gap-0.5">
              <code>{constancia.codigo_verificacion}</code>
              <span>Escaneá el código o verificala en <span className="entrega-constancia-url">{constancia.verificacion_url}</span></span>
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

/**
 * Expediente para imprimir (DESIGN.md §16.2): portada con la banda de guilloché, índice y cada resultado con su
 * trazabilidad abierta, en hojas propias. Lo que entrega un perito al juzgado tiene que leerse sin la pantalla.
 * Muestra lo que devolvió la API, con los mismos componentes de cada pantalla.
 */
export function EntregaPage() {
  const store = useCaseStore()
  const session = useSession()
  const markStage = useMarkStage()
  // El caso no cambia mientras se mira el expediente: se lee una vez al render.
  const file = readCaseFile(store)
  const sections = sectionsOf(file)
  const nombre = session.casoAbierto?.nombre ?? 'Caso sin guardar'
  const version = dataVersionOf(file)
  const hoy = fecha.format(new Date())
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
    movilidad: () => <MobilityResults legal={file.movilidad!.legal} judicial={file.movilidad!.judicial} focusResult={false} />,
    liquidacion: () => <LiquidationResults result={file.liquidacion!} focusResult={false} />,
  }

  return (
    <div className="entrega report-print grid min-w-0 gap-6">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <Link to="/inicio" className="inline-flex items-center gap-1.5 text-sm font-semibold text-link underline">
          <ArrowLeft aria-hidden="true" size={15} /> Volver
        </Link>
        <button type="button" className="inicio-primario" onClick={() => { markStage('entrega', '/entrega'); window.print() }}>
          <Printer aria-hidden="true" size={16} /> Imprimir o guardar PDF
        </button>
      </div>

      {/* En la impresión se repite arriba de cada hoja (position: fixed). */}
      <div className="entrega-encabezado" aria-hidden="true">
        <span>Iusia · {nombre}</span>
        <span>{version ? `Datos de ${formatPeriodo(version)}` : ''} · {hoy}</span>
      </div>

      <section className="entrega-portada con-vineta" aria-labelledby="main-heading">
        <div className="entrega-banda" aria-hidden="true" />
        <Vineta grabado="sello" />
        <p className="entrega-marca">
          <span className="marca-ficha" aria-hidden="true"><Scale size={16} strokeWidth={1.9} /></span>
          Iusia · Expediente previsional
        </p>
        <h1 id="main-heading" tabIndex={-1} className="display-heading m-0">{nombre}</h1>
        <p className="m-0 text-slate-700">{hoy}{version && <> · datos oficiales de {formatPeriodo(version)}</>}</p>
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
      </section>

      {sections.map((key, index) => (
        <section key={key} id={`entrega-${key}`} className="entrega-seccion" data-seccion={key} aria-labelledby={`entrega-${key}-titulo`}>
          <h2 id={`entrega-${key}-titulo`} className="entrega-seccion-titulo">{index + 1}. {sectionTitles[key]}</h2>
          <Constancias constancias={constanciasDe(key)} />
          {body[key]()}
        </section>
      ))}
    </div>
  )
}
