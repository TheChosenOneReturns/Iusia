import { execFile, spawn, type ChildProcess } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdtemp, mkdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'

export const WEB = 'http://localhost:5179'
export const API = 'http://localhost:8071'

export const BACKEND = fileURLToPath(new URL('../../../backend/', import.meta.url))
export const python = process.env.IUSIA_PYTHON
  ?? [path.join(BACKEND, '.venv/Scripts/python.exe'), path.join(BACKEND, '.venv/bin/python')].find((ruta) => existsSync(ruta))
  ?? 'python'

/**
 * FastAPI local con una base propia en una carpeta temporal. Las claves se generan en cada corrida y quedan en
 * memoria, como en producción: fuera de la carpeta de la base.
 */
export class Servidor {
  private proceso?: ChildProcess
  private registro = ''
  private readonly claves = {
    IUSIA_CLAVE_DATOS: randomBytes(32).toString('base64'),
    IUSIA_CLAVE_FIRMA: randomBytes(32).toString('base64url'),
  }

  private constructor(private readonly carpeta: string) {}

  static async nuevo() {
    const servidor = new Servidor(await mkdtemp(path.join(tmpdir(), 'iusia-piloto-')))
    await servidor.encender()
    return servidor
  }

  private get datos() {
    return path.join(this.carpeta, 'datos')
  }

  private get entorno() {
    return {
      ...process.env, ...this.claves, IUSIA_ENTORNO: 'desarrollo', IUSIA_BASE_DATOS: path.join(this.datos, 'iusia.sqlite3'),
      IUSIA_CORS_ORIGINS: WEB, IUSIA_URL_FRONTEND: WEB, PYTHONIOENCODING: 'utf-8',
    }
  }

  async encender() {
    await mkdir(this.datos, { recursive: true })
    const proceso = spawn(python, ['-m', 'uvicorn', 'api.main:app', '--port', new URL(API).port], { cwd: BACKEND, env: this.entorno })
    this.proceso = proceso
    for (const salida of [proceso.stdout, proceso.stderr]) salida.on('data', (trozo: Buffer) => { this.registro += trozo.toString('utf8') })
    for (let intento = 0; intento < 150; intento += 1) {
      if (proceso.exitCode !== null) break
      if (await fetch(`${API}/v1/salud`).then((r) => r.ok, () => false)) return
      await new Promise((seguir) => setTimeout(seguir, 200))
    }
    throw new Error(`FastAPI no arrancó:\n${this.registro.slice(-2000)}`)
  }

  async apagar() {
    const proceso = this.proceso
    if (!proceso || proceso.exitCode !== null) return
    const fin = new Promise((seguir) => proceso.once('exit', seguir))
    proceso.kill()
    await fin
  }

  /** El último enlace de los correos que el entorno de prueba escribe en la consola en lugar de enviar. */
  async enlace(ruta: string) {
    for (let intento = 0; intento < 50; intento += 1) {
      const enlaces = [...this.registro.matchAll(new RegExp(`${WEB}${ruta}#token=[\\w-]+`, 'g'))]
      if (enlaces.length > 0) return enlaces[enlaces.length - 1][0]
      await new Promise((seguir) => setTimeout(seguir, 100))
    }
    throw new Error(`El servidor no escribió un enlace a ${ruta}.`)
  }

  /** `python -m scripts.respaldo`, con el servicio andando. La copia va fuera de la carpeta de la base. */
  async respaldar() {
    const destino = path.join(this.carpeta, `respaldo-${Date.now()}.sqlite3`)
    await promisify(execFile)(python, ['-m', 'scripts.respaldo', destino], { cwd: BACKEND, env: this.entorno })
    return destino
  }

  /** `python -m scripts.restaurar`: sin `definitiva` es el ensayo, que se puede hacer con el servicio andando. */
  async restaurar(copia: string, { definitiva = false } = {}) {
    const { stdout } = await promisify(execFile)(python, ['-m', 'scripts.restaurar', copia, '--json', ...(definitiva ? ['--definitiva'] : [])], { cwd: BACKEND, env: this.entorno })
    return JSON.parse(stdout) as { cierra: boolean; total_ms: number; controles: { nombre: string; revisados: number; ms: number; problemas: string[] }[] }
  }

  /** Se pierde la base entera y el servidor vuelve desde la copia, con las mismas claves y las sesiones cerradas. */
  async perderYRestaurar(copia: string) {
    await this.apagar()
    await rm(this.datos, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 })
    if (existsSync(this.datos)) throw new Error('La base sigue ahí: la prueba no simula una pérdida.')
    const informe = await this.restaurar(copia, { definitiva: true })
    await this.encender()
    return informe
  }

  async terminar() {
    await this.apagar()
    await rm(this.carpeta, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 })
  }
}
