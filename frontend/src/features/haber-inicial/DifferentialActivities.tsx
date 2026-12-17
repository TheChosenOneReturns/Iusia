import { DataTableRegion } from '../../components/ui/DataTableRegion'
import { formatDecimal } from '../../lib/format'
import { computedActivityName, type ComputedActivity } from '../caso/differentialRegime'

/**
 * El tiempo de cada actividad diferencial, tal como lo informa la API (contrato T-139): con más de una actividad, o con
 * horas de vuelo o tiempo doble, que suman meses a los trabajados.
 */
export function DifferentialActivities({ activities }: { activities: readonly ComputedActivity[] }) {
  const bonus = activities.some(({ meses_bonificados }) => meses_bonificados !== undefined)
  return (
    <div className="table-card min-w-0">
      <DataTableRegion labelledBy="actividades-diferenciales" minWidth={bonus ? '42rem' : '36rem'}>
        <table className="data-table is-stackable">
          <caption id="actividades-diferenciales" className="px-3 pt-3 pb-2.5 text-start text-sm font-semibold text-slate-900">
            Tiempo computado en cada actividad
          </caption>
          <thead>
            <tr>
              <th scope="col" className="text-start">Actividad</th>
              <th scope="col" className="text-start">Qué exige</th>
              <th scope="col" className="text-end whitespace-normal!">Meses trabajados</th>
              {bonus && <th scope="col" className="text-end whitespace-normal!">Meses bonificados</th>}
              <th scope="col" className="text-end whitespace-normal!">Meses computados</th>
              <th scope="col" className="text-end whitespace-normal!">Años equivalentes</th>
            </tr>
          </thead>
          <tbody>
            {activities.map((activity, index) => (
              <tr key={index} className="align-top">
                <th scope="row" className="text-start font-semibold break-words">{computedActivityName(activity)}</th>
                <td data-label="Qué exige">{activity.edad} años de edad y {activity.anios_servicios} de servicios</td>
                <td data-label="Meses trabajados" className="text-end tabular-amount">{activity.meses}</td>
                {bonus && (
                  <td data-label="Meses bonificados" className="text-end tabular-amount">
                    {activity.meses_bonificados ?? <span className="text-slate-500">—</span>}
                  </td>
                )}
                <td data-label="Meses computados" className="text-end tabular-amount">{activity.meses_computados}</td>
                <td data-label="Años equivalentes" className="text-end font-medium tabular-amount text-slate-900">
                  {formatDecimal(activity.anios_equivalentes)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </DataTableRegion>
    </div>
  )
}
