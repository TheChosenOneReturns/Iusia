import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { ChevronDown, FileSpreadsheet, FileText, GitCompareArrows, RotateCcw, ShieldCheck, TriangleAlert, X } from 'lucide-react'
import { Link } from 'react-router'
import { useSession } from '../../lib/casos/session'
import type { Constancia, Diferencias, FormatoDocumento, Reproduccion } from '../../lib/casos/types'
import { formatPeriodo } from '../../lib/format'
import { calculoLabels } from '../verificacion/calculos'
import { VistaDiferencias } from './VistaDiferencias'

const instante = new Intl.DateTimeFormat('es-AR', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Argentina/Buenos_Aires' })
const VISIBLES = 6

type Panel =
  | { tipo: 'reproduccion'; id: string }
  | { tipo: 'comparacion'; a: string; b: string }

type Carga<T> = 'cargando' | { error: string } | { datos: T }

function mensajeDe(problema: unknown, otro: string) {
  return problema instanceof Error ? problema.message : otro
}

/** Las constancias del mismo cálculo, de la más nueva a la más vieja, como la cuenta corriente. */
function hermanas(constancias: Constancia[], constancia: Constancia) {
  return constancias.filter((c) => c.calculo === constancia.calculo)
}

/** Al pedir «Comparar» en una fila: esa es B y A es la anterior del mismo cálculo (o, si es la primera, la siguiente). */
function parInicial(constancias: Constancia[], constancia: Constancia) {
  const mismas = hermanas(constancias, constancia)
  const lugar = mismas.findIndex((c) => c.id === constancia.id)
  const anterior = mismas[lugar + 1]
  return anterior ? { a: anterior.id, b: constancia.id } : { a: constancia.id, b: mismas[lugar - 1].id }
}

/** Baja el archivo con el nombre que dio el servidor (`Content-Disposition`). */
function guardarArchivo(archivo: Blob, nombre: string) {
  const url = URL.createObjectURL(archivo)
  const enlace = document.createElement('a')
  enlace.href = url
  enlace.download = nombre
  document.body.append(enlace)
  enlace.click()
  enlace.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

const FORMATOS: Record<FormatoDocumento, string> = { pdf: 'el PDF sellado', xlsx: 'el Excel con fórmulas' }

function rotuloDe(constancia: Constancia) {
  return `${instante.format(new Date(constancia.creada))} · ${constancia.codigo_verificacion}`
}

function quien(constancia: Constancia) {
  return constancia.calculado_por?.nombre ?? 'Persona que ya no está en el estudio'
}

/**
 * La cuenta corriente del caso (T-58, DESIGN.md §11.4): cada vez que se guarda, el servidor vuelve a calcular y sella
 * el resultado. Las constancias no se borran ni cambian; cada una tiene su código para verificarla sin cuenta.
 *
 * Cada constancia se puede **reproducir** con el motor y los datos de hoy, y dos del mismo cálculo se pueden
 * **comparar** (T-61): la API explica qué cambió y calcula las diferencias; acá solo se muestran.
 */
export function CuentaCorriente({ casoId, onDescarga }: { casoId: string; onDescarga?: (constanciaId: string, formato: FormatoDocumento) => void }) {
  const { conSesion } = useSession()
  const [estado, setEstado] = useState<{ sellado: boolean; constancias: Constancia[] } | 'cargando' | { error: string }>('cargando')
  const [todas, setTodas] = useState(false)
  const [panel, setPanel] = useState<Panel | null>(null)
  /** Cada apertura desde una fila monta el panel de nuevo, así el foco va a su título; elegir otra constancia no. */
  const [apertura, setApertura] = useState(0)
  const disparador = useRef<HTMLElement | null>(null)
  /** La descarga en curso y su resultado, para la línea de estado bajo la lista. */
  const [descarga, setDescarga] = useState<{ id: string; formato: FormatoDocumento } | null>(null)
  const [avisoDescarga, setAvisoDescarga] = useState<{ texto: string; error?: boolean } | null>(null)

  async function descargar(constancia: Constancia, formato: FormatoDocumento) {
    setDescarga({ id: constancia.id, formato })
    setAvisoDescarga(null)
    try {
      const documento = await conSesion((repo) => repo.constancias.documento(casoId, constancia.id, formato))
      guardarArchivo(documento.archivo, documento.nombre)
      onDescarga?.(constancia.id, formato)
      setAvisoDescarga({ texto: `Descargaste ${FORMATOS[formato]} de ${constancia.codigo_verificacion}. Cualquiera puede comprobarlo en la página de verificación.` })
    } catch (problema) {
      setAvisoDescarga({ texto: mensajeDe(problema, 'No pudimos armar el documento.'), error: true })
    } finally {
      setDescarga(null)
    }
  }

  useEffect(() => {
    let activo = true
    conSesion(async (repo) => ({ sellado: repo.constancias.sellado, constancias: await repo.constancias.listar(casoId) }))
      .then((datos) => { if (activo) setEstado(datos) })
      .catch((problema: unknown) => {
        if (activo) setEstado({ error: mensajeDe(problema, 'No pudimos leer las constancias del caso.') })
      })
    return () => {
      activo = false
    }
  }, [conSesion, casoId])

  function abrir(nuevo: Panel, boton: HTMLElement) {
    disparador.current = boton
    setApertura((n) => n + 1)
    setPanel(nuevo)
  }

  function cerrar() {
    setPanel(null)
    disparador.current?.focus()
  }

  let contenido
  if (estado === 'cargando') {
    contenido = <p className="m-0 text-sm text-slate-700" role="status">Leyendo las constancias…</p>
  } else if ('error' in estado) {
    contenido = <p className="callout-banner is-danger m-0" role="alert">{estado.error}</p>
  } else if (!estado.sellado) {
    contenido = <p className="m-0 text-sm text-slate-700">En la demostración los cálculos no se sellan: con una cuenta del servidor, cada guardado deja aquí su constancia con un código para verificarla.</p>
  } else if (estado.constancias.length === 0) {
    contenido = <p className="m-0 text-sm text-slate-700">Todavía no hay constancias. Se crean al guardar el caso con resultados.</p>
  } else {
    const lista = estado.constancias
    const visibles = todas ? lista : lista.slice(0, VISIBLES)
    const reproducida = panel?.tipo === 'reproduccion' ? lista.find((c) => c.id === panel.id) : undefined
    contenido = (
      <>
        <ol className="cuenta-corriente m-0 p-0">
          {visibles.map((constancia) => {
            const nombre = calculoLabels[constancia.calculo]
            const comparable = hermanas(lista, constancia).length > 1
            const elegida = panel?.tipo === 'reproduccion' ? panel.id === constancia.id : panel?.tipo === 'comparacion' && [panel.a, panel.b].includes(constancia.id)
            return (
              <li key={constancia.id} data-elegida={elegida || undefined}>
                <span className="cuenta-corriente-calculo">{nombre}</span>
                <span className="cuenta-corriente-meta">
                  {instante.format(new Date(constancia.creada))}
                  {' · '}{quien(constancia)}
                  {' · '}datos de {formatPeriodo(constancia.version_datos)} · motor {constancia.version_motor}
                </span>
                <Link to={`/verificacion/${constancia.codigo_verificacion}`} className="cuenta-corriente-codigo font-mono"
                  aria-label={`Verificar la constancia ${constancia.codigo_verificacion}`}>
                  {constancia.codigo_verificacion}
                </Link>
                <span className="cuenta-corriente-acciones">
                  {(['pdf', 'xlsx'] as const).map((formato) => {
                    const bajando = descarga?.id === constancia.id && descarga.formato === formato
                    return (
                      <button key={formato} type="button" className="cuenta-corriente-accion" disabled={Boolean(descarga)}
                        aria-busy={bajando || undefined}
                        aria-label={`Descargar ${FORMATOS[formato]} de la constancia ${constancia.codigo_verificacion}`}
                        onClick={() => void descargar(constancia, formato)}>
                        {formato === 'pdf'
                          ? <FileText aria-hidden="true" size={15} strokeWidth={1.9} />
                          : <FileSpreadsheet aria-hidden="true" size={15} strokeWidth={1.9} />}
                        {bajando ? 'Armando…' : formato === 'pdf' ? 'PDF' : 'Excel'}
                      </button>
                    )
                  })}
                  <button type="button" className="cuenta-corriente-accion"
                    aria-label={`Reproducir la constancia ${constancia.codigo_verificacion} con los datos de hoy`}
                    onClick={(evento) => abrir({ tipo: 'reproduccion', id: constancia.id }, evento.currentTarget)}>
                    <RotateCcw aria-hidden="true" size={15} strokeWidth={1.9} /> Reproducir
                  </button>
                  {comparable && (
                    <button type="button" className="cuenta-corriente-accion"
                      aria-label={`Comparar la constancia ${constancia.codigo_verificacion} con otra de ${nombre.toLowerCase()}`}
                      onClick={(evento) => abrir({ tipo: 'comparacion', ...parInicial(lista, constancia) }, evento.currentTarget)}>
                      <GitCompareArrows aria-hidden="true" size={15} strokeWidth={1.9} /> Comparar
                    </button>
                  )}
                </span>
              </li>
            )
          })}
        </ol>
        <p role="status" className={avisoDescarga?.error ? 'callout-banner is-danger m-0' : avisoDescarga ? 'm-0 text-sm text-slate-700' : 'sr-only'}>
          {avisoDescarga?.texto ?? ''}
        </p>
        {lista.length > VISIBLES && (
          <button type="button" className="inicio-secundario justify-self-start" onClick={() => setTodas(!todas)} aria-expanded={todas}>
            {todas ? 'Ver las últimas' : `Ver las ${lista.length} constancias`}
          </button>
        )}
        {reproducida && <PanelReproduccion key={apertura} casoId={casoId} constancia={reproducida} onCerrar={cerrar} />}
        {panel?.tipo === 'comparacion' && (
          <PanelComparacion key={apertura} casoId={casoId} constancias={lista} a={panel.a} b={panel.b}
            onElegir={(a, b) => setPanel({ tipo: 'comparacion', a, b })} onCerrar={cerrar} />
        )}
      </>
    )
  }

  return (
    <section aria-labelledby="portada-constancias" className="surface grid gap-4 p-4 sm:p-6">
      <div className="grid gap-1">
        <h2 id="portada-constancias" className="surface-heading m-0 flex items-center gap-2">
          <ShieldCheck aria-hidden="true" size={18} strokeWidth={1.75} /> Constancias de cálculo
        </h2>
        <p className="m-0 text-sm text-slate-700">
          Al guardar, el servidor vuelve a calcular y sella cada resultado: quién lo hizo, cuándo y con qué datos. Nada se borra ni se cambia.
          Podés reproducir una constancia con los datos de hoy o comparar dos del mismo cálculo para ver por qué dan distinto.
        </p>
      </div>
      {contenido}
    </section>
  )
}

/** El marco de los dos paneles: un título que recibe el foco al abrir, «Cerrar» y el contenido. */
function MarcoDePanel({ titulo, children, onCerrar }: { titulo: string; children: ReactNode; onCerrar: () => void }) {
  const id = useId()
  const encabezado = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    encabezado.current?.focus()
  }, [])
  return (
    <section aria-labelledby={id} className="cuenta-corriente-panel grid gap-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 id={id} ref={encabezado} tabIndex={-1} className="cuenta-corriente-panel-titulo m-0">{titulo}</h3>
        <button type="button" className="cuenta-corriente-accion" onClick={onCerrar}>
          <X aria-hidden="true" size={15} strokeWidth={1.9} /> Cerrar
        </button>
      </div>
      {children}
    </section>
  )
}

function PanelReproduccion({ casoId, constancia, onCerrar }: { casoId: string; constancia: Constancia; onCerrar: () => void }) {
  const { conSesion } = useSession()
  const [carga, setCarga] = useState<Carga<Reproduccion>>('cargando')
  const ids = useId()

  useEffect(() => {
    let activo = true
    conSesion((repo) => repo.constancias.reproducir(casoId, constancia.id))
      .then((datos) => { if (activo) setCarga({ datos }) })
      .catch((problema: unknown) => {
        if (activo) setCarga({ error: mensajeDe(problema, 'No pudimos reproducir la constancia.') })
      })
    return () => {
      activo = false
    }
  }, [conSesion, casoId, constancia.id])

  const titulo = `Reproducción de ${calculoLabels[constancia.calculo].toLowerCase()} · ${constancia.codigo_verificacion}`
  let cuerpo
  if (carga === 'cargando') {
    cuerpo = <p className="m-0 text-sm text-slate-700" role="status">Volviendo a calcular con el motor y los datos de hoy…</p>
  } else if ('error' in carga) {
    cuerpo = <p className="callout-banner is-danger m-0" role="alert">No se pudo reproducir: {carga.error}</p>
  } else {
    const r = carga.datos
    const cambios = [
      !r.motor.igual && `el motor (de ${r.motor.antes} a ${r.motor.despues})`,
      !r.datos.igual && 'los datos oficiales',
    ].filter(Boolean)
    cuerpo = (
      <>
        <div role="status" className={`callout-banner m-0 ${r.identica ? 'is-positive' : 'is-warning'}`}>
          <p className="m-0 flex items-center gap-2 font-semibold">
            {r.identica
              ? <><ShieldCheck aria-hidden="true" size={16} strokeWidth={2} /> Da idéntico</>
              : <><TriangleAlert aria-hidden="true" size={16} strokeWidth={2} /> Hoy da distinto</>}
          </p>
          <p className="m-0">
            {r.identica
              ? `El servidor volvió a calcular la solicitud sellada y la respuesta tiene la misma huella.${cambios.length ? ` Desde que se selló cambiaron ${cambios.join(' y ')}, pero no mueven este cálculo.` : ''}`
              : `La respuesta de hoy no es la sellada${cambios.length ? `: cambiaron ${cambios.join(' y ')}` : ''}. La constancia sigue valiendo por lo que selló; abajo está qué cambió.`}
          </p>
        </div>
        {r.advertencias.map((aviso) => <p key={aviso} className="callout-banner is-danger m-0" role="alert">{aviso}</p>)}
        <p className="m-0 text-sm text-slate-700">
          Sellada con el motor {r.constancia.version_motor} y los datos de {formatPeriodo(r.constancia.version_datos)}. Hoy: motor {r.actual.version_motor} y datos de {formatPeriodo(r.actual.version_datos)}.
        </p>
        {(!r.identica || !r.datos.igual || !r.motor.igual) && (
          <VistaDiferencias motor={r.motor} datos={r.datos} respuesta={r.respuesta} rotulos={{ a: 'Sellada', b: 'Hoy' }} idTitulo={`${ids}-r`} />
        )}
      </>
    )
  }
  return <MarcoDePanel titulo={titulo} onCerrar={onCerrar}>{cuerpo}</MarcoDePanel>
}

function PanelComparacion({ casoId, constancias, a, b, onElegir, onCerrar }: {
  casoId: string
  constancias: Constancia[]
  a: string
  b: string
  onElegir: (a: string, b: string) => void
  onCerrar: () => void
}) {
  const { conSesion } = useSession()
  const [carga, setCarga] = useState<Carga<Diferencias>>('cargando')
  const ids = useId()
  const constanciaA = constancias.find((c) => c.id === a)
  const constanciaB = constancias.find((c) => c.id === b)
  const misma = a === b

  useEffect(() => {
    if (misma) return
    let activo = true
    setCarga('cargando')
    conSesion((repo) => repo.constancias.comparar(casoId, a, b))
      .then((datos) => { if (activo) setCarga({ datos }) })
      .catch((problema: unknown) => {
        if (activo) setCarga({ error: mensajeDe(problema, 'No pudimos comparar las constancias.') })
      })
    return () => {
      activo = false
    }
  }, [conSesion, casoId, a, b, misma])

  if (!constanciaA || !constanciaB) return null
  const opciones = hermanas(constancias, constanciaA)

  let cuerpo
  if (misma) {
    cuerpo = <p className="m-0 text-sm text-slate-700" role="status">Elegí dos constancias distintas para compararlas.</p>
  } else if (carga === 'cargando') {
    cuerpo = <p className="m-0 text-sm text-slate-700" role="status">Comparando las dos constancias…</p>
  } else if ('error' in carga) {
    cuerpo = <p className="callout-banner is-danger m-0" role="alert">No se pudo comparar: {carga.error}</p>
  } else {
    const d = carga.datos
    const iguales = d.solicitud.igual && d.respuesta.igual
    cuerpo = (
      <>
        <p role="status" className="m-0 text-sm text-slate-700">
          {iguales ? 'Las dos constancias calcularon lo mismo y dan lo mismo.' : 'Estas son las diferencias de B respecto de A, como las informa el servidor.'}
        </p>
        <VistaDiferencias motor={d.motor} datos={d.datos} solicitud={d.solicitud} respuesta={d.respuesta}
          rotulos={{ a: 'Constancia A', b: 'Constancia B' }} idTitulo={`${ids}-c`} />
      </>
    )
  }

  return (
    <MarcoDePanel titulo={`Comparación de ${calculoLabels[constanciaA.calculo].toLowerCase()}`} onCerrar={onCerrar}>
      <div className="cuenta-corriente-eleccion">
        <label className="grid gap-1 text-sm font-semibold text-slate-800">
          Constancia A
          <div className="campo-desplegable">
            <select value={a} onChange={(evento) => onElegir(evento.target.value, b)}
              className="wizard-control min-h-11 w-full min-w-0 rounded-md border px-3 py-2 text-sm font-normal text-slate-950">
              {opciones.map((c) => <option key={c.id} value={c.id}>{rotuloDe(c)}</option>)}
            </select>
            <ChevronDown aria-hidden="true" size={17} className="campo-desplegable-chevron" />
          </div>
        </label>
        <label className="grid gap-1 text-sm font-semibold text-slate-800">
          Constancia B
          <div className="campo-desplegable">
            <select value={b} onChange={(evento) => onElegir(a, evento.target.value)}
              className="wizard-control min-h-11 w-full min-w-0 rounded-md border px-3 py-2 text-sm font-normal text-slate-950">
              {opciones.map((c) => <option key={c.id} value={c.id}>{rotuloDe(c)}</option>)}
            </select>
            <ChevronDown aria-hidden="true" size={17} className="campo-desplegable-chevron" />
          </div>
        </label>
      </div>
      <p className="m-0 text-xs text-slate-600">
        A: {quien(constanciaA)}, datos de {formatPeriodo(constanciaA.version_datos)}, motor {constanciaA.version_motor}.
        {' '}B: {quien(constanciaB)}, datos de {formatPeriodo(constanciaB.version_datos)}, motor {constanciaB.version_motor}.
      </p>
      {cuerpo}
    </MarcoDePanel>
  )
}
