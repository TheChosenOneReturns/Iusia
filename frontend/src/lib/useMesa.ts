import { useCallback, useEffect, useRef, useState } from 'react'
import { useGeneracionDelCaso } from './caso/caseStore'
import { useGuia } from './guia'

/** Lo que se espera después de la última tecla antes de rehacer la cuenta. */
const ESPERA_MS = 850

const distintas = (unas: readonly unknown[], otras: readonly unknown[]) => unas.some((una, i) => una !== otras[i])

/**
 * El ida y vuelta entre los datos y el resultado (DESIGN.md §21.1bs). Al calcular, los datos se pliegan y queda el resultado; al
 * cambiar uno, la cuenta se rehace sola y el resultado anterior espera atenuado, para ver qué cambió.
 *
 * Con la guía abierta no pliega nada ni calcula solo: ella muestra cada paso.
 */
export function useMesa({ resultado, claves, calculando, conErrores, vencido = false, recalcular }: {
  /** El resultado a la vista; sin él, no hay cálculo hecho. */
  resultado: unknown
  /** Los datos que lo determinan. Se comparan por identidad: un borrador editado es otro objeto. */
  claves: readonly unknown[]
  calculando: boolean
  /** Hay algo para corregir en los datos: no se pliegan. */
  conErrores: boolean
  /** El resultado dejó de valer por algo que cambió en otra pantalla: los datos tampoco se pliegan. */
  vencido?: boolean
  /** Rehace la cuenta sin avisar errores. Devuelve `false` si con esos datos no se puede calcular. */
  recalcular?: () => boolean
}) {
  const generacion = useGeneracionDelCaso()
  const guiada = Boolean(useGuia())
  const [visto, setVisto] = useState({ resultado, claves, generacion })
  const [enviadas, setEnviadas] = useState<readonly unknown[]>()
  const [abierta, setAbierta] = useState(resultado === undefined)
  const [automatico, setAutomatico] = useState(false)
  const [falta, setFalta] = useState(false)
  const [rastro, setRastro] = useState({ claves, vuelta: 0 })

  // Todo esto se deduce de lo que llegó en este render: se ajusta antes de mostrarlo.
  if (distintas(claves, rastro.claves)) setRastro({ claves, vuelta: rastro.vuelta + 1 })
  if (calculando && !enviadas) setEnviadas(claves)
  if (generacion !== visto.generacion) {
    setVisto({ resultado, claves, generacion })
    setAbierta(resultado === undefined)
    setAutomatico(false)
  } else if (resultado !== undefined && resultado !== visto.resultado) {
    setVisto({ resultado, claves: enviadas ?? claves, generacion })
    setFalta(false)
    if (!automatico) setAbierta(guiada)
  } else if (!calculando && enviadas) setEnviadas(undefined)

  const hay = visto.resultado !== undefined
  const viejo = hay && !guiada && (resultado === undefined || distintas(claves, visto.claves))
  if (viejo && !abierta) setAbierta(true)

  const rehacer = useRef(recalcular)
  useEffect(() => { rehacer.current = recalcular })
  const probada = useRef(-1)
  useEffect(() => {
    if (!viejo || calculando || !rehacer.current || probada.current === rastro.vuelta) return
    const reloj = window.setTimeout(() => {
      probada.current = rastro.vuelta
      setAutomatico(true)
      setFalta(!rehacer.current!())
    }, ESPERA_MS)
    return () => window.clearTimeout(reloj)
  }, [viejo, calculando, rastro.vuelta])

  return {
    hay, viejo, automatico, calculando, falta: viejo && falta, rechazada: viejo && conErrores, seRehace: Boolean(recalcular),
    plegada: hay && !abierta && !viejo && !conErrores && !vencido && !guiada,
    aLaVista: hay && !guiada,
    abrir: useCallback(() => setAbierta(true), []),
    plegar: useCallback(() => setAbierta(false), []),
    /** Quien toca «Calcular» quiere ir al resultado: deja de ser automático. */
    aMano: useCallback(() => setAutomatico(false), []),
  }
}

export type EstadoDeMesa = ReturnType<typeof useMesa>
