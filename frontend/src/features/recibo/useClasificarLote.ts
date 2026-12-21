import { useEffect, useRef, useState } from 'react'
import { apiClient } from '../../api/client'
import type { Decision, DocumentoDelLote } from './loteRecibos'
import { parseRecibo, type ReciboResultado } from './reciboDraft'

/** Solo al pedirlo. Una consulta por vez, con el cuerpo del recibo individual y sin enviar el original. */
export function useClasificarLote(documentos: DocumentoDelLote[], decisiones: Decision[]) {
  const [resultados, setResultados] = useState<Record<number, ReciboResultado | null>>({})
  const [avance, setAvance] = useState('')
  const control = useRef<AbortController | null>(null)
  useEffect(() => () => control.current?.abort(), [])

  const pendientes = documentos.flatMap((doc, i) => {
    if (decisiones[i] || resultados[i]) return []
    const { body } = parseRecibo(doc.inicial)
    return body ? [{ i, body }] : []
  })

  async function clasificar() {
    if (control.current) return
    const controller = new AbortController()
    control.current = controller
    const { signal } = controller
    const recibidos = new Map<string, ReciboResultado>()
    try {
      for (const [pos, { body, i }] of pendientes.entries()) {
        if (signal.aborted) break
        setAvance(`Clasificando ${pos + 1} de ${pendientes.length}…`)
        const clave = JSON.stringify(body)
        let resultado = recibidos.get(clave)
        if (!resultado) {
          try {
            const { data } = await apiClient.POST('/v1/recibo', { body, signal })
            if (data?.periodo === body.periodo && (!data.cobrado || data.cobrado.periodo === body.periodo)) {
              resultado = data
              recibidos.set(clave, data)
            }
          } catch {
            // Un fallo individual permite reintentar desde el lote o desde la revisión.
          }
        }
        if (!signal.aborted) setResultados((prev) => ({ ...prev, [i]: resultado ?? null }))
      }
    } finally {
      control.current = null
      if (!signal.aborted) setAvance('')
    }
  }

  return { resultados, avance, clasificar, hayPendientes: pendientes.length > 0, cancelar: () => control.current?.abort() }
}
