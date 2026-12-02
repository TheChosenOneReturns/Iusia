/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly IUSIA_API_URL?: string
  /** Casos guardados: `mock` (por defecto, en memoria) o `api` (cuando exista el contrato). */
  readonly IUSIA_CASOS?: 'mock' | 'api'
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
