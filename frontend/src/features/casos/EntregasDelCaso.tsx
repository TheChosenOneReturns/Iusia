import { FileSearch, Send } from 'lucide-react'
import { useEffect, useState } from 'react'
import { ShellLink } from '../../components/layout/ShellLink'
import { StatusPill } from '../../components/ui/StatusPill'
import { useSession } from '../../lib/casos/session'
import type { Caso, Entrega } from '../../lib/casos/types'
import { CopiarEnlace } from '../exportacion/CopiarEnlace'
import { seccionDelContrato, sectionTitles } from '../exportacion/secciones'
import { whenModified } from './piezas'

const VISIBLES = 5

const documentos: Record<Entrega['alcance'], string> = {
  resultado: 'Un resultado',
  resumen: 'Resumen para el cliente',
  expediente: 'Expediente técnico',
  ambos: 'Resumen y expediente técnico',
}
const formatos: Record<Entrega['formato'], string> = { pdf: 'impreso o en PDF', xlsx: 'en Excel' }

const fecha = new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'long', timeZone: 'America/Argentina/Buenos_Aires' })

function Lista({ casoId, entregas }: { casoId: string; entregas: Entrega[] }) {
  return (
    <ul role="list" className="entregas-lista">
      {entregas.map(({ id, alcance, seccion, formato, version_calculo: version, por, cuando, vigente, recuperable }) => {
        const documento = seccion ? sectionTitles[seccionDelContrato[seccion]] : documentos[alcance]
        const cual = `${documento}, del ${fecha.format(new Date(cuando))}`
        const ruta = `/casos/${casoId}/entregas/${id}`
        return (
          <li key={id}>
            <span className="font-semibold text-slate-900">{documento}, {formatos[formato]}</span>
            <StatusPill tone={vigente ? 'official' : 'prescribed'}>{vigente ? 'Del último cálculo' : 'De un cálculo anterior'}</StatusPill>
            {recuperable && (
              <span className="entregas-acciones">
                <ShellLink to={ruta} aria-label={`Abrir ${cual}`} className="cuenta-corriente-accion"><FileSearch aria-hidden="true" size={15} strokeWidth={1.9} /> Abrir</ShellLink>
                <CopiarEnlace corto ruta={ruta} de={cual} />
              </span>
            )}
            <span className="entregas-meta">
              {whenModified(cuando)}, {por?.nombre ?? 'alguien que ya no está en el estudio'}{version && <>. Versión <span className="tabular-amount">{version}</span></>}
              {!recuperable && '. Anotada antes de que Iusia guardara una copia'}
            </span>
          </li>
        )
      })}
    </ul>
  )
}

/**
 * Qué se imprimió o se descargó del caso, quién y cuándo (E4-05). Lo anota Iusia: no hay nada que cargar. Cada una se
 * abre como estaba, con un enlace propio (E4-03). `veces` sube cuando se descarga algo desde la misma portada.
 */
export function EntregasDelCaso({ caso: { id, senales, versiones }, veces }: { caso: Caso; veces: number }) {
  const { conSesion } = useSession()
  const [entregas, setEntregas] = useState<Entrega[]>()
  const [error, setError] = useState('')

  useEffect(() => {
    let vigente = true
    conSesion((repo) => repo.entregas.delCaso(id)).then(
      (lista) => { if (vigente) { setEntregas(lista.entregas); setError('') } },
      (problem: unknown) => { if (vigente) setError(problem instanceof Error ? problem.message : 'No pudimos traer las entregas.') },
    )
    return () => { vigente = false }
  }, [conSesion, id, veces])

  // Sin resultados no hay nada para entregar: la portada no suma un cuadro vacío.
  if (!error && !entregas?.length && versiones.length === 0) return null
  const falta = entregas && !entregas.some(({ vigente }) => vigente) && (entregas.length > 0 || senales.includes('sin_entregar'))
  return (
    <section aria-labelledby="portada-entregas" className="surface grid gap-4 p-4 sm:p-6">
      <div className="flex items-center gap-2.5">
        <span className="surface-icon"><Send aria-hidden="true" size={18} strokeWidth={1.75} /></span>
        <h2 id="portada-entregas" className="surface-heading m-0">Entregas</h2>
      </div>
      {error && <p role="alert" className="callout-banner is-danger m-0">{error}</p>}
      {falta && <p className="m-0 text-sm font-semibold text-slate-900">El último cálculo no tiene ninguna entrega anotada.</p>}
      {entregas && entregas.length > 0 && <Lista casoId={id} entregas={entregas.slice(0, VISIBLES)} />}
      {entregas && entregas.length > VISIBLES && (
        <details className="tareas-hechas">
          <summary>Anteriores ({entregas.length - VISIBLES})</summary>
          <Lista casoId={id} entregas={entregas.slice(VISIBLES)} />
        </details>
      )}
      <p className="m-0 max-w-[70ch] text-sm text-slate-700">
        Iusia anota lo que se imprime o se descarga con sus botones, si el resultado ya estaba guardado, y lo deja para volver a abrirlo. No dice si el documento llegó.
      </p>
    </section>
  )
}
