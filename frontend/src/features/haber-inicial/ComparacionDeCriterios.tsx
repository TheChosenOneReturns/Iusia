import '../../styles/haber.css'
import { Gavel, Landmark } from 'lucide-react'
import { useId, useState } from 'react'
import { CriteriosAplicados } from '../../components/ui/CriteriosAplicados'
import { StatusPill } from '../../components/ui/StatusPill'
import { StepTraceList } from '../../components/ui/StepTraceList'
import { MoneyDisplay } from '../../components/ui/TraceabilityPrimitives'
import { formatPesos } from '../../lib/format'
import { criteria } from '../caso/caseLabels'
import { ComparisonSteps } from './ComparisonSteps'
import { HaberCriteriaChart } from './HaberCharts'
import { topeAplicado } from './haberLabels'
import { comparisonAmounts, type InitialCalculation } from './initialCalculation'

type VistaComparacion = 'grafico' | 'importes' | 'pasos' | 'trazabilidad'

/** El mismo caso con los coeficientes de ANSES y con el ISBIC, lado a lado. */
export function ComparacionDeCriterios({ calculation, embedded = false }: { calculation: InitialCalculation; embedded?: boolean }) {
  const { result, criterion, comparison } = calculation
  const [vista, setVista] = useState<VistaComparacion>('grafico')
  const tabBaseId = useId()

  if (!criterion || !comparison?.result) return null
  const alternate = comparison.result
  const primaryIsJudicial = criterion === 'judicial_isbic'
  const oficial = primaryIsJudicial ? alternate : result
  const judicial = primaryIsJudicial ? result : alternate

  const mismoHaber = result.haber_inicial === alternate.haber_inicial
  const ambosMinimo = result.tope_aplicado === 'minimo' && alternate.tope_aplicado === 'minimo'
  const mismoPromedio = oficial.promedio_actualizado === judicial.promedio_actualizado
  const ganaJudicialHaber = Number(judicial.haber_inicial) > Number(oficial.haber_inicial)
  const ganaOficialHaber = Number(oficial.haber_inicial) > Number(judicial.haber_inicial)
  const ganaJudicialPromedio = Number(judicial.promedio_actualizado) > Number(oficial.promedio_actualizado)
  const ganaOficialPromedio = Number(oficial.promedio_actualizado) > Number(judicial.promedio_actualizado)

  const cards = [
    {
      key: 'oficial' as const,
      title: 'Oficial ANSES',
      subtitle: 'Índices RIPTE / Ley 27.609',
      tone: 'official' as const,
      icon: Landmark,
      res: oficial,
      mayorHaber: ganaOficialHaber,
      mayorPromedio: ganaOficialPromedio,
    },
    {
      key: 'judicial' as const,
      title: 'Judicial ISBIC',
      subtitle: 'CSJN Elliff / Blanco hasta 02/2009',
      tone: 'judicial' as const,
      icon: Gavel,
      res: judicial,
      mayorHaber: ganaJudicialHaber,
      mayorPromedio: ganaJudicialPromedio,
    },
  ]

  const vistas: { id: VistaComparacion; label: string }[] = [
    { id: 'grafico', label: 'Gráfico' },
    { id: 'importes', label: 'Importes' },
    { id: 'pasos', label: 'Paso a paso' },
    { id: 'trazabilidad', label: `Trazabilidad ${comparison.criterion === 'judicial_isbic' ? 'ISBIC' : 'Oficial'}` },
  ]

  return (
    <section className="surface grid min-w-0 gap-4 p-4 sm:p-6" aria-labelledby="comparacion-haber">
      <div className="comparacion-cabecera-interna">
        <div className="grid gap-1">
          <h2 id="comparacion-haber" className="surface-heading m-0">Comparación de criterios</h2>
          <p className="m-0 text-sm text-slate-600">
            Misma historia laboral evaluada con coeficientes oficiales ANSES y con el criterio judicial ISBIC.
          </p>
        </div>
        <div className="comparacion-guia">
          <span><strong>Oficial ANSES:</strong> índices oficiales hasta el cese.</span>
          <span><strong>Judicial ISBIC:</strong> actualiza meses hasta 02/2009 con ISBIC.</span>
        </div>
      </div>

      <div className="comparacion-duelo">
        {cards.map(({ key, title, subtitle, tone, icon, res, mayorHaber, mayorPromedio }) => (
          <article key={key} className={`comparacion-tarjeta is-${key}`} aria-label={title}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="grid gap-0.5">
                <StatusPill tone={tone} icon={icon}>{title}</StatusPill>
                <span className="text-xs text-slate-600">{subtitle}</span>
              </div>
              {mayorHaber && <StatusPill tone="positive">Mayor haber inicial</StatusPill>}
            </div>

            <div className="comparacion-cifra-bloque">
              <span className="comparacion-micro">Haber inicial bruto</span>
              <MoneyDisplay amount={res.haber_inicial} className="comparacion-cifra" />
            </div>

            <dl className="comparacion-subdatos">
              <div>
                <dt>
                  Promedio actualizado
                  {mayorPromedio && <span className="comparacion-tag-superior">Más alto</span>}
                </dt>
                <dd><MoneyDisplay amount={res.promedio_actualizado} weight="semibold" /></dd>
              </div>
              <div>
                <dt>Haber sin topes</dt>
                <dd><MoneyDisplay amount={res.haber_sin_topes} weight="medium" /></dd>
              </div>
              <div className="col-span-full">
                <dt>Tope aplicado</dt>
                <dd className="text-sm font-medium text-slate-700">{topeAplicado[res.tope_aplicado]}</dd>
              </div>
            </dl>
          </article>
        ))}
      </div>

      <div className="comparacion-veredicto" role="note">
        {mismoHaber && ambosMinimo ? (
          <p className="m-0 text-sm text-slate-900">
            <strong>Mismo haber inicial por aplicación del haber mínimo ({formatPesos(result.haber_minimo)}):</strong>{' '}
            {!mismoPromedio
              ? `el criterio judicial ISBIC eleva el promedio actualizado de ${formatPesos(oficial.promedio_actualizado)} a ${formatPesos(judicial.promedio_actualizado)}, aunque ninguno de los dos supera el haber mínimo vigente.`
              : 'ninguno de los dos criterios supera el haber mínimo vigente, por eso ambos terminan en el mínimo.'}
          </p>
        ) : mismoHaber ? (
          <p className="m-0 text-sm text-slate-900">
            <strong>Mismo haber inicial ({formatPesos(result.haber_inicial)}):</strong>{' '}
            con esta historia laboral ambos criterios arrojan exactamente el mismo resultado.
          </p>
        ) : (
          <p className="m-0 text-sm text-slate-900">
            <strong>El criterio {ganaJudicialHaber ? 'judicial ISBIC' : 'oficial ANSES'} arroja un haber inicial mayor:</strong>{' '}
            {formatPesos(ganaJudicialHaber ? judicial.haber_inicial : oficial.haber_inicial)} frente a {formatPesos(ganaJudicialHaber ? oficial.haber_inicial : judicial.haber_inicial)}. Explorá los tabs de abajo para ver dónde impacta el cambio.
          </p>
        )}
      </div>

      {!embedded && (
        <div role="tablist" aria-label="Detalle de la comparación" className="comparacion-tabs">
          {vistas.map((item) => (
            <button
              key={item.id}
              id={`${tabBaseId}-tab-${item.id}`}
              type="button"
              role="tab"
              aria-selected={vista === item.id}
              aria-controls={`${tabBaseId}-panel-${item.id}`}
              className="comparacion-tab"
              onClick={() => setVista(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
      )}

      {(embedded || vista === 'grafico') && (
        <div id={`${tabBaseId}-panel-grafico`} role={embedded ? undefined : 'tabpanel'} aria-labelledby={embedded ? undefined : `${tabBaseId}-tab-grafico`} className="comparacion-panel">
          <HaberCriteriaChart
            primary={result}
            alternate={alternate}
            primaryLabel={criteria[criterion]}
            altLabel={criteria[comparison.criterion]}
            primaryIsJudicial={primaryIsJudicial}
          />
        </div>
      )}

      {(embedded || vista === 'importes') && (
        <div id={`${tabBaseId}-panel-importes`} role={embedded ? undefined : 'tabpanel'} aria-labelledby={embedded ? undefined : `${tabBaseId}-tab-importes`} className="comparacion-panel">
          <div
            role="region"
            aria-labelledby="comparacion-haber-tabla"
            tabIndex={0}
            className="data-table-wrap print-scroll"
          >
            <table className="data-table min-w-[24rem]">
              <caption id="comparacion-haber-tabla" className="px-3 pt-2.5 pb-2 text-start text-xs text-slate-600">
                Importes para la misma historia laboral
              </caption>
              <thead>
                <tr>
                  <th scope="col" className="text-start">Concepto</th>
                  <th scope="col" className={`text-end ${primaryIsJudicial ? 'text-judicial' : 'text-teal-950'}`}>
                    {criteria[criterion]}
                  </th>
                  <th scope="col" className={`text-end ${comparison.criterion === 'judicial_isbic' ? 'text-judicial' : 'text-teal-950'}`}>
                    {criteria[comparison.criterion]}
                  </th>
                </tr>
              </thead>
              <tbody>
                {comparisonAmounts(result, alternate).map(([label, primary, alternative]) => {
                  const isHeadline = label === 'Haber inicial bruto'
                  return (
                    <tr key={label}>
                      <th scope="row" className={`text-start ${isHeadline ? 'font-semibold text-slate-950' : 'font-medium text-slate-800'}`}>
                        {label}
                      </th>
                      <td className={`text-end whitespace-nowrap ${isHeadline ? 'col-total' : ''}`}>
                        <MoneyDisplay amount={primary} weight={isHeadline ? 'semibold' : 'normal'} />
                      </td>
                      <td className={`text-end whitespace-nowrap ${isHeadline ? 'bg-judicial-bg/60' : ''}`}>
                        <MoneyDisplay
                          amount={alternative}
                          weight={isHeadline ? 'semibold' : 'normal'}
                          className={isHeadline && comparison.criterion === 'judicial_isbic' ? 'text-judicial' : ''}
                        />
                      </td>
                    </tr>
                  )
                })}
                <tr>
                  <th scope="row" className="text-start font-medium text-slate-800">Tope aplicado</th>
                  <td className="text-end text-xs font-medium text-slate-700">{topeAplicado[result.tope_aplicado]}</td>
                  <td className="text-end text-xs font-medium text-slate-700">{topeAplicado[alternate.tope_aplicado]}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {(embedded || vista === 'pasos') && (
        <div id={`${tabBaseId}-panel-pasos`} role={embedded ? undefined : 'tabpanel'} aria-labelledby={embedded ? undefined : `${tabBaseId}-tab-pasos`} className="comparacion-panel">
          <ComparisonSteps primary={result} alternate={alternate} primaryCriterion={criterion} alternateCriterion={comparison.criterion} />
        </div>
      )}

      {(embedded || vista === 'trazabilidad') && (
        <div id={`${tabBaseId}-panel-trazabilidad`} role={embedded ? undefined : 'tabpanel'} aria-labelledby={embedded ? undefined : `${tabBaseId}-tab-trazabilidad`} className="comparacion-panel grid gap-3">
          {alternate.advertencias.length > 0 && (
            <div className="callout-banner is-warning">
              <ul className="m-0 grid gap-1 ps-5">
                {alternate.advertencias.map((warning, index) => <li key={index}>{warning}</li>)}
              </ul>
            </div>
          )}
          <StepTraceList steps={alternate.trazabilidad} label={`Trazabilidad · ${criteria[comparison.criterion]}`} />
          <CriteriosAplicados criterios={alternate.criterios} />
        </div>
      )}
    </section>
  )
}
