import { useRef, useState, type ChangeEvent } from 'react'
import { useNavigate } from 'react-router'
import { FileJson } from 'lucide-react'
import type { components } from '../../api/schema'
import { CalculatingState } from '../../components/ui/StateIllustration'
import type { DatoRechazado } from '../../lib/erroresDelMotor'
import { showToast } from '../../lib/toast'
import { navigateWithTransition } from '../../lib/viewTransition'
import { useEmpezarCaso } from '../casos/caseActions'
import { calculateInitial, type InitialCalculation } from '../haber-inicial/initialCalculation'

type Request = components['schemas']['HaberInicialSolicitud']

function readText(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    reader.readAsText(file)
  })
}

/** Lo mínimo para reconocer una solicitud de haber inicial; el resto lo valida la API. */
function looksLikeRequest(value: unknown): value is Request {
  if (!value || typeof value !== 'object') return false
  const request = value as Record<string, unknown>
  return typeof request.prestacion === 'string' && Array.isArray(request.servicios) && typeof request.afiliado === 'object'
}

/** Un archivo muy roto puede traer cientos de rechazos: con los primeros alcanza para saber qué revisar. */
const RECHAZOS_A_LA_VISTA = 5

/** Abre el JSON que se descarga en la revisión de la carga, lo calcula y muestra el resultado. */
export function AbrirSolicitud({ onCalculated }: { onCalculated: (calculation: InitialCalculation) => void }) {
  const navigate = useNavigate()
  const empezarCaso = useEmpezarCaso()
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [rechazados, setRechazados] = useState<{ archivo: string; datos: DatoRechazado[] }>()

  async function open(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setError('')
    setRechazados(undefined)
    let body: unknown
    try {
      body = JSON.parse(await readText(file))
    } catch {
      setError(`«${file.name}» no se puede leer. Tiene que ser una solicitud descargada desde Iusia.`)
      return
    }
    if (!looksLikeRequest(body)) {
      setError(`«${file.name}» no parece una solicitud de haber inicial descargada desde Iusia.`)
      return
    }
    setBusy(true)
    try {
      const response = await calculateInitial(body, false)
      const calculation = 'calculation' in response ? response.calculation : undefined
      if (!calculation) {
        const apiError = 'error' in response ? response.error : undefined
        // Aparte, para no sumarlo a lo primero que carga la aplicación.
        const { datosRechazados, mensajeLegible } = await import('../../lib/erroresDelMotor')
        const datos = datosRechazados(apiError)
        if (datos.length > 0) setRechazados({ archivo: file.name, datos })
        else setError(apiError ? mensajeLegible(apiError.mensaje) : 'No se pudo calcular esa solicitud.')
        return
      }
      // El archivo es otro caso: antes su resultado quedaba dentro del que estaba abierto (E1-07).
      if (!(await empezarCaso())) return
      onCalculated(calculation)
      showToast(`Solicitud abierta: ${file.name}`)
      navigateWithTransition((to) => void navigate(to), '/inicio', '/haber-inicial')
    } catch {
      setError('No pudimos comunicarnos con el servidor de cálculo. Volvé a elegir el archivo en un momento.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <button type="button" className="boton-texto inicio-abrir" onClick={() => input.current?.click()} disabled={busy}>
        <FileJson aria-hidden="true" size={17} strokeWidth={1.75} />
        <span>Abrir solicitud descargada</span>
      </button>
      <input ref={input} type="file" accept="application/json,.json" className="visually-hidden" tabIndex={-1} aria-hidden="true" onChange={(event) => void open(event)} />
      {busy && <CalculatingState label="Calculando la solicitud…" />}
      {error && <p role="alert" className="callout-banner is-danger m-0 basis-full">{error}</p>}
      {rechazados && (
        <div role="alert" className="callout-banner is-danger m-0 grid basis-full gap-1.5">
          <p className="m-0">
            No se puede calcular con {rechazados.datos.length === 1 ? 'un dato' : `${rechazados.datos.length} datos`} de «{rechazados.archivo}».
            {' '}{rechazados.datos.length === 1 ? 'Corregilo' : 'Corregilos'} en el archivo y volvé a abrirlo.
          </p>
          <ul className="rechazos">
            {rechazados.datos.slice(0, RECHAZOS_A_LA_VISTA).map(({ campo, nombre, problema }) => (
              <li key={campo}><span><strong>{nombre}</strong>: {problema}</span></li>
            ))}
          </ul>
          {rechazados.datos.length > RECHAZOS_A_LA_VISTA && <p className="m-0">Y {rechazados.datos.length - RECHAZOS_A_LA_VISTA} más.</p>}
        </div>
      )}
    </>
  )
}
