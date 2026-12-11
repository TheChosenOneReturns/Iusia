import { Database, TriangleAlert } from 'lucide-react'
import { useRef } from 'react'
import plumaExpedienteSvg from '../../assets/grabados/landing/pluma-expediente.svg?raw'
import { useDataVersion, useDatosVencidos, useVersionesDelServidor } from '../../api/useDataVersion'
import { formatPeriodo } from '../../lib/format'
import { RevelaBloque } from './MotionLanding'
import { GrabadoTrazado } from './OrnamentosLanding'
import { abreviarHuella } from './ayudas'
import { useEntraEnVista } from './vista'

/**
 * «Datos oficiales al día» (DESIGN.md §11.17): la versión de los datos y su huella, tal como las publica
 * `GET /v1/salud`, acompañada por el grabado `pluma-expediente.svg` y un indicador de pulso normativo. Si el
 * servidor no responde, la franja no aparece: la landing no inventa una fecha.
 */
export function DatosAlDia() {
  const version = useDataVersion()
  const vencidos = useDatosVencidos()
  const { motor, huella } = useVersionesDelServidor()
  const ref = useRef<HTMLElement>(null)
  const impreso = useEntraEnVista(ref, { umbral: 0.1 })
  if (!version) return null

  return (
    <aside ref={ref} className="landing-datos landing-papel" aria-labelledby="datos-titulo" data-impreso={impreso || undefined}>
      <RevelaBloque className="landing-contenedor" y={12}>
        <div className="landing-datos-grilla">
          <div className="landing-datos-pluma" aria-hidden="true">
            <GrabadoTrazado svgRaw={plumaExpedienteSvg} viewBox="0 0 380 120" />
          </div>
          <span className="landing-datos-icono" data-vencidos={vencidos || undefined} aria-hidden="true">
            {vencidos ? <TriangleAlert size={20} /> : <Database size={20} />}
            <span className="landing-datos-pulso" />
          </span>
          <div>
            <p className="landing-datos-sello" data-vencidos={vencidos || undefined}>
              <span className="landing-datos-punto" aria-hidden="true" />
              {vencidos ? 'Tabla pendiente de actualización' : 'Registro oficial vigente'}
            </p>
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
      </RevelaBloque>
    </aside>
  )
}
