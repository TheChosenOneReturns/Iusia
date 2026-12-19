/** Qué cambia con un dato y, si ayuda, un ejemplo (E1-07). */
export interface AyudaDeCampo {
  efecto: string
  ejemplo?: string
}

/** Lo que comparten los campos de la carga: la etiqueta, la ayuda y el error, ligados al control por `id`. */
export interface FieldInfo {
  id: string
  label: string
  error?: string
  hint?: string
  required?: boolean
  ayuda?: AyudaDeCampo
}

export const controlStyle = 'wizard-control min-h-12 w-full min-w-0 rounded-lg border px-3 py-2 text-base text-slate-950'

export function describedBy({ id, hint, error }: FieldInfo) {
  return [hint && id + '-hint', error && id + '-error'].filter(Boolean).join(' ') || undefined
}
