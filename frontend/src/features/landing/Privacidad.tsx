import { FileLock2, IdCard, KeyRound, LockKeyhole } from 'lucide-react'
import { m, useScroll, useTransform } from 'motion/react'
import { useRef, useState } from 'react'
import escudoCifradoSvg from '../../assets/grabados/landing/escudo-cifrado.svg?raw'
import { movimientoPermitido } from '../../lib/movimiento'
import { FileteDeSeccion, GrabadoTrazado } from './OrnamentosLanding'
import { EASE_IMPRENTA, RESORTE_TACTIL } from './movimientoLanding'
import { EncabezadoDeSeccion, Seccion } from './partes'
import { useEntraEnVista } from './vista'

/**
 * «Tu Historia Laboral no sale del navegador» (DESIGN.md §11.17). Cada frase dice solo lo que hace el código:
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

export function Privacidad() {
  const grillaRef = useRef<HTMLDivElement>(null)
  const enVista = useEntraEnVista(grillaRef, { umbral: 0.1 })
  const [puedeAnimar] = useState(
    () => typeof IntersectionObserver !== 'undefined' && typeof window.matchMedia === 'function' && movimientoPermitido(),
  )
  const { scrollYProgress } = useScroll({ target: grillaRef, offset: ['start end', 'end start'] })
  const yEscudo = useTransform(scrollYProgress, [0, 1], [-16, 16])
  const rotarEscudo = useTransform(scrollYProgress, [0, 1], [-2.5, 2.5])

  return (
    <Seccion id="privacidad" tono="papel" titulo="privacidad-titulo" className="landing-privacidad">
      <div ref={grillaRef} className="landing-contenedor landing-privacidad-grilla">
        <m.div
          className="landing-privacidad-grabado"
          aria-hidden="true"
          style={puedeAnimar ? { y: yEscudo, rotate: rotarEscudo } : undefined}
        >
          <GrabadoTrazado svgRaw={escudoCifradoSvg} viewBox="0 0 560 340" modo="revelado" />
        </m.div>
        <div className="landing-privacidad-cabeza">
          <EncabezadoDeSeccion id="privacidad-titulo" rotulo="Confidencialidad" titulo="Tu Historia Laboral no sale del navegador">
            <p>Los datos de un caso son de quien los trae. Esto es lo que Iusia hace con ellos.</p>
          </EncabezadoDeSeccion>
          <FileteDeSeccion />
        </div>
        <ul className="landing-promesas">
          {PROMESAS.map(({ icono: Icono, titulo, texto }, indice) => (
            <m.li
              key={titulo}
              initial={puedeAnimar ? { opacity: 0, y: 14 } : false}
              animate={!puedeAnimar || enVista ? { opacity: 1, y: 0 } : { opacity: 0, y: 14 }}
              whileHover={puedeAnimar ? { y: -3 } : undefined}
              transition={{ duration: 0.44, delay: indice * 0.06, ease: EASE_IMPRENTA, y: RESORTE_TACTIL }}
            >
              <span className="landing-promesa-icono" aria-hidden="true"><Icono size={20} strokeWidth={1.8} /></span>
              <h3>{titulo}</h3>
              <p>{texto}</p>
            </m.li>
          ))}
        </ul>
      </div>
    </Seccion>
  )
}
