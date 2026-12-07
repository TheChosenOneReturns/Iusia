import { useEffect, useId, useState, type FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, SearchX, ShieldCheck, ShieldX } from 'lucide-react'
import { useNavigate, useParams } from 'react-router'
import { apiClient } from '../../api/client'
import type { components } from '../../api/schema'
import { Marca } from '../../components/brand/Marca'
import { NombreIusia } from '../../components/brand/NombreIusia'
import { formatPeriodo } from '../../lib/format'
import { calculoLabels } from './calculos'
import { firmaEnElNavegador, normalizarCodigo } from './codigo'

type Verificacion = components['schemas']['VerificacionConstancia']
type ClavePublica = components['schemas']['ClavePublica']

const instante = new Intl.DateTimeFormat('es-AR', { dateStyle: 'long', timeStyle: 'short', timeZone: 'America/Argentina/Buenos_Aires' })

type Resultado =
  | { estado: 'ok'; verificacion: Verificacion; clave?: ClavePublica; enNavegador: boolean | null }
  | { estado: 'no-encontrada' }
  | { estado: 'limite'; segundos?: number }
  | { estado: 'error'; mensaje: string }

async function verificar(codigo: string, signal: AbortSignal): Promise<Resultado> {
  try {
    const { data, error, response } = await apiClient.GET('/v1/verificacion/{codigo}', { params: { path: { codigo } }, signal })
    if (response.status === 404) return { estado: 'no-encontrada' }
    if (response.status === 429) return { estado: 'limite', segundos: Number(response.headers.get('Retry-After')) || undefined }
    if (!data) return { estado: 'error', mensaje: (error as { mensaje?: string } | undefined)?.mensaje ?? 'El servidor no pudo comprobar la constancia.' }
    const clave = (await apiClient.GET('/v1/constancias/clave-publica', { signal })).data
    return { estado: 'ok', verificacion: data, clave, enNavegador: clave ? await firmaEnElNavegador(data, clave) : null }
  } catch (problema) {
    if (signal.aborted) throw problema
    return { estado: 'error', mensaje: 'No pudimos conectar con el servidor. Revisá la conexión y volvé a intentar.' }
  }
}

function Huella({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  return (
    <div className="verificacion-huella">
      <dt>{etiqueta}</dt>
      <dd className="font-mono">{valor}</dd>
    </div>
  )
}

function Constancia({ resultado }: { resultado: Extract<Resultado, { estado: 'ok' }> }) {
  const { verificacion: v, clave, enNavegador } = resultado
  const integra = v.registro_integro && v.firma_valida && enNavegador !== false
  const firmaTexto = enNavegador === true
    ? 'Comprobada por el servidor y también en este navegador, con la clave pública.'
    : enNavegador === false
      ? 'Este navegador no pudo comprobarla con la clave pública.'
      : v.firma_valida ? 'Comprobada por el servidor.' : 'No corresponde a la huella del registro.'
  return (
    <section className={integra ? 'verificacion-resultado is-integra' : 'verificacion-resultado is-alterada'} aria-labelledby="verificacion-veredicto" role="status">
      <div className="verificacion-veredicto">
        {integra ? <ShieldCheck aria-hidden="true" size={28} strokeWidth={1.75} /> : <ShieldX aria-hidden="true" size={28} strokeWidth={1.75} />}
        <div>
          <h2 id="verificacion-veredicto" className="m-0">{integra ? 'La constancia es auténtica' : 'La constancia no pasó la comprobación'}</h2>
          <p className="m-0">
            {integra
              ? 'Iusia la emitió y nadie cambió el cálculo desde entonces.'
              : !v.registro_integro
                ? 'Sus huellas no coinciden con el registro o con la constancia anterior: el registro fue alterado.'
                : 'La firma no corresponde a la huella del registro.'}
          </p>
        </div>
      </div>
      <dl className="verificacion-datos">
        <div><dt>Código</dt><dd className="font-mono">{v.codigo_verificacion}</dd></div>
        <div><dt>Cálculo</dt><dd>{calculoLabels[v.calculo]}</dd></div>
        <div><dt>Emitida</dt><dd>{instante.format(new Date(v.creada))}</dd></div>
        <div><dt>Datos oficiales</dt><dd>{formatPeriodo(v.version_datos)}</dd></div>
        <div><dt>Motor de cálculo</dt><dd>Versión {v.version_motor}{v.commit ? <> · código <span className="font-mono">{v.commit}</span></> : null}</dd></div>
        <div><dt>Firma</dt><dd>{firmaTexto}</dd></div>
      </dl>
      <details className="verificacion-tecnico">
        <summary>Detalles técnicos</summary>
        <p className="m-0 text-sm text-slate-700">
          Las huellas son SHA-256 del JSON canónico. La del registro encadena esta constancia con la anterior del estudio, y la firma Ed25519 es sobre sus 32 bytes.
        </p>
        <dl className="m-0 grid gap-2">
          <Huella etiqueta="Huella del registro" valor={v.huella_registro} />
          <Huella etiqueta="Huella de la solicitud" valor={v.huella_solicitud} />
          <Huella etiqueta="Huella de la respuesta" valor={v.huella_respuesta} />
          <Huella etiqueta="Huella de la constancia anterior" valor={v.huella_anterior} />
          <Huella etiqueta="Huella de los datos oficiales" valor={v.huella_datos} />
          <Huella etiqueta="Firma" valor={v.firma} />
          {clave && <Huella etiqueta="Huella de la clave pública" valor={clave.huella} />}
        </dl>
      </details>
    </section>
  )
}

/**
 * Verificación pública de una constancia (contrato T-58, DESIGN.md §11.13). Sin cuenta: la usan un juzgado, un
 * perito o la contraparte con el código impreso en el expediente. No muestra datos de la persona ni importes.
 */
export function VerificacionPage() {
  const { codigo: enRuta = '' } = useParams()
  const navigate = useNavigate()
  const campo = useId()
  const codigo = normalizarCodigo(decodeURIComponent(enRuta))
  const [texto, setTexto] = useState(codigo)
  const [aviso, setAviso] = useState('')

  useEffect(() => {
    document.title = 'Verificar una constancia | Iusia'
  }, [])
  useEffect(() => setTexto(codigo), [codigo])

  const consulta = useQuery({
    queryKey: ['verificacion', codigo],
    queryFn: ({ signal }) => verificar(codigo, signal),
    enabled: codigo.length >= 8,
    staleTime: 60 * 1000,
    retry: false,
  })

  function enviar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const limpio = normalizarCodigo(texto)
    if (limpio.replace('-', '').length < 20) {
      setAviso('El código tiene 20 caracteres: 12, un guion y 8. Copialo completo del expediente.')
      return
    }
    setAviso('')
    void navigate(`/verificacion/${limpio}`, { replace: Boolean(codigo) })
  }

  const resultado = consulta.data
  return (
    <div className="verificacion">
      <header className="verificacion-banda">
        <Marca tamano={36} />
        <NombreIusia className="verificacion-nombre" />
        <span className="verificacion-banda-texto">Verificación de constancias</span>
      </header>
      <main className="verificacion-cuerpo">
        <h1 id="main-heading" tabIndex={-1} className="display-heading m-0">Verificar una constancia</h1>
        <p className="m-0 text-slate-700">
          Cada cálculo que se guarda en Iusia queda sellado por el servidor. Escribí el código que figura en el expediente
          para comprobar que existe y que nadie lo cambió. No se muestran datos de la persona ni importes.
        </p>
        <form className="verificacion-formulario" onSubmit={enviar} noValidate>
          <label htmlFor={campo} className="text-sm font-semibold text-slate-800">Código de verificación</label>
          <div className="verificacion-campo">
            <input id={campo} name="codigo" value={texto} autoComplete="off" spellCheck={false} autoCapitalize="characters"
              inputMode="text" placeholder="K3V9Q2M8ZT4A-P8ZBS996" aria-invalid={Boolean(aviso)} aria-describedby={aviso ? `${campo}-aviso` : undefined}
              onChange={(event) => { setTexto(event.target.value); setAviso('') }}
              className="wizard-control min-h-11 w-full rounded-md border px-3 py-2 font-mono text-base uppercase text-slate-950" />
            <button type="submit" className="inicio-primario">Verificar</button>
          </div>
          {aviso && <p id={`${campo}-aviso`} className="m-0 text-sm text-red-800">{aviso}</p>}
        </form>

        {consulta.isFetching && <p role="status" className="m-0 text-slate-700">Comprobando la constancia…</p>}
        {!consulta.isFetching && resultado?.estado === 'ok' && <Constancia resultado={resultado} />}
        {!consulta.isFetching && resultado?.estado === 'no-encontrada' && (
          <div role="status" className="callout-banner is-warning verificacion-aviso">
            <SearchX aria-hidden="true" size={18} className="shrink-0" />
            <span>No hay una constancia con el código <span className="font-mono">{codigo}</span>. Revisá que esté completo y sin errores: los 8 caracteres del final son de control.</span>
          </div>
        )}
        {!consulta.isFetching && resultado?.estado === 'limite' && (
          <div role="status" className="callout-banner is-warning verificacion-aviso">
            <AlertTriangle aria-hidden="true" size={18} className="shrink-0" />
            <span>Hubo muchas consultas seguidas desde esta conexión. Esperá {resultado.segundos ? `${resultado.segundos} segundos` : 'un momento'} y volvé a intentar.</span>
          </div>
        )}
        {!consulta.isFetching && resultado?.estado === 'error' && (
          <p role="alert" className="callout-banner is-danger m-0">{resultado.mensaje}</p>
        )}
      </main>
    </div>
  )
}
