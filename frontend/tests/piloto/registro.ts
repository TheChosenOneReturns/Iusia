import type { Reporter, TestCase, TestResult } from '@playwright/test/reporter'
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { stripVTControlCharacters } from 'node:util'

export const ADJUNTO = 'piloto'
// Un control de otra versión puede conservar el registro anterior sin sobrescribirlo.
const DESTINO = process.env.IUSIA_PILOTO_CSV || fileURLToPath(new URL('../../../docs/plan-maestro/piloto/resultados.csv', import.meta.url))

export interface Fila {
  id: string
  grupo: string
  recorrido: string
  entorno: string
  motor: string
  datos: string
  huella: string
  esperado: string
  obtenido: string
  coincide: string
  reabierto: string
  constancias: string
  cargados: number
  heredados: number
  vueltosACargar: string
  nota: string
}

const COLUMNAS: [string, (fila: Fila, resultado: TestResult) => string][] = [
  ['ID', (f) => f.id],
  ['Grupo', (f) => f.grupo],
  ['Recorrido', (f) => f.recorrido],
  ['Entorno', (f) => f.entorno],
  ['Motor', (f) => f.motor],
  ['Datos', (f) => f.datos],
  ['Huella de los datos', (f) => f.huella],
  ['Esperado (cuenta aparte)', (f) => f.esperado],
  ['Obtenido', (f) => f.obtenido],
  ['Coincide', (f) => f.coincide],
  ['Al abrirlo en otra sesión', (f) => f.reabierto],
  ['Constancias reproducidas', (f) => f.constancias],
  ['Campos escritos', (f) => String(f.cargados)],
  ['Campos que ya venían puestos', (f) => String(f.heredados)],
  ['Datos vueltos a escribir', (f) => f.vueltosACargar],
  ['Segundos (automático)', (_, r) => (r.duration / 1000).toFixed(1).replace('.', ',')],
  ['Resultado', (_, r) => (r.status === 'passed' ? 'pasa' : 'falla')],
  ['Observaciones', (f, r) => f.nota || stripVTControlCharacters(r.error?.message ?? '').split('\n')[0]],
]

/**
 * El registro que pide E1-09: un renglón por recorrido, en el orden de `casos.json`. Solo se escribe con los 20
 * hechos, así una corrida parcial no pisa el registro completo.
 */
export default class Registro implements Reporter {
  private filas: { fila: Fila; resultado: TestResult }[] = []
  private readonly orden = ['G', 'M', 'E', 'I', 'R']

  onTestEnd(_: TestCase, resultado: TestResult) {
    const adjunto = resultado.attachments.find((a) => a.name === ADJUNTO)
    if (adjunto?.body) this.filas.push({ fila: JSON.parse(adjunto.body.toString('utf8')) as Fila, resultado })
  }

  onEnd() {
    const distintos = new Set(this.filas.map(({ fila }) => fila.id)).size
    if (distintos < 20 || this.filas.length > 20) {
      console.log(`Registro del piloto: ${distintos} de 20 recorridos en ${this.filas.length} pruebas, no se escribe.`)
      return
    }
    const lugar = ({ fila: { id } }: { fila: Fila }) => this.orden.indexOf(id[0]) * 10 + Number(id.slice(1))
    this.filas.sort((a, b) => lugar(a) - lugar(b))
    const celda = (texto: string) => `"${texto.replaceAll('"', '""')}"`
    const renglones = [COLUMNAS.map(([titulo]) => titulo), ...this.filas.map(({ fila, resultado }) => COLUMNAS.map(([, leer]) => leer(fila, resultado)))]
    writeFileSync(DESTINO, '\ufeff' + renglones.map((renglon) => renglon.map(celda).join(';')).join('\r\n') + '\r\n')
    console.log(`Registro del piloto: ${DESTINO}`)
  }
}
