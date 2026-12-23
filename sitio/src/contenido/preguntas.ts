import type { Pregunta } from './sitio'

/**
 * Las preguntas frecuentes. Las cinco primeras van en la portada y todas en su página.
 * Cada respuesta dice solo lo que hace el código o lo que está decidido en MEMORY.md; si algo depende de la
 * configuración del servidor (por ejemplo, el ingreso con Google), no se promete.
 */
export const PREGUNTAS_GENERALES: readonly Pregunta[] = [
  {
    pregunta: '¿Qué es Iusia?',
    respuesta:
      'Una herramienta de cálculo previsional argentino para abogados, gestores y peritos. Dice si una persona se puede jubilar, calcula el haber inicial, el retiro, la pensión, la movilidad y la liquidación de sentencias, compara lo que otorgó ANSES y deja cada importe con su fórmula, su norma y su fuente oficial.',
  },
  {
    pregunta: '¿De dónde salen los montos, los índices y las tasas?',
    respuesta:
      'De tablas cargadas del texto oficial de cada norma: resoluciones de ANSES, decretos, disposiciones de la Secretaría de Seguridad Social, el BCRA y el INDEC. Cada resultado informa con qué versión de los datos se calculó.',
  },
  {
    pregunta: '¿Aplica el criterio oficial o el judicial?',
    respuesta:
      'Los dos, sobre la misma historia. El haber se puede calcular con el índice oficial o actualizando las remuneraciones hasta 02/2009 con el ISBIC (Elliff, Blanco), y la movilidad admite los tramos que fija una sentencia: Badaro, la Ley 27.426 recalculada, el IPC mensual o la regla del título. El comparativo pone los escenarios en un solo cuadro.',
  },
  {
    pregunta: '¿Qué advierte cada cálculo?',
    respuesta:
      'Cada resultado trae sus advertencias: lo que se declaró y Iusia no puede comprobar, los criterios de interpretación que usó y lo que no se descuenta. Por ejemplo, la liquidación avisa que no descuenta retenciones de Ganancias.',
  },
  {
    pregunta: '¿Cómo se comprueba una constancia?',
    respuesta:
      'Con su código o su QR, en la verificación pública de Iusia, sin cuenta. Muestra la fecha, qué cálculo es, con qué datos se hizo y si la firma es válida. No muestra datos de la persona ni importes.',
  },
  {
    pregunta: '¿Qué pasa con la Historia Laboral que cargo?',
    respuesta:
      'Tu navegador lee el PDF o las fotos sin subir el archivo. Podés cancelar o descartar la lectura sin cambiar el caso. Al confirmar, se incorporan las filas elegidas y, si los marcás, el nombre y la fecha de cese. El autoguardado puede enviar el borrador al servidor de Iusia antes de calcular. Iusia no pide la clave de la Seguridad Social.',
  },
  {
    pregunta: '¿Cómo se entregan los resultados?',
    respuesta:
      'Cada resultado se imprime o se guarda en PDF; el haber, la movilidad, la liquidación y las calculadoras se descargan también en Excel. El expediente junta los cálculos del caso, con la trazabilidad de cada uno y el código de verificación de las etapas que tienen constancia.',
  },
  {
    pregunta: '¿Es difícil de usar?',
    respuesta:
      'Trae una guía: una pluma que te muestra cada herramienta funcionando sobre la pantalla de verdad, con un caso de ejemplo. En cualquier momento, el botón «Guía» explica la pantalla que estés mirando.',
  },
  {
    pregunta: '¿Puedo trabajar con otras personas del estudio?',
    respuesta:
      'Sí. Quien es titular del estudio invita por correo, y todos los integrantes ven los casos del estudio, salvo los que se reservan. Cada caso lo cambian quien lo lleva, el titular y las personas que ellos elijan.',
  },
  {
    pregunta: '¿Hay un período de prueba?',
    respuesta: 'Sí: al crear la cuenta se abre tu estudio, con 30 días de prueba.',
  },
] as const
