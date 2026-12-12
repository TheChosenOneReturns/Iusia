import { describe, expect, it } from 'vitest'
import { MODULOS } from '../../src/features/landing/modulos'
import { PAGINAS_DE_MODULOS } from '../../sitio/src/contenido/modulos'
import { PREGUNTAS_GENERALES } from '../../sitio/src/contenido/preguntas'
import { aplicacion, jsonLd, migaDePan, paginaDePreguntas } from '../../sitio/src/contenido/sitio'

/** El contenido del sitio público (frontend/sitio/): lo que se puede controlar sin construirlo. */

const SITIO = new URL('https://iusia.test/')

describe('Contenido del sitio público', () => {
  it('cada módulo tiene su página, con una descripción para los buscadores de menos de 160 caracteres', () => {
    expect(PAGINAS_DE_MODULOS.map(({ slug }) => slug)).toEqual(MODULOS.map(({ slug }) => slug))
    for (const pagina of PAGINAS_DE_MODULOS) {
      expect(pagina.descripcion.length, pagina.slug).toBeLessThanOrEqual(160)
      expect(pagina.resuelve.length, pagina.slug).toBeGreaterThan(0)
      expect(pagina.preguntas.length, pagina.slug).toBeGreaterThanOrEqual(2)
      expect(pagina.pantalla, pagina.slug).toMatch(/^\/[a-z-]+$/)
    }
  })

  it('cada ejemplo sale de los ejemplos dorados y trae algo que mostrar, con las normas de su traza', () => {
    for (const { slug, ejemplo } of PAGINAS_DE_MODULOS) {
      expect(ejemplo.archivos.length, slug).toBeGreaterThan(0)
      expect(ejemplo.bloques.length, slug).toBeGreaterThan(0)
      for (const bloque of ejemplo.bloques) {
        expect(Boolean(bloque.cifras?.length || bloque.tabla || bloque.pasos?.length), `${slug}: ${bloque.titulo}`).toBe(true)
        for (const fila of bloque.tabla?.filas ?? []) expect(fila).toHaveLength(bloque.tabla!.columnas.length)
      }
      expect(ejemplo.normas.length, slug).toBeGreaterThan(0)
      // Ninguna norma es «Dato de entrada» ni un texto sin cita.
      for (const norma of ejemplo.normas) expect(norma).toMatch(/^(Ley|Leyes|Decreto|DNU|Res\.|Resolución|Disposición|CSJN|Art\.|Badaro|Código)/)
      for (const fuente of ejemplo.fuentes) {
        expect(fuente.url).toMatch(/^https:\/\//)
        // Ninguna fuente queda como una dirección suelta.
        expect(fuente.texto, `${slug}: ${fuente.url}`).not.toMatch(/^https?:\/\//)
      }
    }
  })

  it('el haber del ejemplo cita la Ley 24.241 y las fuentes de su traza, del suplemento y del bono', () => {
    const haber = PAGINAS_DE_MODULOS.find(({ slug }) => slug === 'haber-inicial')!
    expect(haber.ejemplo.normas.some((norma) => norma.startsWith('Ley 24.241'))).toBe(true)
    expect(haber.ejemplo.normas).toContain('Decreto 1296/2026 arts. 1, 3 y 4')
    expect(haber.ejemplo.fuentes.some(({ url }) => url.includes('argentina.gob.ar/normativa'))).toBe(true)
    expect(haber.ejemplo.fuentes.some(({ url }) => url.includes('boletinoficial.gob.ar'))).toBe(true)
  })

  it('los datos estructurados no tienen precio ni calificaciones, y no pueden cerrar su etiqueta', () => {
    const app = aplicacion(SITIO, 'https://app.iusia.test')
    expect(app).not.toHaveProperty('offers')
    expect(app).not.toHaveProperty('aggregateRating')
    expect(app.featureList).toHaveLength(MODULOS.length)

    const preguntas = paginaDePreguntas(PREGUNTAS_GENERALES)
    expect(preguntas.mainEntity).toHaveLength(PREGUNTAS_GENERALES.length)
    expect(jsonLd({ texto: '</script><script>' })).not.toContain('</script>')

    const migas = migaDePan(SITIO, [{ nombre: 'Inicio', ruta: '/' }, { nombre: 'Funciones', ruta: '/funciones/' }])
    expect(migas.itemListElement[1]).toMatchObject({ position: 2, item: 'https://iusia.test/funciones/' })
  })
})
