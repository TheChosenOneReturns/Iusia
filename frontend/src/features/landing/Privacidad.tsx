import { FileLock2, IdCard, KeyRound, LockKeyhole } from 'lucide-react'
import { m, useScroll, useTransform } from 'motion/react'
import { useRef } from 'react'
import escudoCifradoSvg from '../../assets/grabados/landing/escudo-cifrado.svg?raw'
import { GrabadoTrazado } from './OrnamentosLanding'
import { EASE_IMPRENTA } from './movimientoLanding'
import { EncabezadoDeSeccion, Seccion } from './partes'
import { useEntraEnVista, usePuedeAnimar } from './vista'

/**
 * Las cuatro promesas de la confidencialidad. Cada frase dice solo lo que hace el código:
 * - el PDF se lee en el navegador con PDF.js y el OCR con su modelo, servidos por Iusia (features/caso/readHistoryDocument.ts);
 * - la carga no tiene ningún campo para la clave de ANSES;
 * - el CUIL solo propone el sexo y no se guarda, igual que el DNI (features/caso/HistoryDocumentInput.tsx);
 * - el contenido de los casos se cifra con AES-256-GCM y el nombre queda legible para buscar (backend/persistencia/cifrado.py).
 */
const PROMESAS = [
  {
    icono: FileLock2,
    titulo: 'El PDF se lee en tu equipo',
    texto: 'Iusia abre la Historia Laboral de ANSES en el navegador, también la escaneada: el archivo no se sube. Al servidor solo van los servicios y las remuneraciones que elegís sumar al caso, para calcular.',
  },
  {
    icono: KeyRound,
    titulo: 'Sin la clave de la Seguridad Social',
    texto: 'Iusia no la pide. El PDF se descarga desde Mi ANSES y se suelta en la carga del caso.',
  },
  {
    icono: IdCard,
    titulo: 'El CUIL y el DNI no se guardan',
    texto: 'Del CUIL solo se toma el prefijo, para proponer el sexo. El nombre del documento se usa solo si lo elegís para nombrar el caso.',
  },
  {
    icono: LockKeyhole,
    titulo: 'Lo que guardás, cifrado',
    texto: 'La carga, los resultados y las constancias de cada caso se guardan cifrados con AES-256-GCM. El nombre del caso queda legible, para poder buscarlo.',
  },
] as const

/**
 * «Tu Historia Laboral no sale del navegador» (frontend/sitio/DESIGN.md §7, fila 7, y §8 `sitio-pdf-local`): el
 * recorrido del PDF dibujado con texto de verdad. El archivo queda en el equipo; solo las filas elegidas siguen al
 * servidor. Abajo, las cuatro promesas, y al costado el escudo de la v4.
 */
export function Privacidad() {
  const grillaRef = useRef<HTMLDivElement>(null)
  const enVista = useEntraEnVista(grillaRef, { umbral: 0.1 })
  const puedeAnimar = usePuedeAnimar()
  const { scrollYProgress } = useScroll({ target: grillaRef, offset: ['start end', 'end start'] })
  const yEscudo = useTransform(scrollYProgress, [0, 1], [-12, 12])

  return (
    <Seccion id="privacidad" tono="papel" titulo="privacidad-titulo" className="landing-privacidad">
      <div ref={grillaRef} className="landing-contenedor">
        <div className="s-reticula">
          <div className="s-texto">
            <EncabezadoDeSeccion id="privacidad-titulo" rotulo="Confidencialidad" titulo={<>Tu Historia Laboral <em>no sale del navegador</em></>}>
              <p>Los datos de un caso son de quien los trae. Esto es lo que Iusia hace con ellos.</p>
            </EncabezadoDeSeccion>
          </div>
          <div className="s-pieza">
            <figure className="s-pdf-local" data-en-vista={enVista || undefined}>
              <div className="s-pdf-local-equipo">
                <p className="s-pdf-local-rotulo">Tu navegador</p>
                <p className="s-pdf-local-documento">
                  <span className="s-pdf-local-hoja" aria-hidden="true"><i /><i /><i /></span>
                  <span className="s-pdf-local-archivo">historia-laboral.pdf</span>
                </p>
                <ol>
                  <li>Se lee acá, también si es escaneado</li>
                  <li>Elegís qué servicios y remuneraciones sumar</li>
                </ol>
              </div>
              <svg className="s-pdf-local-via" viewBox="0 0 120 40" preserveAspectRatio="none" aria-hidden="true" focusable="false">
                <path d="M4 20H116" pathLength={1} />
              </svg>
              {/* sitio-pdf-local: solo las fichas cruzan la frontera, sobre `offset-path`; el PDF se queda. */}
              <div className="s-pdf-local-pista" aria-hidden="true">
                <span className="s-pdf-local-ficha" data-ficha="servicios">Servicios</span>
                <span className="s-pdf-local-ficha" data-ficha="remuneraciones">Remuneraciones</span>
              </div>
              <div className="s-pdf-local-servidor">
                <p className="s-pdf-local-rotulo">Servidor de Iusia</p>
                <ol>
                  <li>Recibe solo las filas elegidas, para calcular</li>
                  <li>El PDF nunca llega</li>
                </ol>
                <p className="s-pdf-local-candado">
                  <LockKeyhole aria-hidden="true" size={14} strokeWidth={2} /> Lo que guardás, cifrado con AES-256-GCM
                </p>
              </div>
              <figcaption>
                El PDF de Mi ANSES se abre en tu navegador. Al servidor solo van los servicios y las remuneraciones que
                elegís sumar al caso.
              </figcaption>
            </figure>
          </div>
        </div>
        <div className="landing-privacidad-grilla">
          <m.div className="landing-privacidad-grabado" aria-hidden="true" style={puedeAnimar ? { y: yEscudo } : undefined}>
            <GrabadoTrazado svgRaw={escudoCifradoSvg} viewBox="0 0 560 340" modo="revelado" />
          </m.div>
          <ul className="landing-promesas">
            {PROMESAS.map(({ icono: Icono, titulo, texto }, indice) => (
              <m.li
                key={titulo}
                // §8: nada empieza invisible.
                initial={puedeAnimar ? { opacity: 0.4, y: 8 } : false}
                animate={!puedeAnimar || enVista ? { opacity: 1, y: 0 } : { opacity: 0.4, y: 8 }}
                transition={{ duration: 0.44, delay: indice * 0.06, ease: EASE_IMPRENTA }}
              >
                <span className="landing-promesa-icono" aria-hidden="true"><Icono size={20} strokeWidth={1.8} /></span>
                <h3>{titulo}</h3>
                <p>{texto}</p>
              </m.li>
            ))}
          </ul>
        </div>
      </div>
    </Seccion>
  )
}
