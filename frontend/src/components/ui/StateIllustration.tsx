import { PlumaQueEscribe } from './PlumaDibujo'
import {
  PersonajeGrabado,
  type EstadoPersonaje,
  type InsigniaPersonaje,
  type RolPersonaje,
} from '../brand/PersonajeGrabado'

/**
 * Ilustraciones de estado de Iusia: retratos grabados estilo billete con animación en capas GPU.
 */
export type IllustrationName =
  | 'expediente-vacio'
  | 'sin-coincidencias'
  | 'sin-datos-periodo'
  | 'sin-conexion'
  | 'loader-expediente'
  | 'exportado'

const ILUSTRACION_PERSONAJE: Record<
  IllustrationName,
  { rol: RolPersonaje; estado: EstadoPersonaje; insignia: InsigniaPersonaje }
> = {
  'expediente-vacio': { rol: 'letrado', estado: 'reposo', insignia: 'folio' },
  'sin-coincidencias': { rol: 'perito', estado: 'busqueda', insignia: 'lupa' },
  'sin-datos-periodo': { rol: 'consultante', estado: 'aviso', insignia: 'reloj' },
  'sin-conexion': { rol: 'consultante', estado: 'conexion', insignia: 'enchufe' },
  'loader-expediente': { rol: 'perito', estado: 'calculando', insignia: 'balanza' },
  exportado: { rol: 'previsionalista', estado: 'exito', insignia: 'tilde' },
}

export function StateIllustration({
  name,
  size = 120,
  className = '',
}: {
  name: IllustrationName
  size?: number
  className?: string
}) {
  const { rol, estado, insignia } = ILUSTRACION_PERSONAJE[name]
  return (
    <PersonajeGrabado
      rol={rol}
      estado={estado}
      insignia={insignia}
      size={size}
      className={`state-art state-art-${name} ${className}`.trim()}
    />
  )
}

/** Espera de un cálculo: retrato del perito con la balanza y barra accesible. */
export function CalculatingState({ label }: { label: string }) {
  return (
    <div className="calculating-state" role="status">
      <StateIllustration name="loader-expediente" size={58} />
      <span className="calculating-state-texto">{label}<PlumaQueEscribe /></span>
      <progress aria-label={label} className="visually-hidden" />
    </div>
  )
}
