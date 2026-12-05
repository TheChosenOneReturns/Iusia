/** De un mapa de errores (`campo.subcampo`), el primer paso que tiene alguno; -1 si no hay errores. */
export function firstStepWithErrors(errors: Record<string, string>, stepOf: (field: string) => number) {
  const steps = Object.keys(errors).map(stepOf)
  return steps.length > 0 ? Math.min(...steps) : -1
}
