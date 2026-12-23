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
  { slug: 'derecho-a-jubilarse', tono: 'derecho', grabado: 'escudo', nombre: 'Derecho a jubilarse', pregunta: '¿Ya se puede jubilar?', corta: 'Si cumple, qué le falta y qué otras vías tiene.', pantalla: '/derecho', foto: 'derecho', alt: 'Cumple los requisitos evaluados para la jubilación ordinaria' },
  { slug: 'que-regimen-conviene', tono: 'encuadre', grabado: 'legajos', nombre: 'En qué régimen encuadra', pregunta: '¿Qué régimen le conviene?', corta: 'Todas las vías posibles, con lo que paga cada una.', pantalla: '/encuadre', foto: 'encuadre', alt: 'El régimen docente paga $ 1.312.000,00 y el general, $ 905.182,22' },
  { slug: 'moratoria', tono: 'moratoria', grabado: 'reloj-arena', nombre: 'Moratoria', pregunta: '¿Le faltan aportes?', corta: 'Cuántos meses faltan y cuáles se pueden regularizar.', pantalla: '/moratoria', foto: 'moratoria', alt: 'Faltan 28 meses con aportes y con el plan se completan' },
  { slug: 'haber-inicial', tono: 'haber', grabado: 'balanza', nombre: 'Haber inicial', pregunta: '¿Cuánto va a cobrar?', corta: 'El haber, lo que queda en la mano y de dónde sale cada peso.', pantalla: '/haber-inicial', foto: 'haber', alt: 'Haber inicial de $ 1.387.099,73, con lo que queda en la mano' },
  { slug: 'comparar-con-anses', tono: 'anses', grabado: 'sello', nombre: 'Comparar con ANSES', pregunta: '¿ANSES lo calculó bien?', corta: 'Cuánta diferencia hay por mes y por qué.', pantalla: '/conciliacion', foto: 'anses-causas', alt: 'De dónde sale la diferencia: un mes que falta, un aguinaldo sin restar y un año menos' },
  { slug: 'retiro-por-invalidez', tono: 'retiro', grabado: 'faro', nombre: 'Retiro por invalidez', pregunta: '¿No puede seguir trabajando?', corta: 'El ingreso base, el retiro y sus requisitos.', pantalla: '/retiro-invalidez', foto: 'retiro', alt: 'Retiro por invalidez de $ 1.555.420,85' },
  { slug: 'pension-por-fallecimiento', tono: 'pension', grabado: 'arbol', nombre: 'Pensión por fallecimiento', pregunta: '¿Cuánto le toca a cada familiar?', corta: 'Quién tiene derecho, qué parte le corresponde y por qué.', pantalla: '/pension', foto: 'pension-partes', alt: 'La parte de cada beneficiario de una pensión' },
  { slug: 'movilidad', tono: 'movilidad', grabado: 'reloj', nombre: 'Movilidad', pregunta: '¿Cuánto tendría que cobrar hoy?', corta: 'El haber de cada mes, por ley o como manda una sentencia.', pantalla: '/movilidad', foto: 'movilidad', alt: 'El haber mes a mes, de $ 640.000,00 a $ 871.938,22' },
  { slug: 'comparar-escenarios', tono: 'comparativo', grabado: 'sello', nombre: 'Comparar escenarios', pregunta: '¿Conviene reclamar?', corta: 'Qué está en juego con cada criterio, en un solo cuadro.', pantalla: '/comparativo', foto: 'comparativo', alt: 'El retroactivo del mismo caso con cada criterio' },
  { slug: 'liquidacion-de-sentencias', tono: 'liquidacion', grabado: 'monedas', nombre: 'Liquidación de sentencias', pregunta: '¿Cuánto le deben?', corta: 'Diferencias, aguinaldo e intereses, contra lo que cobró.', pantalla: '/liquidacion', foto: 'liquidacion-meses', alt: 'El detalle mensual de una liquidación, con diferencias e intereses' },
  { slug: 'calculadoras', tono: 'calculadoras', grabado: 'abaco', nombre: 'Calculadoras', pregunta: '¿Cuánto es ese importe hoy?', corta: 'Intereses, actualización y monedas anteriores.', pantalla: '/calculadoras', foto: 'calculadoras', alt: 'Un importe de $ 100.000,00 con sus intereses: $ 197.091,10' },
  { slug: 'indices-oficiales', tono: 'indices', grabado: 'abaco', nombre: 'Índices oficiales', pregunta: '¿Cuánto valía el índice?', corta: 'Siete series, comparadas y con su fuente.', pantalla: '/indices', foto: 'indices', alt: 'Variación mensual del IPC y del RIPTE' },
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
    descripcion: 'Si la persona ya se puede jubilar, qué le falta y qué otras vías tiene, con una estimación del primer haber en la primera consulta.',
    bajada: 'Para la primera consulta: si ya cumple, qué le falta y cuánto cobraría, antes de cargar el caso completo.',
    resuelve: [
      'Con la fecha, el sexo, el nacimiento y los trabajos alcanza. Iusia evalúa la edad y los servicios, suma los años por hijos y la compensación por exceso de edad, y dice si cumple.',
      'Si cumple una vía, estima el primer haber y lo que quedaría en mano. Si no cumple, dice cuántos años faltan y qué otras vías tiene, como la edad avanzada o la PUAM.',
    ],
    incluye: [
      'Requisitos uno por uno, con lo que se exige y lo que tiene.',
      'Prueba con otro promedio, sin volver a cargar nada.',
      'Los trabajos desde la Historia Laboral, desde una planilla o a mano.',
      'La consulta queda guardada con el caso y sirve para el cálculo completo.',
    ],
    preguntas: [
      {
        pregunta: '¿Sirve si todavía no tengo los sueldos?',
        respuesta: 'Sí. Para saber si cumple no hacen falta. Para estimar el haber podés escribir un promedio actualizado y probar con otros.',
      },
      {
        pregunta: '¿Asegura que ANSES la otorgue?',
        respuesta: 'No. Es una evaluación con los datos declarados: ANSES verifica los servicios y resuelve. El resultado lo dice.',
      },
    ],
  },
  'que-regimen-conviene': {
    descripcion: 'Todas las vías de jubilación posibles para el mismo caso: cuáles se cumplen, qué falta en las demás y cuánto paga cada una.',
    bajada: 'Todas las vías posibles para la misma persona: cuáles cumple, qué le falta en las demás y cuánto paga cada una.',
    resuelve: [
      'Sirve cuando la persona trabajó en más de un régimen o no sabés cuál conviene. Con los servicios marcados en la carga, Iusia evalúa el régimen general, los especiales, la edad avanzada y la PUAM, y muestra los requisitos y el haber de cada vía.',
      'La que más paga queda señalada como un dato, no como una recomendación: cada tarjeta dice con qué es incompatible y qué hay que confirmar.',
    ],
    incluye: [
      'Docentes, docentes universitarios, investigadores, magistrados y servicio exterior.',
      'Servicios diferenciales, como construcción, rural o tareas penosas, dentro del régimen general.',
      'La jubilación de la Ley 27.675 si hay un diagnóstico cargado.',
      'El cálculo completo de cualquiera de las vías, con un clic.',
    ],
    preguntas: [
      {
        pregunta: '¿Hay que cargar el caso de nuevo para cada régimen?',
        respuesta: 'No. Se carga una vez. Si alguno de los servicios es de un régimen especial, Iusia pide solo la remuneración de ese cargo.',
      },
      {
        pregunta: '¿Qué pasa si falta un dato?',
        respuesta: 'La vía lo dice. «Falta un dato» no significa que no cumpla: lo completás y volvés a comparar.',
      },
    ],
  },
  'comparar-con-anses': {
    descripcion: 'El detalle del beneficio que otorgó ANSES contra el cálculo de Iusia: cuánta diferencia hay por mes, desde qué mes y por qué causa.',
    bajada: 'Lo que dice el detalle del beneficio, al lado de la cuenta de Iusia. Si no coinciden, te dice cuánto y por qué.',
    resuelve: [
      'Cargás el caso y los números que informa ANSES: el haber, sus componentes, los años y los meses que tomó. Iusia compara las dos cuentas y reparte la diferencia por causa: un mes que falta, un aguinaldo sin restar, un tope, otro índice, un año de menos.',
      'La tabla mes por mes empieza por los que no coinciden. También controla que los datos del documento cierren entre sí.',
    ],
    incluye: [
      'Los datos del documento a mano o desde una planilla. No hace falta cargarlos todos.',
      'La parte que ninguna causa explica, a la vista.',
      'Tu decisión sobre la diferencia, con el motivo escrito, guardada con el caso.',
    ],
    preguntas: [
      {
        pregunta: '¿Tengo que copiar todo el detalle del beneficio?',
        respuesta: 'No. Completá lo que tengas. Lo que el documento no informa queda señalado como no comparado.',
      },
      {
        pregunta: '¿Qué significa «sin explicar»?',
        respuesta: 'Es la parte del haber informado que no sale de los propios datos del documento. Si es grande, conviene revisar la carga o buscar qué falta.',
      },
    ],
  },
  'haber-inicial': {
    descripcion: 'El haber inicial de la jubilación con PBU, PC y PAP de la Ley 24.241, los regímenes especiales y diferenciales, y cada monto con su norma y su fuente.',
    bajada: 'PBU, PC y PAP de la Ley 24.241, con los regímenes especiales y diferenciales, el suplemento del 82 % del SMVM y el bono del mes.',
    resuelve: [
      'Con la Historia Laboral cargada, o con un promedio en modo simulación, Iusia evalúa los requisitos de edad y servicios, actualiza las remuneraciones con el índice de la Secretaría de Seguridad Social y arma el haber con sus tres componentes, los topes del alta y el cobro del mes.',
      'Si el caso no cumple la prestación pedida, lo dice y muestra las otras vías posibles, como la edad avanzada o la PUAM, con su haber. Y si un tope que la Corte declaró inconstitucional en un caso cambia el haber, informa cuánto daría sin él.',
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
        pregunta: '¿Qué pasa si el caso no cumple los requisitos?',
        respuesta: 'El resultado lo dice requisito por requisito y muestra las otras vías de acceso posibles, como la jubilación por edad avanzada o la PUAM, cada una con su haber y sus requisitos.',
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
        respuesta: 'La persona que carga el caso. Iusia no la deduce de los servicios, y el resultado lo avisa.',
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
        pregunta: '¿Qué pasa si los porcentajes superan el 100 %?',
        respuesta: 'Cada parte se reduce en la misma proporción, para que la suma sea el 100 % del haber base (Ley 24.241 art. 98). La trazabilidad muestra la prorrata y la fórmula de cada beneficiario.',
      },
      {
        pregunta: '¿Sirve si el causante estaba en actividad?',
        respuesta: 'Sí. En ese caso el haber base es el retiro por invalidez que le habría correspondido, con la fecha del fallecimiento como fecha de la invalidez.',
      },
    ],
  },
  moratoria: {
    descripcion: 'Cuántos meses faltan para los 30 años de servicios y cuáles se pueden regularizar con las Leyes 24.476 y 27.705, con la deuda y la cuota.',
    bajada: 'Los meses que faltan y cuáles se pueden regularizar, régimen por régimen, con su deuda y su cuota.',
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
        respuesta: 'Cuentan para el requisito de servicios. No suman a la PC ni a la PAP (Ley 27.705 arts. 7 y 17), y el resultado lo avisa.',
      },
      {
        pregunta: '¿Calcula la deuda de la Ley 24.476?',
        respuesta: 'Todavía no: se valúa con el aporte de la categoría mínima de autónomos a junio de 1994, actualizado, y esos valores no están cargados. Informa los meses que se pueden regularizar.',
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
      'Imputa los pagos a cuenta primero a los intereses y después al capital (Código Civil y Comercial art. 903), descuenta el aporte al INSSJP si se pide y avisa cuando la quita del tope llega al 15 % de Rapisarda.',
    ],
    incluye: [
      'Piso legal: en los tramos recalculados, ningún mes paga menos que la movilidad legal.',
      'Suplemento cobrado, subsidios y pagos ya reconocidos.',
      'Lo cobrado, completado con la movilidad legal en un clic.',
      'Tabla mensual y planilla de Excel.',
    ],
    preguntas: [
      {
        pregunta: '¿Desde cuándo cuentan los intereses?',
        respuesta: 'Desde el último día de cada mes de diferencia hasta la fecha de liquidación, con la tasa pasiva del BCRA (Comunicado P 14.290), como fijó la Corte en Spitale.',
      },
      {
        pregunta: '¿Descuenta Ganancias?',
        respuesta: 'No. El resultado lo avisa en cada liquidación.',
      },
    ],
  },
  'comparar-escenarios': {
    descripcion: 'Qué paga cada criterio y cada fallo para el mismo caso: cálculo legal, ISBIC, Badaro y Ley 27.426, con el retroactivo de cada uno.',
    bajada: 'Qué paga cada criterio y cada fallo para el mismo caso, en un solo cuadro.',
    resuelve: [
      'Con la carga del caso, Iusia propone los escenarios que aplican, los liquida contra lo que pagó ANSES, o contra el cálculo legal, y los pone lado a lado: haber inicial, haber del último mes, diferencia mensual, capital, intereses y total.',
      'Los escenarios que no aplican quedan a la vista con su motivo. Cada uno dice qué cambia y con qué norma, y se pasa a la liquidación con un clic.',
    ],
    incluye: [
      'Cálculo legal, ISBIC hasta 02/2009, Badaro, Ley 27.426 en 2020 y hasta 06/2024, y sin tope.',
      'El escenario que más paga, señalado.',
    ],
    preguntas: [
      {
        pregunta: '¿El comparativo agrega criterios propios?',
        respuesta: 'No: compone cálculos que ya existen, el haber inicial con cada criterio y la liquidación con cada tramo, y cada escenario dice qué cambia y con qué norma.',
      },
      {
        pregunta: '¿Qué pasa si no sé lo que pagó ANSES?',
        respuesta: 'Se estima con el cálculo legal: su haber inicial con los topes y la movilidad legal de cada mes. El resultado lo avisa, y con lo que cobró de verdad el retroactivo es exacto.',
      },
    ],
  },
  calculadoras: {
    descripcion: 'Intereses a tasa pasiva del BCRA y actualización de importes con IPC, RIPTE o ISBIC, con el coeficiente y la fuente de cada importe.',
    bajada: 'Intereses a tasa pasiva y actualización de importes con las series oficiales, para el trabajo de todos los días.',
    resuelve: [
      'Intereses: hasta 600 importes con su fecha, llevados a la fecha de liquidación con la tasa pasiva del BCRA, con la misma cuenta que los intereses de la liquidación.',
      'Actualización: hasta 600 importes por período, llevados a otro mes con el IPC del INDEC, el RIPTE o el ISBIC. No es la movilidad legal, y el resultado lo avisa.',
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
        respuesta: 'No. Es una herramienta de cálculo con una serie oficial; para el haber se usa la movilidad o la liquidación, y el resultado lo avisa.',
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
        pregunta: '¿De dónde salen las series?',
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
