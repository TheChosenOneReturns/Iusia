import { createContext, useContext, useEffect, useState, type AnchorHTMLAttributes, type ComponentType, type ReactNode } from 'react'
import type { components } from '../../api/schema'
import { URL_API } from './enlaces'
import { EnlaceDeModuloDelSitio, EnlaceDelSitio } from './EnlacesDelSitio'
import type { SlugDeModulo } from './modulos'

/** Con sesión, la landing ofrece un solo botón; sin sesión, ingresar o crear la cuenta. */
export type Acceso = 'cargando' | 'anonimo' | 'abierta'

/** Lo que el servidor dice de sus datos (`GET /v1/salud`). Sin respuesta, `version` es `null` y la franja no aparece. */
export interface DatosDelServidor {
  version: string | null
  vencidos: boolean
  motor: string | null
  huella: string | null
}

/** Un enlace a una pantalla de la plataforma: `to` es su ruta (`/crear-cuenta`, `/ingresar?volver=…`). */
export type PropsDeEnlace = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href' | 'children'> & { to: string; children: ReactNode }

/** El billete de un módulo: `destino.ruta` es su pantalla en la plataforma y `destino.slug`, su página en el sitio. */
export type PropsDeEnlaceDeModulo = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href' | 'children'> & {
  destino: { slug: SlugDeModulo; ruta: string }
  children: ReactNode
}

/**
 * Lo que cambia entre los dos lugares de la landing (DESIGN.md §11.17): la raíz de la app, con su router y su sesión,
 * y la portada del sitio público, estática y en otro origen. Las piezas de `features/landing/` no importan el router
 * ni la sesión: los piden acá.
 */
export interface EntornoLanding {
  Enlace: ComponentType<PropsDeEnlace>
  EnlaceDeModulo: ComponentType<PropsDeEnlaceDeModulo>
  useAcceso: () => Acceso
  useDatosDelServidor: () => DatosDelServidor
}

type Salud = components['schemas']['Salud']

const SIN_DATOS: DatosDelServidor = { version: null, vencidos: false, motor: null, huella: null }

/** El sitio no conoce la sesión (vive en otro origen): con la sesión abierta, el acceso de la plataforma ofrece seguir. */
function useAccesoDelSitio(): Acceso {
  return 'anonimo'
}

/** `GET /v1/salud` de la API pública. Sin dirección o sin respuesta, nada: el sitio no inventa una fecha. */
function useDatosDelSitio(): DatosDelServidor {
  const [datos, setDatos] = useState<DatosDelServidor>(SIN_DATOS)
  useEffect(() => {
    if (!URL_API) return
    const control = new AbortController()
    fetch(`${URL_API}/v1/salud`, { signal: control.signal, headers: { Accept: 'application/json' } })
      .then((respuesta) => (respuesta.ok ? (respuesta.json() as Promise<Salud>) : null))
      .then((salud) => {
        if (!salud?.version_datos) return
        setDatos({
          version: salud.version_datos,
          vencidos: salud.estado === 'degradado',
          motor: salud.version_motor ?? null,
          huella: salud.huella_datos ?? null,
        })
      })
      .catch(() => undefined)
    return () => control.abort()
  }, [])
  return datos
}

/** El del sitio es el entorno por omisión: cada isla de Astro es una raíz de React sin proveedor. */
const ENTORNO_DEL_SITIO: EntornoLanding = {
  Enlace: EnlaceDelSitio,
  EnlaceDeModulo: EnlaceDeModuloDelSitio,
  useAcceso: useAccesoDelSitio,
  useDatosDelServidor: useDatosDelSitio,
}

const Contexto = createContext<EntornoLanding>(ENTORNO_DEL_SITIO)

/** La raíz de la app lo usa para darles a las piezas su router y su sesión (`LandingPage.tsx`). */
export const ContextoDeEntorno = Contexto

export function useEntorno() {
  return useContext(Contexto)
}

/** El estado de la sesión, según el lugar: en el sitio, siempre sin sesión. */
export function useAcceso() {
  return useEntorno().useAcceso()
}
