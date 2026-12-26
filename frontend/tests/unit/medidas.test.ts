import { readdirSync, readFileSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * Las piezas comunes (DESIGN.md §21.1bt). Un tamaño de letra, una esquina, una sombra o un botón escritos a mano se ven bien
 * solos y rompen el conjunto: acá se avisa antes de que lleguen a la pantalla. Las medidas viven en `styles/tema.css`, los
 * botones en `styles/botones.css` y todo junto se mira en `/dev/piezas`.
 */
const src = resolve('src')
const archivos = (carpeta: string): string[] => readdirSync(carpeta, { withFileTypes: true })
  .flatMap((e) => (e.isDirectory() ? archivos(join(carpeta, e.name)) : [join(carpeta, e.name)]))
const leer = (ruta: string) => readFileSync(ruta, 'utf8').replace(/\r\n/g, '\n')
const todos = archivos(src)
/** La hoja sin comentarios, con sus renglones en el mismo lugar. */
const hojas = todos.filter((ruta) => ruta.endsWith('.css') && basename(ruta) !== 'tema.css')
  .map((ruta) => ({ hoja: basename(ruta), css: leer(ruta).replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' ')) }))
const pantallas = todos.filter((ruta) => ruta.endsWith('.tsx')).map((ruta) => ({ archivo: basename(ruta), codigo: leer(ruta) }))

function sueltos(propiedad: RegExp, vale: (valor: string) => boolean) {
  return hojas.flatMap(({ hoja, css }) => [...css.matchAll(propiedad)]
    .map((m) => ({ valor: m[1].trim().replace(/\s+/g, ' '), lugar: `${hoja}:${css.slice(0, m.index).split('\n').length}` }))
    .filter(({ valor }) => !vale(valor))
    .map(({ valor, lugar }) => `${lugar} ${valor}`))
}

describe('Las piezas comunes', () => {
  it('la letra usa las medidas de tema.css', () => {
    // En la hoja impresa va en puntos; `em` sigue a la letra de al lado.
    expect(sueltos(/(?<![-\w])font-size:\s*([^;}]+)/g, (valor) => /^(var\(--letra-[a-z]+\)|inherit|[\d.]+(em|pt))( !important)?$/.test(valor)))
      // El sello se dibuja con su propia escala.
      .toEqual([expect.stringMatching(/^dibujos\.css:\d+ 7\.4px$/)])
  })

  it('las esquinas son tres, más la redonda', () => {
    const esquina = /^(0|inherit|50%|[\d.]+px|0\.(1875|25)rem|var\(--radio-(1|2|3|dentro|total)\))$/
    // Lo dibujado a mano (sellos, tildes) lleva esquinas desparejas a propósito.
    const aMano = (valor: string) => valor.includes('/') || /^clamp\(/.test(valor) || /^(0\.\d+rem ?){4}$/.test(valor)
    expect(sueltos(/(?<![-\w])border(?:-[a-z-]+)?-radius:\s*([^;}]+)/g, (valor) => aMano(valor) || valor.replace(' !important', '').split(' ').every((v) => esquina.test(v))))
      .toEqual([])
  })

  it('las sombras son tres; lo demás son líneas, anillos o la luz del propio color', () => {
    const partes = (valor: string) => valor.replace(' !important', '').split(/,(?![^(]*\))/).map((p) => p.trim())
    const vale = (parte: string) => /^(none|inherit|var\(--sombra-[123]\))$/.test(parte)
      || parte.startsWith('inset ')
      || /^0 0 0 /.test(parte)
      || /var\(--(hue|hue-tinta|action-primary|tone-accent-accent|tone-danger-accent|c)\b/.test(parte)
    const quedan = sueltos(/(?<![-\w])box-shadow:\s*([^;}]+)/g, (valor) => partes(valor).every(vale)).map((linea) => linea.replace(/:\d+.*/, ''))
    // Contadas: una sombra propia más hace fallar la prueba.
    expect(Object.fromEntries([...new Set(quedan)].sort().map((hoja) => [hoja, quedan.filter((q) => q === hoja).length]))).toMatchInlineSnapshot(`
      {
        "casos.css": 2,
        "comparativo.css": 3,
        "fechas.css": 2,
        "formularios.css": 1,
        "graficos.css": 1,
        "guia.css": 1,
        "haber.css": 2,
        "inicio.css": 5,
        "marcas.css": 1,
        "marco.css": 2,
        "menu-cuenta.css": 1,
        "resultados.css": 1,
        "tablas.css": 1,
      }
    `)
  })

  it('un botón es uno de los cuatro de botones.css', () => {
    const aMano = pantallas.flatMap(({ archivo, codigo }) => [...codigo.matchAll(/['"`]([^'"`\n]*\bbg-primary\b[^'"`\n]*|[^'"`\n]*\bmin-h-\d+\b[^'"`\n]*\bborder\b[^'"`\n]*\bfont-semibold\b[^'"`\n]*)['"`]/g)]
      .map((m) => `${archivo} ${m[1].slice(0, 70)}`))
    expect(aMano).toEqual([])
  })

  it('un título es el de la tarjeta, el de adentro o el de la placa', () => {
    const vale = /surface-heading|subtitulo|placa-rotulo|placa-frase|display-heading|sr-only|-titulo\b|fundamento-rotulo/
    // La guía, el inicio y la hoja del cliente visten sus títulos desde su hoja, por el lugar en que están.
    const propias = ['GuiaPage.tsx', 'GuiaViva.tsx', 'InicioPage.tsx', 'HojaDelCliente.tsx', 'EntregadaPage.tsx', 'VerificacionPage.tsx']
    const titulos = pantallas.filter(({ archivo }) => !propias.includes(archivo))
      .flatMap(({ archivo, codigo }) => [...codigo.matchAll(/<h[2-6]\b[^>]*?className=(?:"([^"]*)"|\{([^}]*)\})/g)].map((m) => ({ archivo, clases: m[1] ?? m[2] })))
    expect(titulos.filter(({ clases }) => !vale.test(clases)).map(({ archivo, clases }) => `${archivo} ${clases}`)).toEqual([])
  })

  it('lo que se lee va a 14 píxeles: la letra chica es para rótulos', () => {
    expect(pantallas.flatMap(({ archivo, codigo }) => [...codigo.matchAll(/<(p|li|ul|dd|dt|label|legend)\b[^>]*\btext-xs\b/g)].map((m) => `${archivo} <${m[1]}>`))).toEqual([])
  })

  it('los colores escritos a mano no aumentan', () => {
    const total = hojas.reduce((suma, { css }) => suma + (css.match(/#[0-9a-f]{3,8}\b/gi)?.length ?? 0), 0)
    // Si hace falta uno nuevo, va con nombre en tema.css. Si esta cuenta baja, se baja también acá.
    expect(total).toBeLessThanOrEqual(LIMITE_DE_COLORES)
  })
})

const LIMITE_DE_COLORES = 285
