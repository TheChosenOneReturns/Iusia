import { AlertTriangle, Building2, Gavel, Route, Scale, SlidersHorizontal, Wallet } from 'lucide-react'
import type { ReactNode } from 'react'
import type { components } from '../../api/schema'
import { CriteriosAplicados } from '../../components/ui/CriteriosAplicados'
import { BarraPartida, Cadena, Cifra, Extracto, Renglones } from '../../components/ui/Miniaturas'
import { StatusPill } from '../../components/ui/StatusPill'
import { StepTraceList } from '../../components/ui/StepTraceList'
import type { Modulo } from '../../components/ui/Tablero'
import type { Escenario } from '../../lib/criterios'
import { contar, formatPeriodo, formatPesos } from '../../lib/format'
import { fundName } from '../caso/serviceFund'
import { hasMonthlyPayment, type MonthlyGuarantees } from '../garantias/guarantees'
import { MonthlyPayment } from '../garantias/MonthlyPayment'
import type { ResumenDeExcepciones } from '../movilidad/excepcionesCalculo'
import { ResumenExcepciones } from '../movilidad/ResumenExcepciones'
import { CajasSection } from '../reciprocidad/CajasSection'
import { otorgaOtraCaja, resumenDeCajas, type Reciprocidad } from '../reciprocidad/reciprocidad'
import { ReclamosPosibles, type Sobre } from '../reclamos/ReclamosPosibles'

/*
 * Los módulos que se repiten en los resultados (DESIGN.md §21.1bu): el mismo dibujo y el mismo nombre en todas las pantallas.
 * Todo sale de la respuesta de la API: acá no se calcula nada.
 */

type Reclamo = components['schemas']['CriterioJudicialHaber']
const conImporte = (monto: string) => /[1-9]/.test(monto)

/** El cobro del mes de alta. `id` arma los ids de su sección; el módulo es `${id}-section`. */
export function moduloDeCobro({ id, periodo, base, guarantees, caption, neto, children }: {
  id: string
  periodo: string
  base: { label: string; amount: string }
  guarantees: MonthlyGuarantees
  caption: string
  neto?: components['schemas']['NetoEstimado']
  children?: ReactNode
}): Modulo | false {
  if (!hasMonthlyPayment(guarantees)) return false
  const { suplemento_smvm: suplemento, bono_previsional: bono, bonificacion_zona_austral: zona, total_mensual: total } = guarantees
  const importe = neto?.neto ?? total ?? base.amount
  return {
    id: `${id}-section`, nombre: 'Cobro del mes de alta', corto: 'Cobro del mes', icono: Wallet,
    sello: <StatusPill tone="prescribed" className="tabular-amount">{formatPeriodo(periodo)}</StatusPill>,
    resumen: [
      neto && 'Ya sin el aporte a PAMI.',
      suplemento && conImporte(suplemento.monto) && `Suplemento ${formatPesos(suplemento.monto)}.`,
      bono && (conImporte(bono.monto) ? `Bono ${formatPesos(bono.monto)}.` : 'Sin bono.'),
      zona && `Zona austral ${formatPesos(zona.monto)}.`,
    ].filter(Boolean).join(' '),
    vista: (
      <Cifra rotulo={neto ? 'En la mano' : 'Se cobra'} valor={importe}>
        <BarraPartida partes={neto ? [{ valor: neto.neto }, { valor: neto.aporte_inssjp }]
          : [{ valor: base.amount }, { valor: suplemento?.monto ?? '0' }, { valor: bono?.monto ?? '0' }, { valor: zona?.monto ?? '0' }]} />
      </Cifra>
    ),
    contenido: <MonthlyPayment id={id} periodo={periodo} base={base} guarantees={guarantees} caption={caption} neto={neto}>{children}</MonthlyPayment>,
  }
}

/** Los reclamos, con el que más suma a la vista. */
export function moduloDeReclamos({ id, criterios = [], actual, sobre, anios }: {
  id: string
  criterios?: readonly Reclamo[]
  /** El importe de hoy. */
  actual: string
  sobre?: Sobre
  anios?: number
}): Modulo | false {
  const mejor = criterios.reduce<Reclamo | undefined>((mayor, reclamo) => (mayor && Number(mayor.diferencia) >= Number(reclamo.diferencia) ? mayor : reclamo), undefined)
  if (!mejor) return false
  return {
    id: `${id}-section`, nombre: 'Reclamos posibles', corto: 'Reclamos', icono: Gavel, tono: 'judicial',
    sello: criterios.length > 1 && <StatusPill tone="judicial">{criterios.length}</StatusPill>,
    resumen: criterios.length > 1 ? 'Es el que más suma. Cada uno, con su fallo.' : 'Con el fallo en que se apoya.',
    vista: <Cifra rotulo="Hasta, por mes" signo="+" valor={mejor.diferencia}><BarraPartida partes={[{ valor: actual }, { valor: mejor.diferencia, tramada: true }]} /></Cifra>,
    contenido: <ReclamosPosibles id={id} criterios={criterios} sobre={sobre} anios={anios} actual={actual} />,
  }
}

export function moduloDeCajas(id: string, reciprocidad?: Reciprocidad): Modulo | false {
  if (!reciprocidad) return false
  return {
    id, nombre: 'Servicios en más de una caja', corto: 'Otras cajas', icono: Building2,
    tono: otorgaOtraCaja(reciprocidad) || reciprocidad.prorrata ? 'aviso' : undefined, resumen: resumenDeCajas(reciprocidad),
    vista: (
      <span className="mini-cifra">
        <Renglones renglones={reciprocidad.cajas.map(({ caja, nombre, meses }) => ({ texto: fundName(caja, nombre), nota: contar(meses, 'mes', 'meses') }))} />
        <BarraPartida partes={reciprocidad.cajas.map(({ meses }) => ({ valor: meses }))} />
      </span>
    ),
    contenido: <div className="surface min-w-0"><CajasSection reciprocidad={reciprocidad} /></div>,
  }
}

export function moduloDeAvisos(id: string, avisos: readonly string[], nombre = 'Advertencias del cálculo'): Modulo | false {
  if (avisos.length === 0) return false
  return {
    id, nombre, corto: 'Advertencias', icono: AlertTriangle, tono: 'aviso',
    sello: avisos.length > 1 && <StatusPill tone="warning">{avisos.length}</StatusPill>,
    vista: <Extracto>{avisos[0]}</Extracto>,
    contenido: (
      <section className="callout-banner is-warning avisos-del-resultado" aria-labelledby={`${id}-titulo`}>
        <div className="flex items-center gap-2">
          <AlertTriangle aria-hidden="true" size={16} className="shrink-0" />
          <h3 id={`${id}-titulo`} className="m-0 subtitulo">{nombre}</h3>
        </div>
        <ul className="m-0 grid gap-1 ps-5">
          {avisos.map((aviso) => <li key={aviso}>{aviso}</li>)}
        </ul>
      </section>
    ),
  }
}

/** La cuenta paso por paso, con los criterios que usó. */
export function moduloDeTraza({ id, nombre = 'Trazabilidad del cálculo', pasos, criterios, escenarios, rotulo, intro }: {
  id: string
  nombre?: string
  pasos: readonly components['schemas']['Paso'][]
  criterios?: components['schemas']['CriteriosAplicados']
  escenarios?: Escenario[]
  /** El nombre de la lista de pasos. */
  rotulo?: string
  intro?: ReactNode
}): Modulo {
  return {
    id, nombre, corto: 'Trazabilidad', icono: Route,
    resumen: `${contar(pasos.length, 'paso', 'pasos')}, con su norma y su fuente.`,
    vista: pasos.length === 1 && pasos[0].unidad === 'pesos' ? <Cifra rotulo={pasos[0].paso} valor={pasos[0].valor} /> : <Cadena pasos={pasos} />,
    contenido: (
      <section aria-labelledby={`${id}-titulo`} className="surface grid min-w-0 gap-4 p-4 sm:p-6">
        <h2 id={`${id}-titulo`} className="surface-heading m-0">{nombre}</h2>
        {intro}
        {pasos.length > 0 && <StepTraceList steps={pasos} label={rotulo} />}
        <CriteriosAplicados criterios={criterios} escenarios={escenarios} />
      </section>
    ),
  }
}

/** Los criterios de interpretación, donde no hay una cuenta paso por paso. */
export function moduloDeCriterios(id: string, contenido: { criterios?: components['schemas']['CriteriosAplicados']; escenarios?: Escenario[] }): Modulo | false {
  const nombres = [...new Map((contenido.criterios ?? contenido.escenarios?.flatMap(([, resultado]) => resultado?.criterios ?? []) ?? []).map((criterio) => [criterio.id, criterio])).values()]
  const sinInformar = contenido.escenarios?.some(([, resultado]) => resultado && !resultado.criterios) ?? contenido.criterios === undefined
  if (nombres.length === 0 && !sinInformar) return false
  return {
    id, nombre: 'Criterios de interpretación', corto: 'Criterios', icono: Scale, tono: nombres.some(({ estado }) => estado !== 'validado') ? 'aviso' : undefined,
    resumen: 'Para consultar con un previsionalista antes de entregar.',
    vista: <Renglones renglones={nombres.map(({ nombre, estado }) => ({ texto: nombre, estado: estado === 'validado' ? 'si' : 'falta' }))} />,
    contenido: <div className="surface grid min-w-0 gap-3 p-4 sm:p-6"><CriteriosAplicados {...contenido} /></div>,
  }
}

/** Lo que se cambió a mano y pesa en el cálculo. */
export function moduloDeExcepciones(id: string, nombre: string, resumen: ResumenDeExcepciones): Modulo | false {
  if (resumen.activos.length === 0) return false
  return {
    id, nombre, corto: 'Excepciones', icono: SlidersHorizontal, tono: 'judicial',
    vista: <Renglones renglones={resumen.activos.map(({ titulo, valor }) => ({ texto: titulo, nota: valor }))} />,
    resumen: 'Lo que pide la sentencia o se ajustó a mano.',
    contenido: <ResumenExcepciones titulo={nombre} resumen={resumen} soloLectura />,
  }
}
