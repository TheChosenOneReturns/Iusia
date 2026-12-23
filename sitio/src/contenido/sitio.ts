/**
 * Lo que comparte todo el sitio: el nombre, la descripción, la navegación y los datos
 * estructurados. Nada inventado: sin precios, sin calificaciones, sin cifras de clientes (PRODUCT.md, «Evidence on Hand»).
 */

/** Una pregunta con su respuesta en texto llano: la misma que se lee en la página y la que va en el FAQPage. */
export interface Pregunta {
  pregunta: string
  respuesta: string
}

const APP: string = import.meta.env.PUBLIC_URL_APP

/** Una pantalla de la aplicación: `urlApp('/crear-cuenta')`. */
export const urlApp = (ruta: string) => `${APP}${ruta}`
/** Ingresar y volver a una pantalla: el acceso lleva ahí con la sesión abierta. */
export const urlIngresar = (volver?: string) => urlApp(volver ? `/ingresar?volver=${encodeURIComponent(volver)}` : '/ingresar')

export const NOMBRE = 'Iusia'

export const DESCRIPCION =
  'Cálculo previsional argentino para abogados, gestores y peritos: haber inicial, movilidad y sentencias, con la norma y la fuente de cada importe.'

/** La navegación del sitio: `corto` va en el encabezado. */
export const NAVEGACION = [
  { href: '/funciones/', texto: 'Las doce herramientas', corto: 'Herramientas' },
  { href: '/estudio/', texto: 'Para todo el estudio', corto: 'El estudio' },
  { href: '/trazabilidad/', texto: 'Trazabilidad', corto: 'Trazabilidad' },
  { href: '/privacidad-y-seguridad/', texto: 'Privacidad y seguridad', corto: 'Privacidad' },
  { href: '/preguntas-frecuentes/', texto: 'Preguntas frecuentes', corto: 'Preguntas' },
] as const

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
export function aplicacion(sitio: URL, funciones: readonly string[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: NOMBRE,
    applicationCategory: 'BusinessApplication',
    operatingSystem: 'Web',
    inLanguage: 'es-AR',
    url: urlApp('') || sitio.href,
    description: DESCRIPCION,
    featureList: funciones,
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
