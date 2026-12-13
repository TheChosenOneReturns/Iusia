import { useEffect, useRef, useState, type CSSProperties } from 'react'
import cargaQuietaUrl from '../../assets/grabados/landing/lamina-carga.svg?url'
import calculoQuietaUrl from '../../assets/grabados/landing/lamina-calculo.svg?url'
import entregaQuietaUrl from '../../assets/grabados/landing/lamina-entrega.svg?url'
import sentenciaQuietaUrl from '../../assets/grabados/landing/lamina-sentencia.svg?url'
import { ObraGrabada, type CargarObra } from './ObraGrabada'
import { EncabezadoDeSeccion, Seccion } from './partes'

/** Las láminas de los pasos, cada una en su chunk (`import()`): llegan cuando el recorrido se acerca a la vista. */
export const LAMINAS = {
  carga: () => import('../../assets/grabados/landing/lamina-carga').then((modulo) => modulo.LAMINA_CARGA),
  calculo: () => import('../../assets/grabados/landing/lamina-calculo').then((modulo) => modulo.LAMINA_CALCULO),
  sentencia: () => import('../../assets/grabados/landing/lamina-sentencia').then((modulo) => modulo.LAMINA_SENTENCIA),
  entrega: () => import('../../assets/grabados/landing/lamina-entrega').then((modulo) => modulo.LAMINA_ENTREGA),
} satisfies Record<string, CargarObra>

/**
 * Los cuatro pasos. Lo que dice cada uno está verificado en el código de la app (frontend/sitio/DESIGN.md §7):
 * la lectura local del PDF y la planilla pegada (features/caso), el autoguardado (lib/casos/autoguardado.ts), el
 * análisis del haber (T-82), el comparativo (T-70), la liquidación (T-73) y las constancias (T-58).
 */
const PASOS = [
  {
    lamina: 'carga',
    quieta: cargaQuietaUrl,
    titulo: 'Cargás el caso',
    texto: 'La Historia Laboral de Mi ANSES se lee en tu equipo, también la escaneada, y propone servicios, remuneraciones, nombre y fecha de cese. También se carga a mano o pegando desde Excel o Google Sheets. El borrador se guarda solo.',
  },
  {
    lamina: 'calculo',
    quieta: calculoQuietaUrl,
    titulo: 'Iusia calcula',
    texto: 'El haber inicial con PBU, PC y PAP, los regímenes especiales y diferenciales, las vías de acceso, el neto estimado y los reclamos posibles. Cada paso trae su fórmula, su norma y su fuente.',
  },
  {
    lamina: 'sentencia',
    quieta: sentenciaQuietaUrl,
    titulo: 'Comparás y liquidás',
    texto: 'Los escenarios del mismo caso en un cuadro (ISBIC, Badaro, Ley 27.426), la movilidad mes a mes con los tramos de la sentencia y la liquidación con diferencias, aguinaldo, prescripción, intereses a tasa pasiva, pagos a cuenta y aporte al INSSJP.',
  },
  {
    lamina: 'entrega',
    quieta: entregaQuietaUrl,
    titulo: 'Entregás',
    texto: 'El expediente para el juzgado, el Excel y una constancia sellada que cualquiera comprueba con el código o el QR.',
  },
] as const satisfies readonly { lamina: keyof typeof LAMINAS; quieta: string; titulo: string; texto: string }[]

const ESCRITORIO = '(width >= 64rem)'

/**
 * «Cómo funciona» (frontend/sitio/DESIGN.md §7, fila 2, y §8 `sitio-recorrido`). En escritorio, un panel fijo con la
 * lámina del paso y el hilo: el paso que cruza la franja central de la ventana pone `data-paso`, su lámina se dibuja
 * y la anterior se apaga. En el teléfono, cada paso lleva su lámina arriba, quieta hasta entrar en vista.
 */
export function ComoFunciona() {
  const listaRef = useRef<HTMLOListElement>(null)
  const [activo, setActivo] = useState(0)
  const activoRef = useRef(0)
  const [escritorio, setEscritorio] = useState(false)
  // Cuántas veces se activó cada paso: cada activación vuelve a dibujar su lámina.
  const [vueltas, setVueltas] = useState<readonly number[]>([0, 0, 0, 0])
  const [cerca, setCerca] = useState(false)

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return
    const consulta = window.matchMedia(ESCRITORIO)
    const actualizar = () => setEscritorio(consulta.matches)
    actualizar()
    consulta.addEventListener('change', actualizar)
    return () => consulta.removeEventListener('change', actualizar)
  }, [])

  useEffect(() => {
    const lista = listaRef.current
    if (!lista || !escritorio || typeof IntersectionObserver === 'undefined') return
    const pasos = [...lista.querySelectorAll<HTMLElement>('[data-paso-indice]')]
    const franja = new IntersectionObserver((entradas) => {
      for (const entrada of entradas) {
        if (!entrada.isIntersecting) continue
        const indice = Number((entrada.target as HTMLElement).dataset.pasoIndice)
        if (indice === activoRef.current) continue
        activoRef.current = indice
        setActivo(indice)
        setVueltas((vs) => vs.map((v, i) => (i === indice ? v + 1 : v)))
      }
    }, { rootMargin: '-45% 0px -45% 0px' })
    const proximidad = new IntersectionObserver((entradas) => {
      if (entradas.some((entrada) => entrada.isIntersecting)) setCerca(true)
    }, { rootMargin: '400px 0px' })
    pasos.forEach((paso) => franja.observe(paso))
    proximidad.observe(lista)
    return () => {
      franja.disconnect()
      proximidad.disconnect()
    }
  }, [escritorio])

  return (
    <Seccion id="como-funciona" tono="hondo" titulo="como-titulo" className="landing-recorrido">
      <div className="landing-contenedor">
        <EncabezadoDeSeccion id="como-titulo" rotulo="Cómo funciona" titulo={<>Del legajo al juzgado, <em>en cuatro pasos</em></>}>
          <p>El caso se carga una vez y cada cálculo toma lo que necesita.</p>
        </EncabezadoDeSeccion>
        <div className="s-recorrido" data-paso={activo + 1}>
          <div className="s-recorrido-panel" aria-hidden="true">
              <svg className="s-recorrido-hilo" viewBox="0 0 12 300" preserveAspectRatio="none" focusable="false">
                <path className="s-recorrido-hilo-fondo" d="M6 6V294" />
                <path className="s-recorrido-hilo-tramo" d="M6 6V294" pathLength={1}
                  style={{ '--tramo': activo / (PASOS.length - 1) } as CSSProperties} />
                {PASOS.map((paso, i) => (
                  <circle key={paso.lamina} cx="6" cy={6 + (288 * i) / (PASOS.length - 1)} r="4.5"
                    data-hecho={i <= activo || undefined} />
                ))}
              </svg>
              <div className="s-recorrido-laminas">
                {PASOS.map((paso, i) => (
                  <div key={paso.lamina} className="s-recorrido-lamina" data-activa={i === activo || undefined}>
                    <ObraGrabada key={vueltas[i]} cargar={LAMINAS[paso.lamina]} ancho={480} alto={360}
                      activa={escritorio && cerca && (i === activo || vueltas[i] > 0)} dibujar={i === activo}
                      quieta={paso.quieta} />
                  </div>
                ))}
              </div>
            </div>
          <ol ref={listaRef} className="s-recorrido-pasos">
            {PASOS.map((paso, i) => (
              <li key={paso.lamina} data-paso-indice={i} data-activo={(escritorio && i === activo) || undefined}>
                {/* En escritorio va oculta: nunca entra en vista y nunca se pide. */}
                <div className="s-recorrido-lamina-movil">
                  <ObraGrabada cargar={LAMINAS[paso.lamina]} ancho={480} alto={360} margen="-12% 0px" quieta={paso.quieta} />
                </div>
                <p className="s-recorrido-numero"><span className="s-cifra">{i + 1}</span> de {PASOS.length}</p>
                <h3 className="s-recorrido-titulo">{paso.titulo}</h3>
                <p className="s-recorrido-texto">{paso.texto}</p>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </Seccion>
  )
}
