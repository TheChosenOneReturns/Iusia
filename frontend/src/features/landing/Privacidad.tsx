import { m, useScroll, useTransform } from 'motion/react'
import { useRef } from 'react'
import escudoCifradoSvg from '../../assets/grabados/landing/escudo-cifrado.svg?raw'
import { GrabadoTrazado } from './OrnamentosLanding'
import { EASE_IMPRENTA } from './movimientoLanding'
import { Seccion } from './partes'
import { useEntraEnVista, usePausado, usePuedeAnimar } from './vista'

/**
 * Escena 1 («El PDF se lee en tu equipo»):
 * La Historia Laboral se abre y escanea dentro del navegador; el PDF no sale y solo viajan al servidor las filas elegidas.
 */
function EscenaPdfLocal() {
  return (
    <svg className="s-escena-svg" viewBox="0 0 220 96" aria-hidden="true" focusable="false" fill="none">
      {/* Navegador a la izquierda */}
      <rect x={10} y={14} width={86} height={68} rx={7} className="es-marco" strokeWidth={1.3} />
      <line x1={10} y1={27} x2={96} y2={27} className="es-suave" strokeWidth={1} />
      <circle cx={19} cy={20.5} r={1.8} className="es-punto" />
      <circle cx={26} cy={20.5} r={1.8} className="es-punto" />
      {/* Hoja PDF fija dentro del navegador */}
      <rect x={24} y={33} width={34} height={42} rx={3} className="es-hoja" strokeWidth={1.3} />
      <text x={41} y={45} textAnchor="middle" className="es-etiqueta">PDF</text>
      <line x1={30} y1={53} x2={52} y2={53} className="es-suave" strokeWidth={1.2} />
      <line x1={30} y1={60} x2={49} y2={60} className="es-suave" strokeWidth={1.2} />
      <line x1={30} y1={67} x2={52} y2={67} className="es-suave" strokeWidth={1.2} />
      {/* Haz de lectura local / escaneo sobre la hoja */}
      <line x1={22} y1={35} x2={60} y2={35} className="es-scan" strokeWidth={1.8} />
      {/* Frontera: solo viajan 2 filas elegidas */}
      <line x1={98} y1={48} x2={150} y2={48} className="es-puente" strokeWidth={1.2} strokeDasharray="3 3" />
      <rect x={76} y={43} width={14} height={4} rx={2} className="es-fila es-fila-1" />
      <rect x={76} y={53} width={14} height={4} rx={2} className="es-fila es-fila-2" />
      {/* Servidor a la derecha recibiendo solo las filas */}
      <rect x={152} y={24} width={56} height={48} rx={7} className="es-servidor" strokeWidth={1.3} />
      <text x={180} y={40} textAnchor="middle" className="es-etiqueta-suave">Servidor</text>
      <rect x={162} y={48} width={36} height={5} rx={2.5} className="es-recibe es-recibe-1" />
      <rect x={162} y={57} width={36} height={5} rx={2.5} className="es-recibe es-recibe-2" />
    </svg>
  )
}

/**
 * Escena 2 («Sin la clave de la Seguridad Social»):
 * Llave tachada (no se pide clave) y PDF que se descarga de Mi ANSES y se suelta en la carga del caso.
 */
function EscenaSinClave() {
  return (
    <svg className="s-escena-svg" viewBox="0 0 220 96" aria-hidden="true" focusable="false" fill="none">
      {/* Llave tachada a la izquierda */}
      <g className="es-llave-grupo">
        <circle cx={34} cy={44} r={9} className="es-suave" strokeWidth={1.5} />
        <circle cx={34} cy={44} r={3} className="es-suave" strokeWidth={1.2} />
        <path d="M43 44 H67 V51 M59 44 V49" className="es-suave" strokeWidth={1.5} strokeLinecap="round" />
        <line x1={22} y1={62} x2={72} y2={30} className="es-tacha" strokeWidth={2} strokeLinecap="round" />
      </g>
      {/* Origen Mi ANSES -> Descarga y soltado en zona de carga */}
      <text x={148} y={20} textAnchor="middle" className="es-etiqueta-suave">Mi ANSES</text>
      <path d="M148 25 V36 M143 32 L148 37 L153 32" className="es-flecha-baja" strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round" />
      {/* Zona punteada de carga del caso */}
      <rect x={112} y={43} width={72} height={38} rx={6} className="es-dropzone" strokeWidth={1.3} strokeDasharray="4 3" />
      {/* Hoja PDF que cae y se suelta dentro de la zona de carga */}
      <g className="es-pdf-cae">
        <rect x={135} y={48} width={26} height={28} rx={3} className="es-hoja" strokeWidth={1.3} />
        <text x={148} y={65} textAnchor="middle" className="es-etiqueta">PDF</text>
      </g>
      <path d="M174 51 L177 54 L183 47" className="es-tilde" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

/**
 * Escena 3 («El CUIL y el DNI no se guardan»):
 * Del CUIL solo se toma el prefijo para proponer el sexo; el DNI se tacha y desaparece.
 */
function EscenaCuilPrefijo() {
  return (
    <svg className="s-escena-svg" viewBox="0 0 220 96" aria-hidden="true" focusable="false" fill="none">
      {/* Prefijo del CUIL (se toma) */}
      <rect x={28} y={18} width={30} height={22} rx={5} className="es-prefijo-caja" strokeWidth={1.5} />
      <text x={43} y={33} textAnchor="middle" className="es-prefijo-txt">27</text>
      {/* Resto del CUIL / DNI (no se guarda: se tacha y desvanece) */}
      <g className="es-dni-descarta">
        <rect x={63} y={18} width={128} height={22} rx={5} className="es-suave" strokeWidth={1.1} />
        <text x={127} y={33} textAnchor="middle" className="es-dni-txt">- 34567890 - 4</text>
        <line x1={68} y1={29} x2={186} y2={29} className="es-tacha-dni" strokeWidth={1.5} strokeLinecap="round" />
      </g>
      {/* Flecha únicamente desde el prefijo hacia la propuesta de sexo */}
      <path d="M43 43 V57 M39 53 L43 58 L47 53" className="es-flecha-prefijo" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
      <rect x={22} y={62} width={84} height={22} rx={11} className="es-sexo-pill" strokeWidth={1.3} />
      <text x={64} y={76.5} textAnchor="middle" className="es-sexo-txt">Propone sexo</text>
      {/* Nota visual mínima del nombre opcional del archivo */}
      <rect x={118} y={62} width={74} height={22} rx={5} className="es-suave" strokeWidth={1.1} strokeDasharray="3 3" />
      <text x={155} y={76.5} textAnchor="middle" className="es-etiqueta-suave">Nombre opcional</text>
    </svg>
  )
}

/**
 * Escena 4 («Lo que guardás, cifrado»):
 * La carga, resultados y constancias se cifran con AES-256-GCM; el nombre del caso queda legible para poder buscarlo.
 */
function EscenaCifrado() {
  return (
    <svg className="s-escena-svg" viewBox="0 0 220 96" aria-hidden="true" focusable="false" fill="none">
      {/* Ficha del caso */}
      <rect x={22} y={12} width={176} height={72} rx={7} className="es-marco" strokeWidth={1.3} />
      {/* Encabezado: nombre legible + lupa para buscar */}
      <circle cx={38} cy={26} r={4.5} className="es-lupa" strokeWidth={1.3} />
      <line x1={41.2} y1={29.2} x2={44.5} y2={32.5} className="es-lupa" strokeWidth={1.3} strokeLinecap="round" />
      <text x={52} y={29.5} className="es-nombre-caso">Caso · legible</text>
      <line x1={30} y1={37} x2={190} y2={37} className="es-suave" strokeWidth={1} />
      {/* 3 renglones de contenido que pasan a estado cifrado al cerrarse el candado */}
      <g className="es-contenido-plano">
        <line x1={34} y1={48} x2={122} y2={48} className="es-suave" strokeWidth={2} strokeLinecap="round" />
        <line x1={34} y1={59} x2={110} y2={59} className="es-suave" strokeWidth={2} strokeLinecap="round" />
        <line x1={34} y1={70} x2={118} y2={70} className="es-suave" strokeWidth={2} strokeLinecap="round" />
      </g>
      <g className="es-contenido-cifrado">
        <rect x={34} y={45} width={88} height={6} rx={3} className="es-bloque-cifrado" />
        <rect x={34} y={56} width={76} height={6} rx={3} className="es-bloque-cifrado" />
        <rect x={34} y={67} width={84} height={6} rx={3} className="es-bloque-cifrado" />
      </g>
      {/* Candado minimalista AES-256-GCM */}
      <g transform="translate(152, 43)">
        <path d="M5 13 V8 A7 7 0 0 1 19 8 V13" className="es-candado-arco" strokeWidth={1.6} strokeLinecap="round" />
        <rect x={1} y={13} width={22} height={16} rx={3.5} className="es-candado-cuerpo" strokeWidth={1.5} />
        <circle cx={12} cy={21} r={2} className="es-candado-arco" />
      </g>
      <text x={164} y={80} textAnchor="middle" className="es-etiqueta-suave">AES-256-GCM</text>
    </svg>
  )
}

/**
 * Las cuatro promesas de la confidencialidad. Cada frase dice solo lo que hace el código:
 * - el PDF se lee en el navegador con PDF.js y el OCR con su modelo, servidos por Iusia (features/caso/readHistoryDocument.ts);
 * - la carga no tiene ningún campo para la clave de ANSES;
 * - el CUIL solo propone el sexo y no se guarda, igual que el DNI (features/caso/HistoryDocumentInput.tsx);
 * - el contenido de los casos se cifra con AES-256-GCM y el nombre queda legible para buscar (backend/persistencia/cifrado.py).
 */
const PROMESAS = [
  {
    Escena: EscenaPdfLocal,
    titulo: 'El PDF se lee en tu equipo',
    texto: 'Iusia abre la Historia Laboral de ANSES en el navegador, también la escaneada: el archivo no se sube. Al servidor solo van los servicios y las remuneraciones que elegís sumar al caso, para calcular.',
  },
  {
    Escena: EscenaSinClave,
    titulo: 'Sin la clave de la Seguridad Social',
    texto: 'Iusia no la pide. El PDF se descarga desde Mi ANSES y se suelta en la carga del caso.',
  },
  {
    Escena: EscenaCuilPrefijo,
    titulo: 'El CUIL y el DNI no se guardan',
    texto: 'Del CUIL solo se toma el prefijo, para proponer el sexo. El nombre del documento se usa solo si lo elegís para nombrar el caso.',
  },
  {
    Escena: EscenaCifrado,
    titulo: 'Lo que guardás, cifrado',
    texto: 'La carga, los resultados y las constancias de cada caso se guardan cifrados con AES-256-GCM. El nombre del caso queda legible, para poder buscarlo.',
  },
] as const

/**
 * Las cuatro promesas de confidencialidad y el escudo de la v4 en `#privacidad`.
 */
export function Privacidad() {
  const grillaRef = useRef<HTMLDivElement>(null)
  const enVista = useEntraEnVista(grillaRef, { umbral: 0.1 })
  const pausado = usePausado(grillaRef)
  const puedeAnimar = usePuedeAnimar()
  const { scrollYProgress } = useScroll({ target: grillaRef, offset: ['start end', 'end start'] })
  const yEscudo = useTransform(scrollYProgress, [0, 1], [-12, 12])

  return (
    <Seccion id="privacidad" tono="papel" titulo="privacidad-titulo" className="landing-privacidad">
      <div ref={grillaRef} className="landing-contenedor">
        <h2 id="privacidad-titulo" className="visually-hidden">Confidencialidad</h2>
        <div
          className="landing-privacidad-grilla"
          data-en-vista={enVista || undefined}
          data-paused={pausado || undefined}
        >
          <m.div className="landing-privacidad-grabado" aria-hidden="true" style={puedeAnimar ? { y: yEscudo } : undefined}>
            <GrabadoTrazado svgRaw={escudoCifradoSvg} viewBox="0 0 560 340" modo="revelado" />
          </m.div>
          <ul className="landing-promesas">
            {PROMESAS.map(({ Escena, titulo, texto }, indice) => (
              <m.li
                key={titulo}
                // §8: nada empieza invisible.
                initial={puedeAnimar ? { opacity: 0.4, y: 8 } : false}
                animate={!puedeAnimar || enVista ? { opacity: 1, y: 0 } : { opacity: 0.4, y: 8 }}
                transition={{ duration: 0.44, delay: indice * 0.06, ease: EASE_IMPRENTA }}
              >
                <div className="landing-promesa-escena">
                  <Escena />
                </div>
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
