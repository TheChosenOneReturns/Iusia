/**
 * Lo que sale de leer un documento (E2-01): renglones con su lugar en la página, y las páginas para volver a verlas.
 * Vive en la memoria de la pantalla mientras se revisa: ni el archivo ni las posiciones van al caso ni al servidor.
 */

/** Un rectángulo en fracciones de la página tal como se lee (0 a 1), desde arriba a la izquierda. */
export interface Caja {
  izquierda: number
  arriba: number
  ancho: number
  alto: number
}

/** Cuánto hay que girar la página, en el sentido de las agujas del reloj, para leerla derecha. */
export type Giro = 0 | 90 | 180 | 270

export interface DocumentLine {
  /** Número de página dentro de todo lo que se leyó, desde 1. */
  page: number
  text: string
  origen?: 'texto' | 'ocr'
  caja?: Caja
}

export interface PaginaLeida {
  /** Página dentro de su archivo, desde 1. */
  numero: number
  giro: Giro
}

/** Una página de la revisión, con el archivo del que sale. */
export interface PaginaDelDocumento extends PaginaLeida {
  archivo: File
}
