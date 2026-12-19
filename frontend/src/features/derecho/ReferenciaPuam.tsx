import { useQuery } from '@tanstack/react-query'
import { apiClient } from '../../api/client'
import { MoneyDisplay, NormBadge } from '../../components/ui/TraceabilityPrimitives'
import { formatPeriodo } from '../../lib/format'

/** El importe publicado corresponde al mes evaluado. No es una estimación a partir de los aportes. */
export function ReferenciaPuam({ periodo }: { periodo: string }) {
  const { data, isPending } = useQuery({
    queryKey: ['derecho', 'puam', periodo],
    queryFn: async ({ signal }) => {
      const { data: montos } = await apiClient.GET('/v1/montos/{periodo}', {
        params: { path: { periodo } }, signal,
      })
      if (montos?.periodo !== periodo || !montos.puam || !montos.normas?.puam?.norma?.trim()
        || !montos.normas.puam.fuente_url?.startsWith('https://')) return null
      return { monto: montos.puam, fuente: montos.normas.puam }
    },
    retry: false,
  })

  return (
    <div className="grid gap-1 text-sm text-slate-700" role="status">
      {isPending ? <span>Consultando el importe publicado…</span> : data ? (
        <>
          <span>PUAM de referencia · {formatPeriodo(periodo)} · sin bono</span>
          <span className="text-xl"><MoneyDisplay amount={data.monto} weight="semibold" /></span>
          <NormBadge norma={data.fuente.norma} fuenteUrl={data.fuente.fuente_url} />
          <span>Es el valor publicado para ese mes. El otorgamiento sigue sujeto a verificación.</span>
        </>
      ) : <span>Sin importe de referencia verificable para {formatPeriodo(periodo)}. Revisá los montos publicados de ese período.</span>}
    </div>
  )
}
