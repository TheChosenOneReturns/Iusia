/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly IUSIA_API_URL?: string
  /** Casos guardados: `mock` (por defecto, en memoria) o `api` (cuando exista el contrato). */
  readonly IUSIA_CASOS?: 'mock' | 'api'
  /** `1` en una versión para compartir: se entra sin cuenta y el ingreso dice que es una demostración. Solo vale con `mock`. */
  readonly IUSIA_DEMO?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
