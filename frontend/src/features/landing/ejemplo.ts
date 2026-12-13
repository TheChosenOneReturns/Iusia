import haberDorado from '../../../../contracts/ejemplos/haber-inicial.resultado.json'
import liquidacionDorada from '../../../../contracts/ejemplos/liquidacion-badaro.resultado.json'
import constanciaDorada from '../../../../contracts/ejemplos/constancia.json'
import comparativoDorado from '../../../../contracts/ejemplos/comparativo.resultado.json'
import verificacionDorada from '../../../../contracts/ejemplos/verificacion.json'
import clavePublicaDorada from '../../../../contracts/ejemplos/clave-publica.json'
import type { components } from '../../api/schema'

/**
 * Lo que muestra la landing sale tal cual de los ejemplos dorados del contrato (`contracts/ejemplos/`), importados de
 * forma estática: la landing no llama al motor y no opera con ningún monto (AGENTS.md, DESIGN.md §1.5). Los tipos del
 * contrato aseguran que cada campo exista con el nombre y la forma que devuelve la API.
 */

type HaberInicial = components['schemas']['HaberInicialResultado']
type Liquidacion = components['schemas']['LiquidacionResultado']
type Constancia = components['schemas']['Constancia']
export type Comparativo = components['schemas']['ComparativoResultado']
export type EscenarioComparativo = Comparativo['escenarios'][number]
export type Verificacion = components['schemas']['VerificacionConstancia']
export type Paso = components['schemas']['Paso']
type ClavePublica = components['schemas']['ClavePublica']

/** El caso de ejemplo ficticio: jubilación ordinaria con alta en noviembre de 2026 (modo simulación). */
export const HABER: HaberInicial = haberDorado.value as HaberInicial

/** La liquidación de ejemplo: «Badaro» con el índice del INDEC, de enero de 2006 a marzo de 2007 (datos ficticios). */
export const LIQUIDACION: Liquidacion = liquidacionDorada.value as Liquidacion

/** La constancia sellada del haber del caso de ejemplo, firmada con la clave de ejemplo del contrato. */
export const CONSTANCIA: Constancia = constanciaDorada.value as Constancia

/** El comparativo de cuatro escenarios reales (oficial, ISBIC y Ley 27.426) sobre un mismo caso ficticio. */
export const COMPARATIVO: Comparativo = comparativoDorado.value as Comparativo

/** El resultado de verificación criptográfica de la constancia de ejemplo (`contracts/ejemplos/verificacion.json`). */
export const VERIFICACION: Verificacion = verificacionDorada.value as Verificacion

/** La clave pública de ejemplo del contrato: firma la constancia de ejemplo, y con ella se comprueba en el navegador. */
export const CLAVE_PUBLICA: ClavePublica = clavePublicaDorada.value as ClavePublica
