import { useState } from 'react'
import type { components } from '../../api/schema'
import { StatusPill, type StatusTone } from '../../components/ui/StatusPill'
import { formatPeriodo } from '../../lib/format'
import {
  cambioDeTabla, cambiosDeValores, claveDe, formatDiferencia, formatDiferenciaDePaso, formatValor, formatValorDePaso, nombreDeRuta, tipoDeCambio,
} from './diferencias'

type S = components['schemas']
type CambioCampo = S['CambioCampo']

/** Los nombres de las dos columnas: «Constancia A» y «Constancia B», o «Sellada» y «Hoy». */
export interface Rotulos {
  a: string
  b: string
}

const tonos: Record<CambioCampo['tipo'], StatusTone> = { agregado: 'ink', quitado: 'prescribed', cambiado: 'warning' }
const MESES_VISIBLES = 12
const LARGO_DE_UNA_LINEA = 28

function Tipo({ tipo }: { tipo: CambioCampo['tipo'] }) {
  return <StatusPill tone={tonos[tipo]}>{tipoDeCambio[tipo]}</StatusPill>
}

function plural(cantidad: number, singular: string, varios: string) {
  return `${cantidad} ${cantidad === 1 ? singular : varios}`
}

/** Un valor en su celda: los números a la derecha y en una línea; un texto largo, a la izquierda y cortado. */
function Valor({ valor, clave }: { valor: unknown; clave: string }) {
  const texto = formatValor(valor, clave)
  const largo = texto.length > LARGO_DE_UNA_LINEA
  return <td className={`tabular-amount diferencias-valor ${largo ? 'is-texto text-start' : 'text-end'}`}>{texto}</td>
}

/** Los elementos que aparecen o desaparecen de una lista de textos, como las advertencias del motor. */
function ListasDeTextos({ campos }: { campos: CambioCampo[] }) {
  const listas = new Map<string, CambioCampo[]>()
  for (const campo of campos) listas.set(campo.ruta, [...(listas.get(campo.ruta) ?? []), campo])
  return (
    <>
      {[...listas].map(([ruta, cambios]) => (
        <div key={ruta} className="grid gap-2">
          <h5 className="diferencias-subtitulo">{nombreDeRuta(ruta)}</h5>
          <ul className="diferencias-textos m-0 p-0">
            {cambios.map((campo, indice) => (
              <li key={indice} data-tipo={campo.tipo}>
                <StatusPill tone={tonos[campo.tipo]}>{campo.tipo === 'agregado' ? 'Ahora dice' : 'Ya no dice'}</StatusPill>
                <span>{String(campo.tipo === 'agregado' ? campo.despues : campo.antes)}</span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </>
  )
}

/** Una fila por dato que cambia: el nombre, los dos valores y la diferencia que informó la API. */
function TablaDeCampos({ titulo, campos, rotulos }: { titulo: string; campos: CambioCampo[]; rotulos: Rotulos }) {
  return (
    <div className="data-table-wrap diferencias-tabla" role="region" aria-label={titulo} tabIndex={0}>
      <table className="data-table">
        <caption className="sr-only">{titulo}</caption>
        <thead>
          <tr>
            <th scope="col" className="text-start">Dato</th>
            <th scope="col" className="text-end">{rotulos.a}</th>
            <th scope="col" className="text-end">{rotulos.b}</th>
            <th scope="col" className="text-end">Diferencia</th>
          </tr>
        </thead>
        <tbody>
          {campos.map((campo, indice) => {
            const clave = claveDe(campo.ruta)
            return (
              <tr key={`${campo.ruta}-${indice}`} data-tipo={campo.tipo}>
                <th scope="row" className="text-start font-medium">
                  <span className="diferencias-dato">
                    {nombreDeRuta(campo.ruta)}
                    {campo.tipo !== 'cambiado' && <Tipo tipo={campo.tipo} />}
                  </span>
                </th>
                <Valor valor={campo.tipo === 'agregado' ? null : campo.antes} clave={clave} />
                <Valor valor={campo.tipo === 'quitado' ? null : campo.despues} clave={clave} />
                <td className="text-end tabular-amount font-medium whitespace-nowrap">{campo.diferencia ? formatDiferencia(campo.diferencia, clave) : '—'}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function Pasos({ pasos, iguales, rotulos }: { pasos: S['CambioPaso'][]; iguales: number; rotulos: Rotulos }) {
  return (
    <div className="grid gap-2">
      <h5 className="diferencias-subtitulo">Paso a paso</h5>
      <p className="m-0 text-sm text-slate-700">
        {pasos.length === 0 ? 'Todos los pasos de la trazabilidad son iguales.' : `${plural(pasos.length, 'paso cambia', 'pasos cambian')}; ${plural(iguales, 'queda igual', 'quedan iguales')}.`}
      </p>
      {pasos.length > 0 && (
        <ol className="diferencias-pasos m-0 p-0">
          {pasos.map((paso, indice) => {
            const unidad = (paso.despues ?? paso.antes)?.unidad ?? 'texto'
            const formula = paso.campos.includes('formula')
            const norma = paso.campos.includes('norma')
            const valores = paso.tipo === 'cambiado' && paso.campos.includes('insumos') ? cambiosDeValores(paso.antes, paso.despues, rotulos) : undefined
            return (
              <li key={`${paso.paso}-${indice}`}>
                <div className="diferencias-paso-cabecera">
                  <span className="font-semibold text-slate-950">{paso.paso}</span>
                  <Tipo tipo={paso.tipo} />
                </div>
                <dl className="diferencias-paso-valores">
                  <div><dt>{rotulos.a}</dt><dd className="tabular-amount">{paso.antes ? formatValorDePaso(paso.antes.valor, paso.antes.unidad) : '—'}</dd></div>
                  <div><dt>{rotulos.b}</dt><dd className="tabular-amount">{paso.despues ? formatValorDePaso(paso.despues.valor, paso.despues.unidad) : '—'}</dd></div>
                  {paso.diferencia && <div><dt>Diferencia</dt><dd className="tabular-amount font-medium">{formatDiferenciaDePaso(paso.diferencia, unidad)}</dd></div>}
                </dl>
                {paso.tipo === 'cambiado' && (formula || norma) && (
                  <dl className="diferencias-paso-textos">
                    {formula && <><dt>Fórmula · {rotulos.a}</dt><dd>{paso.antes?.formula}</dd><dt>Fórmula · {rotulos.b}</dt><dd>{paso.despues?.formula}</dd></>}
                    {norma && <><dt>Norma · {rotulos.a}</dt><dd>{paso.antes?.norma}</dd><dt>Norma · {rotulos.b}</dt><dd>{paso.despues?.norma}</dd></>}
                  </dl>
                )}
                {valores && <p className="m-0 text-sm text-slate-700">{valores}</p>}
                {paso.tipo !== 'cambiado' && (
                  <p className="m-0 text-sm text-slate-700">{(paso.despues ?? paso.antes)?.formula} · {(paso.despues ?? paso.antes)?.norma}</p>
                )}
              </li>
            )
          })}
        </ol>
      )}
    </div>
  )
}

function Meses({ meses, iguales, rotulos }: { meses: S['CambioMes'][]; iguales: number; rotulos: Rotulos }) {
  const [todos, setTodos] = useState(false)
  const visibles = todos ? meses : meses.slice(0, MESES_VISIBLES)
  const titulo = 'Meses que cambian'
  return (
    <div className="grid gap-2">
      <h5 className="diferencias-subtitulo">Mes por mes</h5>
      <p className="m-0 text-sm text-slate-700">
        {meses.length === 0 ? 'Todos los meses son iguales.' : `${plural(meses.length, 'mes cambia', 'meses cambian')}; ${plural(iguales, 'queda igual', 'quedan iguales')}.`}
      </p>
      {meses.length > 0 && (
        <div className="data-table-wrap diferencias-tabla" role="region" aria-label={titulo} tabIndex={0}>
          <table className="data-table diferencias-meses">
            <caption className="sr-only">{titulo}</caption>
            <thead>
              <tr>
                <th scope="col" className="text-start">Período</th>
                <th scope="col" className="text-start">Dato</th>
                <th scope="col" className="text-end">{rotulos.a}</th>
                <th scope="col" className="text-end">{rotulos.b}</th>
                <th scope="col" className="text-end">Diferencia</th>
              </tr>
            </thead>
            {visibles.map((mes) => (
              <tbody key={mes.periodo} data-tipo={mes.tipo}>
                {mes.campos.map((campo, indice) => {
                  const clave = claveDe(campo.ruta)
                  return (
                    <tr key={`${campo.ruta}-${indice}`}>
                      {indice === 0 && (
                        <th scope="rowgroup" rowSpan={mes.campos.length} className="text-start align-top font-medium whitespace-nowrap">
                          <span className="diferencias-dato">{formatPeriodo(mes.periodo)}{mes.tipo !== 'cambiado' && <Tipo tipo={mes.tipo} />}</span>
                        </th>
                      )}
                      <td className="text-start">{nombreDeRuta(campo.ruta)}</td>
                      <Valor valor={campo.tipo === 'agregado' ? null : campo.antes} clave={clave} />
                      <Valor valor={campo.tipo === 'quitado' ? null : campo.despues} clave={clave} />
                      <td className="text-end tabular-amount font-medium whitespace-nowrap">{campo.diferencia ? formatDiferencia(campo.diferencia, clave) : '—'}</td>
                    </tr>
                  )
                })}
              </tbody>
            ))}
          </table>
        </div>
      )}
      {meses.length > MESES_VISIBLES && (
        <button type="button" className="inicio-secundario justify-self-start" aria-expanded={todos} onClick={() => setTodos(!todos)}>
          {todos ? `Ver los primeros ${MESES_VISIBLES}` : `Ver los ${meses.length} meses que cambian`}
        </button>
      )}
    </div>
  )
}

function Datos({ datos, rotulos }: { datos: S['DiferenciasDatos']; rotulos: Rotulos }) {
  if (datos.igual) return <p className="m-0 text-sm text-slate-700">Los mismos datos oficiales: las dos huellas coinciden.</p>
  if (!datos.conocidas) {
    return <p className="m-0 text-sm text-slate-700">Los datos oficiales cambiaron, pero el servidor no registró qué tablas: una de las constancias es anterior a esta función.</p>
  }
  const describir = (tabla: S['TablaDeDatos'] | null) => tabla ? `${plural(tabla.filas, 'fila', 'filas')}${tabla.hasta ? `, hasta ${formatValor(tabla.hasta)}` : ''}` : '—'
  const titulo = 'Tablas oficiales que cambiaron'
  return (
    <div className="data-table-wrap diferencias-tabla" role="region" aria-label={titulo} tabIndex={0}>
      <table className="data-table">
        <caption className="sr-only">{titulo}</caption>
        <thead>
          <tr>
            <th scope="col" className="text-start">Tabla</th>
            <th scope="col" className="text-start">{rotulos.a}</th>
            <th scope="col" className="text-start">{rotulos.b}</th>
          </tr>
        </thead>
        <tbody>
          {datos.tablas.map((tabla) => (
            <tr key={tabla.archivo}>
              <th scope="row" className="text-start font-medium">
                <span className="diferencias-dato"><span className="font-mono">{tabla.archivo}</span><StatusPill tone="warning">{cambioDeTabla[tabla.cambio]}</StatusPill></span>
              </th>
              <td className="text-start">{describir(tabla.antes)}</td>
              <td className="text-start">{describir(tabla.despues)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/**
 * Qué cambia entre dos cálculos sellados (contrato T-61, DESIGN.md §11.4): el total arriba y, debajo, la solicitud,
 * los datos y el motor, y el resultado campo por campo, paso por paso y mes por mes. Todas las cifras y diferencias
 * son las de la API; acá solo se nombran y se ordenan.
 */
export function VistaDiferencias({ motor, datos, solicitud, respuesta, rotulos, idTitulo }: {
  motor: S['DiferenciasMotor']
  datos: S['DiferenciasDatos']
  solicitud?: S['DiferenciasSolicitud']
  respuesta: S['DiferenciasRespuesta']
  rotulos: Rotulos
  /** Prefijo de los ids de los títulos, único en la pantalla. */
  idTitulo: string
}) {
  const total = respuesta.total
  const enLista = (campo: CambioCampo) => campo.ruta.endsWith('[]')
  const campos = respuesta.campos.filter((campo) => campo.ruta !== total?.ruta && !enLista(campo))
  const textos = respuesta.campos.filter(enLista)
  const tablas = datos.tablas.length
  return (
    <div className="grid gap-5">
      <dl className="diferencias-resumen">
        {total && (
          <div className="diferencias-resumen-total">
            <dt>{nombreDeRuta(total.ruta)}</dt>
            <dd>
              <span className="tabular-amount">{formatValor(total.antes)}</span>
              <span aria-hidden="true"> → </span><span className="sr-only"> pasa a </span>
              <span className="tabular-amount font-semibold">{formatValor(total.despues)}</span>
              <span className="diferencias-resumen-diferencia tabular-amount">
                {total.diferencia === '0.00' || total.diferencia === '-0.00' ? 'sin diferencia' : formatDiferencia(total.diferencia)}
              </span>
            </dd>
          </div>
        )}
        {solicitud && (
          <div>
            <dt>Solicitud</dt>
            <dd>{solicitud.igual ? 'La misma' : `Cambia en ${plural(solicitud.campos.length, 'dato', 'datos')}`}</dd>
          </div>
        )}
        <div>
          <dt>Datos oficiales</dt>
          <dd>{datos.igual ? 'Los mismos' : datos.conocidas ? `Cambiaron ${plural(tablas, 'tabla', 'tablas')}` : 'Cambiaron'}</dd>
        </div>
        <div>
          <dt>Motor</dt>
          <dd>{motor.igual ? `${motor.antes} en las dos` : `${motor.antes} → ${motor.despues}`}</dd>
        </div>
      </dl>

      {solicitud && (
        <section aria-labelledby={`${idTitulo}-solicitud`} className="grid gap-2">
          <h4 id={`${idTitulo}-solicitud`} className="diferencias-titulo">La solicitud</h4>
          {solicitud.igual
            ? <p className="m-0 text-sm text-slate-700">Las dos constancias calcularon la misma solicitud.</p>
            : <TablaDeCampos titulo="Datos de la solicitud que cambian" campos={solicitud.campos.filter((campo) => !enLista(campo))} rotulos={rotulos} />}
          {!solicitud.igual && <ListasDeTextos campos={solicitud.campos.filter(enLista)} />}
        </section>
      )}

      <section aria-labelledby={`${idTitulo}-datos`} className="grid gap-2">
        <h4 id={`${idTitulo}-datos`} className="diferencias-titulo">Los datos oficiales y el motor</h4>
        <Datos datos={datos} rotulos={rotulos} />
        <p className="m-0 text-sm text-slate-700">
          {motor.igual ? `El mismo motor de cálculo, versión ${motor.antes}.` : `El motor de cálculo pasó de la versión ${motor.antes} a la ${motor.despues}.`}
        </p>
      </section>

      <section aria-labelledby={`${idTitulo}-resultado`} className="grid gap-4">
        <h4 id={`${idTitulo}-resultado`} className="diferencias-titulo">El resultado</h4>
        {respuesta.igual
          ? <p className="m-0 text-sm text-slate-700">El resultado es el mismo, al centavo: las dos respuestas tienen la misma huella.</p>
          : (
            <>
              {campos.length > 0 && <TablaDeCampos titulo="Datos del resultado que cambian" campos={campos} rotulos={rotulos} />}
              {textos.length > 0 && <ListasDeTextos campos={textos} />}
              <Pasos pasos={respuesta.pasos} iguales={respuesta.pasos_iguales} rotulos={rotulos} />
              {(respuesta.meses.length > 0 || respuesta.meses_iguales > 0) && <Meses meses={respuesta.meses} iguales={respuesta.meses_iguales} rotulos={rotulos} />}
            </>
          )}
      </section>
    </div>
  )
}
