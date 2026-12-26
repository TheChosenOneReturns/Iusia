import '../../styles/resultados.css'
import type { components } from '../../api/schema'
import { formatDecimal, formatPesos } from '../../lib/format'
import { Fichero } from './Fichero'
import { MoneyDisplay, NormBadge } from './TraceabilityPrimitives'
import { ValoresOficiales } from './ValoresOficiales'

type Paso = components['schemas']['Paso']

interface StepTraceListProps {
  steps: readonly Paso[]
  /** Nombre de la lista, para cuando hay otra en la misma pantalla. */
  label?: string
}

const sinPesos = (paso: Paso) => `${paso.unidad === 'texto' ? paso.valor : formatDecimal(paso.valor)}${paso.unidad === 'porcentaje' ? ' %' : paso.unidad === 'anios' ? ' años' : ''}`

/** La cuenta, paso por paso: a un lado los pasos con lo que dio cada uno; al otro, la fórmula, la norma y los valores del elegido. */
export function StepTraceList({ steps, label = 'Pasos del cálculo' }: StepTraceListProps) {
  return (
    <Fichero numerada rotulo={label} className="pasos-del-calculo"
      intro={steps.length > 1 && 'Elegí un paso para ver su cuenta, su norma y los valores que usó.'}
      verTodas={{ abrir: 'Ver todas las cuentas', cerrar: 'Ver de a una' }}
      hojas={steps.map((paso, i) => ({
        id: `${paso.paso}-${i}`,
        nombre: paso.paso,
        valor: paso.unidad === 'pesos' ? <MoneyDisplay amount={paso.valor} /> : <span className="tabular-amount">{sinPesos(paso)}</span>,
        cartel: { nombre: paso.paso, valor: paso.unidad === 'pesos' ? formatPesos(paso.valor) : sinPesos(paso) },
        cuerpo: (
          <>
            <p className="cuenta-formula">{paso.formula}</p>
            <div className="justify-self-start"><NormBadge norma={paso.norma} fuente={paso.fuente} fuenteUrl={paso.fuente_url} /></div>
            {paso.insumos && <ValoresOficiales insumos={paso.insumos} />}
          </>
        ),
      }))} />
  )
}
