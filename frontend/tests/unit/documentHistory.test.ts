import { describe, expect, it } from 'vitest'
import { nombrePropio, notaAguinaldoSinSeparar, parseDocumentHistory } from '../../src/features/caso/documentHistory'
import { historiaFicticia } from './historiaFicticia'

const resumenServicio = ({ row, estado, tipoEmpleo }: { row: { desde: string; hasta: string; tipo: string; con_aportes: boolean }; estado: string; tipoEmpleo: string }) =>
  [row.desde, row.hasta, row.tipo, row.con_aportes, estado, tipoEmpleo].join(' ')

describe('Historia Laboral de ANSES', () => {
  const doc = parseDocumentHistory(historiaFicticia())

  it('lee la emisión y el nombre sin deducir el sexo del CUIL', () => {
    expect(doc.formato).toBe('anses')
    expect(doc.emitido).toBe('2026-11-15')
    expect(doc).not.toHaveProperty('sexoSugerido')
    expect(doc.ocr).toBe(false)
    expect(doc.nombre).toBe('Persona Ficticia')
    expect(JSON.stringify(doc)).not.toContain('27-00000000-1')
  })

  it.each(['20', '23', '24', '27'])('no usa el prefijo %s como dato del afiliado', (prefijo) => {
    const lines = historiaFicticia().map((line) => ({ ...line, text: line.text.replaceAll('27-00000000-1', prefijo + '-00000000-1') }))
    expect(parseDocumentHistory(lines)).not.toHaveProperty('sexoSugerido')
  })

  it('propone como cese el fin del último servicio listo con aportes', () => {
    expect(doc.ceseSugerido).toBe('2026-10-31')
  })

  it('escribe el nombre en mayúsculas y minúsculas, con las partículas en minúscula', () => {
    expect(nombrePropio('PEREZ DE LA FUENTE MARIA')).toBe('Perez de la Fuente Maria')
    expect(nombrePropio("D'ANGELO JUAN-PABLO")).toBe("D'Angelo Juan-Pablo")
    expect(nombrePropio('ÑANDÚ  ÁLVAREZ')).toBe('Ñandú Álvarez')
  })

  it('arma los servicios con la evidencia de aportes y deja para revisar lo que el resumen no respalda', () => {
    expect(doc.services.map(resumenServicio)).toEqual([
      '1991-03-01 1991-12-31 dependencia false revisar dependencia',
      '1992-01-01 1992-12-31 dependencia true lista dependencia',
      '1994-07-01 1994-09-30 autonomo true revisar autonomo',
      '1998-10-01 1998-10-31 dependencia false revisar dependencia',
      '1998-11-01 1999-01-31 dependencia true lista dependencia',
      '2022-10-01 2022-12-31 dependencia true lista casas_particulares',
      '2026-02-16 2026-10-31 dependencia true lista dependencia',
    ])
    const actual = doc.services.at(-1)!
    expect(actual.nota).toContain('Inicio según la relación laboral.')
    expect(actual.nota).toContain('Sigue vigente')
    expect(doc.services[2].nota).toContain('renta de referencia')
    expect(doc.services[5].nota).toContain('casas particulares')
  })

  it('transcribe REM. IMP. SS y lleva la columna S.A.C. aparte, sin restar nada', () => {
    const junio = doc.payments.find(({ row }) => row.periodo === '2026-06')!
    expect(junio.row).toEqual({ periodo: '2026-06', monto: '1500000.00', tipo: 'dependencia', sac: '500000.00' })
    expect(junio.estado).toBe('lista')
    expect(doc.payments.find(({ row }) => row.periodo === '2026-02')!.row.monto).toBe('450000.00')
  })

  it('marca para revisar el aguinaldo sin separar, los códigos que no son «C» y descarta lo repetido', () => {
    const porMes = Object.fromEntries(doc.payments.map((fila) => [fila.row.periodo, fila]))
    expect(porMes['1998-12'].estado).toBe('revisar')
    expect(porMes['1998-12'].nota).toBe(notaAguinaldoSinSeparar)
    expect(porMes['1998-11'].nota).toContain('Código «E»')
    expect(porMes['1999-01'].estado).toBe('lista')
    expect(doc.payments).toHaveLength(12)
    expect(doc.payments.filter(({ estado }) => estado === 'lista')).toHaveLength(10)
    expect(doc.avisos.map(({ texto }) => texto)).toEqual(expect.arrayContaining([
      expect.stringContaining('1 mes trae el aguinaldo en la columna S.A.C.'),
      expect.stringContaining('1 mes de junio o diciembre parece incluir el aguinaldo sin separar'),
      expect.stringContaining('1 fila repetida'),
    ]))
  })

  it('explica lo que no incorpora', () => {
    expect(doc.omitidas.map(({ seccion, texto, motivo }) => `${seccion}: ${texto}: ${motivo}`)).toEqual([
      'Aportes desde 07/1994: EMPRESA UNO FICTICIA SA · 10/1998: REM. IMP. SS en cero: el mes no tiene remuneración sujeta a aportes.',
      'Blanqueo: 1 renglón: Registro informativo: no se incorpora solo. Revisalo con el original.',
    ])
  })

  it('resume el plan de pagos en un renglón y un aviso, no en una fila por cuota', () => {
    const lineas = historiaFicticia()
    const plan = lineas.findIndex(({ text }) => text === 'PLAN DE PAGOS')
    const cuotas = ['01', '02', '03'].map((mes, i) => ({
      ...lineas[plan], text: `${mes}/2010  12.345,67  1234567890  0${i + 2}/2010  1.000.000,00  CUOTA PAGA`,
    }))
    const conPlan = parseDocumentHistory([...lineas.slice(0, plan + 1), ...cuotas, ...lineas.slice(plan + 2)])

    expect(conPlan.omitidas.filter(({ seccion }) => seccion === 'Plan de pagos')).toEqual([
      { page: lineas[plan].page, lineas: [plan + 1, plan + 2, plan + 3], seccion: 'Plan de pagos', texto: '3 renglones de 01/2010 a 04/2010', motivo: 'Registro informativo: no se incorpora solo. Revisalo con el original.' },
    ])
    expect(conPlan.avisos).toContainEqual({
      nivel: 'info',
      texto: 'Registra un plan de pagos de 3 renglones, con períodos de 01/2010 a 04/2010: es una moratoria o una deuda regularizada, no remuneraciones. Si es una moratoria, revisala en Moratoria.',
    })
  })

  it('carga la UCAP con el pago acreditado como moratoria de la Ley 27.705, y deja para revisar lo que no muestra pago', () => {
    const lineas = historiaFicticia()
    const plan = lineas.findIndex(({ text }) => text === 'PLAN DE PAGOS')
    const conUcap = lineas.flatMap((linea, indice) => {
      // El resumen informa la UCAP sin CUIT ni cuenta.
      if (linea.text.startsWith('PAGOS Y TRANSF AUTONOMOS')) return [{ ...linea, text: 'UCAP UNIDAD CANCELACION APORTE  01/1993  06/1994' }, linea]
      if (indice === plan + 1) {
        return [
          { ...linea, text: 'PERÍODO  IMPORTE  PERÍODO  N° VEP  MES DE PAGO  IMPORTE TOTAL  ESTADO' },
          ...Array.from({ length: 12 }, (_, i) => ({
            ...linea, text: `${String(i + 1).padStart(2, '0')}/1993  10.000,00  1234567890  03/2025  120.000,00  PAGO ACREDITADO`,
          })),
        ]
      }
      return [linea]
    })
    const leido = parseDocumentHistory(conUcap)

    const ucap = leido.services.filter(({ tipoEmpleo }) => tipoEmpleo === 'moratoria')
    expect(ucap.map(resumenServicio)).toEqual([
      '1993-01-01 1993-12-31 autonomo true lista moratoria',
      '1994-01-01 1994-06-30 autonomo true revisar moratoria',
    ])
    expect(ucap.every(({ row }) => row.moratoria === true && row.regimen_moratoria === 'ley_27705')).toBe(true)
    expect(ucap[0].nota).toContain('12 meses regularizados con la UCAP (Ley 27.705, cap. III)')
    expect(ucap[1].nota).toContain('no muestra el pago acreditado')
    expect(leido.avisos.map(({ texto }) => texto)).toEqual(expect.arrayContaining([
      expect.stringContaining('12 meses figuran como moratoria de la Ley 27.705'),
      expect.stringContaining('6 meses de moratoria no muestran el pago acreditado'),
    ]))
    // El plan ya se incorporó con sus meses: no queda como registro informativo.
    expect(leido.omitidas.some(({ seccion }) => seccion === 'Plan de pagos')).toBe(false)
    expect(leido.avisos.some(({ texto }) => texto.startsWith('Registra un plan de pagos'))).toBe(false)
    expect(leido.empleos.find(({ tipo }) => tipo === 'moratoria')).toMatchObject({ desde: '1993-01', hasta: '1994-06', mesesConAportes: 12 })
    // La moratoria no propone la fecha de cese.
    expect(leido.ceseSugerido).toBe('2026-10-31')
  })

  it('si ningún pago del plan cae en la moratoria, el plan sigue como registro informativo', () => {
    const lineas = historiaFicticia()
    const plan = lineas.findIndex(({ text }) => text === 'PLAN DE PAGOS')
    const conPlanAjeno = lineas.flatMap((linea, indice) => {
      if (linea.text.startsWith('PAGOS Y TRANSF AUTONOMOS')) return [{ ...linea, text: 'UCAP UNIDAD CANCELACION APORTE  01/1993  06/1994' }, linea]
      if (indice === plan + 1) return [{ ...linea, text: '01/2010  10.000,00  1234567890  03/2025  10.000,00  PAGO ACREDITADO' }]
      return [linea]
    })
    const leido = parseDocumentHistory(conPlanAjeno)

    expect(leido.services.filter(({ tipoEmpleo, estado }) => tipoEmpleo === 'moratoria' && estado === 'revisar')).toHaveLength(1)
    expect(leido.avisos.some(({ texto }) => texto.startsWith('Registra un plan de pagos'))).toBe(true)
  })

  it('cuenta como mes con aportes el que se declaró en un régimen especial y deja su importe para revisar', () => {
    const conEspecial = historiaFicticia().map((linea) => linea.text.includes('30-22222222-2  C  09/2026')
      ? { ...linea, text: 'EMPRESA DOS FICTICIA  30-22222222-2  C D  09/2026  30  0  1.100.000,00  0,00  1.100.000,00  0,00' }
      : linea)
    const leido = parseDocumentHistory(conEspecial)

    const actual = leido.services.at(-1)!
    expect(resumenServicio(actual)).toBe('2026-02-16 2026-10-31 dependencia true lista dependencia')
    expect(actual.nota).toContain('1 de ellos se declaró en un régimen especial (REM. REG. ESP.)')
    const septiembre = leido.payments.find(({ row }) => row.periodo === '2026-09')!
    expect(septiembre.estado).toBe('revisar')
    expect(septiembre.row).toEqual({ periodo: '2026-09', monto: '1100000.00', tipo: 'dependencia' })
    expect(septiembre.nota).toContain('REM. IMP. SS en cero y REM. REG. ESP. con importe')
    expect(leido.omitidas.some(({ texto }) => texto.endsWith('09/2026'))).toBe(false)
    expect(leido.avisos.map(({ texto }) => texto)).toContainEqual(expect.stringContaining('1 mes trae la remuneración solo en REM. REG. ESP.'))
  })

  it('resume cada empleo con sus meses con aportes y remuneraciones', () => {
    expect(doc.empleos.map((e) => [e.tipo, e.desde, e.hasta, e.mesesConAportes, e.remuneraciones])).toEqual([
      ['dependencia', '1991-03', '1992-12', 12, 0],
      ['autonomo', '1994-07', '1994-09', 3, 0],
      ['dependencia', '1998-10', '1999-01', 3, 3],
      ['casas_particulares', '2022-10', '2022-12', 3, 0],
      ['dependencia', '2026-02', '2026-10', 9, 9],
    ])
  })

  it('tolera los espacios que deja el OCR y lo avisa', () => {
    const ocr = historiaFicticia().map((linea) => ({
      ...linea,
      origen: 'ocr' as const,
      text: linea.text.replace(/(\d{2})-(\d{8})-(\d)/g, '$1 - $2 - $3').replace(/(\d{2})\/(\d{4})/g, '$1 / $2'),
    }))
    const leido = parseDocumentHistory(ocr)

    expect(leido.ocr).toBe(true)
    expect(leido.services.map(resumenServicio)).toEqual(doc.services.map(resumenServicio))
    expect(leido.payments).toHaveLength(12)
    expect(leido.avisos[0].texto).toContain('OCR')
  })

  it('sin el encabezado de columnas no toma importes a ciegas', () => {
    const sinEncabezado = historiaFicticia().filter(({ text }) => !text.startsWith('TOTAL') && !text.startsWith('RAZÓN SOCIAL  CUIT  P'))
    const leido = parseDocumentHistory(sinEncabezado)

    expect(leido.payments).toHaveLength(0)
    expect(leido.omitidas.some(({ motivo }) => motivo.includes('Falta el encabezado'))).toBe(true)
  })
})

describe('Otros documentos', () => {
  it('una planilla con períodos e importes queda toda para revisar', () => {
    const doc = parseDocumentHistory([
      { page: 1, text: 'CERTIFICACIÓN DE SERVICIOS Y REMUNERACIONES' },
      { page: 1, text: 'Período Remuneración Aportes' },
      { page: 1, text: '03/2020  $ 85.000,50  9.350,05' },
      { page: 1, text: 'abril 2020  85.000,50' },
      { page: 1, text: 'Servicios del 01/03/2010 al 30/04/2020' },
      { page: 1, text: 'Total del año 2020' },
    ])

    expect(doc.formato).toBe('generico')
    expect(doc.payments.map(({ row, estado }) => [row.periodo, row.monto, estado])).toEqual([
      ['2020-03', '85000.50', 'revisar'],
      ['2020-04', '85000.50', 'revisar'],
    ])
    expect(doc.payments[0].nota).toContain('primero de 2 importes')
    expect(doc.services.map(({ row, estado }) => [row.desde, row.hasta, row.con_aportes, estado])).toEqual([
      ['2010-03-01', '2020-04-30', false, 'revisar'],
    ])
  })

  it('un documento sin datos lo dice en lugar de devolver una tabla vacía', () => {
    const doc = parseDocumentHistory([{ page: 1, text: 'Recibo de luz' }, { page: 1, text: 'Gracias por su pago' }])

    expect(doc.formato).toBe('desconocido')
    expect(doc.avisos[0].texto).toContain('¿Es una Historia Laboral')
  })
})
