import { FileLock2, IdCard, KeyRound, LockKeyhole } from 'lucide-react'
import { EncabezadoDeSeccion, Seccion } from './partes'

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
  return (
    <Seccion id="privacidad" tono="papel" titulo="privacidad-titulo" className="landing-privacidad">
      <div className="landing-contenedor landing-privacidad-grilla">
        <span className="landing-privacidad-grabado" aria-hidden="true" />
        <EncabezadoDeSeccion id="privacidad-titulo" rotulo="Confidencialidad" titulo="Tu Historia Laboral no sale del navegador">
          <p>Los datos de un caso son de quien los trae. Esto es lo que Iusia hace con ellos.</p>
        </EncabezadoDeSeccion>
        <ul className="landing-promesas">
          {PROMESAS.map(({ icono: Icono, titulo, texto }) => (
            <li key={titulo}>
              <span className="landing-promesa-icono" aria-hidden="true"><Icono size={20} strokeWidth={1.8} /></span>
              <h3>{titulo}</h3>
              <p>{texto}</p>
            </li>
          ))}
        </ul>
      </div>
    </Seccion>
  )
}
