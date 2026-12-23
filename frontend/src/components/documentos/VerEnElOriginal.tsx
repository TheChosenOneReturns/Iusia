import '../../styles/documentos.css'
import { FileSearch } from 'lucide-react'

/** Muestra de qué parte del documento sale un dato. Sin la página a mano, solo dice cuál es. */
export function VerEnElOriginal({ pagina, dato, elegido, onVer }: { pagina: number; dato: string; elegido: boolean; onVer?: () => void }) {
  if (!onVer) return <span className="text-xs font-normal text-slate-600">pág. {pagina}</span>
  return (
    <button type="button" className="historia-origen" aria-pressed={elegido} aria-label={`Ver en el original: ${dato}, página ${pagina}`} onClick={onVer}>
      <FileSearch aria-hidden="true" size={13} strokeWidth={1.9} /> pág. {pagina}
    </button>
  )
}
