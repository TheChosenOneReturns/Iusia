import { Download, FileSpreadsheet } from 'lucide-react'
import { useState } from 'react'
import type { components } from '../../api/schema'
import { MoneyDisplay } from '../../components/ui/TraceabilityPrimitives'
import { useMarkStage } from '../../lib/caso/caseStore'
import { formatPeriodo } from '../../lib/format'
import { showToast } from '../../lib/toast'
import { calculateInitial } from './initialCalculation'

type Result = components['schemas']['HaberInicialResultado']
type Request = components['schemas']['HaberInicialSolicitud']
type Detalle = components['schemas']['DetallePromedio']

const conDetalle = (result: Result): result is Result & { detalle_promedio: Detalle } => Boolean(result.detalle_promedio)

/**
 * Al final del resultado: los 120 meses del promedio en una planilla de Excel con la marca de Iusia (DESIGN.md §21.1t).
 * Cada importe es el que devolvió la API. Si el cálculo es de antes del detalle (un caso guardado), se pide a la API en
 * el momento, con la misma solicitud.
 */
export function RemuneracionesExport({ result, request, nombre, criterio }: {
  result: Result
  request?: Request
  nombre?: string
  criterio?: string
}) {
  const [estado, setEstado] = useState<'listo' | 'armando' | 'error'>('listo')
  const markStage = useMarkStage()
  const conRemuneraciones = Boolean(request?.remuneraciones?.some(({ tipo }) => tipo === 'dependencia'))
  if (!conDetalle(result) && !conRemuneraciones) return null
  const detalle = result.detalle_promedio

  async function descargar() {
    if (estado === 'armando') return
    setEstado('armando')
    try {
      let completo = conDetalle(result) ? result : undefined
      if (!completo && request) {
        const { calculation } = await calculateInitial({ ...request, detalle_promedio: true }, false)
        if (calculation && conDetalle(calculation.result)) completo = calculation.result
      }
      if (!completo) throw new Error('Sin detalle')
      const { libroRemuneraciones, nombreDelArchivo } = await import('../exportacion/remuneracionesWorkbook')
      const archivo = nombreDelArchivo(completo)
      const url = URL.createObjectURL(await libroRemuneraciones({ result: completo, request, nombre, criterio }))
      const enlace = document.createElement('a')
      enlace.href = url
      enlace.download = archivo
      enlace.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
      showToast(`Planilla descargada: ${archivo}`)
      markStage('entrega', window.location.pathname)
      setEstado('listo')
    } catch {
      setEstado('error')
    }
  }

  return (
    <section id="remuneraciones-section" aria-labelledby="remuneraciones-heading" className="surface remuneraciones-export no-print scroll-mt-16">
      <div className="remuneraciones-export-texto">
        <div className="flex items-center gap-2.5">
          <span className="surface-icon"><FileSpreadsheet aria-hidden="true" size={18} strokeWidth={1.75} /></span>
          <h2 id="remuneraciones-heading" className="surface-heading m-0">Las 120 remuneraciones del promedio</h2>
        </div>
        <p className="m-0 text-sm text-slate-700 prose-measure">
          Cada mes con la remuneración declarada, el SAC, el tope, el coeficiente al cese y la remuneración actualizada, en
          una planilla de Excel con la marca de Iusia, lista para entregar.
        </p>
        {detalle && (
          <dl className="remuneraciones-export-datos">
            <div><dt>Período</dt><dd className="tabular-amount">{formatPeriodo(detalle.desde)} a {formatPeriodo(detalle.hasta)}</dd></div>
            <div><dt>Meses computados</dt><dd className="tabular-amount">{detalle.meses_computados} de 120</dd></div>
            <div><dt>Con tope</dt><dd className="tabular-amount">{detalle.meses_con_tope}</dd></div>
            <div><dt>Con SAC</dt><dd className="tabular-amount">{detalle.meses_con_sac}</dd></div>
            <div><dt>Promedio</dt><dd><MoneyDisplay amount={detalle.promedio} /></dd></div>
          </dl>
        )}
      </div>
      <div className="remuneraciones-export-accion">
        <button type="button" className="inline-flex min-h-12 items-center gap-2 rounded-lg bg-primary px-5 py-2 text-sm font-semibold text-on-primary hover:bg-primary-hover aria-disabled:opacity-60" onClick={() => void descargar()} aria-disabled={estado === 'armando'}>
          <Download aria-hidden="true" size={16} />
          {estado === 'armando' ? 'Armando la planilla…' : 'Descargar en Excel'}
        </button>
        {estado === 'error' && (
          <p role="alert" className="m-0 text-sm text-danger">No se pudo armar la planilla. Probá de nuevo en un momento.</p>
        )}
      </div>
    </section>
  )
}
