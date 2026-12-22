import { describe, expect, it } from 'vitest'
import { leerRenglones } from '../../src/features/recibo/leerRenglones'
import { reciboConSignos, reciboDosColumnas, reciboPorSecciones } from './reciboFicticio'
import type { DocumentLine } from '../../src/lib/documentos/tipos'

const resumen = (lineas: DocumentLine[]) => leerRenglones(lineas).conceptos.map(({ codigo, descripcion, monto, signo }) => [codigo, descripcion, monto, signo])
const texto = (...renglones: string[]): DocumentLine[] => renglones.map((text) => ({ page: 1, text, origen: 'texto' }))

describe('Renglones de un recibo (E2-02)', () => {
  it('a dos columnas, la posición dice cuál es un descuento', () => {
    const recibo = leerRenglones(reciboDosColumnas())
    expect(resumen(reciboDosColumnas())).toEqual([
      ['001001', 'PRESTACIÓN BÁSICA UNIVERSAL', '203182.22', 'suma'],
      ['001002', 'PRESTACIÓN COMPENSATORIA', '250000.00', 'suma'],
      ['001003', 'PREST. ADICIONAL POR PERMANENCIA', '155000.00', 'suma'],
      [undefined, 'OBRA SOCIAL', '23166.18', 'resta'],
      [undefined, 'CRÉDITO ANSES', '20000.00', 'resta'],
    ])
    expect(recibo.periodo?.valor).toBe('2026-11')
    expect(recibo.neto?.valor).toBe('565016.04')
    expect(recibo.avisos).toEqual([])
  })

  it('con secciones, vale la sección donde está', () => {
    const recibo = leerRenglones(reciboPorSecciones())
    expect(resumen(reciboPorSecciones())).toEqual([
      [undefined, 'P.B.U.', '180000.00', 'suma'],
      [undefined, 'P.A.P.', '900000.00', 'suma'],
      [undefined, 'Prestación anual complementaria', '540000.00', 'suma'],
      [undefined, 'Obra social', '40000.00', 'resta'],
      [undefined, 'Entidad Ficticia 0123', '15000.00', 'resta'],
    ])
    expect(recibo.periodo?.valor).toBe('2026-06')
    expect(recibo.neto?.valor).toBe('1565000.00')
  })

  it('el signo menos puede ir delante o detrás, y una cantidad no es el importe', () => {
    const recibo = leerRenglones(reciboConSignos())
    expect(resumen(reciboConSignos())).toEqual([
      [undefined, 'HABER MENSUAL', '3200000.00', 'suma'],
      [undefined, 'LEY 24.463 ART. 9', '211234.18', 'resta'],
      [undefined, 'OBRA SOCIAL', '166000.00', 'resta'],
    ])
    expect(recibo.conceptos[0].aviso).toBe('El renglón trae 2 importes y se tomó el último.')
    expect(recibo.periodo?.valor).toBe('2026-08')
    expect(recibo.neto?.valor).toBe('2822765.82')
  })

  it('dos conceptos en el mismo renglón: el de la izquierda suma y el de la derecha resta', () => {
    const lineas: DocumentLine[] = [
      { page: 1, text: 'HABERES  DESCUENTOS', caja: { izquierda: 0.1, arriba: 0.1, ancho: 0.8, alto: 0.02 } },
      { page: 1, text: 'P.B.U.  200.000,00  OBRA SOCIAL  6.000,00', caja: { izquierda: 0.1, arriba: 0.15, ancho: 0.8, alto: 0.02 } },
    ]
    expect(resumen(lineas).map(([, nombre, monto, signo]) => [nombre, monto, signo])).toEqual([
      ['P.B.U.', '200000.00', 'suma'], ['OBRA SOCIAL', '6000.00', 'resta'],
    ])
  })

  it('con las dos columnas impresas, vale la que no es cero', () => {
    const lineas = texto('CONCEPTO  HABERES  DESCUENTOS', 'PBU  200.000,00  0,00', 'OBRA SOCIAL  0,00  6.000,00')
      .map((linea, i) => ({ ...linea, caja: { izquierda: 0.1, arriba: i / 10, ancho: 0.8, alto: 0.02 } }))
    expect(resumen(lineas).map(([, , monto, signo]) => [monto, signo])).toEqual([['200000.00', 'suma'], ['6000.00', 'resta']])
  })

  it('sin columnas ni secciones, reconoce los descuentos que define ANSES', () => {
    expect(resumen(texto('PBU 200.000,00', 'Obra social 6.000,00', 'Ley 24.463 art. 9 10,00', 'Cuota moratoria 5,00')).map(([, , , signo]) => signo))
      .toEqual(['suma', 'resta', 'resta', 'resta'])
  })

  it('cada concepto apunta a su renglón', () => {
    const lineas = reciboDosColumnas()
    for (const { lineas: [indice], monto } of leerRenglones(lineas).conceptos) {
      expect(lineas[indice].text.replace(/\./g, '')).toContain(monto.replace('.', ','))
    }
  })

  it('el nombre, el CUIL, el beneficio y los totales no son conceptos', () => {
    const recibo = leerRenglones([
      ...reciboDosColumnas(),
      ...texto('PERSONA FICTICIA 27-00000000-1 608.182,22', 'CBU 0000000000000000000000 1,00', 'Haber bruto 608.182,22', 'SUBTOTAL 1,00'),
    ])
    expect(recibo.conceptos).toHaveLength(5)
    expect(JSON.stringify(recibo.conceptos)).not.toMatch(/PERSONA|27-00000000|CBU|bruto|TOTAL/i)
  })

  it('una fecha con día no es el período, y avisa si el documento trae dos meses', () => {
    expect(leerRenglones(texto('FECHA DE PAGO 10/11/2026', 'PBU 1,00')).periodo).toBeUndefined()
    expect(leerRenglones(texto('Mensual 202611', 'PBU 1,00')).periodo?.valor).toBe('2026-11')
    const dos = leerRenglones(texto('MENSUAL 10/2026', 'PBU 1,00', 'MENSUAL 11/2026', 'PBU 2,00'))
    expect(dos.periodo?.valor).toBe('2026-10')
    expect(dos.avisos[0]).toContain('más de un mes')
  })

  it('sin conceptos, lo dice', () => {
    expect(leerRenglones(texto('Hola')).avisos[0]).toContain('No encontramos conceptos')
  })
})
