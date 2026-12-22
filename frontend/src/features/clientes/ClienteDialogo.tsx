import { useState, type FormEvent, type HTMLInputTypeAttribute } from 'react'
import { ContactRound } from 'lucide-react'
import { Dialogo } from '../../components/ui/Dialogo'
import { useSession } from '../../lib/casos/session'
import type { CambiosDelCliente, Cliente, ClienteResumen } from '../../lib/casos/types'
import { formatCuil, homonimos, problemaDelCuil, soloNumeros } from './cuil'

type Campos = Record<'nombre' | 'cuil' | 'telefono' | 'correo' | 'nota', string>

function Campo({ id, rotulo, valor, onCambio, problema, type = 'text', opcional = true, max }: {
  id: string; rotulo: string; valor: string; onCambio: (valor: string) => void; problema?: string
  type?: HTMLInputTypeAttribute; opcional?: boolean; max: number
}) {
  return (
    <div className="grid content-start gap-1 text-sm font-semibold text-slate-800">
      <label htmlFor={id}>{rotulo}{opcional && <span className="font-normal text-slate-600"> (opcional)</span>}</label>
      <input id={id} type={type} value={valor} maxLength={max} required={!opcional} autoComplete="off" inputMode={id === 'cliente-cuil' ? 'numeric' : undefined}
        aria-invalid={Boolean(problema)} aria-describedby={problema ? `${id}-problema` : undefined} onChange={(event) => onCambio(event.target.value)}
        className="wizard-control min-h-11 min-w-0 rounded-md border px-3 py-2 text-base font-normal text-slate-950" />
      {problema && <span id={`${id}-problema`} className="text-sm font-normal text-rose-800">{problema}</span>}
    </div>
  )
}

/**
 * Alta y edición de un cliente (T-201). Avisa si ya hay alguien que se llama igual, sin impedirlo: puede ser otra
 * persona. Un CUIL repetido sí se rechaza, y dice de quién es.
 */
export function ClienteDialogo({ cliente, clientes, onListo, onClose }: {
  cliente?: Cliente
  clientes: ClienteResumen[]
  onListo: (cliente: Cliente) => void
  onClose: () => void
}) {
  const { conSesion } = useSession()
  const [campos, setCampos] = useState<Campos>({
    nombre: cliente?.nombre ?? '', cuil: cliente?.cuil ? formatCuil(cliente.cuil) : '',
    telefono: cliente?.telefono ?? '', correo: cliente?.correo ?? '', nota: cliente?.nota ?? '',
  })
  const [problemas, setProblemas] = useState<Partial<Campos>>({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const iguales = homonimos(clientes, campos.nombre, cliente?.id)

  const cambiar = (campo: keyof Campos) => (valor: string) => {
    setCampos((antes) => ({ ...antes, [campo]: valor }))
    setProblemas((antes) => ({ ...antes, [campo]: undefined }))
    setError('')
  }

  function revisar(): Partial<Campos> {
    const cuil = soloNumeros(campos.cuil)
    const dueno = clientes.find((otro) => otro.id !== cliente?.id && otro.cuil === cuil)
    return {
      ...(campos.nombre.trim() ? {} : { nombre: 'Escribí el nombre del cliente.' }),
      ...(!cuil ? {} : problemaDelCuil(cuil) ? { cuil: problemaDelCuil(cuil) } : dueno ? { cuil: `Ese CUIL ya es de ${dueno.nombre}.` } : {}),
      ...(!campos.correo.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(campos.correo.trim()) ? {} : { correo: 'Revisá el correo: falta algo.' }),
    }
  }

  async function guardar(event: FormEvent<HTMLFormElement>, cerrar: () => void) {
    event.preventDefault()
    if (busy) return
    const encontrados = revisar()
    setProblemas(encontrados)
    const primero = Object.keys(encontrados)[0]
    if (primero) return document.getElementById(`cliente-${primero}`)?.focus()
    const escrito = { ...campos, cuil: soloNumeros(campos.cuil) }
    const datos = Object.fromEntries(Object.entries(escrito).map(([campo, valor]) => [campo, valor.trim() || null])) as Record<keyof Campos, string | null>
    setBusy(true)
    try {
      const listo = await conSesion((repo) => {
        if (!cliente) {
          return repo.clientes.crear({ ...Object.fromEntries(Object.entries(datos).filter(([, valor]) => valor !== null)), nombre: campos.nombre.trim() })
        }
        const cambios = Object.fromEntries(
          Object.entries(datos).filter(([campo, valor]) => valor !== (cliente[campo as keyof Campos] ?? null)),
        ) as CambiosDelCliente
        return Object.keys(cambios).length ? repo.clientes.modificar(cliente.id, { cambios, version: cliente.version }) : Promise.resolve(cliente)
      })
      onListo(listo)
      cerrar()
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'No pudimos guardar el cliente.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialogo id="cliente" ancho onClose={onClose}>
      {(cerrar) => (
        <form method="dialog" noValidate className="grid gap-4" onSubmit={(event) => void guardar(event, cerrar)}>
          <div className="flex items-center gap-2.5">
            <span className="surface-icon"><ContactRound aria-hidden="true" size={18} strokeWidth={1.75} /></span>
            <h2 id="cliente-titulo" className="surface-heading m-0">{cliente ? 'Editar cliente' : 'Nuevo cliente'}</h2>
          </div>
          <p id="cliente-detalle" className="m-0 text-sm text-slate-700">
            Solo el nombre es obligatorio. El CUIL, el teléfono, el correo y la nota se guardan cifrados.
          </p>
          <Campo id="cliente-nombre" rotulo="Nombre" opcional={false} max={200} valor={campos.nombre} onCambio={cambiar('nombre')} problema={problemas.nombre} />
          {iguales.length > 0 && (
            <p role="status" className="callout-banner is-warning m-0">
              Ya hay {iguales.length === 1 ? 'un cliente' : `${iguales.length} clientes`} con este nombre
              {iguales.some(({ cuil }) => cuil) && <> (CUIL {iguales.flatMap(({ cuil }) => cuil ? [formatCuil(cuil)] : []).join(', ')})</>}. Si es la misma persona, no hace falta otro.
            </p>
          )}
          <div className="cliente-campos">
            <Campo id="cliente-cuil" rotulo="CUIL" max={20} valor={campos.cuil} onCambio={cambiar('cuil')} problema={problemas.cuil} />
            <Campo id="cliente-telefono" rotulo="Teléfono" type="tel" max={60} valor={campos.telefono} onCambio={cambiar('telefono')} />
          </div>
          <Campo id="cliente-correo" rotulo="Correo" type="email" max={254} valor={campos.correo} onCambio={cambiar('correo')} problema={problemas.correo} />
          <label className="grid gap-1 text-sm font-semibold text-slate-800" htmlFor="cliente-nota">
            <span>Nota <span className="font-normal text-slate-600">(opcional)</span></span>
            <textarea id="cliente-nota" rows={3} maxLength={1000} value={campos.nota} onChange={(event) => cambiar('nota')(event.target.value)}
              className="wizard-control rounded-md border px-3 py-2 text-base font-normal text-slate-950" />
          </label>
          {error && <p role="alert" className="callout-banner is-danger m-0">{error}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" className="inicio-secundario" onClick={cerrar}>Cancelar</button>
            <button type="submit" className="inicio-primario" aria-disabled={busy}>{busy ? 'Guardando…' : cliente ? 'Guardar cambios' : 'Crear cliente'}</button>
          </div>
        </form>
      )}
    </Dialogo>
  )
}
