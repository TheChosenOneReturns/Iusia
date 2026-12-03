import { lazy, Suspense, type ComponentProps } from 'react'
import type { Elenco as ElencoReal, Personaje as PersonajeReal } from './Elenco'

/**
 * El elenco es decorativo: viaja en su propio chunk y no pesa en la carga inicial (DESIGN.md §9.6). Mientras
 * llega, un SVG vacío del mismo tamaño reserva el lugar, así nada se corre (CLS). Se pide apenas el
 * navegador queda libre, de modo que casi siempre ya está cuando hace falta.
 */
const cargar = () => import('./Elenco')
const PersonajeDiferido = lazy(() => cargar().then((m) => ({ default: m.Personaje })))
const ElencoDiferido = lazy(() => cargar().then((m) => ({ default: m.Elenco })))

if (typeof window !== 'undefined') {
  const libre = window.requestIdleCallback ?? ((callback: () => void) => window.setTimeout(callback, 200))
  libre(() => void cargar())
}

type PersonajeProps = ComponentProps<typeof PersonajeReal>
type ElencoProps = ComponentProps<typeof ElencoReal>

export function Personaje(props: PersonajeProps) {
  const { quien, animo = 'neutral', gesto = 'ninguno', escena, alto = 120, className = '' } = props
  const ancho = escena ? 160 : 120
  const reserva = (
    <svg className={`personaje ${className}`.trim()} width={Math.round(alto * ancho / 172)} height={alto}
      data-quien={quien} data-animo={animo} data-gesto={gesto} data-escena={escena} aria-hidden="true" focusable="false" />
  )
  return (
    <Suspense fallback={reserva}>
      <PersonajeDiferido {...props} />
    </Suspense>
  )
}

export function Elenco(props: ElencoProps) {
  const { alto = 180, className = '' } = props
  const reserva = (
    <svg className={`elenco ${className}`.trim()} height={alto} width={Math.round(alto * 342 / 180)} aria-hidden="true" focusable="false" />
  )
  return (
    <Suspense fallback={reserva}>
      <ElencoDiferido {...props} />
    </Suspense>
  )
}
