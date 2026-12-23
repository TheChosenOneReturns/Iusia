/** El lacre del cierre: cera violeta con la columna de la casa. Dibujo propio (DESIGN.md §11.20). */
export function Lacre({ ref }: { ref: React.Ref<HTMLSpanElement> }) {
  return (
    <span ref={ref} className="guia-lacre" aria-hidden="true">
      <svg viewBox="0 0 72 72" focusable="false">
        <path className="guia-lacre-cera" d="M36 3.5C44 2 50 6.5 57 11 64.5 15.5 68.5 23 68 31 70.5 40 67.5 48.5 62 55 57 62.5 49.5 67.5 41 67.5 32.5 70.5 23 68 16.5 62 9 57.5 4 50 4.5 41.5 1.5 33 4.5 24 10 17.5 15 10 24 4.5 36 3.500Z" />
        <circle className="guia-lacre-borde" cx="36" cy="36" r="24.5" />
        <circle className="guia-lacre-cordon" cx="36" cy="36" r="21" />
        <path className="guia-lacre-columna" d="M25 24h22v3.200H25zM27.2 28.200h17.600l-2.2 2.600H29.400zM29.8 31.600h2.400v11.600h-2.400zM34.8 31.600h2.400v11.600h-2.400zM39.8 31.600h2.400v11.600h-2.400zM28.6 44.200h14.800l1.5 2.800H27.100zM25 48h22v3H25z" />
      </svg>
    </span>
  )
}
