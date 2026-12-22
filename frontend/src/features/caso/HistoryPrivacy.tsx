import { LockKeyhole } from 'lucide-react'
import { casosModo } from '../../lib/casos'

const conCuenta = casosModo === 'api'

export function HistoryPrivacyHelp({ id, dragging, soloRemuneraciones }: {
  id: string
  dragging: boolean
  soloRemuneraciones: boolean
}) {
  return (
    <>
      <div id={id} className="grid gap-1 text-sm text-slate-700">
        <p className="m-0">
          {dragging ? 'Soltá el archivo para leerlo.' : 'Arrastrá el PDF de Mi ANSES o fotos de sus páginas (JPG, PNG o WebP).'}
        </p>
        <p className="m-0">
          <strong>El archivo se lee en tu navegador.</strong> Iusia no sube el original.
          {conCuenta
            ? ' Al confirmar, el autoguardado puede enviar los datos elegidos al servidor de Iusia.'
            : ' En esta demostración, el borrador queda en la memoria de la pestaña.'}
        </p>
      </div>
      <details className="mt-1 min-w-0 text-sm text-slate-700">
        <summary className="cursor-pointer font-semibold text-link">¿Qué datos se guardan?</summary>
        <div className="mt-2 grid max-w-prose gap-2 text-start">
          <p className="m-0">
            El navegador descarga las herramientas de lectura. Podés cancelar o descartar la lectura sin agregar datos al caso.
          </p>
          <p className="m-0">
            {soloRemuneraciones
              ? 'Solo se agregan las remuneraciones que marques.'
              : 'Podés elegir servicios, remuneraciones y fecha de cese. El nombre de la persona solo se usa como título si lo marcás. El importador no incorpora el CUIL ni el DNI.'}
          </p>
          <p className="m-0">
            {conCuenta
              ? 'El borrador incluye lo que ya tenía el caso. Los integrantes de tu estudio pueden ver los casos guardados, salvo los que reserves.'
              : 'Al recargar podés perder los cambios. Usá datos ficticios.'}
            {' '}Al calcular, Iusia envía al servidor los datos necesarios para el cálculo.
          </p>
          <a className="font-semibold text-link underline" target="_blank" rel="noreferrer"
            href="https://www.argentina.gob.ar/servicio/consultar-tu-historia-laboral">
            Cómo obtener la Historia Laboral en Mi ANSES
          </a>
        </div>
      </details>
    </>
  )
}

export function HistoryConfirmation({ id, soloRemuneraciones, conNombre }: {
  id: string
  soloRemuneraciones: boolean
  conNombre: boolean
}) {
  return (
    <p id={id} className="m-0 flex items-start gap-2 text-sm text-slate-700">
      <LockKeyhole aria-hidden="true" size={16} className="mt-0.5 shrink-0" />
      <span>
        {soloRemuneraciones ? 'Se agregarán solo las remuneraciones elegidas.' : 'Se agregarán solo los datos marcados.'}
        {conNombre && ' El nombre elegido quedará visible como título del caso.'}
        {conCuenta
          ? ' El borrador puede guardarse en el servidor de Iusia antes de calcular, sin pulsar «Guardar».'
          : ' En esta demostración, el borrador es temporal.'}
      </span>
    </p>
  )
}
