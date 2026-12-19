import type { components } from '../api/schema'

export type Criterio = components['schemas']['Criterio']
type CriterioEnInforme = Criterio & { escenarios: string[], discrepancia?: boolean }
export type Escenario = [nombre: string, resultado?: { criterios?: readonly Criterio[] }]
export const sinRegistro = 'Este resultado no informa los criterios aplicados. Revisá la trazabilidad antes de entregarlo.'

/** La instantánea del cálculo manda. Solo se agrupan fichas con la misma evidencia. */
export function criteriosDeEscenarios(...escenarios: Escenario[]) {
  const faltantes: string[] = []
  const fichas = new Map<string, CriterioEnInforme>()
  const ids = new Set<string>()
  const conflictos = new Set<string>()
  for (const [nombre, resultado] of escenarios) {
    if (!resultado) continue
    if (!resultado.criterios) {
      faltantes.push(nombre)
      continue
    }
    for (const c of resultado.criterios) {
      const clave = JSON.stringify([c.id, c.nombre, c.descripcion, c.norma, c.fuente_url, c.estado, c.issue, c.validado, c.pr])
      const anterior = fichas.get(clave)
      if (anterior) {
        if (nombre && !anterior.escenarios.includes(nombre)) anterior.escenarios.push(nombre)
        continue
      }
      if (ids.has(c.id)) conflictos.add(c.id)
      ids.add(c.id)
      fichas.set(clave, { ...c, escenarios: nombre ? [nombre] : [] })
    }
  }
  const criterios = Array.from(fichas.values(), c => conflictos.has(c.id) ? { ...c, discrepancia: true } : c)
  return { criterios, faltantes }
}

function referencia(numero?: number) {
  return numero !== undefined && Number.isSafeInteger(numero) && numero > 0 ? numero : undefined
}

function fechaDeRevision(fecha?: string) {
  if (typeof fecha !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return
  const dia = new Date(fecha)
  if (Number.isFinite(dia.getTime()) && dia.toISOString().startsWith(fecha) && dia <= new Date()) return fecha
}

/** Evidencia exigida por B-12. Una fuente normativa no equivale a un dictamen. */
export function revisionDe(c: CriterioEnInforme) {
  const fecha = fechaDeRevision(c.validado)
  const pr = referencia(c.pr)
  const issue = referencia(c.issue)
  const fichaCompleta = [c.id, c.nombre, c.descripcion, c.norma].every(dato => typeof dato === 'string' && dato.trim())
  const validado = fichaCompleta && !c.discrepancia && c.estado === 'validado' && !!fecha && !!pr
  const motivo = c.discrepancia ? 'Hay versiones distintas del mismo criterio. Revisá ambas antes de entregar.'
    : c.estado === 'validado' && !validado ? 'Revisión incompleta. Verificá la ficha, la fecha y el PR de validación.'
    : undefined
  return {
    validado, motivo, issue, pr, fecha,
    fuente: typeof c.fuente_url === 'string' && c.fuente_url.startsWith('https://') && URL.canParse(c.fuente_url) ? c.fuente_url : undefined,
    responsable: validado ? 'Profesional no identificado en el registro' : 'Revisión profesional pendiente',
  }
}
