/**
 * La página de cada módulo (`/funciones/<slug>/`): qué resuelve, qué incluye y sus preguntas. Cada frase dice solo
 * lo que hace el motor o la pantalla, verificado en el código y en las entradas de MEMORY.md que se citan.
 */
import { allNavItems } from '../../../src/components/layout/navigation'
import { MODULOS, type ModuloPublico, type SlugDeModulo } from '../../../src/features/landing/modulos'
import { EJEMPLOS, type Ejemplo } from './ejemplos'
import type { Pregunta } from './sitio'

interface Texto {
  /** La descripción de la página para los buscadores: menos de 160 caracteres. */
  descripcion: string
  /** Debajo del `h1`. */
  bajada: string
  resuelve: readonly string[]
  incluye: readonly string[]
  preguntas: readonly Pregunta[]
}

const TEXTOS: Record<SlugDeModulo, Texto> = {
  // T-04, T-20 a T-23, T-48 a T-51, T-67, T-82 y la importación de la Historia Laboral.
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
  // T-16, T-17, T-43, T-44 y T-76.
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
        respuesta: 'La persona que carga el caso. La API no la deduce de los servicios, y la respuesta lo advierte.',
      },
    ],
  },
  // T-18, T-19, T-43, T-44 y T-76.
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
  // T-39, T-40 y la pantalla del planificador.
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
      'Los requisitos que la API no puede comprobar, a la vista.',
    ],
    preguntas: [
      {
        pregunta: '¿Los meses regularizados suman al haber?',
        respuesta: 'Cuentan para el requisito de servicios. No suman a la PC ni a la PAP (Ley 27.705 arts. 7 y 17), y la respuesta lo advierte.',
      },
      {
        pregunta: '¿Calcula la deuda de la Ley 24.476?',
        respuesta: 'Todavía no: se valúa con el aporte de la categoría mínima de autónomos a junio de 1994, actualizado, y esos valores no están cargados. Informa los meses que se pueden regularizar.',
      },
    ],
  },
  // T-05, T-07, T-24, T-26, T-27, T-46 y T-67.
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
  // T-08, T-46, T-47, T-66 y T-73 a T-75.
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
        respuesta: 'No. La respuesta lo advierte en cada liquidación.',
      },
    ],
  },
  // T-70 a T-72.
  'comparar-escenarios': {
    descripcion: 'Qué paga cada criterio y cada fallo para el mismo caso: cálculo legal, ISBIC, Badaro y Ley 27.426, con el retroactivo de cada uno.',
    bajada: 'Qué paga cada criterio y cada fallo para el mismo caso, en un solo cuadro.',
    resuelve: [
      'Con la carga del caso, Iusia propone los escenarios que aplican, los liquida contra lo que pagó ANSES, o contra el cálculo legal, y los pone lado a lado: haber inicial, haber del último mes, diferencia mensual, capital, intereses y total.',
      'Los escenarios que no aplican quedan a la vista con su motivo. Cada uno dice qué cambia y con qué norma, y se pasa a la liquidación con un clic.',
    ],
    incluye: [
      'Cálculo legal, ISBIC hasta 02/2009, Badaro, Ley 27.426 en 2020 y hasta 06/2024, y sin tope.',
      'El escenario de mayor total, informado por la API.',
    ],
    preguntas: [
      {
        pregunta: '¿El comparativo agrega criterios propios?',
        respuesta: 'No: compone cálculos que ya existen, el haber inicial con cada criterio y la liquidación con cada tramo, y cada escenario dice qué cambia y con qué norma.',
      },
      {
        pregunta: '¿Qué pasa si no sé lo que pagó ANSES?',
        respuesta: 'Se estima con el cálculo legal: su haber inicial con los topes y la movilidad legal de cada mes. La respuesta lo advierte, y con lo cobrado real el retroactivo es exacto.',
      },
    ],
  },
  // T-79 a T-81.
  calculadoras: {
    descripcion: 'Intereses a tasa pasiva del BCRA y actualización de importes con IPC, RIPTE o ISBIC, con el coeficiente y la fuente de cada importe.',
    bajada: 'Intereses a tasa pasiva y actualización de importes con las series oficiales, para el trabajo de todos los días.',
    resuelve: [
      'Intereses: hasta 600 importes con su fecha, llevados a la fecha de liquidación con la tasa pasiva del BCRA, con la misma cuenta que los intereses de la liquidación.',
      'Actualización: hasta 600 importes por período, llevados a otro mes con el IPC del INDEC, el RIPTE o el ISBIC. No es la movilidad legal, y la respuesta lo advierte.',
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
        respuesta: 'No. Es una herramienta de cálculo con una serie oficial; para el haber se usa la movilidad o la liquidación, y la respuesta lo advierte.',
      },
    ],
  },
  // T-07, T-08, T-10 y la pantalla de índices.
  'indices-oficiales': {
    descripcion: 'Las series que usa el motor de Iusia: IPC, RIPTE, tasa pasiva del BCRA e ISBIC, mes a mes, con su fuente oficial.',
    bajada: 'IPC, RIPTE, tasa pasiva del BCRA e ISBIC, mes a mes y con su fuente.',
    resuelve: [
      'La pantalla de índices muestra las series con que calcula el motor, tal como las publica la API: el valor de cada mes, su variación y la fuente oficial.',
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

export interface PaginaDeModulo extends ModuloPublico, Texto {
  nombre: string
  /** La pantalla de la plataforma, para ingresar y volver a ella. */
  pantalla: string
  ejemplo: Ejemplo
}

export const PAGINAS_DE_MODULOS: readonly PaginaDeModulo[] = MODULOS.map((modulo) => {
  const item = allNavItems.find((nav) => nav.modulo === modulo.modulo)
  if (!item) throw new Error(`El módulo ${modulo.modulo} no está en el riel de la plataforma`)
  return { ...modulo, ...TEXTOS[modulo.slug], nombre: item.label, pantalla: item.to, ejemplo: EJEMPLOS[modulo.slug] }
})
