import { ArrowRight, FolderOpen } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { useDataVersion } from '../../api/useDataVersion'
import { StatusPill } from '../../components/ui/StatusPill'
import { stageInfo } from '../../lib/caso/caseThreadRoutes'
import { useSession } from '../../lib/casos/session'
import { caseState, type Caso } from '../../lib/casos/types'
import { lastStage, tramiteLabels, useOpenCase } from './caseActions'
import { marcaReservado } from './piezas'

const stateLabels = { borrador: 'Borrador', calculado: 'Calculado', desactualizado: 'Desactualizado' } as const
const stateTones = { borrador: 'prescribed', calculado: 'official', desactualizado: 'warning' } as const
const relative = new Intl.RelativeTimeFormat('es-AR', { numeric: 'auto' })

function whenModified(iso: string) {
  const days = Math.round((new Date(iso).getTime() - Date.now()) / 86_400_000)
  return relative.format(days, 'day')
}

/**
 * Los tres casos más recientes del estudio, al pie de Inicio (DESIGN.md §11.2). Solo con sesión; si no hay casos o
 * la lista falla, no aparece. No pide reingresar: es un atajo, no una pantalla.
 */
export function RecentCases() {
  const session = useSession()
  const openCase = useOpenCase()
  const vigente = useDataVersion()
  const [casos, setCasos] = useState<Caso[]>()
  const { estado, conSesion } = session

  useEffect(() => {
    if (estado !== 'activa') return
    let vigenteLista = true
    conSesion((repo) => repo.casos.listar())
      .then((lista) => {
        if (!vigenteLista) return
        setCasos([...lista].filter((caso) => !caso.archivado)
          .sort((a, b) => b.modificado.localeCompare(a.modificado)).slice(0, 3))
      })
      .catch(() => { if (vigenteLista) setCasos([]) })
    return () => { vigenteLista = false }
  }, [estado, conSesion])

  if (!casos || casos.length === 0) return null

  return (
    <section aria-labelledby="inicio-recientes" className="inicio-recientes" data-modulo="casos">
      <div className="inicio-recientes-cabeza">
        <div className="inicio-recientes-titulo-grupo">
          <h2 id="inicio-recientes" className="inicio-seccion-titulo">Casos recientes</h2>
          <span className="inicio-recientes-conteo" aria-hidden="true">{casos.length}</span>
        </div>
        <Link to="/casos" className="inicio-recientes-todos">
          Ver todos los casos <ArrowRight aria-hidden="true" size={14} strokeWidth={2} />
        </Link>
      </div>
      <ul role="list" className="recientes m-0 p-0">
        {casos.map((caso) => {
          const estadoCaso = caseState(caso, vigente)
          const etapa = lastStage(caso)
          const ajeno = session.privado && session.casoAbierto?.id !== caso.id
          return (
            <li key={caso.id}>
              <button
                type="button"
                className="reciente"
                data-estado={estadoCaso}
                onClick={() => void conSesion((repo) => repo.casos.obtener(caso.id)).then(openCase)}
                aria-label={`Abrir ${caso.nombre}${caso.reservado ? ', reservado' : ''}`}
              >
                <span className="reciente-icono" aria-hidden="true">
                  <FolderOpen size={18} strokeWidth={1.75} />
                </span>
                <span className="reciente-cuerpo">
                  <span className={`reciente-nombre ${ajeno ? 'is-private' : ''}`}>{caso.nombre} {marcaReservado(caso)}</span>
                  <span className="reciente-detalle">
                    <span>{tramiteLabels[caso.tramite]}</span>
                    <span className="reciente-sep" aria-hidden="true">·</span>
                    <span>{etapa ? stageInfo[etapa].label : 'Sin calcular'}</span>
                    <span className="reciente-sep" aria-hidden="true">·</span>
                    <span className="reciente-tiempo">{whenModified(caso.modificado)}</span>
                  </span>
                </span>
                <StatusPill tone={stateTones[estadoCaso]}>{stateLabels[estadoCaso]}</StatusPill>
                <span className="reciente-flecha" aria-hidden="true">
                  <ArrowRight size={15} strokeWidth={2} />
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
