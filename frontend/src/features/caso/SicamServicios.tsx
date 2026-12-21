import { FileSpreadsheet } from 'lucide-react'
import { lazy, Suspense, useRef, useState } from 'react'
import { ARCHIVOS_ACEPTADOS, useLectura, type Lectura } from '../../lib/documentos/useLectura'
import type { PayInput, ServiceInput } from './caseDraft'
import { secondaryButton } from './CaseFields'

const DialogoSicam = lazy(() => import('./DialogoSicam').then((m) => ({ default: m.DialogoSicam })))

const lecturaVacia: Lectura = { lineas: [], paginas: [], problemas: [] }

export interface SicamProps {
  servicios: readonly ServiceInput[]
  remuneraciones: readonly PayInput[]
  disabled?: boolean
  onAgregar: (filas: ServiceInput[], resumen: string) => void
}

/**
 * Wrapper diferido para abrir el diálogo de SICAM cuando un archivo llega desde `HistoryDocumentInput`.
 * Mantiene todo el código de SICAM fuera del paquete principal.
 */
export function DialogoSicamLazy({
  lectura,
  servicios,
  remuneraciones,
  onAgregar,
  cerrar,
}: {
  lectura: Lectura
  servicios: readonly ServiceInput[]
  remuneraciones: readonly PayInput[]
  onAgregar: (filas: ServiceInput[], resumen: string) => void
  cerrar: (estado: string) => void
}) {
  return (
    <Suspense fallback={<p role="status" className="m-0 text-sm text-slate-700">Abriendo cotejo SICAM…</p>}>
      <DialogoSicam
        lecturaInicial={lectura}
        serviciosExistentes={servicios}
        remuneracionesExistentes={remuneraciones}
        onAgregar={onAgregar}
        cerrar={cerrar}
      />
    </Suspense>
  )
}

/**
 * E2-06 · Tarjeta compacta para cotejar Situación de Revista y Detalle de Deuda/Pagos de SICAM (ARCA).
 * La lectura ocurre 100 % en el navegador sin pedir claves ni subir archivos.
 */
export function SicamServicios({ servicios, remuneraciones, disabled, onAgregar }: SicamProps) {
  const [lectura, setLectura] = useState<Lectura>()
  const botonElegir = useRef<HTMLButtonElement>(null)
  const inputArchivo = useRef<HTMLInputElement>(null)
  const { leer, leyendo, mensaje, setMensaje, error, reintentar, cancelar, olvidar } = useLectura(setLectura)

  const cerrar = (estado: string) => {
    setLectura(undefined)
    olvidar()
    setMensaje(estado)
    botonElegir.current?.focus()
  }

  return (
    <section className="historia-compacta" aria-label="SICAM (autónomos y monotributo)">
      <span className="historia-compacta-icono"><FileSpreadsheet size={17} aria-hidden="true" /></span>
      <div className="grid min-w-0 gap-1">
        <h3 className="m-0 text-sm font-semibold text-slate-950">SICAM (autónomos y monotributo)</h3>
        <p className="m-0 text-xs text-slate-700">
          Cotejá Situación de Revista y Detalle de Deuda o Pagos. Se lee en este equipo sin claves ni subir archivos.
        </p>
        {mensaje && <span role="status" className="text-xs">{mensaje}</span>}
        {error && <span role="alert" className="text-sm text-danger">{error}</span>}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {leyendo ? (
          <button type="button" className={secondaryButton} onClick={cancelar}>Cancelar lectura</button>
        ) : (
          <>
            <input
              ref={inputArchivo}
              type="file"
              multiple
              className="hidden"
              tabIndex={-1}
              accept={ARCHIVOS_ACEPTADOS}
              aria-label="Archivos SICAM"
              onChange={(e) => {
                const archivos = Array.from(e.currentTarget.files ?? [])
                e.currentTarget.value = ''
                leer(archivos)
              }}
            />
            <button
              ref={botonElegir}
              type="button"
              className={secondaryButton}
              disabled={disabled}
              onClick={() => inputArchivo.current?.click()}
            >
              Elegir archivos SICAM
            </button>
            {reintentar && error && (
              <button type="button" className={secondaryButton} disabled={disabled} onClick={reintentar}>
                Reintentar
              </button>
            )}
            <button
              type="button"
              className="payment-ledger-ghost min-h-11"
              disabled={disabled}
              onClick={() => setLectura(lecturaVacia)}
            >
              Cargar SICAM a mano
            </button>
          </>
        )}
      </div>

      {lectura && (
        <DialogoSicamLazy
          lectura={lectura}
          servicios={servicios}
          remuneraciones={remuneraciones}
          onAgregar={onAgregar}
          cerrar={cerrar}
        />
      )}
    </section>
  )
}
