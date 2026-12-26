import { ShieldCheck } from 'lucide-react'
import { useContext } from 'react'
import { CodigoQr } from '../../components/ui/CodigoQr'
import type { ConstanciaCitada, Etapa } from '../../lib/casos/resultados'
import { EnElExpediente } from '../../lib/enElExpediente'
import { useConstanciasVigentes } from './constanciasVigentes'

/**
 * El código de cada constancia, su QR y dónde verificarla (DESIGN.md §16.2), para que quien reciba el papel lo
 * compruebe sin cuenta: con el teléfono, escaneando, o escribiendo la dirección.
 */
export function ConstanciasCitadas({ constancias }: { constancias: ConstanciaCitada[] }) {
  if (constancias.length === 0) return null
  return (
    <div className="entrega-constancia">
      <ShieldCheck aria-hidden="true" size={16} strokeWidth={1.9} className="shrink-0" />
      <div className="grid min-w-0 gap-2">
        <span className="font-semibold">{constancias.length === 1 ? 'Constancia de cálculo' : 'Constancias de cálculo'}</span>
        {constancias.map((constancia) => (
          <div key={constancia.id} className="entrega-constancia-fila">
            <CodigoQr valor={constancia.verificacion_url} etiqueta={`QR para verificar la constancia ${constancia.codigo_verificacion}`} />
            <span className="grid min-w-0 gap-0.5">
              <code>{constancia.codigo_verificacion}</code>
              <span>Escaneá el código o verificala en <span className="entrega-constancia-url">{constancia.verificacion_url}</span></span>
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

/**
 * Al imprimir o guardar en PDF un resultado suelto, su constancia con el QR va arriba, como en el expediente
 * (DESIGN.md §11.11). En pantalla no se ve: el código está en la portada del caso.
 */
export function ConstanciaImpresa({ etapas }: { etapas: readonly Etapa[] }) {
  const enElExpediente = useContext(EnElExpediente)
  const constancias = useConstanciasVigentes(etapas)
  if (enElExpediente || constancias.length === 0) return null
  return (
    <div className="solo-impresion">
      <ConstanciasCitadas constancias={constancias} />
    </div>
  )
}
