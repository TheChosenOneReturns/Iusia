import type { components } from '../api/schema'
import { nombreConocido, nombreDeRuta } from '../features/casos/diferencias'

type ErrorDelMotor = components['schemas']['Error']

/** Un dato que el motor no aceptó, con su ruta en la solicitud y dicho como lo lee la persona (E1-07). */
export interface DatoRechazado {
  campo: string
  nombre: string
  problema: string
}

/** Los rechazos de formato llegan en inglés, con la regla interna: se dice qué hacer, sin la expresión regular. */
const FORMATOS: [RegExp, (partes: RegExpExecArray) => string][] = [
  [/^Value error, (.+)/s, ([, mensaje]) => mensaje],
  [/^Field required/, () => 'Falta este dato.'],
  [/valid date/, () => 'La fecha no es válida.'],
  [/greater than or equal to ([\d.]+)/, ([, n]) => `Tiene que ser ${n.replace('.', ',')} o más.`],
  [/less than or equal to ([\d.]+)/, ([, n]) => `Tiene que ser ${n.replace('.', ',')} o menos.`],
  [/^Extra inputs/, () => 'El motor no reconoce este dato.'],
  [/should match pattern/, () => 'No tiene el formato que espera el motor.'],
  [/^(Input|String|List|Value|Object) should/, () => 'El valor no es válido.'],
]

export function problemaLegible(problema: string) {
  for (const [forma, decir] of FORMATOS) {
    const partes = forma.exec(problema)
    if (partes) return decir(partes)
  }
  return mensajeLegible(problema)
}

/** El motor nombra los datos como en la solicitud (`periodo_hasta`): se cambian por su nombre en pantalla. */
export function mensajeLegible(mensaje: string) {
  if (mensaje === 'La solicitud no cumple el contrato.') return 'El motor no aceptó un dato. Lo que cargaste sigue acá.'
  return mensaje.replace(/\b[a-z]+(?:_[a-z0-9]+)+\b/g, (clave) => {
    const nombre = nombreConocido(clave)
    return nombre ? `«${nombre}»` : clave
  })
}

/** `remuneraciones.3.monto` → «Remuneraciones › 4.º › Monto». */
export function nombreDelCampo(campo: string, nombres: Record<string, string> = {}) {
  return nombres[campo] ?? nombreDeRuta(campo.replace(/\.(\d+)(?=\.|$)/g, '[$1]'))
}

/**
 * Los datos que señaló el motor. Si no mandó `detalles` pero el mensaje empieza nombrando uno («periodo_hasta (…) es
 * anterior a…»), es ese.
 */
export function datosRechazados(error?: ErrorDelMotor, nombres?: Record<string, string>): DatoRechazado[] {
  if (!error) return []
  if (error.detalles?.length) {
    return error.detalles.map(({ campo, problema }) => ({ campo, nombre: nombreDelCampo(campo, nombres), problema: problemaLegible(problema) }))
  }
  if (error.codigo !== 'SOLICITUD_INVALIDA') return []
  const campo = /^[a-z]+(?:_[a-z0-9]+)*(?=[\s(])/.exec(error.mensaje)?.[0]
  if (!campo || !(nombres?.[campo] ?? nombreConocido(campo))) return []
  return [{ campo, nombre: nombreDelCampo(campo, nombres), problema: mensajeLegible(error.mensaje) }]
}

/** Deja el foco en el primer campo con error, cuando la pantalla ya lo muestra (puede haber cambiado de paso). */
export function enfocarPrimerError(form: HTMLElement | null) {
  window.setTimeout(() => {
    const campo = form?.querySelector<HTMLElement>('[aria-invalid="true"][id]')
    campo?.scrollIntoView?.({ block: 'center' })
    campo?.focus({ preventScroll: true })
  }, 60)
}
