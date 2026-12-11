import type { PropsDeEnlace, PropsDeEnlaceDeModulo } from './entorno'
import { urlApp } from './enlaces'
import { rutaDelModulo } from './modulos'

/** En el sitio, una pantalla de la plataforma es otro origen (`PUBLIC_URL_APP`): un enlace común. */
export function EnlaceDelSitio({ to, ...resto }: PropsDeEnlace) {
  return <a href={urlApp(to)} {...resto} />
}

/** En el sitio, el billete abre la página del módulo, en el mismo sitio. */
export function EnlaceDeModuloDelSitio({ destino, ...resto }: PropsDeEnlaceDeModulo) {
  return <a href={rutaDelModulo(destino.slug)} {...resto} />
}
