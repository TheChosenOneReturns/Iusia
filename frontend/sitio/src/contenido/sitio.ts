/**
 * Lo que comparte todo el sitio público (DESIGN.md §11.17): el nombre, la descripción, la navegación y los datos
 * estructurados. Nada inventado: sin precios, sin calificaciones, sin cifras de clientes (PRODUCT.md, «Evidence on Hand»).
 */
import { MODULOS } from '../../../src/features/landing/modulos'
import { allNavItems } from '../../../src/components/layout/navigation'
import type { Pregunta } from '../../../src/features/landing/preguntasFrecuentes'

export const NOMBRE = 'Iusia'

export const DESCRIPCION =
  'Iusia calcula el haber inicial, el retiro, la pensión, la moratoria, la movilidad y las sentencias, con la fórmula, la norma y la fuente de cada monto.'

/** La navegación principal del sitio: en el encabezado, con el nombre corto (frontend/sitio/DESIGN.md §7, fila 0); en el pie y el menú, con el largo. */
export const NAVEGACION = [
  { href: '/funciones/', texto: 'Funciones', corto: 'Funciones' },
  { href: '/trazabilidad/', texto: 'Trazabilidad', corto: 'Trazabilidad' },
  { href: '/privacidad-y-seguridad/', texto: 'Privacidad y seguridad', corto: 'Privacidad' },
  { href: '/preguntas-frecuentes/', texto: 'Preguntas frecuentes', corto: 'Preguntas' },
] as const

/** El nombre de cada módulo, el mismo que lleva en el riel de la plataforma. */
export function nombreDelModulo(modulo: string) {
  return allNavItems.find((item) => item.modulo === modulo)?.label ?? modulo
}

export interface Miga {
  nombre: string
  ruta: string
}

/** Un `<script type="application/ld+json">` seguro: ningún `<` del texto puede cerrar la etiqueta. */
export function jsonLd(datos: unknown) {
  return JSON.stringify(datos).replace(/</g, '\\u003c')
}

/** Organization: quién publica el sitio. Sin logo de terceros ni redes que no existen. */
export function organizacion(sitio: URL) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: NOMBRE,
    url: sitio.href,
    description: DESCRIPCION,
  }
}

/** SoftwareApplication: la plataforma. Sin `offers` ni `aggregateRating`: no hay precios ni calificaciones publicadas. */
export function aplicacion(sitio: URL, urlApp: string) {
  return {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: NOMBRE,
    applicationCategory: 'BusinessApplication',
    operatingSystem: 'Web',
    inLanguage: 'es-AR',
    url: urlApp || sitio.href,
    description: DESCRIPCION,
    featureList: MODULOS.map(({ modulo }) => nombreDelModulo(modulo)),
    publisher: { '@type': 'Organization', name: NOMBRE, url: sitio.href },
  }
}

/** BreadcrumbList: la miga de pan de una página interna, con direcciones absolutas. */
export function migaDePan(sitio: URL, migas: readonly Miga[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: migas.map((miga, indice) => ({
      '@type': 'ListItem',
      position: indice + 1,
      name: miga.nombre,
      item: new URL(miga.ruta, sitio).href,
    })),
  }
}

export type { Pregunta }

/** FAQPage: las preguntas tal como se leen en la página. */
export function paginaDePreguntas(preguntas: readonly Pregunta[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: preguntas.map(({ pregunta, respuesta }) => ({
      '@type': 'Question',
      name: pregunta,
      acceptedAnswer: { '@type': 'Answer', text: respuesta },
    })),
  }
}
