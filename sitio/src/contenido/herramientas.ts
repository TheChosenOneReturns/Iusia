/**
 * Las doce herramientas de Iusia: la pregunta que resuelve cada una y su página (`/funciones/<slug>/`). Cada frase dice
 * solo lo que la aplicación hace hoy. Si algo cambia allá, se cambia acá: el sitio no comparte código con ella.
 */
import type { ImageMetadata } from 'astro'
import type { Pregunta } from './sitio'

const fotos = import.meta.glob<ImageMetadata>('../imagenes/*.webp', { eager: true, import: 'default' })
/** Una captura de la aplicación con un caso ficticio. */
export const foto = (nombre: string): ImageMetadata => fotos[`../imagenes/${nombre}.webp`]!

/** El orden es el de un caso: qué puede pedir, cuánto le toca, cuánto le deben. */
const HERRAMIENTAS = [
  { slug: 'derecho-a-jubilarse', tono: 'derecho', grabado: 'escudo', nombre: 'Derecho a jubilarse', pregunta: '¿Reúne los requisitos para jubilarse?', corta: 'Requisitos cumplidos, pendientes y otras vías posibles.', pantalla: '/derecho', foto: 'derecho', alt: 'Cumple los requisitos evaluados para la jubilación ordinaria' },
  { slug: 'que-regimen-conviene', tono: 'encuadre', grabado: 'legajos', nombre: 'En qué régimen encuadra', pregunta: '¿En qué régimen encuadra?', corta: 'Todas las vías posibles, con el haber de cada una.', pantalla: '/encuadre', foto: 'encuadre', alt: 'El haber por el régimen docente es de $ 1.312.000,00 y por el general, de $ 905.182,22' },
  { slug: 'moratoria', tono: 'moratoria', grabado: 'reloj-arena', nombre: 'Moratoria', pregunta: '¿Cuántos aportes faltan?', corta: 'Meses pendientes y períodos que pueden regularizarse.', pantalla: '/moratoria', foto: 'moratoria', alt: 'Faltan 28 meses con aportes y con el plan se completan' },
  { slug: 'haber-inicial', tono: 'haber', grabado: 'balanza', nombre: 'Haber inicial', pregunta: '¿Cuál es el haber inicial?', corta: 'El haber, el neto estimado y el fundamento de cada importe.', pantalla: '/haber-inicial', foto: 'haber', alt: 'Haber inicial de $ 1.387.099,73, con el neto estimado' },
  { slug: 'comparar-con-anses', tono: 'anses', grabado: 'sello', nombre: 'Comparar con ANSES', pregunta: '¿Es correcto el haber otorgado?', corta: 'La diferencia mensual y sus causas.', pantalla: '/conciliacion', foto: 'anses-causas', alt: 'Las causas de la diferencia: un mes no computado, un aguinaldo sin deducir y un año omitido' },
  { slug: 'retiro-por-invalidez', tono: 'retiro', grabado: 'faro', nombre: 'Retiro por invalidez', pregunta: '¿Cuánto corresponde por invalidez?', corta: 'El ingreso base, el retiro y sus requisitos.', pantalla: '/retiro-invalidez', foto: 'retiro', alt: 'Retiro por invalidez de $ 1.555.420,85' },
  { slug: 'pension-por-fallecimiento', tono: 'pension', grabado: 'arbol', nombre: 'Pensión por fallecimiento', pregunta: '¿Qué parte corresponde a cada beneficiario?', corta: 'Derecho, porcentaje e importe de cada beneficiario.', pantalla: '/pension', foto: 'pension', alt: 'La parte de cada beneficiario de una pensión' },
  { slug: 'movilidad', tono: 'movilidad', grabado: 'reloj', nombre: 'Movilidad', pregunta: '¿Cuál es el haber actualizado?', corta: 'El haber de cada mes, según la ley o la sentencia.', pantalla: '/movilidad', foto: 'movilidad', alt: 'El haber mes a mes, de $ 640.000,00 a $ 871.938,22' },
  { slug: 'comparar-escenarios', tono: 'comparativo', grabado: 'sello', nombre: 'Comparar escenarios', pregunta: '¿Qué resulta de cada criterio?', corta: 'El resultado de cada criterio, en un solo cuadro.', pantalla: '/comparativo', foto: 'comparativo', alt: 'El retroactivo del mismo caso con cada criterio' },
  { slug: 'liquidacion-de-sentencias', tono: 'liquidacion', grabado: 'monedas', nombre: 'Liquidación de sentencias', pregunta: '¿Cuánto se adeuda?', corta: 'Diferencias, aguinaldo e intereses sobre lo percibido.', pantalla: '/liquidacion', foto: 'liquidacion-meses', alt: 'El detalle mensual de una liquidación, con diferencias e intereses' },
  { slug: 'calculadoras', tono: 'calculadoras', grabado: 'abaco', nombre: 'Calculadoras', pregunta: '¿Cuánto vale hoy un importe?', corta: 'Intereses, actualización y monedas anteriores.', pantalla: '/calculadoras', foto: 'calculadoras', alt: 'Un importe de $ 100.000,00 con sus intereses: $ 197.091,10' },
  { slug: 'indices-oficiales', tono: 'indices', grabado: 'abaco', nombre: 'Índices oficiales', pregunta: '¿Cuál fue el índice de cada mes?', corta: 'Siete series oficiales, comparables entre sí.', pantalla: '/indices', foto: 'indices', alt: 'Variación mensual del IPC y del RIPTE' },
] as const

export type Slug = (typeof HERRAMIENTAS)[number]['slug']
export type Tono = (typeof HERRAMIENTAS)[number]['tono']

interface Texto {
  /** La descripción de la página para los buscadores: menos de 160 caracteres. */
  descripcion: string
  /** Debajo del `h1`. */
  bajada: string
  resuelve: readonly string[]
  incluye: readonly string[]
  preguntas: readonly Pregunta[]
}

const TEXTOS: Record<Slug, Texto> = {
  'derecho-a-jubilarse': {
    descripcion: 'Requisitos para jubilarse, condiciones pendientes y otras vías posibles, con una estimación del primer haber en la primera consulta.',
    bajada: 'Para la primera consulta: requisitos cumplidos, pendientes y haber estimado, antes de cargar el caso completo.',
    resuelve: [
      'Bastan la fecha de evaluación, el sexo, el nacimiento y los servicios. Iusia evalúa la edad y los aportes, suma los años por hijos y la compensación por exceso de edad, e informa si se cumplen los requisitos.',
      'Cuando se cumple una vía, estima el primer haber y el neto. En caso contrario, informa los años pendientes y las otras vías posibles, como la edad avanzada o la PUAM.',
    ],
    incluye: [
      'Cada requisito, con lo exigido y lo acreditado.',
      'Estimación con distintos promedios, sin repetir la carga.',
      'Servicios desde la Historia Laboral, desde una planilla o en forma manual.',
      'La consulta queda guardada con el caso y sirve para el cálculo completo.',
    ],
    preguntas: [
      {
        pregunta: '¿Se puede usar sin las remuneraciones?',
        respuesta: 'Sí. Para evaluar los requisitos no son necesarias. Para estimar el haber se puede indicar un promedio actualizado y compararlo con otros.',
      },
      {
        pregunta: '¿Garantiza el otorgamiento por parte de ANSES?',
        respuesta: 'No. Es una evaluación con los datos declarados: ANSES verifica los servicios y resuelve. El resultado lo advierte.',
      },
    ],
  },
  'que-regimen-conviene': {
    descripcion: 'Todas las vías de jubilación posibles para el mismo caso: cuáles se cumplen, qué falta en las demás y el haber de cada una.',
    bajada: 'Todas las vías posibles para la misma persona: las que cumple, lo pendiente en las demás y el haber de cada una.',
    resuelve: [
      'Corresponde cuando la persona prestó servicios en más de un régimen o el encuadre es dudoso. Con los servicios marcados en la carga, Iusia evalúa el régimen general, los especiales, la edad avanzada y la PUAM, y muestra los requisitos y el haber de cada vía.',
      'La de mayor haber se señala como un dato, no como una recomendación: cada vía indica sus incompatibilidades y lo que debe confirmarse.',
    ],
    incluye: [
      'Docentes, docentes universitarios, investigadores, magistrados y servicio exterior.',
      'Servicios diferenciales, como construcción, rural o tareas penosas, dentro del régimen general.',
      'La jubilación de la Ley 27.675 si hay un diagnóstico cargado.',
      'Acceso directo al cálculo completo de cualquiera de las vías.',
    ],
    preguntas: [
      {
        pregunta: '¿Es necesario repetir la carga para cada régimen?',
        respuesta: 'No. Se carga una vez. Si alguno de los servicios es de un régimen especial, Iusia pide solo la remuneración de ese cargo.',
      },
      {
        pregunta: '¿Qué ocurre si falta un dato?',
        respuesta: 'La vía lo indica. «Falta un dato» no equivale a incumplimiento: una vez completado, se vuelve a comparar.',
      },
    ],
  },
  'comparar-con-anses': {
    descripcion: 'El detalle del beneficio que otorgó ANSES contra el cálculo de Iusia: cuánta diferencia hay por mes, desde qué mes y por qué causa.',
    bajada: 'El detalle del beneficio, junto al cálculo de Iusia. Cuando no coinciden, se informan el importe y las causas.',
    resuelve: [
      'Se cargan el caso y los datos que informa ANSES: el haber, sus componentes, los años y los meses computados. Iusia compara ambos cálculos y distribuye la diferencia por causa: un mes no computado, un aguinaldo sin deducir, un tope, otro índice o un año omitido.',
      'La tabla mes por mes empieza por los que no coinciden. También controla que los datos del documento cierren entre sí.',
    ],
    incluye: [
      'Carga manual o desde una planilla. No es necesario completar todos los datos.',
      'La parte que ninguna causa explica, a la vista.',
      'La decisión del profesional sobre la diferencia, con su motivo, guardada con el caso.',
    ],
    preguntas: [
      {
        pregunta: '¿Es necesario transcribir todo el detalle del beneficio?',
        respuesta: 'No. Se completan los datos disponibles. Lo que el documento no informa queda señalado como no comparado.',
      },
      {
        pregunta: '¿Qué significa «sin explicar»?',
        respuesta: 'Es la parte del haber informado que no surge de los datos del documento. Si es significativa, corresponde revisar la carga o el documento.',
      },
    ],
  },
  'haber-inicial': {
    descripcion: 'El haber inicial de la jubilación con PBU, PC y PAP de la Ley 24.241, los regímenes especiales y diferenciales, y cada monto con su norma y su fuente.',
    bajada: 'PBU, PC y PAP de la Ley 24.241, con los regímenes especiales y diferenciales, el suplemento del 82 % del SMVM y el bono del mes.',
    resuelve: [
      'Con la Historia Laboral cargada, o con un promedio en modo simulación, Iusia evalúa los requisitos de edad y servicios, actualiza las remuneraciones con el índice de la Secretaría de Seguridad Social y arma el haber con sus tres componentes, los topes del alta y el cobro del mes.',
      'Si el caso no cumple la prestación solicitada, lo informa y muestra las otras vías posibles, como la edad avanzada o la PUAM, con su haber. Y si un tope que la Corte declaró inconstitucional en un caso cambia el haber, informa cuánto daría sin él.',
    ],
    incluye: [
      'Regímenes especiales: docente, docente universitario, investigador, magistrado y servicio exterior.',
      'Regímenes diferenciales: construcción, rural, tareas penosas, discapacidad y ceguera.',
      'Índice oficial o actualización judicial con el ISBIC hasta 02/2009 (Elliff, Blanco).',
      'Suplemento del art. 125 bis, bono previsional, bonificación por zona austral y neto estimado.',
      'Lectura de la Historia Laboral de ANSES en PDF o fotos, con revisión antes de agregar los datos.',
    ],
    preguntas: [
      {
        pregunta: '¿Incluye el suplemento del 82 % del SMVM y el bono?',
        respuesta: 'Sí. El resultado informa el haber, el suplemento del art. 125 bis de la Ley 24.241 cuando corresponde y el bono previsional del mes, cada uno con su fórmula y su norma, y el total del mes.',
      },
      {
        pregunta: '¿Qué ocurre si el caso no cumple los requisitos?',
        respuesta: 'El resultado lo informa requisito por requisito y muestra las otras vías de acceso posibles, como la jubilación por edad avanzada o la PUAM, cada una con su haber y sus requisitos.',
      },
    ],
  },
  'retiro-por-invalidez': {
    descripcion: 'El retiro por invalidez sobre el ingreso base de los últimos 60 meses, con sus requisitos, los topes del alta y la trazabilidad de cada paso.',
    bajada: 'El 70 % o el 50 % del ingreso base, según la condición de aportante, con los topes del alta y el cobro del mes.',
    resuelve: [
      'Iusia arma el ingreso base con las remuneraciones de los 60 meses que terminan en el mes de la invalidez, topeadas y actualizadas con el mismo índice que el haber inicial, y aplica el porcentaje de la condición de aportante (Ley 24.241 art. 97).',
      'El haber respeta el mínimo y el máximo del alta, y el cobro del mes suma el suplemento y el bono cuando corresponden.',
    ],
    incluye: [
      'Requisitos de incapacidad y de edad.',
      'Modo simulación con el ingreso base informado.',
      'Otras prestaciones de la persona, para el bono.',
      'Bonificación por zona austral.',
    ],
    preguntas: [
      {
        pregunta: '¿Cómo se calcula el ingreso base?',
        respuesta: 'Con las remuneraciones de los 60 meses que terminan en el mes de la invalidez, con el tope de cada mes y actualizadas con el mismo índice que el haber inicial. El haber es el 70 % del ingreso base para el aportante regular y el 50 % para el irregular con derecho.',
      },
      {
        pregunta: '¿Quién declara la condición de aportante?',
        respuesta: 'La persona que carga el caso. Iusia no la deduce de los servicios, y el resultado lo advierte.',
      },
    ],
  },
  'pension-por-fallecimiento': {
    descripcion: 'La pensión por fallecimiento y la parte de cada beneficiario, con la prorrata cuando la suma pasa del 100 % y los topes del alta.',
    bajada: 'La pensión del grupo y la parte de cada beneficiario, de un causante jubilado o en actividad.',
    resuelve: [
      'Con el haber del causante jubilado, o con el retiro que le habría correspondido si estaba en actividad, Iusia aplica los porcentajes de la Ley 24.241 a cada beneficiario y, si la suma pasa del 100 %, reduce las partes a prorrata.',
      'La pensión del grupo respeta el mínimo y el máximo del alta y se reparte al centavo: la suma de las partes es siempre la pensión del grupo.',
    ],
    incluye: [
      'Cónyuge, conviviente e hijos, con el derecho de cada uno a la fecha del fallecimiento.',
      'Suplemento y bono repartidos por beneficiario.',
      'Bonificación por zona austral para cada beneficiario.',
    ],
    preguntas: [
      {
        pregunta: '¿Qué ocurre si los porcentajes superan el 100 %?',
        respuesta: 'Cada parte se reduce en la misma proporción, para que la suma sea el 100 % del haber base (Ley 24.241 art. 98). La trazabilidad muestra la prorrata y la fórmula de cada beneficiario.',
      },
      {
        pregunta: '¿Sirve si el causante estaba en actividad?',
        respuesta: 'Sí. En ese caso el haber base es el retiro por invalidez que le habría correspondido, con la fecha del fallecimiento como fecha de la invalidez.',
      },
    ],
  },
  moratoria: {
    descripcion: 'Los meses pendientes para los 30 años de servicios y los que se pueden regularizar con las Leyes 24.476 y 27.705, con la deuda y la cuota.',
    bajada: 'Los meses pendientes y los que se pueden regularizar, régimen por régimen, con su deuda y su cuota.',
    resuelve: [
      'Con los servicios del caso, Iusia cuenta los meses con aportes, calcula cuántos faltan para los 360 y, para cada régimen, cuántos meses se pueden regularizar, si está disponible y por qué.',
      'Cuando se puede valuar con los datos cargados, informa la deuda, las cuotas y la cuota. Los meses del plan se suman a la carga del caso para volver a calcular el haber.',
    ],
    incluye: [
      'Ley 24.476, para meses hasta septiembre de 1993.',
      'Ley 27.705: la Unidad de Pago de Deuda Previsional y la UCAP.',
      'Los requisitos que Iusia no puede comprobar, a la vista.',
    ],
    preguntas: [
      {
        pregunta: '¿Los meses regularizados suman al haber?',
        respuesta: 'Cuentan para el requisito de servicios. No suman a la PC ni a la PAP (Ley 27.705 arts. 7 y 17), y el resultado lo advierte.',
      },
      {
        pregunta: '¿Calcula la deuda de la Ley 24.476?',
        respuesta: 'No por el momento: se valúa con el aporte de la categoría mínima de autónomos a junio de 1994, actualizado, y esos valores no están cargados. Informa los meses que se pueden regularizar.',
      },
    ],
  },
  movilidad: {
    descripcion: 'El haber mes a mes desde 1995 con la movilidad legal de cada período o con los tramos que fija una sentencia, con la norma de cada ajuste.',
    bajada: 'El haber mes a mes desde abril de 1995, con la ley de cada período o los tramos de una sentencia.',
    resuelve: [
      'Iusia mueve un haber desde su período base con la fórmula legal de cada mes: la Ley 24.463, la Ley 26.417, la Ley 27.426, los decretos de 2020, la Ley 27.609 y el DNU 274/2024, cada ajuste con su norma.',
      'Para un reajuste, los tramos de la sentencia reemplazan la fórmula legal en sus meses: Badaro, la Ley 27.426 recalculada con IPC y RIPTE, el IPC mensual o la regla del título.',
    ],
    incluye: [
      'Bono previsional y suplemento del 82 % del SMVM de cada mes.',
      'Bonificación por zona austral.',
      'Gráfico y tabla con la fórmula, la norma y la fuente de cada mes.',
    ],
    preguntas: [
      {
        pregunta: '¿Desde cuándo calcula la movilidad?',
        respuesta: 'Desde abril de 1995, con la fórmula legal de cada período. Antes de esa fecha, una sentencia puede fijar sus propios ajustes con la regla del título.',
      },
      {
        pregunta: '¿Qué índice usa para Badaro?',
        respuesta: 'Por defecto, la pauta de ANSES con el índice de salarios del INDEC a un decimal. También se puede elegir el índice exacto del INDEC, que da el 88,57 % del considerando 17 del fallo.',
      },
    ],
  },
  'liquidacion-de-sentencias': {
    descripcion: 'La liquidación de sentencias previsionales: diferencias mes a mes, aguinaldo, prescripción, tope del haber máximo, intereses a tasa pasiva y pagos a cuenta.',
    bajada: 'Diferencias, aguinaldo, prescripción e intereses a tasa pasiva del BCRA, con los pagos a cuenta y el aporte al INSSJP.',
    resuelve: [
      'Con el haber de la sentencia y lo que pagó ANSES, Iusia calcula la diferencia de cada mes con su aguinaldo, aplica la prescripción bienal desde el reclamo y el tope del haber máximo, salvo que se haya declarado inconstitucional, y suma los intereses a tasa pasiva del BCRA hasta la fecha de liquidación.',
      'Imputa los pagos a cuenta primero a los intereses y después al capital (Código Civil y Comercial art. 903), descuenta el aporte al INSSJP si se pide y advierte cuando la quita del tope llega al 15 % de Rapisarda.',
    ],
    incluye: [
      'Piso legal: en los tramos recalculados, ningún mes queda por debajo de la movilidad legal.',
      'Suplemento cobrado, subsidios y pagos ya reconocidos.',
      'Lo percibido, completado con la movilidad legal de forma automática.',
      'Tabla mensual y planilla de Excel.',
    ],
    preguntas: [
      {
        pregunta: '¿Desde cuándo cuentan los intereses?',
        respuesta: 'Desde el último día de cada mes de diferencia hasta la fecha de liquidación, con la tasa pasiva del BCRA (Comunicado P 14.290), como fijó la Corte en Spitale.',
      },
      {
        pregunta: '¿Descuenta Ganancias?',
        respuesta: 'No. El resultado lo advierte en cada liquidación.',
      },
    ],
  },
  'comparar-escenarios': {
    descripcion: 'El resultado de cada criterio y cada fallo para el mismo caso: cálculo legal, ISBIC, Badaro y Ley 27.426, con el retroactivo de cada uno.',
    bajada: 'El resultado de cada criterio y cada fallo para el mismo caso, en un solo cuadro.',
    resuelve: [
      'Con la carga del caso, Iusia propone los escenarios que aplican, los liquida contra lo que pagó ANSES, o contra el cálculo legal, y los presenta en paralelo: haber inicial, haber del último mes, diferencia mensual, capital, intereses y total.',
      'Los escenarios que no aplican quedan a la vista con su motivo. Cada uno indica qué cambia y con qué norma, y se traslada directamente a la liquidación.',
    ],
    incluye: [
      'Cálculo legal, ISBIC hasta 02/2009, Badaro, Ley 27.426 en 2020 y hasta 06/2024, y sin tope.',
      'El escenario de mayor importe, señalado.',
    ],
    preguntas: [
      {
        pregunta: '¿El comparativo agrega criterios propios?',
        respuesta: 'No: compone cálculos que ya existen, el haber inicial con cada criterio y la liquidación con cada tramo, y cada escenario indica qué cambia y con qué norma.',
      },
      {
        pregunta: '¿Qué ocurre si se desconoce lo que pagó ANSES?',
        respuesta: 'Se estima con el cálculo legal: su haber inicial con los topes y la movilidad legal de cada mes. El resultado lo advierte. Con los importes percibidos, el retroactivo es exacto.',
      },
    ],
  },
  calculadoras: {
    descripcion: 'Intereses a tasa pasiva del BCRA y actualización de importes con IPC, RIPTE o ISBIC, con el coeficiente y la fuente de cada importe.',
    bajada: 'Intereses a tasa pasiva y actualización de importes con las series oficiales, para el trabajo cotidiano.',
    resuelve: [
      'Intereses: hasta 600 importes con su fecha, llevados a la fecha de liquidación con la tasa pasiva del BCRA, con la misma cuenta que los intereses de la liquidación.',
      'Actualización: hasta 600 importes por período, llevados a otro mes con el IPC del INDEC, el RIPTE o el ISBIC. No es la movilidad legal, y el resultado lo advierte.',
    ],
    incluye: [
      'Coeficiente con seis decimales e importes al centavo.',
      'Planilla de Excel con cada importe.',
    ],
    preguntas: [
      {
        pregunta: '¿Qué tasa usan los intereses?',
        respuesta: 'La tasa pasiva del BCRA (Comunicado P 14.290), la que fijó la Corte en Spitale para las deudas previsionales. Es la misma cuenta que los intereses de la liquidación.',
      },
      {
        pregunta: '¿La actualización reemplaza a la movilidad?',
        respuesta: 'No. Es una herramienta de cálculo con una serie oficial; para el haber se usa la movilidad o la liquidación, y el resultado lo advierte.',
      },
    ],
  },
  'indices-oficiales': {
    descripcion: 'Las siete series con que calcula Iusia, como el IPC, el RIPTE y la tasa pasiva del BCRA, mes a mes y con su fuente oficial.',
    bajada: 'IPC, RIPTE, tasa pasiva, ISBIC, salarios y remuneraciones, mes a mes y con su fuente.',
    resuelve: [
      'La pantalla muestra las mismas series con que calcula Iusia: el valor de cada mes, su variación y la fuente oficial. Se pueden comparar entre sí en un gráfico.',
      'El IPC se usa en la movilidad mensual del DNU 274/2024 y en la fórmula de la Ley 27.426; el RIPTE, en las fórmulas de las Leyes 27.426 y 27.609; la tasa pasiva, en los intereses de las sentencias, y el ISBIC, en la actualización judicial de las remuneraciones (Elliff, Blanco).',
    ],
    incluye: [
      'Períodos de 12 meses, 24 meses, 5 años o toda la serie.',
      'Gráfico y tabla mes por mes.',
    ],
    preguntas: [
      {
        pregunta: '¿Cuál es la fuente de las series?',
        respuesta: 'El IPC, del INDEC, y el RIPTE, de la Secretaría de Seguridad Social, por la API de Series de Tiempo de datos.gob.ar; la tasa pasiva, de la API del BCRA, y el ISBIC, de la serie oficial de la Secretaría de Seguridad Social.',
      },
      {
        pregunta: '¿Con qué índice se actualizan las remuneraciones del haber inicial?',
        respuesta: 'Con el índice combinado de la Secretaría de Seguridad Social, el de la disposición que rige para el mes en que se adquiere el derecho. La trazabilidad del haber la cita con su anexo.',
      },
    ],
  },
}

export const TODAS = HERRAMIENTAS.map((herramienta) => ({ ...herramienta, ...TEXTOS[herramienta.slug], ruta: `/funciones/${herramienta.slug}/` }))
export type Herramienta = (typeof TODAS)[number]
