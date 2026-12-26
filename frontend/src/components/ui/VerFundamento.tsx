import { BadgeCheck, BookOpenCheck, CircleDashed } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import type { components } from '../../api/schema'
import { criteriosDeEscenarios, revisionDe, sinRegistro, type Criterio } from '../../lib/criterios'
import { formatPeriodo } from '../../lib/format'
import { Dialogo } from './Dialogo'
import { Marcado } from './Marcado'
import { StatusPill } from './StatusPill'
import { MoneyDisplay, NormBadge } from './TraceabilityPrimitives'

type Paso = Pick<components['schemas']['Paso'], 'paso' | 'formula' | 'norma' | 'fuente' | 'fuente_url'>

const CRITERIOS_VISIBLES = 4

/**
 * «Ver fundamento» junto a un importe clave (E1-07): la fórmula, la norma con su fuente, el período, los datos con que
 * se calculó y si un previsionalista validó los criterios. Todo viene en la respuesta; la pantalla no interpreta.
 */
export function VerFundamento({ titulo, importe, paso, nota, periodo, versionDatos, criterios, pasos, onVerPasos, tono = 'tinta' }: {
  /** De qué es el importe, por ejemplo «Haber inicial». */
  titulo: string
  importe: string
  paso?: Paso
  /** Algo que hay que saber antes de usar el importe, por ejemplo que no se cumplen los requisitos. */
  nota?: string
  /** A qué período corresponde, por ejemplo «Alta en 11/2026». */
  periodo: string
  versionDatos: string
  /** Los `criterios` del resultado. Sin el campo, la respuesta no los informa, que no es lo mismo que ninguno. */
  criterios?: readonly Criterio[]
  pasos?: number
  onVerPasos?: () => void
  /** Sobre el veredicto oscuro o sobre papel. */
  tono?: 'tinta' | 'papel'
}) {
  const id = useId()
  const [abierto, setAbierto] = useState(false)
  const despues = useRef<(() => void) | undefined>(undefined)
  const fichas = criteriosDeEscenarios(['', { criterios }]).criterios.map((criterio) => ({ criterio, ...revisionDe(criterio) }))
  const pendientes = fichas.filter(({ validado }) => !validado).length

  return (
    <>
      <button type="button" data-fundamento className={`boton-chico no-print${tono === 'tinta' ? ' is-on-ink' : ''}`} aria-haspopup="dialog" onClick={() => setAbierto(true)}>
        <BookOpenCheck aria-hidden="true" size={16} strokeWidth={1.9} /> Ver fundamento
        <span className="sr-only"> de {titulo}</span>
      </button>
      {abierto && (
        <Dialogo id={id} ancho onClose={() => {
          setAbierto(false)
          despues.current?.()
          despues.current = undefined
        }}>
          {(cerrar) => (
            <div className="grid gap-4">
              <div className="grid gap-1">
                <h2 id={`${id}-titulo`} className="surface-heading m-0">Fundamento · {titulo}</h2>
                <p className="fundamento-importe m-0"><Marcado clave="fundamento" espera={420}><MoneyDisplay amount={importe} /></Marcado></p>
                <p id={`${id}-detalle`} className="m-0 text-sm text-slate-700">{periodo} · calculado con los datos oficiales de {formatPeriodo(versionDatos)}</p>
              </div>
              {nota && <p className="callout-banner is-warning m-0">{nota}</p>}
              <section className="grid gap-2" aria-labelledby={`${id}-formula`}>
                <h3 id={`${id}-formula`} className="fundamento-rotulo">Fórmula, norma y fuente</h3>
                {paso ? (
                  <>
                    <p className="m-0 text-sm font-semibold text-slate-900">{paso.paso}</p>
                    <p className="fundamento-formula">{paso.formula}</p>
                    <div className="fundamento-norma justify-self-start"><NormBadge norma={paso.norma} fuente={paso.fuente} fuenteUrl={paso.fuente_url} /></div>
                    {!paso.fuente_url && <p className="m-0 text-sm text-slate-600">La respuesta no trae un enlace al texto oficial de este paso.</p>}
                  </>
                ) : (
                  <p className="m-0 text-sm text-slate-700">La respuesta no señala un paso para este importe. Revisá la trazabilidad completa antes de usarlo.</p>
                )}
              </section>
              <section className="grid gap-2" aria-labelledby={`${id}-criterios`}>
                <h3 id={`${id}-criterios`} className="fundamento-rotulo">Criterios de interpretación</h3>
                {!criterios ? <p className="m-0 text-sm text-slate-700">{sinRegistro}</p> : fichas.length === 0 ? (
                  <p className="m-0 text-sm text-slate-700">Este cálculo no aplicó criterios de interpretación.</p>
                ) : (
                  <>
                    <p className="fundamento-criterios m-0 flex flex-wrap items-center gap-2 text-sm text-slate-700">
                      {pendientes > 0
                        ? <StatusPill tone="warning" icon={CircleDashed}>{pendientes === fichas.length ? 'Sin validar' : `${pendientes} sin validar`}</StatusPill>
                        : <StatusPill tone="positive" icon={BadgeCheck}>Validados</StatusPill>}
                      {pendientes > 0 ? 'Consultalos con un previsionalista antes de entregar el informe.' : 'Con la revisión de un previsionalista.'}
                    </p>
                    <ul className="m-0 grid list-disc gap-1 ps-5 text-sm text-slate-800">
                      {fichas.slice(0, CRITERIOS_VISIBLES).map(({ criterio, validado }, i) => (
                        <li key={`${criterio.id}-${i}`}>{criterio.nombre}{pendientes > 0 && pendientes < fichas.length && (validado ? ' (validado)' : ' (sin validar)')}</li>
                      ))}
                      {fichas.length > CRITERIOS_VISIBLES && <li>Y {fichas.length - CRITERIOS_VISIBLES} más, en la trazabilidad.</li>}
                    </ul>
                  </>
                )}
              </section>
              <div className="flex flex-wrap justify-end gap-2">
                {onVerPasos && (
                  <button type="button" className="boton" onClick={() => { despues.current = onVerPasos; cerrar() }}>
                    {pasos && pasos > 1 ? `Ver los ${pasos} pasos` : 'Ver la trazabilidad'}
                  </button>
                )}
                <button type="button" className="boton-principal" onClick={cerrar}>Cerrar</button>
              </div>
            </div>
          )}
        </Dialogo>
      )}
    </>
  )
}
