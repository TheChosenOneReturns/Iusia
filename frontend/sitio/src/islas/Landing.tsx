/**
 * Las piezas de la landing (`src/features/landing/`) como islas de Astro. Cada isla es una raíz de React propia: lleva
 * la capa de movimiento (`LazyMotion` en modo estricto, como en la app) y usa el entorno del sitio, que es el de
 * omisión (`entorno.ts`): enlaces comunes a `PUBLIC_URL_APP`, sin sesión y `/v1/salud` de `PUBLIC_URL_API`.
 */
import { Cierre } from '../../../src/features/landing/Cierre'
import { CifraDictada } from '../../../src/features/landing/CifraDictada'
import { ComoFunciona } from '../../../src/features/landing/ComoFunciona'
import { ConstanciaDeEjemplo } from '../../../src/features/landing/ConstanciaDeEjemplo'
import { DatosAlDia } from '../../../src/features/landing/DatosAlDia'
import { Heroe } from '../../../src/features/landing/Heroe'
import { ProveedorMotionLanding } from '../../../src/features/landing/MotionLanding'
import { OficialYJudicial } from '../../../src/features/landing/OficialYJudicial'
import { Privacidad } from '../../../src/features/landing/Privacidad'
import { QueCalcula } from '../../../src/features/landing/QueCalcula'

export function HeroeIsla() {
  return <ProveedorMotionLanding><Heroe /></ProveedorMotionLanding>
}

export function ComoFuncionaIsla() {
  return <ProveedorMotionLanding><ComoFunciona /></ProveedorMotionLanding>
}

export function CifraDictadaIsla() {
  return <ProveedorMotionLanding><CifraDictada /></ProveedorMotionLanding>
}

export function OficialYJudicialIsla() {
  return <ProveedorMotionLanding><OficialYJudicial /></ProveedorMotionLanding>
}

export function QueCalculaIsla() {
  return <ProveedorMotionLanding><QueCalcula /></ProveedorMotionLanding>
}

export function ConstanciaIsla() {
  return <ProveedorMotionLanding><ConstanciaDeEjemplo /></ProveedorMotionLanding>
}

export function PrivacidadIsla() {
  return <ProveedorMotionLanding><Privacidad /></ProveedorMotionLanding>
}

export function DatosAlDiaIsla() {
  return <ProveedorMotionLanding><DatosAlDia /></ProveedorMotionLanding>
}

export function CierreIsla() {
  return <ProveedorMotionLanding><Cierre /></ProveedorMotionLanding>
}
