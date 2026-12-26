import { CheckCircle2, Clock3, XCircle } from 'lucide-react'

/** Cómo está cada vía, con su color y su ícono. */
export const pastillas = {
  cumple: { tone: 'positive', icon: CheckCircle2, texto: 'Cumple lo evaluado' },
  a_confirmar: { tone: 'warning', icon: Clock3, texto: 'A confirmar' },
  falta_dato: { tone: 'warning', icon: Clock3, texto: 'Falta un dato' },
  no_cumple: { tone: 'prescribed', icon: XCircle, texto: 'No cumple' },
} as const
