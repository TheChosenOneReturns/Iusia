import { Mesa } from '../../components/ui/Mesa'
import { useMesa } from '../../lib/useMesa'
import { useMutation } from '@tanstack/react-query'
import { ArrowRight, Gavel, Signpost } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { apiClient, apiEnv } from '../../api/client'
import { CodigoSolicitud } from '../../components/ui/CodigoSolicitud'
import { DatosRechazados } from '../../components/ui/DatosRechazados'
import { ErrorSummary } from '../../components/ui/ErrorSummary'
import { BarraPartida, Cifra } from '../../components/ui/Miniaturas'
import { PageHeader } from '../../components/ui/PageHeader'
import { CalculatingState } from '../../components/ui/StateIllustration'
import { Tablero } from '../../components/ui/Tablero'
import { useCaseField } from '../../lib/caso/caseStore'
import { solicitudRevisable } from '../../lib/caso/solicitudRevisable'
import { mensajeLegible } from '../../lib/erroresDelMotor'
import { formatPeriodo, formatPesos } from '../../lib/format'
import { esDeLaCarga } from '../caso/camposDeLaCarga'
import { CaseInput, CaseSelect } from '../caso/CaseFields'
import type { CaseDetails } from '../caso/caseDraft'
import { differentialLabels } from '../caso/differentialRegime'
import { regimeLabels, type RegimeDraft, type SpecialRegime } from '../caso/specialRegime'
import { calculateInitial, type InitialCalculation } from '../haber-inicial/initialCalculation'
import {
  armarEncuadre, dosRegimenesConLaUniversidad, estadoDeVia, nombreDeLaBase, regimenDeLaCarga, regimenDeLaVia, regimenesDelCaso, sinDatos,
  type Caso, type DatosCargados, type EncuadreBorrador, type EncuadreResultado, type EncuadreSolicitud, type Via,
} from './encuadreDraft'
import { moduloDeCriterios } from '../prestaciones/modulosComunes'
import { ReclamoPorDosRegimenes } from './ReclamoPorDosRegimenes'
import { moduloDeVia } from './moduloDeVia'

const nombreDeClase = ({ clase, regimen }: EncuadreResultado['clases'][number]) =>
  clase === 'comun' ? 'Comunes' : ({ ...differentialLabels, ...regimeLabels } as Record<string, string>)[regimen ?? ''] ?? regimen

const pais = { '': 'Sin informar', si: 'Sí', no: 'No' } as const

/** En qué régimen encuadra el caso (contrato T-169): todas las vías que los servicios hacen posibles, con su haber. */
export function EncuadrePage({ onCalculated }: { onCalculated: (calculation: InitialCalculation) => void }) {
  const [calculo] = useCaseField<InitialCalculation | undefined>('haber.calculo', undefined)
  const [solicitudCarga, setSolicitudCarga] = useCaseField<Caso | undefined>('carga.solicitud', undefined)
  const [, setRegimen] = useCaseField<Partial<RegimeDraft> | undefined>('carga.regimen', undefined)
  const [, setDatos] = useCaseField<CaseDetails | undefined>('carga.datos', undefined)
  const [borrador, setBorrador] = useCaseField<EncuadreBorrador>('encuadre.borrador', {})
  const [errores, setErrores] = useState<Record<string, string>>({})
  const navigate = useNavigate()
  const titulo = useRef<HTMLHeadingElement>(null)

  const caso = solicitudRevisable(solicitudCarga) ?? solicitudRevisable(calculo?.request)
  const regimenes = caso ? regimenesDelCaso(caso) : []
  const aPreguntar = caso ? regimenes.filter((regimen) => regimen !== regimenDeLaCarga(caso)) : []

  const encuadre = useMutation({
    mutationFn: (body: EncuadreSolicitud) => apiClient.POST('/v1/encuadre', {
      body,
      // En la demostración, el ejemplo del contrato con el reclamo por los dos regímenes (T-187).
      ...(apiEnv.mode === 'mock' && dosRegimenesConLaUniversidad(body) ? { headers: { Prefer: 'example=investigador_y_universitario' } } : {}),
    }),
    gcTime: 0,
  })
  const eleccion = useMutation({ mutationFn: (solicitud: Caso) => calculateInitial(solicitud, false), gcTime: 0 })
  const resultado = encuadre.data?.data
  const errorApi = encuadre.data?.error
  // Un rechazo de la API nombra la base por su lugar en la solicitud; acá se corrige en el campo de su régimen.
  const camposDeBase = Object.fromEntries((encuadre.variables?.regimenes ?? []).flatMap(({ regimen }, i) =>
    ['remuneracion_cargo', 'promedio_remuneraciones'].map((campo) => [`regimenes.${i}.datos.${campo}`, `base.${regimen}`])))

  function editar(regimen: SpecialRegime, cambio: Partial<DatosCargados>) {
    setBorrador((actual) => ({ ...actual, [regimen]: { ...sinDatos, ...actual[regimen], ...cambio } }))
    setErrores({})
    encuadre.reset()
  }

  function comparar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!caso || encuadre.isPending) return
    const { solicitud, errores: siguientes } = armarEncuadre(caso, borrador)
    setErrores(siguientes)
    if (solicitud) encuadre.mutate(solicitud)
  }

  const mesa = useMesa({
    resultado, claves: [borrador], calculando: encuadre.isPending,
    conErrores: Object.keys(errores).length > 0 || Boolean(errorApi) || encuadre.isError,
    recalcular: () => {
      const { solicitud } = caso ? armarEncuadre(caso, borrador) : {}
      if (solicitud) encuadre.mutate(solicitud)
      return Boolean(solicitud)
    },
  })
  const { automatico } = mesa
  // Si la comparación se rehízo sola, el foco sigue en el dato que se está cambiando.
  useEffect(() => { if (resultado && !automatico) titulo.current?.focus() }, [resultado, automatico])

  /** Calcula la vía completa y la deja como el caso en curso: la carga queda con ese régimen. */
  function elegir(via: Via) {
    if (!via.solicitud || eleccion.isPending) return
    const solicitud: Caso = { ...via.solicitud, ...(via.solicitud.remuneraciones?.length ? { detalle_promedio: true } : {}) }
    eleccion.mutate(solicitud, {
      onSuccess: (respuesta) => {
        if (!('calculation' in respuesta) || !respuesta.calculation) return
        setSolicitudCarga(solicitud)
        setRegimen((actual) => regimenDeLaVia(actual, via))
        setDatos((actual) => actual && { ...actual, prestacion: solicitud.prestacion })
        onCalculated(respuesta.calculation)
        void navigate('/haber-inicial')
      },
    })
  }
  // Las que no se cumplen, al final.
  const vias = [...(resultado?.vias ?? [])].sort((a, b) => Number(estadoDeVia(a) === 'no_cumple') - Number(estadoDeVia(b) === 'no_cumple'))
  const tope = Math.max(0, ...(resultado?.vias ?? []).filter((via) => estadoDeVia(via) !== 'no_cumple').map(({ haber }) => Number(haber ?? 0)))
  const errorDeEleccion = eleccion.isError
    ? 'No pudimos comunicarnos con el servidor de cálculo.'
    : eleccion.data && 'error' in eleccion.data ? eleccion.data.error?.mensaje : undefined

  return (
    <div className="grid min-w-0 gap-6 pt-4 sm:pt-0">
      <PageHeader icon={Signpost} title="En qué régimen encuadra" vineta="escudo">
        Todas las vías posibles: cuáles se cumplen, qué falta en las demás y cuánto paga cada una.
      </PageHeader>

      {!caso ? (
        <div className="surface grid gap-3 p-4 sm:p-6">
          <p className="m-0 text-base font-semibold text-slate-900">Primero cargá el caso.</p>
          <p className="m-0 text-sm text-slate-700">
            Cargá los servicios y las remuneraciones, marcá el régimen de cada servicio y llegá hasta la revisión. No hace falta saber
            de antemano qué régimen conviene: dejá «Régimen general».
          </p>
          <Link to="/caso" className="boton-principal justify-self-start">Ir a la carga del caso</Link>
        </div>
      ) : (
        <Mesa mesa={mesa} id="encuadre"
          datos={[
            { rotulo: 'Alta', valor: formatPeriodo(caso.periodo_alta) },
            { rotulo: 'Servicios', valor: String(caso.servicios.length) },
            ...aPreguntar.map((regimen) => {
              const base = borrador[regimen]?.base
              return { rotulo: regimeLabels[regimen], valor: base ? formatPesos(base) : 'Sin importe' }
            }),
          ]}
          lectura={resultado && { rotulo: 'Vías que se cumplen', valor: `${resultado.vias.filter((via) => estadoDeVia(via) !== 'no_cumple').length} de ${resultado.vias.length}` }}
          formulario={<form noValidate onSubmit={comparar} className="surface no-print grid gap-4 p-4 sm:p-6" aria-label="Datos para comparar regímenes">
          {Object.keys(errores).length > 0 && <ErrorSummary errors={errores} title="Revisá estos importes antes de comparar" />}
          <p className="m-0 text-sm text-slate-700">
            Caso con alta en <span className="font-semibold tabular-amount">{formatPeriodo(caso.periodo_alta)}</span> y {caso.servicios.length === 1 ? 'un servicio' : `${caso.servicios.length} servicios`}.{' '}
            <Link to="/caso" className="font-semibold text-link underline">Revisar la carga</Link>
          </p>
          {regimenes.length === 0 && (
            <p className="callout-banner m-0">
              Ningún servicio está marcado en un régimen especial. Si trabajó como docente, investigador, juez o en el Servicio Exterior, elegí
              «Régimen del servicio» en la carga: si no, esa vía no aparece.
            </p>
          )}
          {aPreguntar.map((regimen) => {
            const { base, pais: enElPais } = borrador[regimen] ?? sinDatos
            return (
              <fieldset key={regimen} className="grid min-w-0 gap-3 rounded-lg border border-slate-200 p-3 sm:grid-cols-2 sm:p-4">
                <legend className="px-1 text-sm font-semibold text-slate-900">{regimeLabels[regimen]}</legend>
                <CaseInput id={`base.${regimen}`} label={`${nombreDeLaBase(regimen)} (opcional)`} inputMode="decimal" value={base} error={errores[`base.${regimen}`]}
                  hint="Sin este importe se evalúan los requisitos, pero no el haber." onChange={(valor) => editar(regimen, { base: valor })} />
                {regimen === 'investigador' && (
                  <CaseSelect id="pais.investigador" label="¿Los 5 años previos al cese fueron en el país?" options={pais} value={enElPais}
                    onChange={(valor) => editar(regimen, { pais: valor })} />
                )}
              </fieldset>
            )
          })}
          {regimenDeLaCarga(caso) && (
            <p className="m-0 text-sm text-slate-700">
              Del régimen <strong>{regimeLabels[regimenDeLaCarga(caso)!].toLowerCase()}</strong> se usan los datos que ya están en la carga.
            </p>
          )}
          {errorApi && (
            <div role="alert" className="callout-banner is-danger m-0 grid gap-1">
              <p className="m-0">{mensajeLegible(errorApi.mensaje)}</p>
              <DatosRechazados error={errorApi} puedeCorregir={Object.keys(camposDeBase)}
                onCorregir={(campo, problema) => setErrores({ [camposDeBase[campo]]: problema })}
                enOtraPantalla={(campo) => esDeLaCarga(campo) ? { to: '/caso', campo, lugar: 'en la carga' } : undefined} />
              <CodigoSolicitud error={errorApi} />
            </div>
          )}
          {encuadre.isError && (
            <p role="alert" className="callout-banner is-danger m-0">No pudimos comunicarnos con el servidor de cálculo. Lo que cargaste sigue acá: volvé a intentar.</p>
          )}
          <button type="submit" className="boton-principal justify-self-end" aria-disabled={encuadre.isPending}>
            {encuadre.isPending ? 'Comparando…' : 'Comparar regímenes'}
          </button>
        </form>}>
      {resultado && (
        <section aria-labelledby="encuadre-resultado" className="grid min-w-0 gap-4">
          {apiEnv.mode === 'mock' && (
            <p className="callout-banner is-warning m-0">Resultado de demostración: las vías y los importes son los del ejemplo fijo del contrato.</p>
          )}
          <div className="surface min-w-0 overflow-hidden"><div className="result-primary grid gap-3">
            <h2 id="encuadre-resultado" ref={titulo} tabIndex={-1} className="placa-rotulo m-0">Vías posibles</h2>
            <p className="placa-frase m-0">{resultado.resumen}</p>
            <ul aria-label="Servicios por clase" className="m-0 flex flex-wrap gap-1.5 p-0 text-sm list-none">
              {resultado.clases.map((clase) => (
                <li key={clase.clase + (clase.regimen ?? '')} className="wizard-chip tabular-amount">
                  {nombreDeClase(clase)} · {Math.floor(clase.meses / 12)} años{clase.meses % 12 ? ` y ${clase.meses % 12} m` : ''}
                </li>
              ))}
            </ul>
            {resultado.no_aplican.map(({ codigo, motivo }) => <p key={codigo} className="callout-banner is-warning m-0 text-sm">{motivo}</p>)}
            <ul className="placa-nota m-0 grid list-disc gap-1 ps-5">
              {resultado.advertencias.map((advertencia) => <li key={advertencia}>{advertencia}</li>)}
            </ul>
          </div></div>
          {errorDeEleccion && <p role="alert" className="callout-banner is-danger m-0">{mensajeLegible(errorDeEleccion)}</p>}
          <Tablero titulo="Las vías, una por una" modulos={[
            ...vias.map((via) => moduloDeVia({
              via, tope, mayor: via.codigo === resultado.mayor_haber, accion: via.solicitud && (
                <button type="button" className="boton no-print"
                  aria-disabled={eleccion.isPending} onClick={() => elegir(via)}>
                  {eleccion.isPending && eleccion.variables?.regimen === via.solicitud.regimen && eleccion.variables.prestacion === via.prestacion
                    ? 'Calculando…' : 'Ver el cálculo completo'} <ArrowRight aria-hidden="true" size={15} />
                </button>
              ),
            })),
            resultado.integracion && {
              id: 'encuadre-reclamo-sec', nombre: 'Reclamo por los dos regímenes', corto: 'Reclamo', icono: Gavel, tono: 'judicial',
              resumen: 'Si prosperara la suma de los dos haberes.',
              vista: <Cifra rotulo="Diferencia por mes" signo="+" valor={resultado.integracion.diferencia}><BarraPartida partes={[{ valor: tope }, { valor: resultado.integracion.diferencia, tramada: true }]} /></Cifra>,
              contenido: <ReclamoPorDosRegimenes reclamo={resultado.integracion} vias={resultado.vias} />,
            },
            moduloDeCriterios('encuadre-criterios', { criterios: resultado.criterios }),
          ]} />
        </section>
      )}
        </Mesa>
      )}
      {encuadre.isPending && !automatico && <CalculatingState label="Evaluando cada vía" />}
    </div>
  )
}
