import { Database, TriangleAlert } from 'lucide-react'
import { useDataVersion, useDatosVencidos, useVersionesDelServidor } from '../../api/useDataVersion'
import { formatPeriodo } from '../../lib/format'
import { abreviarHuella } from './ayudas'

/**
 * «Datos oficiales al día» (DESIGN.md §11.17): la versión de los datos y su huella, tal como las publica
 * `GET /v1/salud`. Si el servidor no responde, la franja no aparece: la landing no inventa una fecha.
 */
export function DatosAlDia() {
  const version = useDataVersion()
  const vencidos = useDatosVencidos()
  const { motor, huella } = useVersionesDelServidor()
  if (!version) return null

  return (
    <aside className="landing-datos landing-papel" aria-labelledby="datos-titulo">
      <div className="landing-contenedor landing-datos-grilla">
        <span className="landing-datos-icono" aria-hidden="true">
          {vencidos ? <TriangleAlert size={20} /> : <Database size={20} />}
        </span>
        <div>
          <h2 id="datos-titulo" className="landing-datos-titulo">
            {vencidos ? 'Datos oficiales: hay una tabla por actualizar' : 'Datos oficiales al día'}
          </h2>
          <p className="landing-datos-texto">
            Montos, índices y tasas con su norma y su fuente oficial. Hoy Iusia calcula con datos de{' '}
            <strong>{formatPeriodo(version)}</strong>.
            {vencidos && ' Alguna tabla pasó su fecha de actualización: los cálculos usan los últimos datos cargados.'}
          </p>
        </div>
        {(huella || motor) && (
          <dl className="landing-datos-versiones">
            {huella && (
              <div>
                <dt>Huella de los datos</dt>
                <dd className="landing-codigo" title={huella}>{abreviarHuella(huella)}</dd>
              </div>
            )}
            {motor && (
              <div>
                <dt>Motor</dt>
                <dd className="landing-codigo">{motor}</dd>
              </div>
            )}
          </dl>
        )}
      </div>
    </aside>
  )
}
