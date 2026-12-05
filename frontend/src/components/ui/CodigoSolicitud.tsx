import { idDeSolicitud } from '../../lib/apiErrors'

/**
 * El código de la consulta que falló, debajo del aviso de error: si la persona escribe a soporte, lo cita y el equipo
 * encuentra la solicitud en el registro del servidor (X-Request-ID). Sin código, no dibuja nada.
 */
export function CodigoSolicitud({ error }: { error: unknown }) {
  const id = idDeSolicitud(error)
  if (!id) return null
  return (
    <p className="codigo-solicitud m-0">
      Código de la consulta: <code translate="no">{id}</code>. Citalo si escribís a soporte.
    </p>
  )
}
