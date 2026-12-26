import { Download } from 'lucide-react'
import { useState } from 'react'
import { apiClient } from '../../api/client'
import type { components } from '../../api/schema'
import { MoneyDisplay } from '../../components/ui/TraceabilityPrimitives'
import { formatPeriodo } from '../../lib/format'
import { showToast } from '../../lib/toast'
import type { VistaRemuneraciones } from '../exportacion/remuneracionesWorkbook'
import { useEntregar } from '../exportacion/useEntregar'
import { calculateInitial } from './initialCalculation'
import { MesesDelPromedio } from './MesesDelPromedio'

type Result = components['schemas']['HaberInicialResultado']
type Request = components['schemas']['HaberInicialSolicitud']
type Detalle = components['schemas']['DetallePromedio']
type Moratoria = components['schemas']['MoratoriaResultado']

const conDetalle = (result: Result): result is Result & { detalle_promedio: Detalle } => Boolean(result.detalle_promedio)

const vistasExcel: { id: VistaRemuneraciones; titulo: string; detalle: string }[] = [
  {
    id: 'efectivas',
    titulo: 'Últimas 120 remuneraciones efectivas',
    detalle: 'Incluye únicamente los meses efectivamente remunerados desde el último trabajo hacia atrás.',
  },
  {
    id: 'ultimos_10_anios',
    titulo: 'Últimos 10 años calendario previos al cese',
    detalle: 'Los 120 meses calendario previos a la fecha de cese, mostrando los meses vacíos sin computar.',
  },
  {
    id: 'completo_baches',
    titulo: 'Planilla completa: calendario, baches y moratoria',
    detalle: 'Calendario mes a mes, análisis de faltantes por año/servicio y tramos posibles de moratoria.',
  },
]

/**
 * Al final del resultado: las remuneraciones del promedio en una planilla de Excel con la marca de Iusia (DESIGN.md §21.1t).
 * Cada importe es el que devolvió la API. Si el cálculo es de antes del detalle o cambia la vista pedida, se consulta a la API.
 */
export function RemuneracionesExport({ result, request, nombre, criterio }: {
  result: Result
  request?: Request
  nombre?: string
  criterio?: string
}) {
  const [estado, setEstado] = useState<'listo' | 'armando' | 'error'>('listo')
  const [mensajeError, setMensajeError] = useState<string>()
  const [vista, setVista] = useState<VistaRemuneraciones>(
    request?.modo_promedio === 'ultimos_10_anios_calendario' ? 'ultimos_10_anios' : 'efectivas',
  )
  const entregar = useEntregar()
  const conRemuneraciones = Boolean(request?.remuneraciones?.some(({ tipo }) => tipo === 'dependencia'))
  if (!conDetalle(result) && !conRemuneraciones) return null
  const detalle = result.detalle_promedio

  async function descargar() {
    if (estado === 'armando') return
    setEstado('armando')
    setMensajeError(undefined)
    try {
      const modoObjetivo = vista === 'ultimos_10_anios' ? 'ultimos_10_anios_calendario' : 'ultimas_120_remuneraciones'
      const modoActual = request?.modo_promedio ?? 'ultimas_120_remuneraciones'
      let completo = conDetalle(result) && modoActual === modoObjetivo ? result : undefined
      if (!completo && request) {
        const { calculation, error } = await calculateInitial(
          { ...request, ...(modoObjetivo === 'ultimos_10_anios_calendario' ? { modo_promedio: modoObjetivo } : { modo_promedio: undefined }), detalle_promedio: true },
          false,
        )
        if (error) throw new Error(error.mensaje)
        if (calculation && conDetalle(calculation.result)) completo = calculation.result
      }
      if (!completo) throw new Error('Sin detalle')

      let moratoria: Moratoria | undefined
      if (vista === 'completo_baches' && request) {
        try {
          const { data } = await apiClient.POST('/v1/moratoria', {
            body: {
              fecha_solicitud: request.fecha_solicitud ?? request.fecha_cese,
              afiliado: request.afiliado,
              servicios: request.servicios,
              cuotas: 120,
              haber_estimado: completo.haber_inicial,
            },
          })
          if (data) moratoria = data
        } catch {
          // Si no responde /v1/moratoria, descargamos igual el calendario y análisis por año/servicio.
        }
      }

      const { libroRemuneraciones, nombreDelArchivo } = await import('../exportacion/remuneracionesWorkbook')
      const archivo = nombreDelArchivo(completo, vista)
      const url = URL.createObjectURL(await libroRemuneraciones({
        result: completo,
        request,
        nombre,
        criterio,
        vista,
        moratoria,
      }))
      const enlace = document.createElement('a')
      enlace.href = url
      enlace.download = archivo
      enlace.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
      showToast(`Planilla descargada: ${archivo}`)
      entregar('resultado', 'xlsx', { seccion: 'haber_inicial' })
      setEstado('listo')
    } catch (error) {
      setMensajeError(error instanceof Error && error.message && error.message !== 'Sin detalle' && error.message !== 'falló'
        ? error.message
        : undefined)
      setEstado('error')
    }
  }

  return (
    <section id="remuneraciones-section" aria-labelledby="remuneraciones-heading" className="surface no-print remuneraciones-export scroll-mt-16">
      <div className="grid gap-1.5">
        <h2 id="remuneraciones-heading" className="surface-heading m-0">Las 120 remuneraciones del promedio</h2>
        <p className="m-0 text-sm text-slate-700 prose-measure">
          {detalle ? 'Cada sueldo, llevado a valores del cese. Tocá una columna para ver lo que cobró y su coeficiente.'
            : 'Cada mes con la remuneración declarada, el SAC, el tope, el coeficiente al cese y la remuneración actualizada.'}
        </p>
      </div>
      {detalle && (
        <>
          <dl className="remuneraciones-export-datos">
            <div data-principal><dt>Promedio</dt><dd><MoneyDisplay amount={detalle.promedio} /></dd></div>
            <div><dt>Meses computados</dt><dd className="tabular-amount">{detalle.meses_computados} de 120</dd></div>
            <div><dt>Período</dt><dd className="tabular-amount">{formatPeriodo(detalle.desde)} a {formatPeriodo(detalle.hasta)}</dd></div>
            <div><dt>Con tope</dt><dd className="tabular-amount">{detalle.meses_con_tope}</dd></div>
            {Boolean(detalle.meses_con_tope_al_cese) && (
              <div><dt>Con tope al cese</dt><dd className="tabular-amount">{detalle.meses_con_tope_al_cese}</dd></div>
            )}
            {Boolean(detalle.meses_con_excedente) && (
              <div><dt>Con excedente descontado</dt><dd className="tabular-amount">{detalle.meses_con_excedente}</dd></div>
            )}
            <div><dt>Con SAC</dt><dd className="tabular-amount">{detalle.meses_con_sac}</dd></div>
          </dl>
          <MesesDelPromedio detalle={detalle} />
        </>
      )}
      <fieldset className="remuneraciones-formatos no-print">
        <legend className="subtitulo">La planilla en Excel</legend>
        {vistasExcel.map((opcion) => (
          <label key={opcion.id}>
            <input
              type="radio"
              name="vista_excel_remuneraciones"
              value={opcion.id}
              checked={vista === opcion.id}
              disabled={estado === 'armando' || (!request && opcion.id === 'ultimos_10_anios')}
              onChange={() => { setVista(opcion.id); setEstado('listo'); setMensajeError(undefined) }}
            />
            <span>
              <b>{opcion.titulo}</b>
              <small>
                {!request && opcion.id === 'ultimos_10_anios'
                  ? 'No disponible: este resultado se abrió sin su carga. Volvé a calcular desde la carga del caso.'
                  : opcion.detalle}
              </small>
            </span>
          </label>
        ))}
      </fieldset>
      <div className="remuneraciones-export-accion no-print">
        {estado === 'error' && (
          <p role="alert" className="m-0 text-sm text-danger">
            {mensajeError ?? 'No se pudo armar la planilla. Probá de nuevo en un momento.'}
          </p>
        )}
        <button type="button" className="boton-principal" onClick={() => void descargar()} aria-disabled={estado === 'armando'}>
          <Download aria-hidden="true" size={16} />
          {estado === 'armando' ? 'Armando la planilla…' : 'Descargar en Excel'}
        </button>
      </div>
    </section>
  )
}
