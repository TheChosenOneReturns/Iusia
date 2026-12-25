type Problema = { path: PropertyKey[]; message: string }

/**
 * Los errores de un formulario por campo: `importes.2.monto`. Si un campo tiene varios, queda el primero, que es el del
 * dato mismo («Ingresá una fecha válida»); los que siguen lo comparan con otro y no dicen nada hasta corregirlo.
 */
export function erroresPorCampo(problemas: readonly Problema[], clave = (path: PropertyKey[]) => path.map(String).join('.')) {
  const errores: Record<string, string> = {}
  for (const { path, message } of problemas) errores[clave(path)] ??= message
  return errores
}
