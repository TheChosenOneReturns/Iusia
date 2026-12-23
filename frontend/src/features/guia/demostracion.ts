import { emptyCaseDetails, type CaseDetails } from '../caso/caseDraft'
import { camposDelWizard, exampleRequest } from '../inicio/quickCase'
import type { Trazo } from './escena'

/**
 * El caso de ejemplo, escrito en vivo (DESIGN.md §11.20): cada parte arranca vacía y la pluma la completa sobre la
 * pantalla real. Al dejar el paso, la parte queda entera aunque la pluma no haya terminado.
 */
export type Parte = 'datos' | 'servicios' | 'importes'

const completo = camposDelWizard(exampleRequest)
const datos = completo['carga.datos'] as CaseDetails
const servicios = completo['carga.servicios'] as readonly { desde: string; hasta: string }[]

const con = (campos: Partial<CaseDetails>, afiliado: Partial<CaseDetails['afiliado']>) =>
  ({ 'carga.datos': { ...emptyCaseDetails, ...campos, afiliado: { ...emptyCaseDetails.afiliado, ...afiliado } } })
const { sexo, fecha_nacimiento } = datos.afiliado
const { fecha_cese } = datos
const [primero, segundo] = servicios

const partes: Record<Parte, { vacia: Record<string, unknown>; entera: Record<string, unknown>; trazos: readonly Trazo[] }> = {
  datos: {
    vacia: con({}, {}),
    entera: { 'carga.datos': datos },
    trazos: [
      { en: '#sexo', escribe: con({}, { sexo }) },
      { en: '#fecha_nacimiento', escribe: con({}, { sexo, fecha_nacimiento }) },
      { en: '#fecha_cese', escribe: con({ fecha_cese }, { sexo, fecha_nacimiento }) },
      { en: '#periodo_alta', escribe: { 'carga.datos': datos } },
    ],
  },
  servicios: {
    vacia: { 'carga.servicios': [] },
    entera: { 'carga.servicios': servicios },
    trazos: [
      { en: '[data-guia="sumar-servicio"]', toca: true, escribe: { 'carga.servicios': [{ ...primero, desde: '', hasta: '' }] } },
      { en: '#servicio-desde-0', escribe: { 'carga.servicios': [{ ...primero, hasta: '' }] } },
      { en: '#servicio-hasta-0', escribe: { 'carga.servicios': [primero] } },
      { en: '[data-guia="sumar-servicio"]', toca: true, escribe: { 'carga.servicios': [primero, segundo] } },
    ],
  },
  importes: {
    vacia: { 'carga.modo': 'mensual', 'carga.promedio': '' },
    entera: { 'carga.modo': completo['carga.modo'], 'carga.promedio': completo['carga.promedio'] },
    trazos: [
      { en: 'label:has(> [name="modo"][value="simulacion"])', toca: true, escribe: { 'carga.modo': 'simulacion' } },
      { en: '#promedio_actualizado', letras: { campo: 'carga.promedio', texto: String(completo['carga.promedio']).replace(/\.00$/, '') } },
    ],
  },
}

export const trazosDe = (parte: Parte) => partes[parte].trazos
export const parteEntera = (parte: Parte) => partes[parte].entera

/** El caso como tiene que verse: lo que ya se escribió, entero; lo demás, vacío. */
export const casoCon = (escritas: ReadonlySet<Parte>): Record<string, unknown> => Object.assign({},
  ...(Object.keys(partes) as Parte[]).map((parte) => escritas.has(parte) ? partes[parte].entera : partes[parte].vacia))
export const casoEntero = () => casoCon(new Set(Object.keys(partes) as Parte[]))
