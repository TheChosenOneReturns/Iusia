import type { components } from '../../api/schema'
import {
  MoneyDisplay,
  StepTraceList,
} from '../../components/ui/TraceabilityPrimitives'
import { ExportToolbar } from '../exportacion/ExportToolbar'

/**
 * Datos estáticos ilustrativos del caso dorado del informe técnico (sección 3.4,
 * alta en noviembre 2026) únicamente como maqueta estructural hasta T-11/T-13.
 * Todos los valores son literales provistos: el frontend NO calcula ningún monto.
 */
const DEMO_TRACE_STEPS: readonly components['schemas']['Paso'][] = [
  {
    paso: 'Prestación Básica Universal (PBU)',
    valor: '203182.22',
    unidad: 'pesos',
    formula: 'Valor fijo mensual publicado por ANSES para 2026-11',
    norma: 'Ley 24.241 art. 20 · Res. ANSES 304/2026 art. 4',
    fuente: 'Boletín Oficial',
  },
  {
    paso: 'Prestación Compensatoria (PC)',
    valor: '300000.00',
    unidad: 'pesos',
    formula: '1,5 % × 10 años pre-07/1994 × promedio actualizado ($ 2.000.000,00)',
    norma: 'Ley 24.241 art. 24 inc. a)',
    fuente: 'SSSS / RIPTE',
  },
  {
    paso: 'Prestación Adicional por Permanencia (PAP)',
    valor: '750000.00',
    unidad: 'pesos',
    formula: '1,5 % × 25 años post-07/1994 × promedio actualizado ($ 2.000.000,00)',
    norma: 'Ley 24.241 art. 30 · Ley 26.425 art. 16',
    fuente: 'InfoLEG',
  },
]

export function HaberInicialPage() {
  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="grid gap-2">
          <p className="m-0 text-xs font-semibold uppercase tracking-wider text-teal-800">
            Módulo F3 · POST /v1/haber-inicial
          </p>
          <h1
            id="main-heading"
            tabIndex={-1}
            className="m-0 text-2xl sm:text-3xl font-bold text-slate-950 heading-balance"
          >
            Resultado y trazabilidad del haber inicial
          </h1>
          <p className="m-0 text-slate-700 prose-measure">
            Desglose de PBU, PC, PAP y control de haberes mínimo y máximo exactamente como los devuelve el motor del backend, con fórmula, norma y fuente oficial en cada paso.
          </p>
        </div>
        <ExportToolbar />
      </div>

      <section className="rounded-xl border border-teal-900/20 bg-white p-6 shadow-2xs grid gap-4">
        <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-slate-200 pb-4">
          <div>
            <h2 className="m-0 text-base font-semibold text-slate-800">
              Estructura de visualización (maqueta estática del caso dorado · T-13 conectará al contrato)
            </h2>
            <p className="m-0 text-xs text-slate-600">
              Período de alta: <span className="tabular-amount font-medium">11/2026</span> · Sin operaciones aritméticas en el cliente
            </p>
          </div>
          <div className="text-end">
            <span className="block text-xs text-slate-600">Haber inicial bruto informado</span>
            <MoneyDisplay amount="1253182.22" className="text-2xl text-teal-950" />
          </div>
        </div>

        <h3 className="m-0 text-sm font-semibold text-slate-900">
          Pasos informados por la API
        </h3>
        <StepTraceList steps={DEMO_TRACE_STEPS} />
      </section>
    </div>
  )
}
