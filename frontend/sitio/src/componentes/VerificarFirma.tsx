import { ShieldAlert, ShieldCheck, ShieldQuestion } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { components } from '../../../src/api/schema'
import { firmaEnElNavegador } from '../../../src/features/verificacion/codigo'
import clavePublica from '../../../../contracts/ejemplos/clave-publica.json'
import constanciaDorada from '../../../../contracts/ejemplos/constancia.json'

type Constancia = components['schemas']['Constancia']
type ClavePublica = components['schemas']['ClavePublica']

const CONSTANCIA = constanciaDorada.value as Constancia
const CLAVE = clavePublica.value as ClavePublica

type Estado = 'listo' | 'comprobando' | 'valida' | 'invalida' | 'sin-soporte'

/** La huella con su último carácter cambiado por otro: alcanza un carácter para que la firma deje de corresponder. */
function alterar(huella: string) {
  const ultimo = huella.at(-1)
  return `${huella.slice(0, -1)}${ultimo === '0' ? '1' : '0'}`
}

const RESULTADOS: Record<Exclude<Estado, 'listo' | 'comprobando'>, { titulo: string; texto: string }> = {
  valida: {
    titulo: 'La firma es válida',
    texto: 'La firma Ed25519 corresponde a la huella del registro y a la clave pública: la constancia no se alteró desde que se emitió.',
  },
  invalida: {
    titulo: 'La firma no corresponde',
    texto: 'Con un solo carácter cambiado en la huella, la misma firma ya no la respalda: así se detecta una constancia alterada.',
  },
  'sin-soporte': {
    titulo: 'Este navegador no sabe comprobar Ed25519',
    texto: 'La comprobación usa WebCrypto, en el navegador. Probá con una versión reciente de Chrome, Edge, Firefox o Safari.',
  },
}

/**
 * La comprobación de la firma de la constancia de ejemplo, en el navegador (DESIGN.md §11.17): la misma cuenta que
 * hace la verificación pública de la plataforma (`firmaEnElNavegador`), con la clave pública de ejemplo del contrato.
 * Es una isla (`client:visible`): sin JavaScript, el botón queda deshabilitado y la página lo explica.
 */
export function VerificarFirma() {
  const [listo, setListo] = useState(false)
  const [alterada, setAlterada] = useState(false)
  const [estado, setEstado] = useState<Estado>('listo')
  useEffect(() => setListo(true), [])

  const huella = alterada ? alterar(CONSTANCIA.huella_registro) : CONSTANCIA.huella_registro

  async function comprobar() {
    setEstado('comprobando')
    const valida = await firmaEnElNavegador({ huella_registro: huella, firma: CONSTANCIA.firma }, CLAVE)
    setEstado(valida === null ? 'sin-soporte' : valida ? 'valida' : 'invalida')
  }

  const resultado = estado === 'listo' || estado === 'comprobando' ? null : RESULTADOS[estado]
  const Icono = estado === 'valida' ? ShieldCheck : estado === 'invalida' ? ShieldAlert : ShieldQuestion

  return (
    <div className="sitio-firma" data-bloque="firma" data-estado={estado}>
      <dl className="sitio-firma-datos">
        <div>
          <dt>Huella del registro</dt>
          <dd><code data-alterada={alterada || undefined}>{huella}</code></dd>
        </div>
        <div>
          <dt>Firma</dt>
          <dd><code>{CONSTANCIA.firma}</code></dd>
        </div>
        <div>
          <dt>Clave pública de ejemplo</dt>
          <dd><code>{CLAVE.clave}</code></dd>
        </div>
      </dl>

      <div className="sitio-firma-acciones">
        <button type="button" className="landing-cta is-papel" disabled={!listo || estado === 'comprobando'} onClick={() => void comprobar()}>
          {estado === 'comprobando' ? 'Comprobando…' : 'Comprobar la firma'}
        </button>
        <label className="sitio-firma-alterar">
          <input type="checkbox" checked={alterada} disabled={!listo}
            onChange={(evento) => { setAlterada(evento.target.checked); setEstado('listo') }} />
          Cambiar un carácter de la huella
        </label>
      </div>

      <div className="sitio-firma-resultado" role="status" aria-live="polite">
        {resultado && (
          <p data-estado={estado}>
            <Icono aria-hidden="true" size={20} />
            <span><strong>{resultado.titulo}.</strong> {resultado.texto}</span>
          </p>
        )}
      </div>
    </div>
  )
}
