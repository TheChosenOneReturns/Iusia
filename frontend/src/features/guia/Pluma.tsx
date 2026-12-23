/** La pluma de la guía: la punta está en el 0,0 y el cuerpo sube. Dibujo propio (DESIGN.md §11.20). */
export function Pluma({ ref }: { ref: React.Ref<SVGGElement> }) {
  return (
    <g ref={ref} className="guia-pluma">
      <path className="guia-pluma-cuerpo" d="M-4.1-25 -3.1-58C-2.8-63.5 2.8-63.5 3.1-58L4.1-25Z" />
      <path className="guia-pluma-brillo" d="M-1.9-27 -1.5-56" />
      <path className="guia-pluma-aro" d="M-4.5-28.4h9v3.8h-9z" />
      <path className="guia-pluma-punta" d="M0 0C-1-4.4-5.2-8.8-5.5-14.4-5.7-18.4-4.4-21.4-3.8-24.6H3.8C4.4-21.4 5.7-18.4 5.5-14.4 5.2-8.8 1-4.4 0 0Z" />
      <path className="guia-pluma-corte" d="M0-1.5V-12" />
      <circle className="guia-pluma-ojo" cy="-13.4" r="1.5" />
    </g>
  )
}
