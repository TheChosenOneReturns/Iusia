import { useRef } from 'react'
import plumaExpedienteSvg from '../../assets/grabados/landing/pluma-expediente.svg?raw'
import { formatPeriodo } from '../../lib/format'
import { GrabadoTrazado } from './OrnamentosLanding'
import { abreviarHuella } from './ayudas'
import { useEntorno } from './entorno'
import { CONSTANCIA } from './ejemplo'
import { EncabezadoDeSeccion, Seccion } from './partes'
import { useEntraEnVista, usePausado } from './vista'

/**
 * De dónde sale cada tabla. Verificado en `backend/data/` y su README: cada fila guarda su norma y su fuente.
 */
const FUENTES = [
  { tabla: 'Haber mínimo y máximo, PBU, PUAM y bases imponibles', fuente: 'Resoluciones de ANSES' },
  { tabla: 'Bono previsional', fuente: 'Decretos, en el Boletín Oficial' },
  { tabla: 'IPC', fuente: 'INDEC' },
  { tabla: 'RIPTE, índice de remuneraciones e ISBIC', fuente: 'Secretaría de Seguridad Social' },
  { tabla: 'Tasa pasiva (Comunicado P 14.290)', fuente: 'BCRA' },
  { tabla: 'Salario mínimo, vital y móvil', fuente: 'Consejo del Salario (CNEPYSMVM)' },
] as const

/** Las normas que cita el motor (verificadas en `backend/motor`, `api` y `tablas`), para la tira de microimpresión. */
const NORMAS = [
  'Ley 24.241', 'Ley 24.463', 'Ley 26.417', 'Ley 27.426', 'Ley 27.609', 'DNU 274/2024', 'Decreto 679/95',
  'Res. SSS 3/2021', 'Ley 27.705', 'Ley 24.476', 'Ley 19.485', 'Ley 19.032', 'Comunicado BCRA P 14.290',
  'Ley 26.494', 'Ley 26.727', 'Decreto 4257/68', 'Ley 20.475', 'Ley 20.888', 'Ley 24.016', 'Ley 22.929',
  'Ley 24.018', 'Ley 27.546', 'Ley 22.731', 'Res. SSS 25-E/2017', 'Decreto 1472/2008', 'Ley 26.508',
  'Ley 27.260', 'Decreto 475/2021', 'Res. SSS 6/2009', 'Decreto 137/05',
] as const

function TiraDeNormas({ oculta }: { oculta?: boolean }) {
  return (
    <ul className="s-normas-tira" aria-hidden={oculta || undefined}>
      {NORMAS.map((norma) => <li key={norma}>{norma}</li>)}
    </ul>
  )
}

/**
 * «Con los datos oficiales del mes» (frontend/sitio/DESIGN.md §7, fila 8): la versión de los datos, la huella del
 * manifiesto y el motor, tal como los publica `GET /v1/salud`, y de dónde sale cada tabla. Sin servidor, muestra los
 * del ejemplo y lo dice. El sello late en jade; en ámbar si alguna tabla pasó su fecha (`estado: degradado`). Nada
 * promete que los datos se actualicen solos (§12).
 */
export function DatosAlDia() {
  // En la app, las consultas del marco; en el sitio, `GET /v1/salud` de `PUBLIC_URL_API` (`entorno.ts`).
  const servidor = useEntorno().useDatosDelServidor()
  const ref = useRef<HTMLDivElement>(null)
  const impreso = useEntraEnVista(ref, { umbral: 0.1 })
  const pausado = usePausado(ref)
  const enVivo = Boolean(servidor.version)
  const version = servidor.version ?? CONSTANCIA.version_datos
  const huella = enVivo ? servidor.huella : CONSTANCIA.huella_datos
  const motor = enVivo ? servidor.motor : CONSTANCIA.version_motor
  const vencidos = enVivo && servidor.vencidos

  return (
    <Seccion id="datos" tono="hondo" titulo="datos-titulo" className="landing-datos">
      <div ref={ref} className="landing-contenedor" data-impreso={impreso || undefined} data-paused={pausado || undefined}>
        <div className="s-reticula">
          <div className="s-texto">
            <EncabezadoDeSeccion id="datos-titulo" rotulo="Los datos" titulo={<>Con los datos oficiales <em>del mes</em></>}>
              <p>
                Montos, índices y tasas se cargan del texto oficial de cada norma, con su fuente. Cada resultado dice
                con qué versión de los datos se calculó.
              </p>
            </EncabezadoDeSeccion>
            <div className="landing-datos-registro">
              <p className="landing-datos-sello" data-vencidos={vencidos || undefined}>
                <span className="landing-datos-punto" aria-hidden="true" />
                {vencidos
                  ? 'Alguna tabla pasó su fecha de actualización: los cálculos usan los últimos datos cargados'
                  : enVivo ? 'Lo que informa el servidor ahora' : 'Los datos con que se calcularon los ejemplos de esta página'}
              </p>
              <dl className="landing-datos-versiones">
                <div>
                  <dt>Datos de</dt>
                  <dd className="s-cifra">{formatPeriodo(version)}</dd>
                </div>
                {huella && (
                  <div>
                    <dt>Huella del manifiesto</dt>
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
            </div>
          </div>
          <div className="s-pieza">
            <div className="landing-datos-pluma" aria-hidden="true">
              <GrabadoTrazado svgRaw={plumaExpedienteSvg} viewBox="0 0 380 120" />
            </div>
            <table className="s-fuentes">
              <caption>De dónde sale cada tabla</caption>
              <thead>
                <tr><th scope="col">Tabla</th><th scope="col">Fuente</th></tr>
              </thead>
              <tbody>
                {FUENTES.map(({ tabla, fuente }) => (
                  <tr key={tabla}><th scope="row">{tabla}</th><td>{fuente}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
      {/* sitio-microimpresion: dos copias corren en 80 s; la segunda no se lee dos veces. */}
      <div className="s-normas" aria-label="Normas que cita el motor" role="group">
        <div className="s-normas-pista">
          <TiraDeNormas />
          <TiraDeNormas oculta />
        </div>
      </div>
    </Seccion>
  )
}
