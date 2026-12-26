import '../../styles/haber.css'
import { CalendarClock, FileSpreadsheet, Gavel, Layers, ListChecks, Ruler, Scale, Signpost } from 'lucide-react'
import type { ReactNode } from 'react'
import { Anillo, Comparadas, Extracto, ReglaDeTopes, Renglones, RequisitosEnFicha, Tira } from '../../components/ui/Miniaturas'
import { StatusPill } from '../../components/ui/StatusPill'
import type { Modulo } from '../../components/ui/Tablero'
import { MoneyDisplay } from '../../components/ui/TraceabilityPrimitives'
import { contar, formatIsoDate, formatPeriodo, formatPesos } from '../../lib/format'
import { criteria } from '../caso/caseLabels'
import { appliesGeneralRules, differentialDetails, differentialTitle, type DifferentialDetail } from '../caso/differentialRegime'
import { RegimeSection } from '../caso/RegimeSection'
import { regimeDetails, regimeLabels, regimeText } from '../caso/specialRegime'
import { estadoVia, importeDeVia } from '../derecho/evaluacionVia'
import { moduloDeCajas, moduloDeCobro, moduloDeReclamos, moduloDeTraza } from '../prestaciones/modulosComunes'
import { ComparacionDeCriterios } from './ComparacionDeCriterios'
import { FechasDeCeseSection } from './FechasDeCeseSection'
import { admiteFechasDeCese } from './fechasDeCese'
import { AccessRoutes } from './HaberAnalysis'
import { viaLabel } from './haberLabels'
import type { InitialCalculation } from './initialCalculation'
import { RemuneracionesExport } from './RemuneracionesExport'

import { Diferencial, HaberBreakdown, Requisitos } from './SeccionesDelHaber'

/** Cada dato de `regimen_diferencial` con el formato de su tipo: decimales con coma y fechas DD/MM/AAAA. */
function detailText(value: DifferentialDetail[1], kind: DifferentialDetail[2]) {
  if (kind === 'decimal') return String(value).replace('.', ',')
  if (kind === 'date') return formatIsoDate(String(value))
  return String(value)
}

const estadosDeVia = { evaluada: 'si', pendiente: 'falta', no_cumple: 'no' } as const

/** Los módulos del resultado, cada uno con su dibujo (DESIGN.md §21.1bu). Todo sale de la respuesta: acá no se calcula nada. */
export function modulosDelHaber({ calculation, embedded, nombre, usarGeneral }: {
  calculation: InitialCalculation
  embedded: boolean
  nombre?: string
  /** El botón que rehace el caso por el régimen general. */
  usarGeneral?: ReactNode
}): (Modulo | false | undefined)[] {
  const { result, criterion, comparison, request } = calculation
  const cumple = result.requisitos.length > 0 && result.requisitos.every((requisito) => requisito.cumple)
  const { alternativas = [], regimen_especial: especial, regimen_diferencial: diferencial, detalle_promedio: detalle } = result
  const sueldos = request?.remuneraciones?.filter(({ tipo }) => tipo === 'dependencia') ?? []
  const alterno = comparison?.result
  const oficial = alterno && criterion === 'judicial_isbic' ? alterno : result
  const judicial = alterno && criterion !== 'judicial_isbic' ? alterno : result
  const avisos = result.advertencias.length

  return [
    alterno && criterion ? {
      id: 'comparacion-section', nombre: 'Oficial o judicial', corto: 'Comparativa', icono: Scale, tono: 'judicial', peso: 2,
      sello: <StatusPill tone="judicial" icon={Gavel}>ISBIC</StatusPill>,
      resumen: result.haber_inicial === alterno.haber_inicial ? 'Los dos criterios dan el mismo haber.' : 'El mismo caso con cada criterio.',
      vista: <Comparadas filas={[
        { rotulo: 'Oficial de ANSES', valor: oficial.haber_inicial, destaca: Number(oficial.haber_inicial) > Number(judicial.haber_inicial) },
        { rotulo: 'Judicial, con ISBIC', valor: judicial.haber_inicial, destaca: Number(judicial.haber_inicial) >= Number(oficial.haber_inicial) },
      ]} />,
      contenido: <ComparacionDeCriterios calculation={calculation} embedded={embedded} />,
    } : undefined,
    (result.requisitos.length > 0 || avisos > 0) && {
      id: 'requisitos-section', nombre: result.requisitos.length > 0 ? 'Requisitos y advertencias' : 'Advertencias del cálculo', corto: result.requisitos.length > 0 ? 'Requisitos' : 'Advertencias',
      icono: ListChecks, tono: cumple ? 'positivo' : result.requisitos.length > 0 ? 'falla' : 'aviso',
      resumen: avisos > 0 ? contar(avisos, 'advertencia para leer', 'advertencias para leer') : 'Sin advertencias.',
      vista: result.requisitos.length > 0 ? <RequisitosEnFicha requisitos={result.requisitos} /> : <Extracto>{result.advertencias[0]}</Extracto>,
      contenido: <Requisitos result={result} />,
    },
    moduloDeCobro({
      id: 'cobro-mensual', periodo: result.periodo_alta, guarantees: result, neto: result.neto_estimado,
      base: { label: 'Haber inicial', amount: result.haber_inicial },
      caption: result.bonificacion_zona_austral
        ? 'Haber, suplemento del 82 % del SMVM, bonificación por zona austral y bono previsional del mes de alta'
        : 'Haber, suplemento del 82 % del SMVM y bono previsional del mes de alta',
    }),
    moduloDeReclamos({ id: 'reclamos', criterios: result.criterios_judiciales, actual: result.haber_inicial, anios: result.anios_computados.total }),
    alternativas.length > 0 && {
      id: 'vias-section', nombre: 'Otras vías de acceso', corto: 'Otras vías', icono: Signpost,
      resumen: 'Con los mismos datos.',
      vista: <Renglones renglones={alternativas.map((via) => ({
        texto: viaLabel(via).titulo, estado: estadosDeVia[estadoVia(via)],
        nota: estadoVia(via) !== 'no_cumple' && importeDeVia(via) ? <MoneyDisplay amount={importeDeVia(via)!} weight="normal" /> : undefined,
      }))} />,
      contenido: <AccessRoutes result={result} usarGeneral={usarGeneral} />,
    },
    moduloDeCajas('cajas-section', result.reciprocidad),
    especial && {
      id: 'haber-regime-sec', nombre: `Régimen especial: ${regimeLabels[especial.regimen].toLowerCase()}`, corto: 'Régimen especial', icono: Scale,
      resumen: especial.metodo === 'simultaneidad' ? 'Adicional por simultaneidad.' : `Suplemento ${formatPesos(especial.suplemento)}.`,
      vista: <Anillo porcentaje={especial.porcentaje}>{especial.metodo === 'prorrata_tempore' ? 'a prorrata tempore' : especial.metodo === 'simultaneidad' ? 'por simultaneidad' : 'móvil'}</Anillo>,
      contenido: (
        <RegimeSection id="haber-regime" regimen={especial.regimen}
          pill={especial.metodo === 'simultaneidad' ? 'Adicional por simultaneidad' : especial.metodo === 'prorrata_tempore' ? 'Prorrata tempore' : regimeText(especial.porcentaje, 'percent') + ' móvil'}
          titulo={especial.titulo_ejecucion} details={regimeDetails(especial)}
          nota={especial.metodo !== 'simultaneidad' && especial.suplemento === '0.00' ? 'El haber general ya alcanza el importe del régimen especial.' : undefined} />
      ),
    },
    diferencial && {
      id: 'haber-differential-sec', nombre: 'Régimen diferencial', icono: Layers,
      resumen: appliesGeneralRules(diferencial) ? 'Se evaluó con los requisitos del régimen general.' : differentialTitle(diferencial),
      vista: <Renglones renglones={differentialDetails(diferencial).filter(([, , kind]) => kind !== 'text').slice(0, 3).map(([label, value, kind]) => ({ texto: label, nota: detailText(value, kind) }))} />,
      contenido: <Diferencial regimen={diferencial} />,
    },
    !embedded && admiteFechasDeCese(request) && {
      id: 'fechas-cese-section', nombre: '¿Conviene cesar otro mes?', corto: 'Fecha de cese', icono: CalendarClock,
      resumen: 'Probá los doce meses anteriores.',
      vista: <Tira meses={Array.from({ length: 12 }, (_, i) => ({ valor: 1, falta: i < 11, marcado: i === 11 }))} />,
      contenido: <FechasDeCeseSection request={request} />,
    },
    {
      id: 'componentes-section', nombre: 'Componentes y topes', corto: 'Topes', icono: Ruler,
      vista: <ReglaDeTopes minimo={result.haber_minimo} valor={result.haber_inicial} maximo={result.haber_maximo} />,
      resumen: 'Dónde cae el haber, y los años de cada parte.',
      contenido: <HaberBreakdown result={result} />,
    },
    moduloDeTraza({
      id: 'trace-section', pasos: result.trazabilidad, escenarios: [
        [criterion ? criteria[criterion] : 'Principal', result],
        [comparison ? criteria[comparison.criterion] : 'Alternativa', alterno],
      ],
    }),
    (detalle || sueldos.length > 0) && {
      id: 'remuneraciones-section', nombre: 'Las 120 remuneraciones del promedio', corto: 'Remuneraciones', icono: FileSpreadsheet, peso: 2,
      resumen: detalle
        ? `${detalle.meses_computados} de 120 meses, de ${formatPeriodo(detalle.desde)} a ${formatPeriodo(detalle.hasta)}. En Excel, para presentar.`
        : 'La planilla mes por mes, en Excel, para presentar.',
      vista: <Tira meses={detalle
        ? detalle.meses.filter(({ computa }) => computa).map(({ actualizada = '0', topeada }) => ({ valor: actualizada, marcado: topeada }))
        : sueldos.slice(-120).map(({ monto }) => ({ valor: monto }))} />,
      contenido: <RemuneracionesExport result={result} request={request} nombre={nombre} criterio={criterion ? criteria[criterion] : undefined} />,
    },
  ]
}
