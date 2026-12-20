import type { components } from '../../api/schema'

export type Via = Pick<components['schemas']['AlternativaPrestacion'], 'prestacion' | 'disponible' | 'requisitos' | 'a_confirmar'>

export const leyPuam = 'https://www.argentina.gob.ar/normativa/nacional/ley-27260-263691/actualizacion'
export const reglamentacion = 'https://www.argentina.gob.ar/normativa/nacional/decreto-110-2018-306675/texto'
export const tramitePuam = 'https://www.argentina.gob.ar/servicio/tramitar-la-pension-universal-para-adulto-mayor-puam'

/** La disponibilidad cubre solo los controles efectuados por el motor. */
export function estadoVia(via: Via) {
  if (!via.disponible || via.requisitos.some((r) => !r.cumple)) return 'no_cumple'
  if (via.prestacion === 'puam' || via.a_confirmar.length || !via.requisitos.length) return 'pendiente'
  return 'evaluada'
}

/**
 * Hasta el motor 1.4.1, sin el dato este control venía cumplido («No declara otras…»), y así quedó en los casos
 * guardados: nunca se lo muestra como ausencia verificada. Desde T-146 viene solo si la persona lo declaró.
 */
export function requisitosDeVia(via: Via) {
  if (via.prestacion !== 'puam') return via.requisitos
  return via.requisitos
    .filter((r) => !(r.cumple && r.requisito === 'Sin otra jubilación, pensión o retiro' && !r.detalle.startsWith('Declara ')))
    .map((r) => ({
      ...r,
      detalle: r.detalle.replace('Si cobra una sola, puede optar por la PUAM', 'Si cobra una sola, consultá con ANSES si corresponde la opción por la PUAM'),
    }))
}

/** Corrige las citas y la excepción de los resultados guardados con un motor anterior al 1.4.2 (#404). */
function condicion(via: Via, texto: string) {
  if (via.prestacion !== 'puam') return texto
  if (texto.startsWith('Residencia:')) return texto.replace('art. 13 inc. 2)', 'art. 13 inc. 1)')
  return texto.replace('salvo el monotributo social', 'salvo la excepción para monotributistas inscriptos en el Registro Nacional de Efectores de Desarrollo Local y Economía Social')
}

const otrasPrestacionesPuam = 'Otras prestaciones: consultá si hay derecho a otra jubilación, pensión o retiro, incluso sin cobrarlo (art. 13, inc. 2 y Decreto 110/2018). Incluí cajas provinciales, municipales y profesionales. Si cobra una única prestación, revisá con ANSES si corresponde la opción prevista en el artículo 13, inciso 4.'

export function condicionesDeVia(via: Via) {
  const condiciones = via.a_confirmar.map((item) => condicion(via, item))
  if (via.prestacion === 'puam' && !condiciones.length) {
    condiciones.push('Verificá residencia, prestación por desempleo, compatibilidad laboral y evaluación socioeconómica y patrimonial.')
  }
  // Desde T-146 la API dice qué falta saber de las otras prestaciones; un resultado guardado antes no lo trae.
  if (via.prestacion === 'puam' && !condiciones.some((texto) => /^(Otras prestaciones|Derecho a otra prestación|Opción):/.test(texto))) {
    condiciones.push(otrasPrestacionesPuam)
  }
  if (!via.requisitos.length && !condiciones.length) {
    condiciones.push('El motor no informó requisitos evaluados. Revisá la documentación de esta vía.')
  }
  return condiciones
}

/** «Residencia: sin plazo…» se lee con su tema resaltado. */
export function temaYDetalle(condicion: string): [string, string] {
  const [, tema, detalle] = /^([^:.(]{3,40}): (.+)$/s.exec(condicion) ?? []
  return tema ? [tema, detalle.charAt(0).toUpperCase() + detalle.slice(1)] : ['', condicion]
}

export function importeDeVia(via: components['schemas']['AlternativaPrestacion']) {
  if (via.prestacion === 'puam' && estadoVia(via) === 'no_cumple') return null
  return via.haber
}
