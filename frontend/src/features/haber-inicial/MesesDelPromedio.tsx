import { useMemo } from 'react'
import type { components } from '../../api/schema'
import { InteractiveBarChart, type BarItem } from '../../components/ui/charts/InteractiveBarChart'
import { formatPeriodo, formatPesos } from '../../lib/format'

type Detalle = components['schemas']['DetallePromedio']

/** Los sueldos que entraron en el promedio, llevados a valores del cese: un mes por columna, con lo que se cobró al tocarla. */
export function MesesDelPromedio({ detalle }: { detalle: Detalle }) {
  const meses = useMemo<BarItem[]>(() => detalle.meses.filter(({ computa }) => computa).map((mes) => ({
    id: mes.periodo,
    label: formatPeriodo(mes.periodo),
    totalValue: mes.actualizada,
    segments: [{ label: 'Actualizada', value: mes.actualizada ?? '0', tone: 'official', tramada: mes.topeada }],
    tooltipRows: [
      ...(mes.remuneracion ? [{ label: 'Sueldo de ese mes', value: formatPesos(mes.remuneracion) }] : []),
      ...(mes.coeficiente ? [{ label: 'Coeficiente', value: mes.coeficiente.replace('.', ',') }] : []),
      ...(mes.topeada ? [{ label: 'Tope', value: 'Se tomó la base máxima' }] : []),
    ],
  })), [detalle])
  if (meses.length < 2) return null
  return (
    <InteractiveBarChart mode="stacked" items={meses} formatValue={formatPesos} chartKey={`promedio-${detalle.desde}-${detalle.hasta}`}
      ariaLabel="Cada remuneración del promedio, actualizada al cese"
      legend={[{ label: 'Remuneración actualizada', tone: 'official' }, ...(detalle.meses_con_tope ? [{ label: 'Con el tope de la base máxima', tone: 'official', tramada: true } as const] : [])]} />
  )
}
