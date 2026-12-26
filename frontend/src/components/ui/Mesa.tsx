import '../../styles/mesa.css'
import { ArrowDown, PencilLine, RotateCw } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'
import { gestosPermitidos } from '../../lib/movimiento'
import type { EstadoDeMesa } from '../../lib/useMesa'

export interface DatoDeMesa { rotulo: string; valor: ReactNode }

/**
 * Los datos y su resultado en la misma mesa (§21.1bs). Calculado, los datos quedan en un renglón con «Cambiar datos». Abiertos, el
 * importe acompaña al pie y se rehace al editar.
 */
export function Mesa({ mesa, id, datos, lectura, rehacer = 'Volver a calcular', formulario, children }: {
  mesa: EstadoDeMesa
  id: string
  /** Con qué se calculó, en pocas palabras. */
  datos: readonly (DatoDeMesa | false | undefined)[]
  /** Lo que se sigue mientras se cambian los datos. */
  lectura?: { rotulo: string; valor: string }
  /** Donde la cuenta no se rehace sola, cómo se llama volver a hacerla. */
  rehacer?: string
  formulario: ReactNode
  /** El resultado; nada si todavía no hay. */
  children: ReactNode
}) {
  const ultimo = useRef<{ children: ReactNode; lectura?: { rotulo: string; valor: string } }>({ children: null })
  const vivo = Boolean(children)
  useEffect(() => { if (vivo) ultimo.current = { children, lectura } })
  const lugar = useRef<HTMLDivElement>(null)
  const resultado = useRef<HTMLDivElement>(null)
  const { plegada, viejo, calculando, falta } = mesa
  const leida = lectura ?? ultimo.current.lectura

  function abrir() {
    mesa.abrir()
    requestAnimationFrame(() => {
      lugar.current?.scrollIntoView?.({ block: 'start', behavior: gestosPermitidos() ? 'smooth' : 'auto' })
      lugar.current?.querySelector<HTMLElement>('input:not([type="hidden"], :disabled), select:not(:disabled)')?.focus({ preventScroll: true })
    })
  }
  function enfocarResultado() {
    const titulo = resultado.current?.querySelector<HTMLElement>('h2[tabindex="-1"]')
    titulo?.scrollIntoView?.({ block: 'start' })
    titulo?.focus({ preventScroll: true })
  }
  function irAlResultado() {
    mesa.plegar()
    requestAnimationFrame(enfocarResultado)
  }
  // Al plegarse, el botón que se tocó deja de existir: si el resultado no tomó el foco, lo toma acá.
  const estaba = useRef(plegada)
  useEffect(() => {
    if (plegada && !estaba.current && (!document.activeElement || document.activeElement === document.body || lugar.current?.contains(document.activeElement))) enfocarResultado()
    estaba.current = plegada
  }, [plegada])

  return (
    <>
      {plegada && (
        <div className="mesa-ficha no-print">
          <dl>
            {datos.map((dato) => dato && <div key={dato.rotulo}><dt>{dato.rotulo}</dt><dd>{dato.valor}</dd></div>)}
          </dl>
          <button type="button" className="mesa-cambiar" aria-expanded={false} aria-controls={`${id}-datos`} onClick={abrir}>
            <PencilLine aria-hidden="true" size={16} strokeWidth={1.9} /> Cambiar datos
          </button>
        </div>
      )}
      <div ref={lugar} id={`${id}-datos`} className="mesa-datos no-print" data-plegada={plegada || undefined} data-sola={(mesa.automatico && mesa.hay) || undefined}
        inert={plegada} onSubmitCapture={mesa.aMano}>
        <div>{formulario}</div>
      </div>
      {mesa.aLaVista && !plegada && leida && (
        <div className="mesa-lectura no-print" data-viejo={viejo || undefined}>
          <span role="status">
            <small>{!viejo ? leida.rotulo : calculando ? 'Rehaciendo la cuenta' : mesa.rechazada ? 'Hay un dato para corregir' : falta ? 'Falta un dato para rehacerla' : mesa.seRehace ? 'Cambiaste un dato' : 'Es de antes del cambio'}</small>
            <b key={leida.valor}>{leida.valor}</b>
          </span>
          {viejo && !mesa.seRehace ? (
            <button type="button" disabled={calculando} onClick={() => lugar.current?.querySelector('form')?.requestSubmit()}>
              {rehacer} <RotateCw aria-hidden="true" size={15} strokeWidth={2.1} />
            </button>
          ) : (
            <button type="button" onClick={irAlResultado} disabled={viejo}>Ver el resultado <ArrowDown aria-hidden="true" size={15} strokeWidth={2.1} /></button>
          )}
        </div>
      )}
      {(vivo || mesa.hay) && (
        // Si la cuenta se rehace sola, lo de antes no se toca. Si se rehace a mano, se sigue leyendo, con el aviso de su pantalla.
        <div ref={resultado} className="mesa-resultado" data-viejo={viejo ? (mesa.seRehace ? 'espera' : 'aviso') : undefined} inert={viejo && mesa.seRehace}>
          {vivo ? children : ultimo.current.children}
        </div>
      )}
    </>
  )
}
