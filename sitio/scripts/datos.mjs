// Trae de la API de Iusia los resultados que muestra el sitio, y deja en src/datos/ solo lo que se ve.
// Las solicitudes son ficticias (scripts/solicitudes.json). El sitio no llama a la API ni calcula: publica estos archivos.
//   node scripts/datos.mjs [http://localhost:8000]            los vuelve a escribir
//   node scripts/datos.mjs [http://localhost:8000] --comprobar  avisa si alguno cambió, sin tocar nada
import { existsSync, readFileSync, writeFileSync } from 'node:fs'

const api = process.argv.slice(2).find((a) => a.startsWith('http')) ?? 'http://localhost:8000'
const comprobar = process.argv.includes('--comprobar')
const solicitudes = JSON.parse(readFileSync(new URL('./solicitudes.json', import.meta.url), 'utf8'))

async function calcular(ruta, solicitud) {
  const respuesta = await fetch(`${api}/v1/${ruta}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(solicitud) })
  if (!respuesta.ok) throw new Error(`${ruta}: ${respuesta.status} ${await respuesta.text()}`)
  return respuesta.json()
}
const elegir = (objeto, ...claves) => Object.fromEntries(claves.filter((c) => objeto[c] !== undefined).map((c) => [c, objeto[c]]))

/** Las formas de una misma familia: con o sin cónyuge y cada hijo, y si el mayor tiene una incapacidad. */
async function familias() {
  const { beneficiarios, ...caso } = solicitudes.pension
  const [conyuge, hija, hijo, mayor] = beneficiarios
  const formas = {}
  for (let n = 0; n < 16; n += 1) {
    const [a, b, c, d] = [n & 1, n & 2, n & 4, n & 8].map(Boolean)
    const grupo = [a && conyuge, b && hija, c && hijo, { ...mayor, ...(d && { incapacitado: true }) }].filter(Boolean)
    const r = await calcular('pension', { ...caso, beneficiarios: grupo })
    formas[[a, b, c, d].map(Number).join('')] = {
      total: r.total_pensiones, prorrata: r.prorrata_aplicada,
      partes: r.beneficiarios.map((p) => elegir(p, 'etiqueta', 'tiene_derecho', 'detalle', 'porcentaje_legal', 'porcentaje_aplicado', 'haber')),
    }
  }
  return { haber_base: caso.causante.haber, formas }
}

const archivos = {
  async haber() {
    const r = await calcular('haber-inicial', solicitudes.haber)
    const cese = await calcular('haber-inicial/fechas-de-cese', { haber_inicial: solicitudes.haber })
    return {
      ...elegir(r, 'haber_inicial', 'componentes', 'anios_computados', 'promedio_actualizado', 'periodo_alta', 'version_datos'),
      neto: elegir(r.neto_estimado, 'aporte_inssjp', 'neto'),
      pasos: r.trazabilidad.map((p) => elegir(p, 'paso', 'valor', 'unidad', 'formula', 'norma', 'fuente', 'fuente_url')),
      cese: {
        ...elegir(cese, 'mejor', 'fecha_cese_cargada', 'periodo_comparacion'),
        fechas: cese.fechas.map((f) => ({ ...elegir(f, 'fecha_cese', 'haber_comparable', 'diferencia', 'cumple_requisitos'), falta: f.requisitos.filter((q) => !q.cumple).map((q) => q.detalle) })),
      },
    }
  },
  async anses() {
    const r = await calcular('conciliacion', solicitudes.anses)
    return { ...elegir(r.explicacion, 'haber_informado', 'haber_calculado', 'diferencia'), causas: r.explicacion.causas.map((c) => elegir(c, 'causa', 'nombre', 'importe', 'detalle')) }
  },
  async escenarios() {
    const r = await calcular('comparativo', solicitudes.escenarios)
    return {
      ...elegir(r, 'periodo_hasta', 'fecha_reclamo', 'fecha_liquidacion', 'cobrado_final', 'mayor_total'),
      escenarios: r.escenarios.map((e) => elegir(e, 'nombre', 'descripcion', 'haber_final', 'diferencia_mensual', 'diferencia_porcentual', 'totales')),
      no_aplican: r.no_aplican,
    }
  },
  async liquidacion() {
    const r = await calcular('liquidacion', solicitudes.liquidacion)
    return { totales: r.totales, meses: r.meses.map((m) => elegir(m, 'periodo', 'haber_reajustado', 'haber_cobrado', 'diferencia', 'interes', 'total')) }
  },
  async movilidad() {
    const r = await calcular('movilidad', solicitudes.movilidad)
    return { ...elegir(r, 'periodo_base', 'haber_base', 'periodo_final', 'haber_final', 'variacion_acumulada'), meses: r.meses.map((m) => elegir(m, 'periodo', 'movilidad', 'haber', 'norma')) }
  },
  async familia() { return familias() },
  async otras() {
    const [derecho, encuadre, moratoria, retiro, intereses, indices] = await Promise.all([
      calcular('derecho', solicitudes.derecho), calcular('encuadre', solicitudes.encuadre), calcular('moratoria', solicitudes.moratoria),
      calcular('retiro-invalidez', solicitudes.retiro), calcular('intereses', solicitudes.intereses),
      Promise.all(['ipc', 'ripte'].map((serie) => fetch(`${api}/v1/indices/${serie}`).then((r) => r.json()))),
    ])
    return {
      derecho: { ...elegir(derecho, 'resumen', 'edad_actual', 'edad_exigida'), ...elegir(derecho.servicios, 'anios_acreditados_total', 'anios_exigidos', 'meses_con_aportes') },
      encuadre: { vias: encuadre.vias.map((v) => ({ ...elegir(v, 'codigo', 'disponible', 'haber'), falta: v.requisitos.filter((q) => !q.cumple).map((q) => q.detalle) })) },
      moratoria: { ...elegir(moratoria, 'meses_con_aportes', 'meses_exigidos', 'meses_faltantes', 'meses_faltantes_tras_el_plan'), opciones: moratoria.opciones.map((o) => elegir(o, 'regimen', 'disponible', 'motivo', 'meses_a_regularizar')) },
      retiro: elegir(retiro, 'haber_inicial', 'ingreso_base', 'porcentaje_aplicado', 'meses_computados'),
      intereses: { ...elegir(intereses.importes[0], 'fecha', 'monto', 'coeficiente', 'interes', 'total'), hasta: intereses.fecha_liquidacion },
      indices: Object.fromEntries(indices.map((s) => [s.serie, { fuente: s.fuente, valores: s.puntos.slice(-24).map((v) => elegir(v, 'periodo', 'variacion_mensual')) }])),
    }
  },
}

let distintos = 0
for (const [nombre, armar] of Object.entries(archivos)) {
  const destino = new URL(`../src/datos/${nombre}.json`, import.meta.url)
  const texto = `${JSON.stringify(await armar(), null, 1)}\n`
  const igual = existsSync(destino) && readFileSync(destino, 'utf8').replace(/\r\n/g, '\n') === texto
  if (!igual) distintos += 1
  if (!comprobar) writeFileSync(destino, texto)
  console.log(igual ? 'igual  ' : comprobar ? 'CAMBIÓ ' : 'escrito', nombre, `${(texto.length / 1024).toFixed(1)} kB`)
}
if (comprobar && distintos) process.exit(1)
