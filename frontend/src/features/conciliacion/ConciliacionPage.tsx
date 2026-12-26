import { Mesa } from '../../components/ui/Mesa'
import { useMesa } from '../../lib/useMesa'
import { useMutation } from '@tanstack/react-query'
import { GitCompareArrows, Plus } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { apiClient, apiEnv } from '../../api/client'
import { CodigoSolicitud } from '../../components/ui/CodigoSolicitud'
import { DatosRechazados } from '../../components/ui/DatosRechazados'
import { ErrorSummary } from '../../components/ui/ErrorSummary'
import { MonthlyLedger, type LedgerAmountColumn } from '../../components/ui/MonthlyLedger'
import { PageHeader } from '../../components/ui/PageHeader'
import { CalculatingState } from '../../components/ui/StateIllustration'
import { useCaseField } from '../../lib/caso/caseStore'
import { solicitudRevisable } from '../../lib/caso/solicitudRevisable'
import type { OtraPantalla } from '../../lib/corregir'
import { mensajeLegible } from '../../lib/erroresDelMotor'
import { contar, formatPeriodo, formatPesos } from '../../lib/format'
import { esDeLaCarga } from '../caso/camposDeLaCarga'
import { CaseInput, FoldedField, PlanillaInput, secondaryButton } from '../caso/CaseFields'
import { ExportToolbar } from '../exportacion/ExportToolbar'
import type { InitialCalculation } from '../haber-inicial/initialCalculation'
import {
  baseDe, cambioDesde, camposDelDetalle, casoParaComparar, completar, detalleVacio, editarDato, editarMes, esImporte, filasDePlanilla,
  leerBorrador, siguienteId, textoDeProcedencia, textosDelLibro, tiposDelMes,
  type BaseComparada, type CampoDelDetalle, type Caso, type ConciliacionResultado, type ConciliacionSolicitud, type DetalleBorrador,
} from './conciliacionDraft'
import { ConciliacionResults } from './ConciliacionResults'
import { lecturaDeLaDiferencia } from './lectura'
import { conciliacionReport } from './conciliacionWorkbook'
import { DecisionDeLaBase } from './DecisionDeLaBase'
import { DetalleInput } from './DetalleInput'

const columnasDelMes: readonly LedgerAmountColumn[] = [
  { key: 'coeficiente', head: 'Coeficiente', label: 'Coeficiente del mes' },
  { key: 'actualizada', head: 'Actualizada', label: 'Remuneración actualizada del mes' },
]

/** Los rechazos del caso se corrigen en la carga; los del documento, acá. */
function dondeSeCorrige(campo: string): OtraPantalla | undefined {
  const delCaso = /^haber_inicial\.(.+)/.exec(campo)?.[1]
  return delCaso && esDeLaCarga(delCaso) ? { to: '/caso', campo: delCaso, lugar: 'en la carga' } : undefined
}

/**
 * Comparar lo que otorgó ANSES con lo que calcula Iusia (E2-04, contrato T-190): el detalle del beneficio contra el caso,
 * dato por dato y mes por mes. La diferencia y sus causas vienen de la API.
 */
export function ConciliacionPage() {
  const [calculo] = useCaseField<InitialCalculation | undefined>('haber.calculo', undefined)
  const [solicitudCarga] = useCaseField<Caso | undefined>('carga.solicitud', undefined)
  const [guardado, setBorrador] = useCaseField<DetalleBorrador>('conciliacion.borrador', detalleVacio)
  const [comparado, setComparado] = useCaseField<ConciliacionResultado | undefined>('conciliacion.resultado', undefined)
  const [comparada, setComparada] = useCaseField<BaseComparada | undefined>('conciliacion.base', undefined)
  const [errores, setErrores] = useState<Record<string, string>>({})

  const borrador = completar(guardado)
  // La carga es lo último que se revisó; el haber calculado puede ser de antes.
  const caso = solicitudRevisable(solicitudCarga) ?? solicitudRevisable(calculo?.request)
  const conAutonomo = Boolean(caso?.servicios.some(({ tipo }) => tipo === 'autonomo') || borrador.datos.promedio_autonomo
    || borrador.meses.some(({ tipo }) => tipo !== 'dependencia'))

  const comparacion = useMutation({
    mutationFn: (body: ConciliacionSolicitud) => apiClient.POST('/v1/conciliacion', {
      body,
      // En la demostración, el ejemplo del contrato con el promedio cargado a mano.
      ...(apiEnv.mode === 'mock' && body.haber_inicial.promedio_actualizado ? { headers: { Prefer: 'example=promedio_simulado' } } : {}),
    }),
    gcTime: 0,
    onSuccess: ({ data }, body) => {
      if (!data) return
      setComparado(data)
      setComparada(baseDe(body))
    },
  })
  const errorApi = comparacion.data?.error
  const resultado = errorApi ? undefined : comparado
  const cambio = resultado && comparada ? cambioDesde(comparada, caso, borrador) : undefined

  function editar(siguiente: DetalleBorrador) {
    setBorrador(siguiente)
    setErrores({})
    comparacion.reset()
  }

  function comparar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!caso || comparacion.isPending) return
    const { detalle, errores: siguientes } = leerBorrador(borrador)
    setErrores(siguientes)
    if (detalle) comparacion.mutate({ haber_inicial: casoParaComparar(caso), detalle_beneficio: detalle })
  }

  // La decisión del profesional es sobre una comparación: acá se vuelve a comparar a mano.
  const mesa = useMesa({
    resultado, claves: [guardado], calculando: comparacion.isPending,
    conErrores: Object.keys(errores).length > 0 || Boolean(errorApi) || comparacion.isError, vencido: Boolean(cambio),
  })

  const campo = (nombre: CampoDelDetalle, extra: { hint?: string; type?: 'date' | 'month' } = {}) => (
    <CaseInput key={nombre} id={`detalle-${nombre}`} label={camposDelDetalle[nombre]} value={borrador.datos[nombre]} type={extra.type}
      inputMode={extra.type ? undefined : esImporte(nombre) ? 'decimal' : 'numeric'} error={errores[nombre]}
      hint={borrador.datos[nombre] && borrador.procedencias[nombre] ? textoDeProcedencia(borrador.procedencias[nombre]) : extra.hint}
      onChange={(valor) => editar(editarDato(borrador, nombre, valor))} />
  )

  return (
    <div className="grid min-w-0 gap-6 pt-4 sm:pt-0">
      <PageHeader icon={GitCompareArrows} title="Comparar con ANSES" vineta="balanza"
        actions={resultado && !cambio && <ExportToolbar buildReport={() => conciliacionReport(resultado, apiEnv.mode === 'mock')} />}>
        En qué difiere lo que otorgó ANSES de lo que calcula Iusia, desde qué mes y por qué.
      </PageHeader>

      {!caso ? (
        <div className="surface grid gap-3 p-4 sm:p-6">
          <p className="m-0 text-base font-semibold text-slate-900">Primero cargá el caso.</p>
          <p className="m-0 text-sm text-slate-700">
            Hacen falta los servicios y las remuneraciones, o el promedio. Con las remuneraciones se compara mes por mes.
          </p>
          <Link to="/caso" className="inicio-primario justify-self-start">Ir a la carga del caso</Link>
        </div>
      ) : (
        <Mesa mesa={mesa} id="conciliacion" rehacer="Volver a comparar"
          datos={[
            { rotulo: 'Alta', valor: formatPeriodo(caso.periodo_alta) },
            borrador.datos.haber_inicial !== '' && { rotulo: 'Haber según ANSES', valor: formatPesos(borrador.datos.haber_inicial) },
            borrador.meses.length > 0 && { rotulo: 'Sueldos del detalle', valor: contar(borrador.meses.length, 'mes', 'meses') },
          ]}
          lectura={resultado && lecturaDeLaDiferencia(resultado)}
          formulario={<form noValidate onSubmit={comparar} className="surface no-print grid gap-5 p-4 sm:p-6" aria-label="Datos del detalle del beneficio">
          {Object.keys(errores).length > 0 && <ErrorSummary errors={errores} title={errores.detalle ?? 'Revisá estos datos antes de comparar'} />}
          <p className="m-0 text-sm text-slate-700">
            Caso con alta en <span className="font-semibold tabular-amount">{formatPeriodo(caso.periodo_alta)}</span>
            {caso.promedio_actualizado ? ', con el promedio cargado a mano (modo simulación).'
              : caso.remuneraciones?.length ? ` y ${caso.remuneraciones.length} remuneraciones.` : '.'}{' '}
            Se compara con los coeficientes oficiales, que son los que usa ANSES.{' '}
            <Link to="/caso" className="font-semibold text-link underline">Revisar la carga</Link>
          </p>
          <DetalleInput mesesCargados={borrador.meses.length} disabled={comparacion.isPending} onUsar={(leido, conMeses) => editar({
            datos: { ...borrador.datos, ...leido.datos },
            procedencias: { ...borrador.procedencias, ...leido.procedencias },
            meses: conMeses ? leido.meses : borrador.meses,
          })} />
          <fieldset data-guia="detalle" className="grid min-w-0 gap-3">
            <legend className="mb-2 text-sm font-semibold text-slate-900">El haber y sus partes</legend>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {campo('haber_inicial', { hint: 'El del alta, con los topes.' })}
              {campo('pbu')}
              {campo('pc')}
              {campo('pap')}
            </div>
          </fieldset>
          <fieldset className="grid min-w-0 gap-3">
            <legend className="mb-2 text-sm font-semibold text-slate-900">El promedio y los años</legend>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {campo('promedio_dependencia', { hint: 'El promedio ya actualizado que informa ANSES.' })}
              {conAutonomo && campo('promedio_autonomo')}
              {campo('anios_pc', { hint: 'Antes de julio de 1994.' })}
              {campo('anios_pap', { hint: 'Desde julio de 1994.' })}
            </div>
          </fieldset>
          <FoldedField title="Mes de alta y fecha de cese del documento" open={Boolean(borrador.datos.periodo_alta || borrador.datos.fecha_cese)}
            value="Opcional: si no son los del caso, explican la diferencia">
            <div className="grid gap-3 sm:grid-cols-2">
              {campo('periodo_alta', { type: 'month' })}
              {campo('fecha_cese', { type: 'date' })}
            </div>
          </FoldedField>

          <section aria-labelledby="detalle-meses" className="grid min-w-0 gap-3">
            <div className="grid gap-1">
              <h2 id="detalle-meses" className="m-0 text-sm font-semibold text-slate-900">Los meses del promedio</h2>
              <p className="m-0 text-sm text-slate-700">
                {caso.promedio_actualizado
                  ? 'El caso tiene el promedio cargado a mano, así que no se puede comparar mes por mes. Con las remuneraciones en la carga, sí.'
                  : 'Con los meses, Iusia dice en cuál empieza la diferencia y por qué. Alcanza con la remuneración o con la actualizada.'}
              </p>
            </div>
            <MonthlyLedger rows={borrador.meses} errors={errores} errorPath="meses" idPrefix="detalle" text={textosDelLibro}
              typeOptions={conAutonomo ? tiposDelMes : undefined} amountColumns={columnasDelMes} amountOptional
              hint={borrador.meses.some(({ procedencia }) => procedencia?.fuente === 'planilla') ? 'Desde una planilla, salvo lo que diga otra cosa.' : undefined}
              rowNote={(i) => {
                const { procedencia } = borrador.meses[i]
                return procedencia && (procedencia.fuente === 'documento' || procedencia.corregido) ? textoDeProcedencia(procedencia) : ''
              }}
              onEdit={(id, cambioDeFila) => editar(editarMes(borrador, id, cambioDeFila))}
              onRemove={(id) => editar({ ...borrador, meses: borrador.meses.filter((fila) => fila.id !== id) })}
              onRemoveAll={() => editar({ ...borrador, meses: [] })} />
            <button type="button" className={secondaryButton + ' inline-flex items-center gap-2 justify-self-start'}
              onClick={() => editar({ ...borrador, meses: [...borrador.meses, { id: siguienteId(borrador.meses), periodo: '', tipo: 'dependencia', monto: '', coeficiente: '', actualizada: '' }] })}>
              <Plus aria-hidden="true" size={16} /> Agregar un mes
            </button>
            <PlanillaInput id="detalle-planilla" title="Los meses, desde una planilla" label="Elegir un archivo CSV de los meses"
              columns="Columnas: período y remuneración; si querés, coeficiente, actualizada y tipo (dependencia o autónomo)."
              example={'08/2026\t1.250.000,00\t1,120345\t1.400.431,25'} onBusy={() => undefined}
              onImport={(texto) => {
                const filas = filasDePlanilla(texto, siguienteId(borrador.meses))
                editar({ ...borrador, meses: [...borrador.meses, ...filas] })
                return filas.length
              }} />
          </section>

          {errores.detalle && <p role="alert" className="m-0 text-sm font-medium text-rose-900">{errores.detalle}</p>}
          {errorApi && (
            <div role="alert" className="callout-banner is-danger m-0 grid gap-1">
              <p className="m-0">{mensajeLegible(errorApi.mensaje)}</p>
              <DatosRechazados error={errorApi} puedeCorregir={Object.keys(camposDelDetalle).map((nombre) => `detalle_beneficio.${nombre}`)}
                onCorregir={(ruta, problema) => setErrores({ [ruta.replace('detalle_beneficio.', '')]: problema })} enOtraPantalla={dondeSeCorrige} />
              <CodigoSolicitud error={errorApi} />
            </div>
          )}
          {comparacion.isError && (
            <p role="alert" className="callout-banner is-danger m-0">No pudimos comunicarnos con el servidor de cálculo. Lo que cargaste sigue acá: volvé a intentar.</p>
          )}
          <button type="submit" className="inicio-primario justify-self-end" aria-disabled={comparacion.isPending}>
            {comparacion.isPending ? 'Comparando…' : 'Comparar con ANSES'}
          </button>
        </form>}>
      {resultado && comparada && !comparacion.isPending && (
        <>
          {apiEnv.mode === 'mock' && (
            <p className="callout-banner is-warning m-0" role="note">Resultado de demostración: los importes son los del ejemplo fijo del contrato.</p>
          )}
          {cambio && (
            <div role="status" className="callout-banner is-warning print-keep m-0 grid gap-1">
              <p className="m-0 font-semibold">Esta comparación quedó desactualizada</p>
              <p className="m-0">{cambio} Lo que ves es de antes: volvé a comparar.</p>
            </div>
          )}
          <ConciliacionResults resultado={resultado} vigente={!cambio} procedencias={cambio ? undefined : borrador.procedencias}>
            <DecisionDeLaBase resultado={resultado} base={comparada} vigente={!cambio} />
          </ConciliacionResults>
        </>
      )}
        </Mesa>
      )}
      {comparacion.isPending && <CalculatingState label="Comparando las dos cuentas" />}
    </div>
  )
}
