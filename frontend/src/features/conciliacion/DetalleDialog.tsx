import { Check, FileSearch, TriangleAlert, X } from 'lucide-react'
import { lazy, Suspense, useEffect, useId, useRef, useState } from 'react'
import { useVisor } from '../../components/documentos/useVisor'
import { VerEnElOriginal } from '../../components/documentos/VerEnElOriginal'
import type { Lectura } from '../../lib/documentos/useLectura'
import { formatDecimal, formatPeriodo } from '../../lib/format'
import { useDialogExit } from '../../lib/useDialogExit'
import { CaseInput, CaseSelect, secondaryButton } from '../caso/CaseFields'
import {
  camposDelDetalle, esImporte, tiposDelMes,
  type CampoDelDetalle, type DetalleBorrador, type FilaDelDetalle, type Procedencia,
} from './conciliacionDraft'
import { columnasPosibles, comoImporte, type Columna, type DetalleLeido } from './leerDetalle'

const VisorDeDocumento = lazy(() => import('../../components/documentos/VisorDeDocumento').then((m) => ({ default: m.VisorDeDocumento })))

const FILAS_A_LA_VISTA = 8

/**
 * Revisar el detalle del beneficio contra el original (E2-04): a la izquierda la página y a la derecha lo que se leyó.
 * Nada pasa al formulario hasta confirmar. Como ANSES no publica el formato, la persona dice qué es cada columna.
 */
export function DetalleDialog({ leido, lectura, avisos, mesesCargados, onUsar, onCerrar }: {
  leido: DetalleLeido
  lectura: Lectura
  avisos: readonly string[]
  /** Cuántos meses hay en el formulario: los del documento los reemplazan. */
  mesesCargados: number
  onUsar: (borrador: DetalleBorrador, meses: boolean) => void
  onCerrar: () => void
}) {
  const encontrados = (Object.keys(camposDelDetalle) as CampoDelDetalle[]).filter((campo) => leido.datos[campo])
  const [datos, setDatos] = useState(() => Object.fromEntries(encontrados.map((campo) => {
    const { valor } = leido.datos[campo]!
    return [campo, esImporte(campo) ? comoImporte(valor) : valor]
  })) as Partial<Record<CampoDelDetalle, string>>)
  const [columnas, setColumnas] = useState(leido.columnas)
  const [conMeses, setConMeses] = useState(true)
  const [todas, setTodas] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const titulo = useRef<HTMLHeadingElement>(null)
  const { closing, requestClose } = useDialogExit(dialog, onCerrar)
  const id = useId()
  const ancho = typeof window.matchMedia === 'function' && window.matchMedia('(min-width: 62rem)').matches
  const original = useVisor({ lineas: lectura.lineas, paginas: lectura.paginas }, ancho)

  useEffect(() => {
    const elemento = dialog.current
    if (!elemento) return
    if (typeof elemento.showModal === 'function') {
      if (!elemento.open) elemento.showModal()
    } else {
      elemento.setAttribute('open', '')
    }
    titulo.current?.focus()
  }, [])

  const columnaDe = (columna: Columna) => columnas.indexOf(columna)
  const repetida = (['remuneracion', 'coeficiente', 'actualizada'] as const)
    .find((columna) => columnas.filter((otra) => otra === columna).length > 1)
  const sinImporte = columnaDe('remuneracion') < 0 && columnaDe('actualizada') < 0
  const hayMeses = leido.filas.length > 0
  const problema = !hayMeses || !conMeses ? undefined
    : repetida ? `Hay dos columnas marcadas como «${columnasPosibles[repetida].toLowerCase()}». Dejá una sola.`
      : sinImporte ? 'Marcá al menos la columna de la remuneración o la de la actualizada.' : undefined
  const vistas = todas ? leido.filas : leido.filas.slice(0, FILAS_A_LA_VISTA)

  function usar() {
    const procedencias: DetalleBorrador['procedencias'] = {}
    const finales = {} as DetalleBorrador['datos']
    for (const campo of encontrados) {
      const leidoComo = leido.datos[campo]!
      const valor = datos[campo]?.trim() ?? ''
      if (!valor) continue
      finales[campo] = valor
      const intacto = valor === (esImporte(campo) ? comoImporte(leidoComo.valor) : leidoComo.valor)
      procedencias[campo] = { fuente: 'documento', pagina: leidoComo.page, ...(intacto ? {} : { corregido: true }) }
    }
    const valorDe = (valores: readonly string[], columna: Columna) => valores[columnaDe(columna)] ?? ''
    const meses = !conMeses ? [] : leido.filas.map((fila, i): FilaDelDetalle => {
      const remuneracion = valorDe(fila.valores, 'remuneracion')
      const actualizada = valorDe(fila.valores, 'actualizada')
      const procedencia: Procedencia = { fuente: 'documento', pagina: fila.page }
      return {
        id: i + 1, periodo: fila.periodo, tipo: fila.tipo,
        monto: remuneracion && comoImporte(remuneracion),
        coeficiente: valorDe(fila.valores, 'coeficiente'),
        actualizada: actualizada && comoImporte(actualizada),
        procedencia,
      }
    })
    onUsar({ datos: finales, procedencias, meses }, conMeses && hayMeses)
  }

  const lugar = (clave: string, nombre: string, { page, lineas }: { page: number; lineas: number[] }) => ({ id: clave, titulo: nombre, page, lineas })

  return (
    <dialog ref={dialog} className="historia-dialog" aria-labelledby={id + '-titulo'} data-visor={original.visor ? '' : undefined}
      data-closing={closing || undefined} onCancel={(event) => { event.preventDefault(); requestClose() }}>
      <div className="historia-dialog-shell">
        <header className="historia-dialog-header">
          <div className="flex items-start justify-between gap-3">
            <div className="grid gap-0.5">
              <h4 id={id + '-titulo'} ref={titulo} tabIndex={-1} className="m-0 text-lg font-bold text-slate-950">Revisar el detalle del beneficio</h4>
              <p className="m-0 text-sm text-slate-700">Compará cada dato con el original y corregí lo que esté mal leído. Hasta que confirmes, no cambia nada.</p>
            </div>
            <button type="button" className="historia-dialog-close" onClick={requestClose} aria-label="Cerrar sin usar los datos">
              <X aria-hidden="true" size={18} strokeWidth={1.9} />
            </button>
          </div>
          <div className="historia-toolbar">
            <button type="button" className="historia-ver-original" aria-pressed={Boolean(original.visor)} onClick={original.alternar}>
              <FileSearch aria-hidden="true" size={15} strokeWidth={1.9} /> {original.visor ? 'Ocultar el original' : 'Ver el original'}
            </button>
          </div>
        </header>

        <div className="historia-dialog-partes">
          {original.visor && (
            <Suspense fallback={<p role="status" className="visor-documento visor-aviso m-0">Abriendo el original…</p>}>
              <VisorDeDocumento paginas={lectura.paginas} pagina={original.visor.pagina} lugar={original.visor.lugar}
                enfocar={!ancho} onPagina={original.irA} onCerrar={original.cerrar} />
            </Suspense>
          )}
          <div className="historia-dialog-body recibo-cuerpo">
            {avisos.map((aviso) => <p key={aviso} className="historia-aviso m-0 text-sm" data-nivel="advertencia">{aviso}</p>)}

            {encontrados.length > 0 && (
              <section aria-labelledby={id + '-datos'} className="grid min-w-0 gap-2.5">
                <h5 id={id + '-datos'} className="m-0 text-sm font-bold text-slate-900">Datos encontrados</h5>
                <ul role="list" className="recibo-filas">
                  {encontrados.map((campo) => {
                    const nombre = camposDelDetalle[campo]
                    const dato = lugar(`d-${campo}`, nombre, leido.datos[campo]!)
                    return (
                      <li key={campo} className="recibo-fila conciliacion-leido" data-elegida={original.visor?.id === dato.id || undefined}
                        onFocus={() => original.seguir(dato)}>
                        <CaseInput id={`detalle-leido-${campo}`} label={nombre} value={datos[campo] ?? ''}
                          type={campo === 'fecha_cese' ? 'date' : campo === 'periodo_alta' ? 'month' : 'text'}
                          inputMode={esImporte(campo) ? 'decimal' : 'numeric'}
                          onChange={(valor) => setDatos((actual) => ({ ...actual, [campo]: valor }))} />
                        <VerEnElOriginal pagina={dato.page} elegido={original.visor?.id === dato.id} dato={nombre} onVer={original.verDato(dato)} />
                      </li>
                    )
                  })}
                </ul>
              </section>
            )}

            {hayMeses && (
              <section aria-labelledby={id + '-meses'} className="grid min-w-0 gap-2.5">
                <h5 id={id + '-meses'} className="m-0 text-sm font-bold text-slate-900">
                  Meses encontrados: {leido.filas.length}
                </h5>
                <p className="m-0 text-sm text-slate-700">
                  {leido.comprobadas
                    ? 'En la mayoría de los meses, la remuneración por el coeficiente da la actualizada. Confirmá qué es cada columna.'
                    : 'Con estos números no se puede comprobar qué es cada columna. Miralo en el original y elegilo.'}
                </p>
                <div className="grid min-w-0 gap-3 sm:grid-cols-3">
                  {columnas.map((columna, i) => (
                    <CaseSelect<Columna> key={i} id={`detalle-columna-${i}`} label={`Columna ${i + 1}`} options={columnasPosibles} value={columna}
                      hint={`Por ejemplo, ${formatDecimal(leido.filas[0].valores[i])}`}
                      onChange={(valor) => setColumnas((actual) => actual.map((otra, j) => (j === i ? valor : otra)))} />
                  ))}
                </div>
                <div className="data-table-wrap" role="region" aria-label="Meses leídos del documento" tabIndex={0}>
                  <table className="data-table is-compact conciliacion-leidos">
                    <thead>
                      <tr>
                        <th scope="col">Mes</th>
                        {columnas.map((columna, i) => <th key={i} scope="col" data-ignorada={columna === 'ignorar' || undefined}>{columnasPosibles[columna]}</th>)}
                        <th scope="col">Dónde</th>
                      </tr>
                    </thead>
                    <tbody>
                      {vistas.map((fila, i) => {
                        const dato = lugar(`m-${i}`, `Mes ${formatPeriodo(fila.periodo)}`, fila)
                        return (
                          <tr key={i} data-anchored={original.visor?.id === dato.id || undefined}>
                            <th scope="row" className="tabular-amount">
                              {formatPeriodo(fila.periodo)}
                              {fila.tipo === 'autonomo' && <span className="block text-xs font-normal">{tiposDelMes.autonomo}</span>}
                            </th>
                            {fila.valores.map((valor, j) => (
                              <td key={j} className="tabular-amount text-end" data-ignorada={columnas[j] === 'ignorar' || undefined}>{formatDecimal(valor)}</td>
                            ))}
                            <td>
                              <VerEnElOriginal pagina={dato.page} elegido={original.visor?.id === dato.id} dato={dato.titulo} onVer={original.verDato(dato)} />
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
                {leido.filas.length > FILAS_A_LA_VISTA && (
                  <button type="button" className={secondaryButton + ' justify-self-start'} aria-expanded={todas} onClick={() => setTodas(!todas)}>
                    {todas ? `Ver solo los primeros ${FILAS_A_LA_VISTA}` : `Ver los ${leido.filas.length} meses`}
                  </button>
                )}
                <label className="inline-flex min-h-9 items-center gap-2 text-sm font-semibold">
                  <input type="checkbox" className="size-4 accent-accent" checked={conMeses} onChange={(event) => setConMeses(event.target.checked)} />
                  {mesesCargados
                    ? `Reemplazar los ${mesesCargados === 1 ? '1 mes que ya está cargado' : `${mesesCargados} meses que ya están cargados`}`
                    : 'Usar también los meses'}
                </label>
              </section>
            )}
          </div>
        </div>

        <footer className="historia-dialog-footer grid gap-2.5">
          <div role="status" className="recibo-estado">
            {problema
              ? <p className="m-0 text-sm font-semibold text-rose-900"><TriangleAlert aria-hidden="true" size={14} className="recibo-alerta" />{problema}</p>
              : <p className="recibo-control m-0"><Check aria-hidden="true" size={15} /> El archivo queda en tu navegador. Con el caso se guardan los valores y la página de la que salieron.</p>}
          </div>
          <div className="historia-acciones justify-end">
            <button type="button" className={secondaryButton} onClick={requestClose}>Cancelar</button>
            <button type="button" className="inicio-primario" disabled={Boolean(problema) || (!encontrados.length && !(hayMeses && conMeses))} onClick={usar}>
              Usar estos datos
            </button>
          </div>
        </footer>
      </div>
    </dialog>
  )
}
