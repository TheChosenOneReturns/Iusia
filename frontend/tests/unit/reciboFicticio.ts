import type { DocumentLine } from '../../src/lib/documentos/tipos'

/**
 * Recibos inventados: personas, números e importes ficticios. No copian uno real, porque ANSES no publica el formato;
 * cubren las tres maneras de mostrar un descuento.
 */
const pagina = (...filas: (string | [texto: string, derecha: number])[]): DocumentLine[] => filas.map((fila, i) => {
  const [text, derecha] = typeof fila === 'string' ? [fila, 0.6] : fila
  return { page: 1, text, origen: 'texto', caja: { izquierda: 0.08, arriba: 0.05 + i * 0.03, ancho: derecha - 0.08, alto: 0.015 } }
})

const encabezado = [
  'ADMINISTRACIÓN NACIONAL DE LA SEGURIDAD SOCIAL',
  'RECIBO DE HABERES',
  'APELLIDO Y NOMBRE: PERSONA FICTICIA  CUIL: 27-00000000-1',
  'BENEFICIO: 15-0-0000000-0  BANCO FICTICIO SUCURSAL 001',
  'FECHA DE PAGO: 10/11/2026',
]

/** Dos columnas: los descuentos están más a la derecha. Da la solicitud del ejemplo `recibo` del contrato. */
export const reciboDosColumnas = () => pagina(
  ...encabezado,
  'MENSUAL 11/2026',
  ['CÓDIGO  CONCEPTO  HABERES  DESCUENTOS', 0.92],
  ['001001  PRESTACIÓN BÁSICA UNIVERSAL  203.182,22', 0.7],
  ['001002  PRESTACIÓN COMPENSATORIA  250.000,00', 0.7],
  ['001003  PREST. ADICIONAL POR PERMANENCIA  155.000,00', 0.7],
  ['OBRA SOCIAL  23.166,18', 0.92],
  ['CRÉDITO ANSES  20.000,00', 0.92],
  ['TOTALES  608.182,22  43.166,18', 0.92],
  ['NETO A COBRAR  $ 565.016,04', 0.92],
)

/** Una sola columna, con secciones. */
export const reciboPorSecciones = () => pagina(
  ...encabezado,
  'Período: junio de 2026',
  'CONCEPTOS REFERIDOS AL COBRO',
  'P.B.U.  180.000,00',
  'P.A.P.  900.000,00',
  'Prestación anual complementaria  540.000,00',
  'DESCUENTOS',
  'Obra social  40.000,00',
  'Entidad Ficticia 0123  15.000,00',
  'Importe neto  1.565.000,00',
)

/** Una columna, con el signo menos delante o detrás. */
export const reciboConSignos = () => pagina(
  ...encabezado,
  'Haberes de agosto 2026',
  'HABER MENSUAL  30,00  3.200.000,00',
  'LEY 24.463 ART. 9  -211.234,18',
  'OBRA SOCIAL  $ 166.000,00-',
  'LÍQUIDO  2.822.765,82',
)
