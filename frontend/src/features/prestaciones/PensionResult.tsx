import { CheckCircle2, Scale, UsersRound, XCircle } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'
import type { components } from '../../api/schema'
import { Anillo, Renglones } from '../../components/ui/Miniaturas'
import { Tablero } from '../../components/ui/Tablero'
import { mostrar } from '../../lib/tablero'
import { moduloDeAvisos, moduloDeCajas, moduloDeCobro, moduloDeReclamos, moduloDeTraza } from './modulosComunes'
import { DataTableRegion } from '../../components/ui/DataTableRegion'
import { StatusPill } from '../../components/ui/StatusPill'
import { MoneyDisplay } from '../../components/ui/TraceabilityPrimitives'
import { formatIsoDate, formatPeriodo, formatPesos } from '../../lib/format'
import { RegimeSection } from '../caso/RegimeSection'
import { regimeLabels, regimeText } from '../caso/specialRegime'
import { DemostracionDePrestacion } from './BenefitMessages'
import { pensionRegimeDetails } from './contingencyRegime'
import { beneficiaryLabels, situationLabels } from './pensionDraft'
import { Reparto, type Parte } from '../../components/ui/Reparto'
import { VerdictAmount } from '../../components/ui/VerdictAmount'
import { VerFundamento } from '../../components/ui/VerFundamento'
import { pasoDelImporte } from '../../lib/fundamento'
import { monthlyConcepts } from '../garantias/guarantees'
import { zonasAustrales } from '../caso/caseLabels'
import { ConstanciaImpresa } from '../exportacion/ConstanciaImpresa'
import { notaDelImporte, otorgaOtraCaja } from '../reciprocidad/reciprocidad'

function percentage(value: string) {
  return value.replace('.', ',') + ' %'
}

type Beneficiario = components['schemas']['PensionResultado']['beneficiarios'][number]
const TONOS = ['rosa', 'lila', 'oro', 'celeste', 'verde'] as const

const nombreDe = (person: Beneficiario) => person.etiqueta || beneficiaryLabels[person.tipo] + ' ' + (person.indice + 1)

/** Cada beneficiario, con su medallón: cuánto le toca y, al tocarlo, por qué. Quien no tiene derecho queda a la vista, en gris. */
function partesDeLaPension(beneficiarios: readonly Beneficiario[]): Parte[] {
  return beneficiarios.map((person, i) => ({
    id: String(person.indice),
    nombre: nombreDe(person),
    valor: person.haber,
    tono: TONOS[i % TONOS.length]!,
    retrato: person.tipo === 'hijo' ? (i % 2 ? 4 : 3) : 2,
    apagada: !person.tiene_derecho,
    nota: person.tiene_derecho ? `Le toca el ${percentage(person.porcentaje_aplicado)}` : 'Sin derecho',
    cuenta: [
      { rotulo: 'Por qué', valor: person.detalle },
      { rotulo: 'La cuenta', valor: <span className="tabular-amount">{person.formula}</span> },
      ...(person.suplemento_smvm && /[1-9]/.test(person.suplemento_smvm) ? [{ rotulo: 'Suplemento', valor: <MoneyDisplay amount={person.suplemento_smvm} /> }] : []),
      ...(person.bono_previsional && /[1-9]/.test(person.bono_previsional) ? [{ rotulo: 'Bono', valor: <MoneyDisplay amount={person.bono_previsional} /> }] : []),
      ...(person.bonificacion_zona_austral ? [{ rotulo: 'Zona austral', valor: <MoneyDisplay amount={person.bonificacion_zona_austral.monto} /> }] : []),
    ],
  }))
}

/** `siguiente` va justo debajo del veredicto (el paso que sigue); la entrega no lo pasa. */
export function PensionResult({ result, focusResult = true, siguiente }: {
  result: components['schemas']['PensionResultado']
  focusResult?: boolean
  siguiente?: ReactNode
}) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => { if (focusResult) heading.current?.focus() }, [result, focusResult])

  // La parte de cada beneficiario la informa la API (T-44); una respuesta sin garantías no tiene las columnas.
  const shares = {
    supplement: result.beneficiarios.some((person) => person.suplemento_smvm !== undefined),
    bonus: result.beneficiarios.some((person) => person.bono_previsional !== undefined),
    zone: result.beneficiarios.some((person) => person.bonificacion_zona_austral !== undefined),
  }
  // Solo si queda una parte del haber del causante sin repartir; con prorrata, las partes lo llenan.
  const sobra = !result.prorrata_aplicada && Number(result.total_pensiones) > 0 && Number(result.total_pensiones) < Number(result.haber_base)
  const wide = shares.supplement || shares.bonus || shares.zone
  return (
    <section className="grid min-w-0 gap-5" aria-labelledby="pension-result">
      <ConstanciaImpresa etapas={['pension']} />
      <div id="pension-veredicto" className="surface min-w-0 overflow-hidden scroll-mt-16">
        <div className="result-primary grid gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="pension-result" ref={heading} tabIndex={-1} className="placa-rotulo m-0 scroll-mt-5">
              Total de pensiones
            </h2>
            <div className="flex flex-wrap gap-1.5">
              <StatusPill tone="ink">Causante {situationLabels[result.situacion_causante].toLowerCase()}</StatusPill>
              <StatusPill tone="ink">{result.prorrata_aplicada ? 'Con prorrata' : 'Sin prorrata'}</StatusPill>
            </div>
          </div>
          <VerdictAmount amount={result.total_pensiones} source={result} seal={`Datos de ${formatPeriodo(result.version_datos)}`} />
          <Reparto rotulo="Cuánto le toca a cada uno" partes={partesDeLaPension(result.beneficiarios)}
            entero={sobra ? result.haber_base : undefined} pie={sobra ? 'Lo rayado es la parte del haber del causante que nadie cobra.' : undefined} />
          {notaDelImporte(result.reciprocidad, result.parte_de_anses) && (
            <p className="m-0 text-sm font-semibold text-white">{notaDelImporte(result.reciprocidad, result.parte_de_anses)}</p>
          )}
          {otorgaOtraCaja(result.reciprocidad) && (
            <p className="m-0 text-sm text-white"><strong>Importe de referencia.</strong> La pensión la otorga otra caja, con su propia ley.</p>
          )}
          <VerFundamento titulo="Total de pensiones" importe={result.total_pensiones} paso={pasoDelImporte(result.trazabilidad, result.total_pensiones)}
            periodo={`Alta en ${formatPeriodo(result.periodo_alta)}`} versionDatos={result.version_datos} criterios={result.criterios}
            pasos={result.trazabilidad.length} onVerPasos={() => mostrar('benefit-trace')} />
          <p className="m-0 text-sm text-white/85">
            Fallecimiento <time dateTime={result.fecha_fallecimiento} className="tabular-amount">{formatIsoDate(result.fecha_fallecimiento)}</time>
            {' · '}Alta <time dateTime={result.periodo_alta} className="tabular-amount">{formatPeriodo(result.periodo_alta)}</time>
            {' · '}Datos <time dateTime={result.version_datos} className="tabular-amount">{formatPeriodo(result.version_datos)}</time>
          </p>
          {siguiente}
        </div>

        <dl className="verdict-kpis m-0 sm:grid-cols-2 lg:grid-cols-3">
          <div className="verdict-kpi is-official">
            <dt className="text-sm font-medium text-slate-600">Haber base del causante</dt>
            <dd className="m-0 text-lg"><MoneyDisplay amount={result.haber_base} /></dd>
          </div>
          {result.ingreso_base !== undefined && (
            <div className="verdict-kpi is-official">
              <dt className="text-sm font-medium text-slate-600">Ingreso base</dt>
              <dd className="m-0 text-lg"><MoneyDisplay amount={result.ingreso_base} /></dd>
            </div>
          )}
          {result.meses_computados !== undefined && (
            <div className="verdict-kpi">
              <dt className="text-sm font-medium text-slate-600">Meses computados</dt>
              <dd className="m-0 text-lg font-semibold tabular-amount text-slate-950">{result.meses_computados}</dd>
            </div>
          )}
          <div className="verdict-kpi">
            <dt className="text-sm font-medium text-slate-600">Suma de porcentajes legales</dt>
            <dd className="m-0 text-base font-semibold tabular-amount text-slate-950">
              {percentage(result.porcentaje_legal_total)}
            </dd>
          </div>
          <div className="verdict-kpi">
            <dt className="text-sm font-medium text-slate-600">Prorrata</dt>
            <dd className="m-0 text-base font-semibold text-slate-950">
              {result.prorrata_aplicada ? 'Aplicada' : 'Sin prorrata'}
            </dd>
          </div>
          <div className="verdict-kpi">
            <dt className="text-sm font-medium text-slate-600">Topes de referencia (mín. / máx.)</dt>
            <dd className="m-0 text-sm text-slate-700">
              <MoneyDisplay amount={result.haber_minimo} weight="normal" />
              {' / '}
              <MoneyDisplay amount={result.haber_maximo} weight="normal" />
            </dd>
          </div>
          {result.total_mensual !== undefined && (
            <div className="verdict-kpi is-official">
              <dt className="text-sm font-medium text-slate-600">Cobro del grupo en el mes de alta, {monthlyConcepts(result)}</dt>
              <dd className="m-0 text-lg"><a href="#pension-cobro-section"><MoneyDisplay amount={result.total_mensual} /></a></dd>
            </div>
          )}
        </dl>
      </div>

      <DemostracionDePrestacion />
      <Tablero modulos={[
        {
          id: 'pension-beneficiarios-sec', nombre: 'Cada beneficiario', corto: 'Beneficiarios', icono: UsersRound, peso: 2,
          resumen: 'El derecho de cada uno, su parte y la fórmula.',
          vista: <Renglones hasta={4} renglones={result.beneficiarios.map((person) => ({
            texto: nombreDe(person), estado: person.tiene_derecho ? 'si' : 'no',
            nota: person.tiene_derecho ? `${percentage(person.porcentaje_aplicado)} · ${formatPesos(person.haber)}` : 'Sin derecho',
          }))} />,
          contenido: (
            <div className="surface table-card grid min-w-0 gap-3 p-4 sm:p-6">
              <h3 className="surface-heading m-0">Cada beneficiario</h3>
                <DataTableRegion labelledBy="pension-beneficiarios" minWidth={wide ? '56rem' : '44rem'}>
                  {/* `data-wide`: en A4 entran todas las columnas, con letra y márgenes más chicos. */}
                  <table className="data-table is-stackable" data-wide={wide || undefined}>
                    <caption id="pension-beneficiarios" className="sr-only">
                      Importe y derecho por beneficiario
                    </caption>
                    <thead>
                      <tr>
                        <th scope="col" className="text-start">Beneficiario</th>
                        <th scope="col" className="text-start">Derecho y fundamento</th>
                        <th scope="col" className="text-end">Parte legal</th>
                        <th scope="col" className="text-end">Parte aplicada</th>
                        <th scope="col" className="col-total text-end">Importe</th>
                        {shares.supplement && <th scope="col" className="text-end">Suplemento</th>}
                        {shares.bonus && <th scope="col" className="text-end">Bono</th>}
                        {shares.zone && <th scope="col" className="text-end">Zona austral</th>}
                        <th scope="col" className="text-start">Fórmula</th>
                      </tr>
                    </thead>
                    <tbody>
                      {result.beneficiarios.map((person) => (
                        <tr key={person.indice} className={person.tiene_derecho ? 'align-top' : 'align-top is-prescribed'}>
                          <th scope="row" className="text-start font-semibold break-words">
                            {nombreDe(person)}
                            {person.etiqueta && (
                              <span className="block text-xs font-normal text-slate-600">{beneficiaryLabels[person.tipo]}</span>
                            )}
                          </th>
                          <td data-label="Derecho y fundamento" data-stack="block">
                            <div className="mb-1">
                              <StatusPill
                                tone={person.tiene_derecho ? 'positive' : 'danger'}
                                icon={person.tiene_derecho ? CheckCircle2 : XCircle}
                              >
                                {person.tiene_derecho ? 'Con derecho' : 'Sin derecho'}
                              </StatusPill>
                            </div>
                            <p className="m-0 text-sm text-slate-700">{person.detalle}</p>
                          </td>
                          <td data-label="Parte legal" className="text-end whitespace-nowrap tabular-amount text-slate-700">
                            {percentage(person.porcentaje_legal)}
                          </td>
                          <td data-label="Parte aplicada" className="text-end whitespace-nowrap font-medium tabular-amount text-slate-900">
                            {percentage(person.porcentaje_aplicado)}
                          </td>
                          <td data-label="Importe" className="col-total text-end whitespace-nowrap">
                            <MoneyDisplay amount={person.haber} weight={person.tiene_derecho ? 'semibold' : 'normal'} />
                          </td>
                          {shares.supplement && (
                            <td data-label="Suplemento" className="text-end whitespace-nowrap">
                              {person.suplemento_smvm === undefined ? <span className="text-slate-500">—</span> : <MoneyDisplay amount={person.suplemento_smvm} weight="normal" />}
                            </td>
                          )}
                          {shares.bonus && (
                            <td data-label="Bono" className="text-end whitespace-nowrap">
                              {person.bono_previsional === undefined ? <span className="text-slate-500">—</span> : <MoneyDisplay amount={person.bono_previsional} weight="normal" />}
                            </td>
                          )}
                          {shares.zone && (
                            <td data-label="Zona austral" className="text-end whitespace-nowrap">
                              {person.bonificacion_zona_austral === undefined
                                ? <span className="text-slate-500">—</span>
                                : (
                                  <span className="inline-grid justify-items-end gap-0.5">
                                    <MoneyDisplay amount={person.bonificacion_zona_austral.monto} weight="normal" />
                                    <span className="text-xs text-slate-600">{zonasAustrales[person.bonificacion_zona_austral.zona]}</span>
                                  </span>
                                )}
                            </td>
                          )}
                          <td data-label="Fórmula" data-stack="block" className="font-mono text-xs text-slate-700">{person.formula}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </DataTableRegion>
            </div>
          ),
        },
        moduloDeCobro({
          id: 'pension-cobro', periodo: result.periodo_alta, guarantees: result, base: { label: 'Pensión del grupo', amount: result.total_pensiones },
          caption: 'Pensión del grupo, suplemento del 82 % del SMVM, bonificación por zona austral y bono previsional del mes de alta',
          children: wide && (
            <p className="m-0 text-sm text-slate-700">
              {shares.supplement || shares.bonus
                ? 'El suplemento y el bono son del grupo: se reparten entre los beneficiarios en proporción a su parte.'
                : 'La bonificación por zona austral va por beneficiario, según dónde reside cada uno.'}
              {' '}<a href="#pension-beneficiarios-sec" className="font-semibold text-link underline">Ver la parte de cada uno</a>.
            </p>
          ),
        }),
        moduloDeReclamos({ id: 'pension-reclamos', criterios: result.criterios_judiciales, sobre: 'pension', actual: result.total_pensiones }),
        result.regimen_especial && {
          id: 'pension-regimen-sec', nombre: `Régimen especial: ${regimeLabels[result.regimen_especial.regimen].toLowerCase()}`, corto: 'Régimen especial', icono: Scale,
          vista: result.regimen_especial.porcentaje !== undefined && <Anillo porcentaje={result.regimen_especial.porcentaje}>de la base</Anillo>,
          resumen: result.regimen_especial.suplemento && `Suplemento ${formatPesos(result.regimen_especial.suplemento)}.`,
          contenido: (
            <RegimeSection id="pension-regimen" as="h3" regimen={result.regimen_especial.regimen}
              pill={result.regimen_especial.porcentaje === undefined
                ? 'Sobre el haber que cobraba' : regimeText(result.regimen_especial.porcentaje, 'percent') + ' de la base'}
              titulo={result.regimen_especial.titulo_ejecucion} details={pensionRegimeDetails(result.regimen_especial)}
              nota={result.regimen_especial.suplemento === '0.00'
                ? 'La pensión general del grupo ya alcanza la del régimen especial.' : undefined} />
          ),
        },
        moduloDeCajas('pension-cajas', result.reciprocidad),
        moduloDeAvisos('benefit-warnings', result.advertencias),
        moduloDeTraza({ id: 'benefit-trace', pasos: result.trazabilidad, criterios: result.criterios }),
      ]} />
    </section>
  )
}
