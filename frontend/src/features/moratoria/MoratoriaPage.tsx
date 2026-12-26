import { Mesa } from '../../components/ui/Mesa'
import { useMesa } from '../../lib/useMesa'
import { PageHeader } from '../../components/ui/PageHeader'
import { useMutation } from '@tanstack/react-query'
import { AlertTriangle, CalendarClock, CheckCircle2, ExternalLink, XCircle, ChevronDown } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { apiClient } from '../../api/client'
import type { components } from '../../api/schema'
import { StatusPill } from '../../components/ui/StatusPill'
import { CriteriosAplicados } from '../../components/ui/CriteriosAplicados'
import { StepTraceList } from '../../components/ui/StepTraceList'
import { useCaseField } from '../../lib/caso/caseStore'
import { conOrigen } from '../caso/certificados'
import { contar, formatIsoDate, formatPeriodo, formatPesos } from '../../lib/format'
import { showToast } from '../../lib/toast'
import { CaseInput, CaseSelect, secondaryButton } from '../caso/CaseFields'
import { normalizeServiceMoratoria, withDifferentialData, type CaseDetails, type ServiceInput } from '../caso/caseDraft'
import type { InitialCalculation } from '../haber-inicial/initialCalculation'
import { CodigoSolicitud } from '../../components/ui/CodigoSolicitud'
import { DatosRechazados } from '../../components/ui/DatosRechazados'
import { ErrorSummary } from '../../components/ui/ErrorSummary'
import type { OtraPantalla } from '../../lib/corregir'
import { mensajeLegible } from '../../lib/erroresDelMotor'

type Solicitud = components['schemas']['MoratoriaSolicitud']
type Resultado = components['schemas']['MoratoriaResultado']
type Opcion = components['schemas']['OpcionMoratoria']
type Row<T> = T & { id: number }

const nombres: Record<Opcion['regimen'], { titulo: string; subtitulo: string }> = {
  ley_24476: { titulo: 'Ley 24.476', subtitulo: 'Meses hasta septiembre de 1993 · vigente' },
  ley_27705_unidad_pago: { titulo: 'Unidad de Pago de Deuda Previsional', subtitulo: 'Ley 27.705, cap. II · meses hasta 2008' },
  ley_27705_ucap: { titulo: 'UCAP', subtitulo: 'Ley 27.705, cap. III · en actividad, meses hasta marzo de 2012' },
}
const sexos = { mujer: 'Mujer', varon: 'Varón' }

const hoy = () => new Date().toISOString().slice(0, 10)
const meses = (n: number) => `${n} ${n === 1 ? 'mes' : 'meses'}`

function Tramos({ tramos }: { tramos: Opcion['tramos'] }) {
  if (!tramos.length) return null
  return (
    <ul className="m-0 flex flex-wrap gap-1.5 p-0 text-sm" aria-label="Meses propuestos">
      {tramos.map(({ desde, hasta, meses: cantidad }) => (
        <li key={desde} className="list-none rounded-md border border-slate-200 px-2 py-1 tabular-amount">
          {desde === hasta ? formatPeriodo(desde) : `${formatPeriodo(desde)} a ${formatPeriodo(hasta)}`} · {meses(cantidad)}
        </li>
      ))}
    </ul>
  )
}

function OpcionCard({ opcion }: { opcion: Opcion }) {
  const { titulo, subtitulo } = nombres[opcion.regimen]
  // Un régimen no disponible no ocupa una tarjeta entera: su nombre y el motivo, en una línea (DESIGN.md §11.8).
  if (!opcion.disponible) {
    return (
      <details className="surface moratoria-no-disponible" aria-labelledby={`moratoria-${opcion.regimen}`}>
        <summary className="moratoria-no-disponible-resumen">
          <StatusPill tone="prescribed" icon={XCircle}>No disponible</StatusPill>
          <span className="grid min-w-0 gap-0.5">
            <span id={`moratoria-${opcion.regimen}`} className="font-semibold text-slate-900">{titulo}</span>
            <span className="moratoria-no-disponible-motivo">{opcion.motivo}</span>
          </span>
          <ChevronDown aria-hidden="true" size={16} className="campo-opcional-chevron" />
        </summary>
        <div className="grid gap-2 px-4 pb-4 text-sm text-slate-700">
          <span className="text-xs text-slate-600">{subtitulo}</span>
          <p className="m-0">{opcion.motivo}</p>
          {opcion.requisitos_no_evaluados.length > 0 && (
            <ul className="m-0 grid gap-1 ps-5">
              {opcion.requisitos_no_evaluados.map((requisito) => <li key={requisito}>{requisito}</li>)}
            </ul>
          )}
          <p className="m-0 text-sm text-slate-600">
            {opcion.norma}
            {opcion.fuente_url && (
              <> · <a href={opcion.fuente_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 underline">Texto oficial <ExternalLink aria-hidden="true" size={12} /></a></>
            )}
          </p>
        </div>
      </details>
    )
  }
  return (
    <article className="surface grid content-start gap-3 p-4" aria-labelledby={`moratoria-${opcion.regimen}`} data-disponible={opcion.disponible || undefined}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="grid gap-0.5">
          <h3 id={`moratoria-${opcion.regimen}`} className="m-0 subtitulo text-slate-900">{titulo}</h3>
          <span className="text-xs text-slate-600">{subtitulo}</span>
        </div>
        <StatusPill tone={opcion.disponible ? 'positive' : 'prescribed'} icon={opcion.disponible ? CheckCircle2 : XCircle}>
          {opcion.disponible ? 'Disponible' : 'No disponible'}
        </StatusPill>
      </div>
      <p className="m-0 text-sm text-slate-700">{opcion.motivo}</p>
      <dl className="m-0 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
        <div><dt className="text-sm text-slate-600">Meses que se pueden regularizar</dt><dd className="m-0 font-semibold tabular-amount">{opcion.meses_disponibles}</dd></div>
        <div><dt className="text-sm text-slate-600">En el plan</dt><dd className="m-0 font-semibold tabular-amount">{opcion.meses_a_regularizar}</dd></div>
        {opcion.valor_unidad && <div><dt className="text-sm text-slate-600">Valor de cada mes</dt><dd className="m-0 font-semibold tabular-amount">{formatPesos(opcion.valor_unidad)}</dd></div>}
        {opcion.deuda && <div><dt className="text-sm text-slate-600">Deuda</dt><dd className="m-0 font-semibold tabular-amount">{formatPesos(opcion.deuda)}</dd></div>}
        {opcion.cuota && opcion.cuotas && (
          <div className="col-span-2">
            <dt className="text-sm text-slate-600">Cuotas</dt>
            <dd className="m-0 font-semibold tabular-amount">
              {opcion.cuotas} de {formatPesos(opcion.cuota)}
              {opcion.cuota_sobre_haber && <span className="font-normal text-slate-700"> · {opcion.cuota_sobre_haber.replace('.', ',')} % del haber</span>}
            </dd>
          </div>
        )}
      </dl>
      {opcion.regimen === 'ley_24476' && opcion.meses_a_regularizar > 0 && (
        <p className="m-0 text-sm text-slate-700">La deuda la determina ARCA con la categoría mínima de autónomos a junio de 1994; Iusia todavía no tiene esos valores cargados.</p>
      )}
      <Tramos tramos={opcion.tramos} />
      {opcion.requisitos_no_evaluados.length > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer text-slate-800">Lo que exige y Iusia no puede comprobar ({opcion.requisitos_no_evaluados.length})</summary>
          <ul className="mt-1.5 grid gap-1 ps-5 text-slate-700">
            {opcion.requisitos_no_evaluados.map((requisito) => <li key={requisito}>{requisito}</li>)}
          </ul>
        </details>
      )}
      <p className="m-0 text-sm text-slate-600">
        {opcion.norma}
        {opcion.fuente_url && (
          <> · <a href={opcion.fuente_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 underline">Texto oficial <ExternalLink aria-hidden="true" size={12} /></a></>
        )}
      </p>
    </article>
  )
}

export function MoratoriaResult({ resultado, enfocar = true, onSumar }: {
  resultado: Resultado
  /** Lleva el foco al resultado; si la cuenta se rehízo sola, no. */
  enfocar?: boolean
  onSumar?: () => void
}) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => { if (enfocar) heading.current?.focus() }, [resultado, enfocar])
  const cubiertos = resultado.meses_faltantes - resultado.meses_faltantes_tras_el_plan
  const porcentaje = Math.min(100, Math.round((resultado.meses_con_aportes / resultado.meses_exigidos) * 100))
  const conPlan = Math.min(100, Math.round(((resultado.meses_con_aportes + cubiertos) / resultado.meses_exigidos) * 100))

  return (
    <div className="grid min-w-0 gap-5">
      <section aria-labelledby="moratoria-resumen" className="surface min-w-0 overflow-hidden"><div className="result-primary grid gap-3">
        <p className="placa-rotulo m-0">Servicios para jubilarse</p>
        <h2 ref={heading} tabIndex={-1} id="moratoria-resumen" className="placa-frase m-0">
          {resultado.meses_faltantes === 0
            ? 'Los servicios ya alcanzan los 30 años'
            : `Faltan ${meses(resultado.meses_faltantes)} con aportes`}
        </h2>
        <p className="m-0 text-sm text-white/85">
          {resultado.meses_con_aportes} de {resultado.meses_exigidos} meses con aportes · {resultado.edad_al_solicitar} años al pedirla (se exigen {resultado.edad_exigida}).
        </p>
        <div className="moratoria-barra" role="img" aria-label={`${porcentaje} % con aportes; con el plan, ${conPlan} %`}>
          <span className="moratoria-barra-aportes" style={{ width: `${porcentaje}%` }} />
          <span className="moratoria-barra-plan" style={{ width: `${conPlan - porcentaje}%` }} />
        </div>
        {resultado.meses_faltantes > 0 && (
          <p className="m-0 text-sm font-medium text-white">
            {resultado.meses_faltantes_tras_el_plan === 0
              ? `Con el plan se completan los ${meses(resultado.meses_faltantes)}.`
              : `Con los regímenes disponibles se cubren ${meses(cubiertos)}; siguen faltando ${meses(resultado.meses_faltantes_tras_el_plan)}.`}
          </p>
        )}
        {resultado.servicios_propuestos.length > 0 && onSumar && (
          <div data-guia="sumar-meses" className="placa-sigue no-print">
            <button type="button" className="boton-principal is-on-ink" onClick={onSumar}>Sumar los meses del plan al caso</button>
            <span className="placa-nota">Se agregan como servicios por moratoria y después recalculás el haber.</span>
          </div>
        )}
      </div></section>

      <section aria-labelledby="moratoria-opciones" className="grid gap-3">
        <h2 id="moratoria-opciones" className="surface-heading m-0">Regímenes</h2>
        <div className="moratoria-opciones">
          {[...resultado.opciones].sort((a, b) => Number(b.disponible) - Number(a.disponible)).map((opcion) => <OpcionCard key={opcion.regimen} opcion={opcion} />)}
        </div>
      </section>

      {resultado.advertencias.length > 0 && (
        <div className="callout-banner is-warning grid gap-1.5" role="note">
          <span className="flex items-center gap-2 font-semibold"><AlertTriangle aria-hidden="true" size={16} /> A tener en cuenta</span>
          <ul className="m-0 grid gap-1 ps-5 text-sm">
            {resultado.advertencias.map((aviso) => <li key={aviso}>{aviso}</li>)}
          </ul>
        </div>
      )}

      <section aria-labelledby="moratoria-trazabilidad" className="surface grid gap-3 p-4 sm:p-6">
        <h2 id="moratoria-trazabilidad" className="surface-heading m-0">Trazabilidad</h2>
        <StepTraceList steps={resultado.trazabilidad} />
        <CriteriosAplicados criterios={resultado.criterios} />
      </section>
    </div>
  )
}

/** Planificador de moratoria (contrato T-39): parte de los datos y servicios del caso en memoria. */
export function MoratoriaPage() {
  const [details] = useCaseField<CaseDetails | undefined>('carga.datos', undefined)
  const [services, setServices] = useCaseField<Row<ServiceInput>[]>('carga.servicios', [])
  const [calculo] = useCaseField<InitialCalculation | undefined>('haber.calculo', undefined)
  const [, setSolicitudCaso] = useCaseField<unknown>('carga.solicitud', undefined)
  const [, setPasoCaso] = useCaseField('carga.paso', 0)
  const [fecha, setFecha] = useState(hoy)
  const [sexo, setSexo] = useState<string>(details?.afiliado.sexo ?? '')
  const [nacimiento, setNacimiento] = useState(details?.afiliado.fecha_nacimiento ?? '')
  const [cuotas, setCuotas] = useState('120')
  const [errores, setErrores] = useState<Record<string, string>>({})
  const [resultado, setResultado] = useState<Resultado>()

  const conFechas = services.filter((row) => row.desde && row.hasta)
  const servicios = conFechas
    .map((row): ServiceInput => {
      const servicio: ServiceInput & { id?: number } = { ...row, con_aportes: row.con_aportes ?? true }
      delete servicio.id
      delete servicio.procedencia
      // Los datos de la actividad diferencial acá no hacen falta, y a medio cargar darían 422.
      return withDifferentialData(normalizeServiceMoratoria(servicio))
    })

  const plan = useMutation({
    mutationFn: (body: Solicitud) => apiClient.POST('/v1/moratoria', { body }),
    gcTime: 0,
    onSuccess: ({ data }) => {
      if (data) setResultado(data)
    },
  })

  /** La solicitud que sale de lo cargado, o qué le falta. */
  function leer(): { body?: Solicitud; faltan: Record<string, string> } {
    const next: Record<string, string> = {}
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) next.fecha = 'Ingresá la fecha de la solicitud.'
    if (sexo !== 'mujer' && sexo !== 'varon') next.sexo = 'Elegí el sexo a efectos del régimen.'
    if (!/^\d{4}-\d{2}-\d{2}$/.test(nacimiento)) next.nacimiento = 'Ingresá la fecha de nacimiento.'
    if (!/^\d+$/.test(cuotas) || Number(cuotas) < 1 || Number(cuotas) > 120) next.cuotas = 'Entre 1 y 120 cuotas.'
    if (Object.keys(next).length) return { faltan: next }
    return {
      faltan: next,
      body: {
        fecha_solicitud: fecha,
        afiliado: { sexo: sexo as 'mujer' | 'varon', fecha_nacimiento: nacimiento },
        servicios: servicios as Solicitud['servicios'],
        cuotas: Number(cuotas),
        ...(calculo?.result.haber_inicial ? { haber_estimado: calculo.result.haber_inicial } : {}),
      },
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const { body, faltan } = leer()
    setErrores(faltan)
    if (body) plan.mutate(body)
  }

  const mesa = useMesa({
    resultado, claves: [fecha, sexo, nacimiento, cuotas], calculando: plan.isPending,
    conErrores: Object.keys(errores).length > 0 || Boolean(plan.data?.error) || plan.isError,
    recalcular: () => {
      const { body } = leer()
      if (body) plan.mutate(body)
      return Boolean(body)
    },
  })

  function sumar() {
    if (!resultado) return
    let siguiente = Math.max(-1, ...services.map(({ id }) => id)) + 1
    const nuevos = resultado.servicios_propuestos.map((servicio) => ({
      ...conOrigen({ ...servicio, con_aportes: true, moratoria: true }, { fuente: 'moratoria' }),
      id: siguiente++,
    })) as Row<ServiceInput>[]
    setServices((rows) => [...rows, ...nuevos])
    // La solicitud armada antes ya no vale: la carga vuelve a Servicios para revisarla y recalcular.
    setSolicitudCaso(undefined)
    setPasoCaso(1)
    showToast(`Se sumaron ${nuevos.length} ${nuevos.length === 1 ? 'servicio' : 'servicios'} por moratoria al caso.`)
  }

  const errorApi = plan.data?.error
  const cambiar = (guardar: (valor: string) => void) => (valor: string) => { guardar(valor); setErrores({}) }
  /** La ruta de cada dato en la solicitud y el campo del formulario que la carga. */
  const campoDe: Record<string, string> = {
    fecha_solicitud: 'fecha', 'afiliado.fecha_nacimiento': 'nacimiento', 'afiliado.sexo': 'sexo', cuotas: 'cuotas',
  }

  /** Los servicios son los de la carga. Acá viajan solo los que tienen las dos fechas: el orden puede ser otro. */
  function enLaCarga(campo: string): OtraPantalla | undefined {
    const servicio = /^servicios\.(\d+)(.*)$/.exec(campo)
    const fila = servicio && services.indexOf(conFechas[Number(servicio[1])])
    return servicio && fila !== null && fila >= 0 ? { to: '/caso', campo: `servicios.${fila}${servicio[2]}`, lugar: 'en la carga' } : undefined
  }

  return (
    <div className="grid min-w-0 gap-6">
      <PageHeader icon={CalendarClock} title="Moratoria" vineta="reloj-arena">
        Cuántos meses faltan para los 30 años y cuáles se pueden regularizar con cada ley.
      </PageHeader>

      <Mesa mesa={mesa} id="moratoria"
        datos={[
          { rotulo: 'Solicitud', valor: formatIsoDate(fecha) },
          { rotulo: 'Nacimiento', valor: formatIsoDate(nacimiento) },
          { rotulo: 'Servicios del caso', valor: String(servicios.length) },
          { rotulo: 'Cuotas', valor: cuotas },
        ]}
        lectura={resultado && { rotulo: 'Para los 30 años', valor: resultado.meses_faltantes ? contar(resultado.meses_faltantes, 'mes', 'meses') : 'No falta nada' }}
        formulario={<form noValidate onSubmit={submit} className="surface no-print grid gap-4 p-4 sm:p-6" aria-label="Datos para la moratoria">
        {Object.keys(errores).length > 0 && <ErrorSummary errors={errores} title="Revisá estos campos antes de seguir" />}
        <p className="m-0 text-sm text-slate-700">
          {servicios.length
            ? servicios.length === 1 ? 'Usa el servicio de la carga del caso.' : `Usa los ${servicios.length} servicios de la carga del caso.`
            : 'La carga del caso no tiene servicios: se calcula como si no hubiera aportes.'}{' '}
          <Link to="/caso" className="font-semibold text-link underline">Revisar la carga</Link>
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <CaseInput id="moratoria-fecha" label="Fecha de la solicitud" type="date" required value={fecha}
            error={errores.fecha} onChange={cambiar(setFecha)} />
          <CaseInput id="moratoria-nacimiento" label="Fecha de nacimiento" type="date" required value={nacimiento}
            error={errores.nacimiento} onChange={cambiar(setNacimiento)} />
          <CaseSelect id="moratoria-sexo" label="Sexo a efectos del régimen" required value={sexo} options={sexos}
            emptyLabel="Elegí una opción" error={errores.sexo} onChange={cambiar(setSexo)} />
          <CaseInput id="moratoria-cuotas" label="Cuotas de la Unidad de Pago" inputMode="numeric" value={cuotas}
            hint="Hasta 120; ANSES fija cuántas según la evaluación." error={errores.cuotas} onChange={cambiar(setCuotas)} />
        </div>
        {calculo?.result.haber_inicial && (
          <p className="m-0 text-sm text-slate-600">La cuota se compara con el haber calculado del caso ({formatPesos(calculo.result.haber_inicial)}).</p>
        )}
        {errorApi && (
          <div role="alert" className="callout-banner is-danger m-0 grid gap-1">
            <p className="m-0">{mensajeLegible(errorApi.mensaje)}</p>
            <DatosRechazados error={errorApi} puedeCorregir={Object.keys(campoDe)}
              onCorregir={(campo, problema) => setErrores({ [campoDe[campo]]: problema })} enOtraPantalla={enLaCarga} />
            <CodigoSolicitud error={errorApi} />
          </div>
        )}
        {plan.isError && (
          <p role="alert" className="callout-banner is-danger m-0">No pudimos comunicarnos con el servidor de cálculo. Lo que cargaste sigue acá: volvé a intentar.</p>
        )}
        <button type="submit" className="boton-principal justify-self-end" aria-disabled={plan.isPending}>
          {plan.isPending ? 'Calculando…' : 'Ver la moratoria'}
        </button>
      </form>}>
        {resultado && <>
          <MoratoriaResult resultado={resultado} enfocar={!mesa.automatico} onSumar={sumar} />
          <Link to="/caso" className={secondaryButton + ' justify-self-start'}>Ir a la carga del caso</Link>
        </>}
      </Mesa>
    </div>
  )
}
