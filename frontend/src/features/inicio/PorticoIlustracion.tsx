/** Cielo de líneas finas sobre el mismo grabado del palacio que recibe al iniciar sesión. */
export function PorticoIlustracion() {
  return (
    <div className="inicio-portico-arte" aria-hidden="true">
      <svg viewBox="0 0 600 260" fill="none" stroke="currentColor" className="portico-cielo">
        <g strokeWidth=".8">
          <circle cx="300" cy="180" r="150" opacity=".42" />
          <circle cx="300" cy="180" r="142" strokeDasharray="1 5" opacity=".7" />
          <circle cx="300" cy="180" r="110" opacity=".52" />
          <circle cx="300" cy="180" r="185" strokeDasharray="1 4" opacity=".4" />
          <path d="M0 148Q300 -26 600 148M0 128Q300 -10 600 128" opacity=".26" />
        </g>
        <g fill="currentColor" stroke="none">
          <path className="portico-estrella" d="M300 19q1 10 9 11-8 1-9 11-1-10-9-11 8-1 9-11Z" />
          <path className="portico-estrella" d="M123 57q1 7 7 8-6 1-7 8-1-7-7-8 6-1 7-8Z" />
          <path className="portico-estrella" d="M441 75q1 8 7 9-6 1-7 9-1-8-7-9 6-1 7-9Z" />
          <circle cx="84" cy="106" r="1.8" />
          <circle cx="242" cy="42" r="2.7" />
          <circle cx="394" cy="63" r="2" />
          <circle cx="504" cy="88" r="2" />
        </g>
      </svg>
      <div className="portico-palacio" />
    </div>
  )
}
