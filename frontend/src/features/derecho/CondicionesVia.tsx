import { CircleHelp, ExternalLink } from 'lucide-react'
import type { components } from '../../api/schema'

type Via = Pick<components['schemas']['AlternativaPrestacion'], 'prestacion' | 'disponible' | 'requisitos' | 'a_confirmar'>

export const leyPuam = 'https://www.argentina.gob.ar/normativa/nacional/ley-27260-263691/actualizacion'
const reglamentacion = 'https://www.argentina.gob.ar/normativa/nacional/decreto-110-2018-306675/texto'
export const tramitePuam = 'https://www.argentina.gob.ar/servicio/tramitar-la-pension-universal-para-adulto-mayor-puam'

/** La disponibilidad cubre solo los controles efectuados por el motor. */
export function estadoVia(via: Via) {
  if (!via.disponible || via.requisitos.some((r) => !r.cumple)) return 'no_cumple'
  if (via.prestacion === 'puam' || via.a_confirmar.length || !via.requisitos.length) return 'pendiente'
  return 'evaluada'
}

// En el prototipo este control solo pregunta el importe. Si da positivo, se
// explica en el bloque pendiente. Nunca se lo muestra como ausencia verificada.
export function requisitosDeVia(via: Via) {
  if (via.prestacion !== 'puam') return via.requisitos
  return via.requisitos
    .filter((r) => !(r.cumple && r.requisito === 'Sin otra jubilación, pensión o retiro'))
    .map((r) => ({
      ...r,
      detalle: r.detalle.replace('Si cobra una sola, puede optar por la PUAM', 'Si cobra una sola, consultá con ANSES si corresponde la opción por la PUAM'),
    }))
}

function condicion(via: Via, texto: string) {
  if (via.prestacion !== 'puam') return texto
  // La cita de residencia del prototipo está desplazada en un inciso (#404).
  if (texto.startsWith('Residencia:')) return texto.replace('art. 13 inc. 2)', 'art. 13 inc. 1)')
  return texto.replace('salvo el monotributo social', 'salvo la excepción para monotributistas inscriptos en el Registro Nacional de Efectores de Desarrollo Local y Economía Social')
}

export function CondicionesVia({ via }: { via: Via }) {
  const puam = via.prestacion === 'puam'
  if (!puam && !via.a_confirmar.length) return null

  return (
    <div className="grid gap-2 border-t border-slate-200 pt-3 text-sm text-slate-700">
      <p className="m-0 flex items-center gap-2 font-semibold text-slate-900">
        <CircleHelp aria-hidden="true" size={16} className="shrink-0" />
        A confirmar ante ANSES
      </p>
      {via.a_confirmar.length > 0 && (
        <ul className="m-0 grid list-disc gap-1 ps-5">
          {via.a_confirmar.map((item) => <li key={item}>{condicion(via, item)}</li>)}
        </ul>
      )}
      {puam && (
        <>
          {!via.a_confirmar.length && (
            <p className="m-0">Verificá residencia, prestación por desempleo, compatibilidad laboral y evaluación socioeconómica y patrimonial.</p>
          )}
          <p className="m-0">
            <strong>Otras prestaciones por verificar.</strong> Consultá si hay derecho a otra jubilación, pensión o retiro,
            incluso sin cobrarlo (art. 13, inc. 2 y Decreto 110/2018).
            Incluí cajas provinciales, municipales y profesionales. Si cobra una única prestación,
            revisá con ANSES si corresponde la opción prevista en el artículo 13, inciso 4.
          </p>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs font-semibold text-link">
            <a href={leyPuam} target="_blank" rel="noreferrer" className="underline">Ley 27.260 · arts. 13 a 16</a>
            <a href={reglamentacion} target="_blank" rel="noreferrer" className="underline">Decreto 110/2018 · anexo II</a>
            <a href={tramitePuam} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 underline">
              Requisitos del trámite <ExternalLink aria-hidden="true" size={12} />
            </a>
          </div>
        </>
      )}
    </div>
  )
}
