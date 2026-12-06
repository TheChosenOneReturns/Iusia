import { useEffect, useState } from 'react'
import { ShieldCheck } from 'lucide-react'
import { Link } from 'react-router'
import { useSession } from '../../lib/casos/session'
import type { Constancia } from '../../lib/casos/types'
import { formatPeriodo } from '../../lib/format'
import { calculoLabels } from '../verificacion/calculos'

const instante = new Intl.DateTimeFormat('es-AR', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Argentina/Buenos_Aires' })
const VISIBLES = 6

/**
 * La cuenta corriente del caso (T-58, DESIGN.md §11.3): cada vez que se guarda, el servidor vuelve a calcular y sella
 * el resultado. Las constancias no se borran ni cambian; cada una tiene su código para verificarla sin cuenta.
 */
export function CuentaCorriente({ casoId }: { casoId: string }) {
  const { conSesion } = useSession()
  const [estado, setEstado] = useState<{ sellado: boolean; constancias: Constancia[] } | 'cargando' | { error: string }>('cargando')
  const [todas, setTodas] = useState(false)

  useEffect(() => {
    let activo = true
    conSesion(async (repo) => ({ sellado: repo.constancias.sellado, constancias: await repo.constancias.listar(casoId) }))
      .then((datos) => { if (activo) setEstado(datos) })
      .catch((problema: unknown) => {
        if (activo) setEstado({ error: problema instanceof Error ? problema.message : 'No pudimos leer las constancias del caso.' })
      })
    return () => {
      activo = false
    }
  }, [conSesion, casoId])

  let contenido
  if (estado === 'cargando') {
    contenido = <p className="m-0 text-sm text-slate-700" role="status">Leyendo las constancias…</p>
  } else if ('error' in estado) {
    contenido = <p className="callout-banner is-danger m-0" role="alert">{estado.error}</p>
  } else if (!estado.sellado) {
    contenido = <p className="m-0 text-sm text-slate-700">En la demostración los cálculos no se sellan: con una cuenta del servidor, cada guardado deja aquí su constancia con un código para verificarla.</p>
  } else if (estado.constancias.length === 0) {
    contenido = <p className="m-0 text-sm text-slate-700">Todavía no hay constancias. Se crean al guardar el caso con resultados.</p>
  } else {
    const visibles = todas ? estado.constancias : estado.constancias.slice(0, VISIBLES)
    contenido = (
      <>
        <ol className="cuenta-corriente m-0 p-0">
          {visibles.map((constancia) => (
            <li key={constancia.id}>
              <span className="cuenta-corriente-calculo">{calculoLabels[constancia.calculo]}</span>
              <span className="cuenta-corriente-meta">
                {instante.format(new Date(constancia.creada))}
                {' · '}{constancia.calculado_por?.nombre ?? 'Persona que ya no está en el estudio'}
                {' · '}datos de {formatPeriodo(constancia.version_datos)} · motor {constancia.version_motor}
              </span>
              <Link to={`/verificacion/${constancia.codigo_verificacion}`} className="cuenta-corriente-codigo font-mono"
                aria-label={`Verificar la constancia ${constancia.codigo_verificacion}`}>
                {constancia.codigo_verificacion}
              </Link>
            </li>
          ))}
        </ol>
        {estado.constancias.length > VISIBLES && (
          <button type="button" className="inicio-secundario justify-self-start" onClick={() => setTodas(!todas)} aria-expanded={todas}>
            {todas ? 'Ver las últimas' : `Ver las ${estado.constancias.length} constancias`}
          </button>
        )}
      </>
    )
  }

  return (
    <section aria-labelledby="portada-constancias" className="surface grid gap-4 p-4 sm:p-6">
      <div className="grid gap-1">
        <h2 id="portada-constancias" className="surface-heading m-0 flex items-center gap-2">
          <ShieldCheck aria-hidden="true" size={18} strokeWidth={1.75} /> Constancias de cálculo
        </h2>
        <p className="m-0 text-sm text-slate-700">
          Al guardar, el servidor vuelve a calcular y sella cada resultado: quién lo hizo, cuándo y con qué datos. Nada se borra ni se cambia.
        </p>
      </div>
      {contenido}
    </section>
  )
}
