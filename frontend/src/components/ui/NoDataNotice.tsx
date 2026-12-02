import type { ReactNode } from 'react'
import { StateIllustration } from './StateIllustration'

/**
 * Aviso de datos faltantes (DESIGN.md §10.3, «sin datos para el período»): no
 * es un error del profesional, así que va en tono de advertencia, con el
 * mensaje del motor y qué se puede hacer en esta pantalla.
 */
export function NoDataNotice({ suggestion, children }: { suggestion: ReactNode; children: ReactNode }) {
  return (
    <div className="no-data-notice">
      <StateIllustration name="sin-datos-periodo" size={92} />
      <div className="grid min-w-0 gap-1.5">
        <p className="m-0 font-semibold text-slate-950">Faltan datos oficiales para este cálculo</p>
        <div className="grid gap-1 text-sm">{children}</div>
        <p className="m-0 text-sm text-slate-700">{suggestion}</p>
      </div>
    </div>
  )
}
