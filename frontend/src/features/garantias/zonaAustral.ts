import { z } from 'zod'
import { zonasAustrales, type ZonaAustral } from '../caso/caseLabels'

/** `ZonaAustral` opcional del contrato (T-67, T-76): vacío no viaja. */
export const optionalZonaAustral = z.string().optional().transform((value) => value || undefined)
  .pipe(z.enum(Object.keys(zonasAustrales) as [ZonaAustral, ...ZonaAustral[]]).optional())

/** «Reside en Chubut» o «No reside en la zona austral», para el rótulo del campo plegado. */
export function zonaResumen(zona?: string) {
  return zona && zona in zonasAustrales ? `Reside en ${zonasAustrales[zona as ZonaAustral]}` : 'No reside en la zona austral'
}
