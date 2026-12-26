import '../../styles/resultados.css'
import { ArrowRight, CheckCircle2, Component, Plus, Trash2 } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { NextStep } from '../../components/ui/NextStep'
import { PageHeader } from '../../components/ui/PageHeader'
import { StatusPill, type StatusTone } from '../../components/ui/StatusPill'
import { VerdictAmount } from '../../components/ui/VerdictAmount'
import { CaseInput, CaseSelect } from '../caso/CaseFields'

/*
 * Todas las piezas juntas (DESIGN.md §21.1bt), en `/dev/piezas` y solo en desarrollo: el compilado no la incluye. Se mira antes de
 * inventar una pieza nueva y después de tocar una: `npm run test:visual` la compara con su captura anterior.
 */
const letras = [
  ['importe', '$ 1.387.099,73', 'El importe de una placa'],
  ['pantalla', 'Liquidación de sentencias', 'El título de la pantalla'],
  ['frase', 'Faltan 28 meses con aportes', 'Un resultado que es una frase'],
  ['bloque', 'Casos recientes', 'El título de un tramo'],
  ['titulo', 'Haber y período de análisis', 'El título de una tarjeta'],
  ['grande', 'Se computaron 36 años', 'Una cifra en un renglón'],
  ['media', 'noviembre de 2026', 'Lo que se escribe en un campo'],
  ['dato', 'Régimen docente', 'Subtítulos, nombres e importes de una lista'],
  ['base', 'El haber de cada mes, con la movilidad de la ley.', 'Todo lo que se lee'],
  ['chica', 'Decreto 679/95 art. 30', 'Rótulos, normas y encabezados de tabla'],
  ['rotulo', '12 meses', 'Sellos, cuentas y ejes'],
] as const
const conLetraDeLaCasa = new Set(['importe', 'pantalla', 'frase', 'bloque', 'titulo'])

const colores: { papel: string; muestras: [string, string][] }[] = [
  { papel: 'Lo que se toca', muestras: [['--action-primary', 'Violeta de la casa']] },
  { papel: 'Dónde estás', muestras: ['casos', 'carga', 'derecho', 'haber', 'retiro', 'pensión', 'moratoria', 'movilidad', 'comparativo', 'liquidación', 'calculadoras', 'índices'].map((m) => [`--hue-${m.normalize('NFD').replace(/[^a-z]/g, '')}`, m]) },
  { papel: 'Cómo está', muestras: [['--tone-positive-accent', 'Cumple'], ['--tone-warning-accent', 'Atención'], ['--tone-danger-accent', 'No cumple o borra']] },
  { papel: 'Las partes de un importe, sobre la tinta', muestras: [['--tinta-verde', 'verde'], ['--tinta-oro', 'oro'], ['--tinta-lila', 'lila'], ['--tinta-rosa', 'rosa'], ['--tinta-celeste', 'celeste']] },
]

const sellos: [StatusTone, string][] = [['official', 'Norma vigente'], ['judicial', 'Sentencia'], ['positive', 'Cumple'], ['warning', 'Atención'], ['danger', 'No cumple'], ['prescribed', 'Prescripto']]
const resultado = {}

function Muestra({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="surface grid min-w-0 gap-4 p-4 sm:p-6">
      <h2 className="surface-heading m-0">{titulo}</h2>
      {children}
    </section>
  )
}

export default function PiezasPage() {
  const [texto, setTexto] = useState('1600000')
  const [zona, setZona] = useState('no')
  return (
    <div className="grid min-w-0 gap-6 pt-4 sm:pt-0">
      <PageHeader icon={Component} title="Las piezas">
        Todo lo que se repite en Iusia, en un solo lugar. Si acá hay una que sirve, no se escribe otra.
      </PageHeader>

      <div className="surface min-w-0 overflow-hidden">
        <div className="result-primary grid gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="placa-rotulo m-0">La placa del resultado</h2>
            <StatusPill tone="ink">Datos de 12/2026</StatusPill>
          </div>
          <VerdictAmount amount="1387099.73" source={resultado} seal="Datos de 12/2026" />
          <p className="m-0 text-sm text-white/85">El rótulo, el importe, de dónde sale y, al pie, qué sigue. Una por pantalla.</p>
          <NextStep to="/movilidad" label="Proyectar con movilidad" hint="El que sigue va en blanco y primero." />
        </div>
      </div>

      <Muestra titulo="Botones">
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="boton-principal">Calcular <ArrowRight aria-hidden="true" size={16} /></button>
          <button type="button" className="boton">Cambiar datos</button>
          <button type="button" className="boton-chico"><Plus aria-hidden="true" size={15} /> Agregar mes</button>
          <button type="button" className="boton-texto">Ver los 23 restantes</button>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="boton-principal is-peligro">Dar de baja</button>
          <button type="button" className="boton is-peligro">Quitar</button>
          <button type="button" className="boton-chico is-peligro"><Trash2 aria-hidden="true" size={15} /> Quitar todos</button>
          <button type="button" className="boton-chico is-icono" aria-label="Agregar"><Plus aria-hidden="true" size={15} /></button>
          <button type="button" className="boton-chico" aria-pressed="true">Marcado</button>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="boton-principal" disabled>Calculando…</button>
          <button type="button" className="boton" disabled>Cambiar datos</button>
          <button type="button" className="boton-chico" disabled>Agregar mes</button>
        </div>
        <div className="surface placa flex flex-wrap items-center gap-3">
          <button type="button" className="boton-principal is-on-ink">Sobre la tinta</button>
          <button type="button" className="boton is-on-ink">Alternativa</button>
          <button type="button" className="boton-chico is-on-ink">Ver fundamento</button>
          <button type="button" className="boton-texto is-on-ink">Comparar escenarios</button>
        </div>
      </Muestra>

      <Muestra titulo="Letra">
        <dl className="m-0 grid gap-4">
          {letras.map(([medida, ejemplo, uso]) => (
            <div key={medida} className="grid min-w-0 gap-0.5">
              <dt className="text-sm text-slate-600"><code>--letra-{medida}</code> · {uso}</dt>
              <dd className={`m-0 min-w-0 text-slate-950 ${conLetraDeLaCasa.has(medida) ? 'font-serif' : ''}`} style={{ fontSize: `var(--letra-${medida})`, lineHeight: 1.2 }}>{ejemplo}</dd>
            </div>
          ))}
        </dl>
      </Muestra>

      <Muestra titulo="Campos">
        <div className="grid min-w-0 gap-4 sm:grid-cols-3">
          <CaseInput id="pieza-importe" label="Haber de partida" required inputMode="decimal" value={texto} onChange={setTexto} hint="Importe en pesos, sin separador de miles." />
          <CaseSelect id="pieza-zona" label="Zona austral" options={{ no: 'No reside en la zona', si: 'Reside en la zona' }} value={zona as 'no'} onChange={setZona} />
          <CaseInput id="pieza-error" label="Años de servicios" value="" onChange={() => undefined} error="Falta este dato." />
        </div>
      </Muestra>

      <Muestra titulo="Sellos y avisos">
        <div className="flex flex-wrap gap-2">
          {sellos.map(([tono, nombre]) => <StatusPill key={tono} tone={tono} icon={tono === 'positive' ? CheckCircle2 : undefined}>{nombre}</StatusPill>)}
        </div>
        <p className="callout-banner is-warning m-0">Hay un criterio que todavía no validó un previsionalista.</p>
        <p className="callout-banner is-danger m-0">No pudimos calcular con estos datos.</p>
      </Muestra>

      <Muestra titulo="Esquinas y sombras">
        <div className="grid gap-4 sm:grid-cols-3">
          {([['1', 'Un control o un recuadro'], ['2', 'Una tarjeta'], ['3', 'Una placa o un diálogo']] as const).map(([n, uso]) => (
            <div key={n} className="grid gap-1 border border-slate-200 bg-paper p-4 text-sm" style={{ borderRadius: `var(--radio-${n})`, boxShadow: `var(--sombra-${n})` }}>
              <strong className="font-semibold text-slate-950">{n}</strong>
              <span className="text-slate-700">{uso}</span>
            </div>
          ))}
        </div>
      </Muestra>

      <Muestra titulo="Cada color, un papel">
        {colores.map(({ papel, muestras }) => (
          <div key={papel} className="grid gap-2">
            <h3 className="subtitulo m-0 text-slate-900">{papel}</h3>
            <ul className="m-0 flex list-none flex-wrap gap-x-5 gap-y-2 p-0 text-sm text-slate-700">
              {muestras.map(([color, nombre]) => (
                <li key={color} className="inline-flex items-center gap-2">
                  <span aria-hidden="true" className="size-6 rounded-md" style={{ background: `var(${color})` }} /> {nombre}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </Muestra>
    </div>
  )
}
