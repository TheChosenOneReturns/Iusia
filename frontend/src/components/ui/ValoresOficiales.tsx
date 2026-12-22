import { ExternalLink } from 'lucide-react'
import { useState } from 'react'
import { contar } from '../../lib/format'
import { importe, lapso, origen, valoresEnTexto, type Insumo } from '../../lib/valoresOficiales'

/** Los que se ven sin pedirlos. Por uno, dos o tres más no vale la pena un botón. */
const VISIBLES = 12
const TOLERANCIA = 3

function Enlace({ texto, url }: { texto: string; url?: string }) {
  if (!url?.startsWith('https://')) return <>{texto}</>
  return (
    <a className="inline-flex items-center gap-1 text-link underline hover:text-link-hover" href={url}>
      {texto}
      <ExternalLink aria-hidden="true" size={11} className="shrink-0" />
    </a>
  )
}

function Dato({ insumo }: { insumo: Insumo }) {
  const [todos, setTodos] = useState(false)
  const { concepto, unidad, valores, fuente_url } = insumo
  const comun = origen(insumo)
  const conResto = valores.length > VISIBLES + TOLERANCIA
  const visibles = todos || !conResto ? valores : valores.slice(0, VISIBLES)
  const conNorma = valores.some((v) => v.norma)
  return (
    <div className="valor-oficial">
      <p className="valor-oficial-dato">
        <span className="font-semibold text-slate-900">{concepto}</span>
        {comun && <span className="text-slate-600"><Enlace texto={comun} url={fuente_url} /></span>}
      </p>
      <dl className="valor-oficial-lista no-print" data-con-norma={conNorma || undefined}>
        {visibles.map((v) => (
          <div key={v.desde}>
            <dt>{lapso(v)}</dt>
            <dd className="tabular-amount font-medium text-slate-950">{importe(v.valor, unidad)}</dd>
            {v.norma && <dd className="text-slate-600"><Enlace texto={v.norma} url={v.fuente_url} /></dd>}
          </div>
        ))}
      </dl>
      {conResto && (
        <button type="button" className="valor-oficial-mas no-print" aria-expanded={todos} onClick={() => setTodos(!todos)}>
          {todos ? 'Ver menos' : `Ver los ${contar(valores.length, 'valor', 'valores')}`}
        </button>
      )}
      {/* En papel van todos, en un solo párrafo: una liquidación larga usa cientos. */}
      <p className="valor-oficial-papel solo-impresion">{valoresEnTexto(insumo)}</p>
    </div>
  )
}

/** Los valores de tablas oficiales con que se hizo un paso, para rehacer la cuenta sin buscarlos (B-12). */
export function ValoresOficiales({ insumos }: { insumos: readonly Insumo[] }) {
  return (
    <div className="valores-oficiales">
      <p className="valores-oficiales-titulo">Valores oficiales que usó</p>
      {insumos.map((insumo) => <Dato key={`${insumo.dato}-${insumo.fuente ?? ''}`} insumo={insumo} />)}
    </div>
  )
}
