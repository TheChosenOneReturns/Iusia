import { useRef, type CSSProperties } from 'react'
import { formatPeriodo } from '../../lib/format'
import { abreviarHuella } from './ayudas'
import { useEntorno } from './entorno'
import { CONSTANCIA } from './ejemplo'
import { EncabezadoDeSeccion, Seccion } from './partes'
import { useEntraEnVista, usePausado } from './vista'

const GRAFICO_D = 'M54 94 L94 94 L94 84 L136 84 L136 72 L180 72 L180 58 L226 58 L226 44 L272 44'

const EJE_PLUMA = 0.72
const ESCALA_PLUMA = 0.74
const ptPluma = (d: number, n = 0): [number, number] => [
  Number(((d * Math.cos(EJE_PLUMA) - n * Math.sin(EJE_PLUMA)) * ESCALA_PLUMA).toFixed(1)),
  Number(((-d * Math.sin(EJE_PLUMA) - n * Math.cos(EJE_PLUMA)) * ESCALA_PLUMA).toFixed(1)),
]
const poli = (pts: readonly [number, number][], cerrar = false) =>
  'M' + pts.map(([x, y]) => `${x} ${y}`).join('L') + (cerrar ? 'Z' : '')

const PLUMIN_CONTORNO = poli([ptPluma(0, 0), ptPluma(28, -9), ptPluma(40, -5), ptPluma(40, 5), ptPluma(28, 9)], true)
const PLUMIN_HENDIDURA = poli([ptPluma(0, 0), ptPluma(21, 0)])
const [ORIFICIO_X, ORIFICIO_Y] = ptPluma(23, 0)
const COLLARIN = poli([ptPluma(40, -7.5), ptPluma(48, -8), ptPluma(48, 8), ptPluma(40, 7.5)], true)
const CUERPO_PLUMA = poli([ptPluma(48, -7.5), ptPluma(148, -4.5), ptPluma(164, 0), ptPluma(148, 4.5), ptPluma(48, 7.5)], true)
const ACHURADO_PLUMA = Array.from({ length: 9 }, (_, i) => {
  const d = 58 + i * 9
  const ancho = 6.2 - ((d - 48) / 100) * 2.4
  return poli([ptPluma(d, -ancho), ptPluma(d + 5, ancho)])
}).join('')

/**
 * Grabado del cálamo trazando un gráfico minimalista de movilidad: al entrar en vista, la lapicera recorre los
 * escalones del gráfico sincronizada con la línea de tinta.
 */
function PlumaEscribiendo() {
  return (
    <svg
      className="landing-grabado pluma-viva"
      viewBox="0 0 380 120"
      aria-hidden="true"
      focusable="false"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {/* Ejes, marcas y grilla minimalista */}
      <g opacity={0.38}>
        <line x1={46} y1={22} x2={46} y2={100} strokeWidth={0.9} />
        <line x1={46} y1={100} x2={290} y2={100} strokeWidth={0.9} />
        {[44, 62, 80].map((y) => (
          <line key={y} x1={46} y1={y} x2={284} y2={y} strokeWidth={0.75} />
        ))}
        {[94, 136, 180, 226, 272].map((x) => (
          <line key={x} x1={x} y1={100} x2={x} y2={104} strokeWidth={0.85} />
        ))}
        <path d="M54 94 L272 82" strokeWidth={0.9} strokeDasharray="3 4" />
      </g>
      <path className="pluma-rubrica" d={GRAFICO_D} strokeWidth={1.6} pathLength={1} />
      <g className="pluma-cuerpo" style={{ offsetPath: `path("${GRAFICO_D}")` } as CSSProperties}>
        <path d={PLUMIN_CONTORNO} strokeWidth={1.9} />
        <path d={PLUMIN_HENDIDURA} strokeWidth={1.2} />
        <circle cx={ORIFICIO_X} cy={ORIFICIO_Y} r={2} strokeWidth={1.2} />
        <path d={COLLARIN} strokeWidth={1.2} />
        <path d={CUERPO_PLUMA} strokeWidth={1.9} />
        <path d={ACHURADO_PLUMA} strokeWidth={0.85} />
      </g>
    </svg>
  )
}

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
              <PlumaEscribiendo />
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
