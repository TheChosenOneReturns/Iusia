import { useState } from 'react'
import { DataTableControls } from '../../components/ui/DataTableControls'
import { DataTableRegion } from '../../components/ui/DataTableRegion'
import { RowDetailSheet, RowDetailTrigger } from '../../components/ui/RowDetailSheet'
import { MoneyDisplay } from '../../components/ui/TraceabilityPrimitives'
import { formatPeriodo } from '../../lib/format'
import { usePersistentDensity } from '../../lib/usePersistentDensity'
import { detalleDelRegimen, type MesRegimenEspecial } from './regimenMovil'

export type MesDelRegimen = {
  periodo: string
  /** El haber que informa la API para el mes. */
  haber: string
  /** Algo que conviene decir del haber del mes, por ejemplo que rige el mínimo. */
  nota?: string
  regimen: MesRegimenEspecial
}

/**
 * Cómo sale el haber de cada mes con la movilidad del régimen (T-126): haber general, más el suplemento hasta el haber
 * del régimen, menos la deducción. Cada importe es un campo de la API; la pantalla no suma.
 */
export function MesesDelRegimen({ id, meses, children }: {
  id: string
  meses: readonly MesDelRegimen[]
  /** Aclaración propia de la pantalla, por ejemplo por qué falta el mes del alta. */
  children?: string
}) {
  const [density, setDensity] = usePersistentDensity()
  const [showAllColumns, setShowAllColumns] = useState(false)
  const [detail, setDetail] = useState<MesDelRegimen>()
  if (meses.length === 0) return null
  const conDeduccion = meses.some(({ regimen }) => regimen.deduccion !== undefined)

  return (
    <section aria-labelledby={id} className="report-print surface table-card grid min-w-0 gap-3.5 p-4 sm:p-6"
      data-all-columns={showAllColumns || undefined}
    >
      <div className="grid gap-1">
        <h3 id={id} tabIndex={-1} className="surface-heading m-0 scroll-mt-16">Cómo sale el haber de cada mes</h3>
        <p className="m-0 text-sm text-slate-700 prose-measure">
          Al haber general se le suma el suplemento hasta el haber del régimen, que sigue la remuneración del cargo
          {conDeduccion ? ', y se le resta la deducción del art. 9 ap. 2 de la Ley 24.463' : ''}. {children}
        </p>
      </div>
      <DataTableControls summary={`${meses.length} ${meses.length === 1 ? 'mes' : 'meses'}`} density={density} onDensityChange={setDensity}
        columns={{ level: 'p2', showAll: showAllColumns, onChange: setShowAllColumns }} />
      <DataTableRegion label="Detalle del régimen por mes, desplazable" minWidth={conDeduccion ? '54rem' : '46rem'}>
        {/* `data-wide`: en A4 entran las siete columnas, con letra y márgenes más chicos. */}
        <table className={density === 'compact' ? 'data-table is-compact' : 'data-table'} data-wide>
          <caption className="sr-only">Cargo, haber del régimen, haber general, suplemento{conDeduccion ? ', deducción' : ''} y haber de cada mes</caption>
          <thead>
            <tr>
              <th scope="col" className="text-start">Período</th>
              <th scope="col" className="col-p2 text-end">Remuneración del cargo</th>
              <th scope="col" className="col-p2 text-end">Haber del régimen</th>
              <th scope="col" className="col-p2 text-end">Haber general</th>
              <th scope="col" className="text-end">Suplemento</th>
              {conDeduccion && <th scope="col" className="col-p2 text-end">Deducción</th>}
              <th scope="col" className="col-total text-end">Haber</th>
            </tr>
          </thead>
          <tbody>
            {meses.map((mes, index) => {
              const { periodo, haber, nota, regimen } = mes
              // El importe del cargo resalta en el mes en que cambia; repetido, se atenúa. Compara el texto, no calcula.
              const cambia = index === 0 || meses[index - 1].regimen.remuneracion_cargo !== regimen.remuneracion_cargo
              return (
                <tr key={periodo}>
                  <th scope="row" className="text-start font-medium tabular-amount whitespace-nowrap">
                    <RowDetailTrigger label={`Ver cómo sale el haber de ${formatPeriodo(periodo)}`} onOpen={() => setDetail(mes)}>
                      <time dateTime={periodo}>{formatPeriodo(periodo)}</time>
                    </RowDetailTrigger>
                  </th>
                  <td className={`col-p2 text-end whitespace-nowrap ${cambia ? 'text-slate-950' : 'text-slate-500'}`}>
                    <MoneyDisplay amount={regimen.remuneracion_cargo} weight={cambia ? 'medium' : 'normal'} />
                  </td>
                  <td className="col-p2 text-end whitespace-nowrap"><MoneyDisplay amount={regimen.haber_regimen} weight="normal" /></td>
                  <td className="col-p2 text-end whitespace-nowrap"><MoneyDisplay amount={regimen.haber_general} weight="normal" /></td>
                  <td className="text-end whitespace-nowrap"><MoneyDisplay amount={regimen.suplemento} weight="normal" /></td>
                  {conDeduccion && (
                    <td className="col-p2 text-end whitespace-nowrap">
                      {regimen.deduccion === undefined
                        ? <span className="text-slate-500">—</span>
                        : <MoneyDisplay amount={regimen.deduccion} weight="normal" />}
                    </td>
                  )}
                  <td className="col-total text-end whitespace-nowrap">
                    <MoneyDisplay amount={haber} weight="semibold" />
                    {nota && <span className="block text-[0.6875rem] font-semibold text-slate-600">{nota}</span>}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </DataTableRegion>
      {detail && (
        <RowDetailSheet title={<time dateTime={detail.periodo}>{formatPeriodo(detail.periodo)}</time>} subtitle="Movilidad del régimen especial"
          onClose={() => setDetail(undefined)}
          items={[
            ...detalleDelRegimen(detail.regimen).map(([label, amount]) => ({ label, value: <MoneyDisplay amount={amount} weight="normal" /> })),
            ...(detail.regimen.haber_maximo
              ? [{ label: 'Haber máximo del mes, para la deducción', value: <MoneyDisplay amount={detail.regimen.haber_maximo} weight="normal" /> }]
              : []),
            { label: 'Haber', value: <MoneyDisplay amount={detail.haber} weight="semibold" />, emphasis: true },
          ]} />
      )}
    </section>
  )
}
