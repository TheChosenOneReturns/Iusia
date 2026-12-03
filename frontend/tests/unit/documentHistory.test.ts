import { describe, expect, it } from 'vitest'
import { parseDocumentHistory } from '../../src/features/caso/documentHistory'

const monthlyHeader = 'RAZÓN SOCIAL CUIT P T.R. PERÍODO DIAS HORAS REM REM REM. S.A.C.'
const monthlySubheader = 'TOTAL IMP. SS REG. ESP.'

function page(page: number, ...texts: string[]) {
  return texts.map((text) => ({ page, text }))
}

describe('Historia Laboral de ANSES', () => {
  it('propone fechas de los tramos del resumen, sin certificar aportes ni mezclar altas y bajas', () => {
    const result = parseDocumentHistory(page(1,
      'RESUMEN HISTORIA LABORAL',
      'RAZÓN SOCIAL CUIT/CUENTA DESDE HASTA',
      'EMPLEADOR DE EJEMPLO  30-12345678-9  01/2020  02/2020',
      'OTRO EMPLEADOR FICTICIO  19283746  02/2020  05/2020',
      'MONOTRIBUTO CONTRIBUYENTE FICTICIO  20-12345678-9  08/2021  02/2022',
      'SIN FECHA DE FIN  19283746  12/2021',
      'FECHA INVÁLIDA  19283746  13/2021  05/2022',
      'RELACIÓN LABORAL',
      'RAZÓN SOCIAL CUIT FECHA CUENTA FECHA ALTA FECHA BAJA MOD. TRABAJ CUIL/T ALTA',
      'EMPLEADOR DE EJEMPLO 30-12345678-9  15/01/2020  07/03/2020',
      'APORTES EN RELACIÓN DE DEPENDENCIA ANTERIORES AL 06/94',
      'EMPLEADOR HISTÓRICO 19283746 1993 00 01/01 - 12/12 12',
    ))

    expect(result.services).toEqual([
      { page: 1, label: 'EMPLEADOR DE EJEMPLO', row: {
        desde: '2020-01-01', hasta: '2020-02-29', tipo: 'dependencia', con_aportes: false,
      } },
      { page: 1, label: 'OTRO EMPLEADOR FICTICIO', row: {
        desde: '2020-02-01', hasta: '2020-05-31', tipo: 'dependencia', con_aportes: false,
      } },
    ])
    expect(result.pending).toHaveLength(3)
    expect(result.warnings.join(' ')).toMatch(/Confirmá las fechas y si hubo aportes/)
  })

  it('lee la remuneración imponible con precisión y conserva empleadores simultáneos entre páginas', () => {
    const result = parseDocumentHistory([
      ...page(3, monthlyHeader, monthlySubheader,
        'EMPLEADOR UNO 30-12345678-9 C 05/2020 31 0 20.000,99 12.345,67 0,00 0,00'),
      ...page(4, 'EMPLEADOR DOS 30-87654321-0 C A 05/2020 31 0 19.000,00 14.567,89 0,00 0,00'),
    ])

    expect(result.payments).toEqual([
      { page: 3, label: 'EMPLEADOR UNO · 05/2020', row: {
        periodo: '2020-05', monto: '12345.67', tipo: 'dependencia',
      } },
      { page: 4, label: 'EMPLEADOR DOS · 05/2020', row: {
        periodo: '2020-05', monto: '14567.89', tipo: 'dependencia',
      } },
    ])
    expect(result.pending).toEqual([])
  })

  it('deja las columnas ambiguas, el SAC y el régimen especial para revisión', () => {
    const result = parseDocumentHistory(page(4,
      monthlyHeader,
      'SIN SUBENCABEZADO 30-12345678-9 C 01/2020 30 0 19.000,00 14.567,89 0,00 0,00',
      monthlySubheader,
      'CON SAC 30-12345678-9 C 02/2020 30 0 19.000,00 14.567,89 0,00 6.500,00',
      'CON RÉGIMEN 30-12345678-9 C 03/2020 30 0 19.000,00 14.567,89 2.000,00 0,00',
      'MAL LEÍDO 30-12345678-9 C 04/2020 30 0 19.000,00 14.567,8O 0,00 0,00',
      'IMPORTE AUSENTE 30-12345678-9 C 05/2020 30 0 19.000,00 0,00 0,00',
    ))

    expect(result.payments).toEqual([])
    expect(result.pending.map(({ reason }) => reason)).toEqual([
      expect.stringMatching(/encabezado/),
      expect.stringMatching(/aguinaldo/),
      expect.stringMatching(/régimen especial/),
      expect.stringMatching(/ilegibles/),
      expect.stringMatching(/columnas/),
    ])
  })

  it('no interpreta pagos de monotributo ni registros sin sección como remuneraciones', () => {
    const result = parseDocumentHistory([
      ...page(1, 'SIN TABLA FICTICIA 30-12345678-9 C 05/2020 31 0 20.000,99 12.345,67 0,00 0,00'),
      ...page(2, 'MONOTRIBUTO', 'DETALLE DE PAGOS/TRANSFERENCIA',
        'C 05/2020 001 1.500,00 13/05/2020 15/05/2020',
        'FORMA PARECIDA 30-12345678-9 C 05/2020 31 0 20.000,99 12.345,67 0,00 0,00'),
    ])

    expect(result.services).toEqual([])
    expect(result.payments).toEqual([])
    expect(result.warnings.join(' ')).toMatch(/monotributo/)
  })
})
