import { ArrowRight } from 'lucide-react'
import { allNavItems, type Modulo } from '../../components/layout/navigation'
import { ShellLink } from '../../components/layout/ShellLink'
import { useAcceso } from './ayudas'
import { EncabezadoDeSeccion, Seccion } from './partes'

/** La viñeta grabada de cada módulo: la misma que lleva su pantalla (DESIGN.md §3.3.2). */
type Grabado = 'balanza' | 'faro' | 'arbol' | 'reloj-arena' | 'reloj' | 'monedas' | 'sello' | 'abaco'

const BILLETES: { modulo: Modulo; grabado: Grabado; linea: string }[] = [
  { modulo: 'haber', grabado: 'balanza', linea: 'PBU, PC y PAP de la Ley 24.241, con los regímenes especiales y diferenciales.' },
  { modulo: 'retiro', grabado: 'faro', linea: 'El retiro sobre el ingreso base, con sus requisitos y garantías.' },
  { modulo: 'pension', grabado: 'arbol', linea: 'La pensión del grupo y la parte de cada beneficiario, con la prorrata cuando pasa del 100 %.' },
  { modulo: 'moratoria', grabado: 'reloj-arena', linea: 'Qué meses faltan y cuáles se pueden regularizar con las Leyes 24.476 y 27.705.' },
  { modulo: 'movilidad', grabado: 'reloj', linea: 'El haber mes a mes desde 1995, con la ley de cada período o los tramos de una sentencia.' },
  { modulo: 'liquidacion', grabado: 'monedas', linea: 'Diferencias, aguinaldo, prescripción e intereses a tasa pasiva, con los pagos a cuenta.' },
  { modulo: 'comparativo', grabado: 'sello', linea: 'Qué paga cada criterio y cada fallo para el mismo caso, en un solo cuadro.' },
  { modulo: 'calculadoras', grabado: 'abaco', linea: 'Intereses y actualización de importes con las series oficiales.' },
  { modulo: 'indices', grabado: 'abaco', linea: 'IPC, RIPTE, tasa pasiva del BCRA e ISBIC, mes a mes y con su fuente.' },
]

/**
 * «Qué calcula» (DESIGN.md §11.17): un billete por módulo, con su viñeta y su color de denominación, que orienta y
 * nunca va en un dato. Al pasar el puntero, la viñeta asoma y el brillo del holograma la cruza una vez.
 */
export function QueCalcula() {
  const acceso = useAcceso()
  return (
    <Seccion id="que-calcula" tono="papel" titulo="calcula-titulo" className="landing-calcula">
      <div className="landing-contenedor">
        <EncabezadoDeSeccion id="calcula-titulo" rotulo="Del primer cálculo a la liquidación" titulo="Qué calcula">
          <p>Del haber inicial a la liquidación, más las herramientas sueltas del día a día. El caso se carga una vez y cada cálculo toma lo que necesita.</p>
        </EncabezadoDeSeccion>
        <ul className="landing-billetes">
          {BILLETES.map(({ modulo, grabado, linea }, indice) => {
            const item = allNavItems.find((nav) => nav.modulo === modulo)
            if (!item) return null
            const Icono = item.icon
            // Sin sesión, el billete lleva al ingreso y vuelve al módulo.
            const destino = acceso === 'abierta' ? item.to : `/ingresar?volver=${encodeURIComponent(item.to)}`
            return (
              <li key={modulo}>
                <ShellLink to={destino} className="landing-billete" data-modulo={modulo}>
                  <span className="landing-billete-grabado" data-grabado={grabado} aria-hidden="true" />
                  <span className="landing-billete-serie" aria-hidden="true">{String(indice + 1).padStart(2, '0')}</span>
                  <span className="landing-billete-icono" aria-hidden="true"><Icono size={20} strokeWidth={1.8} /></span>
                  <span className="landing-billete-nombre">{item.label}</span>
                  <span className="landing-billete-linea">{linea}</span>
                  <ArrowRight aria-hidden="true" size={18} className="landing-billete-flecha" />
                </ShellLink>
              </li>
            )
          })}
        </ul>
      </div>
    </Seccion>
  )
}
