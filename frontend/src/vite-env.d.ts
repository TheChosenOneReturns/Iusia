/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly IUSIA_API_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
