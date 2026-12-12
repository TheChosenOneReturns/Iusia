import { ChevronDown } from 'lucide-react'
import { EncabezadoDeSeccion, Seccion } from './partes'
import { PREGUNTAS_GENERALES, type Pregunta } from './preguntasFrecuentes'

const EN_PORTADA = 5

function Respuesta({ pregunta, respuesta }: Pregunta) {
  return (
    <details className="s-pregunta">
      <summary>
        <span>{pregunta}</span>
        <ChevronDown aria-hidden="true" size={18} className="s-pregunta-chevron" />
      </summary>
      <p>{respuesta}</p>
    </details>
  )
}

/**
 * Las preguntas frecuentes de la portada (frontend/sitio/DESIGN.md §7, fila 9): las cinco primeras y, plegadas, las
 * demás. Son las mismas de la página del sitio (`preguntasFrecuentes.ts`). Sin JavaScript se abren igual: son `<details>`.
 */
export function Preguntas() {
  const primeras = PREGUNTAS_GENERALES.slice(0, EN_PORTADA)
  const resto = PREGUNTAS_GENERALES.slice(EN_PORTADA)
  return (
    <Seccion id="preguntas" tono="papel" titulo="preguntas-titulo" className="landing-preguntas">
      <div className="landing-contenedor">
        <div className="s-reticula">
          <div className="s-texto">
            <EncabezadoDeSeccion id="preguntas-titulo" rotulo="Preguntas" titulo={<>Lo que suelen <em>preguntar</em></>}>
              <p>Cada respuesta dice solo lo que Iusia hace hoy.</p>
            </EncabezadoDeSeccion>
          </div>
          <div className="s-pieza s-preguntas">
            {primeras.map((pregunta) => <Respuesta key={pregunta.pregunta} {...pregunta} />)}
            {resto.length > 0 && (
              <details className="s-preguntas-resto">
                <summary>Ver todas las preguntas <span className="s-cifra">({PREGUNTAS_GENERALES.length})</span></summary>
                {resto.map((pregunta) => <Respuesta key={pregunta.pregunta} {...pregunta} />)}
              </details>
            )}
          </div>
        </div>
      </div>
    </Seccion>
  )
}
