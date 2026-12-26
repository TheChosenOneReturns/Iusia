import type { Guion } from './escena'
import type { NombreDeEscenita } from './escenas'
import { delEstudio } from './recorridosDelEstudio'

/**
 * Los recorridos de la guía (DESIGN.md §11.20). Cada paso señala algo real de la pantalla: `objetivo` es un selector, y
 * `tests/e2e/guia.spec.ts` comprueba que cada uno exista. Un paso dice una sola cosa, en dos oraciones como mucho.
 */
export interface Paso extends Pick<Guion, 'recorre' | 'lleva' | 'abre' | 'muestra' | 'hoja'> {
  /** La pantalla del paso. Si no es la que está a la vista, la guía lleva hasta ahí. */
  ruta?: string
  /** Lo que se ilumina. Sin objetivo, la tarjeta va al centro. */
  objetivo?: string
  titulo: string
  texto: string
  /** En qué momento del caso está: separa la barra de avance. */
  capitulo?: string
  /** «Siguiente» toca el objetivo. Si la persona lo toca, también avanza. */
  tocar?: string
  /** La aplicación llega sola a este paso (después de un cálculo): mientras tanto se muestra este texto. */
  espera?: string
  /** Lo que se escribe en el caso para ver el paso, como el paso de la carga. */
  campos?: Record<string, unknown>
  /** También entra en el marco, si está a la vista. */
  incluye?: string
  /** La parte de los datos de ejemplo que la pluma escribe en este paso (`demostracion.ts`). */
  escribe?: string
  /** La tarjeta ofrece cambiar un dato del ejemplo y rehacer el cálculo. */
  prueba?: boolean
  /** Si no está en la pantalla (el menú lateral en el teléfono), se saltea. */
  opcional?: boolean
  /** La pestaña o la sección plegada donde está: la pluma la toca si no es la elegida. Al terminar, vuelve a como estaba. */
  vista?: string
  /** De qué habla esa pestaña: con ella a la vista, la guía empieza por acá («Cómo funciona la papelera»). */
  tema?: string
  /** El nombre corto con que se llega directo a este paso desde el menú «Guía». */
  atajo?: string
  /** Una escena chica, en la tarjeta, de lo que no conviene hacer con los datos de la persona. */
  escenita?: NombreDeEscenita
}

export interface Recorrido {
  titulo: string
  pasos: readonly Paso[]
  /** Se hace con datos ficticios: la guía los carga al empezar. */
  ejemplo?: boolean
  /** Parte de un caso cargado: sin él, primero ofrece el de ejemplo. */
  conCaso?: boolean
}

export const PRIMER_CASO = 'primer-caso'

const cargaEn = (paso: number) => ({ 'carga.paso': paso })

const primerCaso: Recorrido = {
  titulo: 'Tu primer caso',
  ejemplo: true,
  pasos: [
    {
      ruta: '/caso', campos: cargaEn(0), objetivo: '#historia-laboral', hoja: true, titulo: 'Se empieza por la Historia Laboral', capitulo: 'Cargar',
      texto: 'Con el PDF de Mi ANSES, o fotos, Iusia completa los servicios y los sueldos. Acá lo escribimos nosotros, con un caso de ejemplo: solo mirá.',
    },
    {
      ruta: '/caso', campos: cargaEn(0), objetivo: '[data-guia="datos"]', escribe: 'datos', titulo: 'Quién es y cuándo dejó de trabajar', capitulo: 'Cargar',
      texto: 'La fecha de cese define qué sueldos entran en el promedio. El período de alta, con qué valores oficiales se calcula.',
    },
    {
      ruta: '/caso', campos: cargaEn(1), objetivo: '[data-guia="servicios"]', escribe: 'servicios', titulo: 'Los trabajos, con sus fechas', capitulo: 'Cargar',
      texto: 'Cada servicio dice si tuvo aportes. Uno sin aportes queda cargado, pero no suma años.',
    },
    {
      ruta: '/caso', campos: cargaEn(2), objetivo: '[data-guia="importes"]', incluye: '[data-guia="promedio"]', escribe: 'importes', titulo: 'Los sueldos, o un promedio', capitulo: 'Cargar',
      texto: 'Mes a mes, el cálculo es completo. Si solo necesitás una estimación rápida, alcanza con un promedio ya actualizado, como acá.',
    },
    {
      ruta: '/caso', campos: cargaEn(3), objetivo: '[data-guia="calcular"]', titulo: 'Revisá y calculá', capitulo: 'Calcular', tocar: 'Calcular',
      texto: 'Antes de calcular se ve todo junto. Tocá «Calcular haber inicial» y mirá el resultado.',
    },
    {
      ruta: '/haber-inicial', espera: 'Calculando el haber…', objetivo: '#haber-veredicto .result-primary', recorre: '#haber-veredicto .liquidacion-cadena-eslabon', titulo: 'Primero, la conclusión', capitulo: 'Calcular',
      texto: 'El haber, si cumple los requisitos y cuánto cobraría en la mano. Si algo no se cumple, se avisa arriba del importe.',
    },
    {
      ruta: '/haber-inicial', objetivo: '#haber-veredicto .result-primary', prueba: true, titulo: 'Cambiá un dato y mirá', capitulo: 'Calcular',
      texto: 'El haber se rehace en el acto. Probá vos: al seguir, el ejemplo vuelve a quedar como estaba.',
    },
    {
      ruta: '/haber-inicial', objetivo: '#haber-veredicto [data-fundamento]', abre: '#haber-veredicto [data-fundamento]', muestra: 'dialog[data-guiado]', recorre: 'dialog[data-guiado] .fundamento-formula, dialog[data-guiado] .fundamento-norma, dialog[data-guiado] .fundamento-criterios',
      titulo: 'Cada número se puede defender', capitulo: 'Entender',
      texto: '«Ver fundamento» muestra la cuenta, la norma en que se apoya y los criterios que conviene revisar.',
    },
    {
      ruta: '/haber-inicial', objetivo: '.tablero-fichas', recorre: '.tablero-fichas > .ficha', titulo: 'El respaldo, por partes', capitulo: 'Entender',
      texto: 'Cada ficha muestra lo suyo sin abrirla. Al tocarla ocupa el lugar, y las demás quedan arriba para pasar de una a otra.',
    },
    {
      ruta: '/haber-inicial', objetivo: '#haber-veredicto .placa-sigue', recorre: '#haber-veredicto .placa-sigue > a, #haber-veredicto .placa-sigue > button', titulo: '¿Y después?', capitulo: 'Seguir',
      texto: 'Desde acá se lleva el haber a hoy, se comparan reclamos o se controla lo que otorgó ANSES. Los datos pasan solos.',
    },
    {
      ruta: '/haber-inicial', objetivo: '.case-bar', titulo: 'El caso, siempre a mano', capitulo: 'Seguir',
      texto: 'Muestra en qué etapa está y permite guardarlo. Un caso tuyo se guarda solo, como borrador, mientras lo cargás.',
    },
    {
      ruta: '/haber-inicial', objetivo: '.pagina-encabezado .entregar', abre: '.pagina-encabezado .entregar > button', incluye: '.pagina-encabezado .entregar-menu', recorre: '.pagina-encabezado .entregar-opcion', titulo: 'Entregalo', capitulo: 'Entregar',
      texto: 'En PDF o Excel, con las normas. Un caso guardado lleva además un código para que cualquiera compruebe el cálculo.',
    },
  ],
}

/** Los índices son públicos: se muestran siempre funcionando, haya o no un caso cargado. */
const indices: Recorrido = {
  titulo: 'Índices oficiales',
  pasos: [
    { objetivo: '.indices-controles', recorre: '.indices-series button', titulo: 'Siete series oficiales', texto: 'Son las mismas que usa Iusia para calcular. Elegí una y cuántos meses querés ver.' },
    { objetivo: '.indices-datos', recorre: '.indices-datos > div', titulo: 'El último dato y su fuente', texto: 'Con el enlace al organismo que la publica, para citarla en un escrito.' },
    { vista: '.indices-chip[aria-label="Comparar con RIPTE"]', objetivo: '.indices-grafico', opcional: true, titulo: 'Se comparan en el mismo gráfico', texto: 'Sumá otra serie y mirá cuál subió más cada mes. Recorré el gráfico para ver los valores.' },
    { objetivo: '[aria-labelledby="indices-tabla"]', titulo: 'Mes por mes', texto: 'El valor y la variación de cada mes, del más nuevo al más viejo.' },
  ],
}

/** El recorrido corto de cada pantalla: «Cómo se usa esta pantalla». */
export const porPantalla: Record<string, Recorrido> = {
  '/inicio': {
    titulo: 'Conocé Iusia',
    pasos: [
      { objetivo: '.inicio-empezar', recorre: '.inicio-empezar :is(a, button)', titulo: 'Empezá por lo que tenés', texto: 'Elegí qué te trajeron: Iusia abre la pantalla que corresponde.' },
      { objetivo: '.inicio-casos', recorre: '.inicio-casos li', titulo: 'Tus casos', texto: 'Los últimos del estudio. Al abrir uno, volvés a donde quedó.' },
      { objetivo: '.inicio-preguntas', recorre: '.inicio-preguntas li', titulo: 'Una herramienta para cada pregunta', texto: 'Las que dicen «con un caso» usan los datos que ya cargaste: no los vuelven a pedir.' },
      { objetivo: '.app-rail .app-navigation', opcional: true, titulo: 'El menú sigue el orden del trabajo', texto: 'El caso, el cálculo inicial y, después, el reajuste y el cobro.' },
      { objetivo: '.app-search-btn', titulo: 'También podés preguntar', texto: 'Escribí, por ejemplo, «cuánto le deben» y elegí la pantalla. Con teclado, Ctrl K.' },
    ],
  },
  '/caso': {
    titulo: 'La carga del caso',
    pasos: [
      { objetivo: '#historia-laboral', opcional: true, titulo: 'Lo más rápido', texto: 'El PDF de la Historia Laboral completa los servicios y los sueldos. Se lee en tu navegador: el archivo no se sube.' },
      { objetivo: '.wizard-steps-wrap', recorre: '.wizard-steps-wrap li', titulo: 'Cuatro pasos', texto: 'Podés volver a cualquiera sin perder nada. Con un régimen especial se suma uno.' },
      { objetivo: '.ficha-carga', recorre: '.ficha-carga-cuerpo button', titulo: 'Lo que ya está y lo que falta', texto: 'Cada renglón lleva al dato. El punto verde marca los que ya están.' },
      { objetivo: '.case-bar', titulo: 'Se guarda solo', texto: 'Mientras cargás queda como borrador. «Guardar caso» le pone nombre y guarda también los resultados.' },
    ],
  },
  '/derecho': {
    titulo: 'Derecho a jubilarse',
    pasos: [
      { objetivo: '[aria-label="Pasos de la evaluación"]', recorre: '[aria-label="Pasos de la evaluación"] li', titulo: 'La persona y sus trabajos', texto: 'Con el sexo, el nacimiento y los trabajos alcanza. No hace falta cargar los sueldos.' },
      { objetivo: '[aria-label="Evaluación de derecho previsional"] button[type="submit"]', titulo: 'La respuesta', texto: 'Dice si ya cumple, qué le falta y qué otras vías tiene. Lo cargado sirve después para calcular el haber.' },
    ],
  },
  '/encuadre': {
    titulo: 'En qué régimen encuadra',
    conCaso: true,
    pasos: [
      { objetivo: '[aria-label="Datos para comparar regímenes"]', titulo: 'Usa tu caso', texto: 'Toma los servicios de la carga. Si alguno es de un régimen especial, pide solo la remuneración de ese cargo.' },
      { objetivo: '[aria-label="Datos para comparar regímenes"] button[type="submit"]', titulo: 'Todas las vías juntas', texto: 'Muestra cuáles se cumplen, qué falta en las demás y cuánto paga cada una.' },
    ],
  },
  '/haber-inicial': {
    titulo: 'El haber inicial',
    pasos: [
      { objetivo: '#haber-veredicto .result-primary', opcional: true, titulo: 'Primero, la conclusión', texto: 'El haber y si cumple los requisitos. Si algo no se cumple, el importe es solo una referencia.' },
      { objetivo: '#haber-veredicto [data-fundamento]', opcional: true, titulo: 'De dónde sale', texto: 'La fórmula, la norma y el valor oficial que se usó.' },
      { objetivo: '#haber-veredicto .placa-sigue', recorre: '#haber-veredicto .placa-sigue > a, #haber-veredicto .placa-sigue > button', opcional: true, titulo: 'Cómo sigue', texto: 'Llevá el haber a hoy, compará reclamos o controlá lo que otorgó ANSES.' },
      { objetivo: 'main .state-empty', opcional: true, titulo: 'Todavía no hay un cálculo', texto: 'El haber se calcula al terminar la carga del caso, en el paso «Revisión».' },
    ],
  },
  '/conciliacion': {
    titulo: 'Comparar con ANSES',
    conCaso: true,
    pasos: [
      { objetivo: '[aria-label="Datos del detalle del beneficio"]', titulo: 'Los números de ANSES', texto: 'Copiá lo que figura en el detalle del beneficio, o importalo. Completá solo lo que tengas.' },
      { objetivo: '[aria-label="Datos del detalle del beneficio"] button[type="submit"]', titulo: 'Dónde está la diferencia', texto: 'La compara con tu cálculo y dice en qué mes empieza y cuánto pesa cada causa.' },
    ],
  },
  '/retiro-invalidez': {
    titulo: 'Retiro por invalidez',
    pasos: [
      { objetivo: '[aria-labelledby="retiro-form"]', titulo: 'No necesita la carga del caso', texto: 'Tiene sus propios datos: la persona, la fecha de la invalidez y los sueldos de los últimos cinco años.' },
      { objetivo: '[aria-labelledby="retiro-form"] button[type="submit"]', titulo: 'Dos pasos', texto: 'Al final se ve el haber, con sus requisitos, y se puede llevar a hoy con Movilidad.' },
    ],
  },
  '/pension': {
    titulo: 'Pensión por fallecimiento',
    pasos: [
      { objetivo: '[aria-labelledby="pension-form"]', titulo: 'Quién falleció y quiénes quedan', texto: 'Indicá si ya estaba jubilado o seguía trabajando, y sumá a cada familiar.' },
      { objetivo: '[aria-labelledby="pension-form"] button[type="submit"]', titulo: 'La parte de cada uno', texto: 'El resultado dice quién tiene derecho, qué porcentaje le toca y por qué.' },
    ],
  },
  '/moratoria': {
    titulo: 'Planificador de moratoria',
    pasos: [
      { objetivo: '[aria-label="Datos para la moratoria"]', titulo: 'Parte de los servicios del caso', texto: 'Si todavía no cargaste ninguno, calcula como si no tuviera aportes.' },
      { objetivo: '[aria-label="Datos para la moratoria"] button[type="submit"]', titulo: 'Qué meses se pueden regularizar', texto: 'Muestra cuántos faltan y qué cubre cada ley. Después podés sumarlos al caso con un botón.' },
    ],
  },
  '/movilidad': {
    titulo: 'Movilidad',
    pasos: [
      { objetivo: '[aria-labelledby="movilidad-parametros"] fieldset', titulo: 'Un haber y dos fechas', texto: 'Desde qué mes y hasta cuál. Si venís de un resultado, ya están completos.' },
      { objetivo: '[aria-labelledby="movilidad-parametros"] .fieldset-judicial', titulo: 'Si hay una sentencia', texto: 'Sumá los meses en que el fallo cambia la fórmula. Sin eso, se aplica la ley de cada período.' },
      { objetivo: '[aria-labelledby="movilidad-parametros"] button[type="submit"]', titulo: 'Mes por mes', texto: 'Cada ajuste sale con su norma. Con una sentencia se ven los dos caminos juntos.' },
    ],
  },
  '/comparativo': {
    titulo: 'Comparar escenarios',
    conCaso: true,
    pasos: [
      { objetivo: '[aria-label="Datos del comparativo"]', titulo: 'El mismo caso, con cada criterio', texto: 'Usa lo que cargaste. Si no armás escenarios, Iusia propone los que corresponden.' },
      { objetivo: '[aria-label="Datos del comparativo"] button[type="submit"]', titulo: 'Si conviene reclamar', texto: 'De cada uno muestra el haber de hoy, la diferencia y el retroactivo. El que elijas pasa a Liquidación.' },
    ],
  },
  '/liquidacion': {
    titulo: 'Liquidación de sentencias',
    pasos: [
      { objetivo: '[aria-label="Pasos de la liquidación"]', recorre: '[aria-label="Pasos de la liquidación"] li', titulo: 'Sentencia, cobros y ajustes', texto: 'Tres pasos. El último es opcional: pagos a cuenta, tasa de interés y descuentos.' },
      { objetivo: '[aria-labelledby="liquidacion-parametros"]', titulo: 'Lo que dice el fallo', texto: 'El haber que fijó, desde cuándo y la fecha del reclamo. Lo cobrado se carga a mano, desde una planilla o leyendo los recibos.' },
      { objetivo: '[aria-labelledby="liquidacion-parametros"] button[type="submit"]', titulo: 'Diferencias e intereses', texto: 'Al final queda una tabla mes por mes, con el total y la prescripción aplicada.' },
    ],
  },
  '/calculadoras': {
    titulo: 'Calculadoras',
    pasos: [
      { objetivo: '[aria-label="Calculadora"]', recorre: '[aria-label="Calculadora"] :is(button, label, a)', titulo: 'Cuatro herramientas sueltas', texto: 'Intereses, actualización de importes, monedas anteriores y los montos oficiales de un mes.' },
      { objetivo: 'main form', titulo: 'No necesitan un caso', texto: 'Cargá los importes a mano o pegalos desde una planilla.' },
    ],
  },
  '/indices': indices,
  ...delEstudio,
}

const FORM_DERECHO = '[aria-label="Evaluación de derecho previsional"]'
/** La ficha de un módulo del resultado: la pluma la toca y el módulo ocupa el lugar. */
const ficha = (id: string) => `[data-ficha="${id}"] > button`
const FORM_RETIRO = '[aria-labelledby="retiro-form"]'
const FORM_PENSION = '[aria-labelledby="pension-form"]'
const FORM_ANSES = '[aria-label="Datos del detalle del beneficio"]'
const FORM_MORATORIA = '[aria-label="Datos para la moratoria"]'

/**
 * Las herramientas que se muestran funcionando: con datos ficticios que la pluma carga y calcula. Solo si la persona no
 * tiene nada cargado; con un caso propio a la vista, la guía señala las partes de la pantalla (`porPantalla`) y no toca nada.
 */
export const enVivo: Record<string, Recorrido> = {
  '/derecho': {
    titulo: 'Derecho a jubilarse',
    ejemplo: true,
    pasos: [
      { campos: { 'derecho.paso': 0 }, objetivo: `${FORM_DERECHO} .paso-panel`, escribe: 'persona', titulo: 'Quién es', texto: 'La fecha a la que se evalúa, el sexo y el nacimiento. Con eso ya se controla la edad.' },
      { campos: { 'derecho.paso': 1 }, objetivo: `${FORM_DERECHO} .paso-panel`, hoja: true, escribe: 'trabajos', titulo: 'Sus trabajos', texto: 'Con la Historia Laboral se completan solos. También se cargan a mano o desde una planilla.' },
      { objetivo: `${FORM_DERECHO} button[type="submit"]`, tocar: 'Evaluar', titulo: 'Y se evalúa', texto: 'Los sueldos no hacen falta para saber si tiene derecho.' },
      { espera: 'Evaluando el derecho…', objetivo: '[aria-labelledby="derecho-veredicto-titulo"]', titulo: 'La respuesta', texto: 'Si ya cumple y por qué vía. Si no llega, dice qué le falta y qué otra salida tiene.' },
      { objetivo: '.derecho-estimacion', opcional: true, titulo: 'Y cuánto cobraría', texto: 'Con un promedio alcanza para una estimación. El cálculo completo sigue con estos mismos datos.' },
    ],
  },
  '/encuadre': {
    titulo: 'En qué régimen encuadra',
    ejemplo: true,
    pasos: [
      { objetivo: '[aria-label="Datos para comparar regímenes"]', escribe: 'cargo', titulo: 'Usa el caso cargado', texto: 'Acá, una docente con años comunes. Solo falta lo que gana en el cargo.' },
      { objetivo: '[aria-label="Datos para comparar regímenes"] button[type="submit"]', tocar: 'Comparar', titulo: 'Un solo botón', texto: 'Evalúa todas las vías posibles con los mismos datos.' },
      { espera: 'Evaluando cada vía…', objetivo: '.tablero-fichas', recorre: '.tablero-fichas > .ficha', titulo: 'Todas las vías juntas', texto: 'Cuáles se cumplen, qué falta en las demás y cuánto paga cada una.' },
    ],
  },
  '/movilidad': {
    titulo: 'Movilidad',
    ejemplo: true,
    pasos: [
      { objetivo: '[aria-labelledby="movilidad-parametros"] fieldset:has(#movilidad-haber)', escribe: 'haber', titulo: 'Un haber y dos fechas', texto: 'Cuánto cobraba, desde qué mes y hasta cuál. Si venís de un cálculo, ya están completos.' },
      { objetivo: '[aria-labelledby="movilidad-parametros"] .fieldset-judicial', titulo: 'Si hay una sentencia', texto: 'Acá se suman los meses en que el fallo cambia la fórmula. Sin eso, se aplica la ley de cada período.' },
      { objetivo: '[aria-labelledby="movilidad-parametros"] button[type="submit"]', tocar: 'Calcular', titulo: 'Y se calcula', texto: 'Cada mes toma el ajuste oficial que le corresponde.' },
      { espera: 'Calculando la movilidad…', objetivo: '#movilidad-veredicto', titulo: 'Lo que tendría que cobrar', texto: 'El haber del último mes y cuánto subió desde el primero.' },
      { objetivo: '#movilidad-grafico', opcional: true, titulo: 'El camino, mes por mes', texto: 'Recorré el gráfico para ver cada mes. Con una sentencia se dibujan los dos caminos juntos.' },
      { objetivo: '[aria-labelledby="movilidad-detalle"]', titulo: 'Cada ajuste, con su norma', texto: 'La tabla sirve para citar: dice qué aumento se aplicó y qué resolución lo fijó.' },
    ],
  },
  '/comparativo': {
    titulo: 'Comparar escenarios',
    ejemplo: true,
    pasos: [
      { objetivo: '[aria-label="Datos del comparativo"]', escribe: 'fechas', titulo: 'El mismo caso, con cada criterio', texto: 'Acá, alguien que se jubiló en 2015. Los escenarios los propone Iusia; también podés armar los tuyos.' },
      { objetivo: '[aria-label="Datos del comparativo"] button[type="submit"]', tocar: 'Comparar', titulo: 'Un solo botón', texto: 'Calcula el haber y la liquidación de cada escenario.' },
      { espera: 'Comparando los escenarios…', objetivo: '[aria-labelledby="comparativo-veredicto"]', titulo: 'Si conviene reclamar', texto: 'Cuál paga más y cuánta es la diferencia con lo que pagó ANSES.' },
      { objetivo: '[aria-labelledby="comparativo-escenarios"]', titulo: 'Uno al lado del otro', texto: 'El retroactivo de cada uno, con la diferencia por mes. Se abren para ver el detalle, y el que elijas pasa a Liquidación.' },
    ],
  },
  '/liquidacion': {
    titulo: 'Liquidación de sentencias',
    ejemplo: true,
    pasos: [
      { campos: { 'liquidacion.paso': 0 }, objetivo: '[aria-labelledby="liquidacion-parametros"] .paso-panel', escribe: 'fallo', titulo: 'Lo que dice el fallo', texto: 'El haber que fijó, desde cuándo, la fecha del reclamo y hasta qué día se liquida.' },
      { campos: { 'liquidacion.paso': 1 }, objetivo: '[data-guia="haberes"]', hoja: true, escribe: 'cobrado', titulo: 'Lo que cobró cada mes', texto: 'Pegado desde una planilla, leyendo los recibos o a mano.' },
      { objetivo: '[aria-labelledby="liquidacion-parametros"] button[type="submit"]', tocar: 'Calcular', titulo: 'Y se liquida', texto: 'El tercer paso es opcional: pagos a cuenta, tasa de interés y descuentos.' },
      { espera: 'Calculando la liquidación…', objetivo: '#liquidacion-veredicto .result-primary', titulo: 'Cuánto le deben', texto: 'Capital, aguinaldo e intereses, con la prescripción ya aplicada.' },
      { vista: ficha('liquidacion-detalle-sec'), objetivo: '[aria-labelledby="liquidacion-detalle"]', titulo: 'La cuenta de cada mes', texto: 'Lo debido, lo cobrado y el interés. Tocá un mes para ver de dónde sale.' },
    ],
  },
  '/calculadoras': {
    titulo: 'Calculadoras',
    ejemplo: true,
    pasos: [
      { campos: { 'calculadoras.vista': 'intereses' }, objetivo: '[aria-label="Calculadora"]', recorre: '[aria-label="Calculadora"] button', titulo: 'Cuatro herramientas sueltas', texto: 'Intereses, actualización de importes, monedas anteriores y los montos oficiales de un mes. No necesitan un caso.' },
      { objetivo: 'fieldset:has(> div #calc-fecha-liquidacion)', escribe: 'hasta', titulo: 'Hasta qué día', texto: 'La tasa pasiva viene elegida. Abajo están las de ARCA.' },
      { objetivo: '[aria-label="Fila 1"]', escribe: 'importe', titulo: 'Un importe y su fecha', texto: 'Podés sumar los que quieras o pegarlos desde una planilla.' },
      { objetivo: '[aria-labelledby="calc-intereses"] button[type="submit"]', tocar: 'Calcular', titulo: 'Y se calcula', texto: 'Con la serie oficial del Banco Central.' },
      { espera: 'Calculando los intereses…', objetivo: '[aria-labelledby="calc-resultado-intereses"] .result-primary', titulo: 'El total, con su fuente', texto: 'Debajo queda cada importe con su coeficiente, para copiarlo en un escrito.' },
    ],
  },
  '/haber-inicial': {
    titulo: 'El haber inicial',
    ejemplo: true,
    pasos: [
      { objetivo: '#haber-veredicto .result-primary', recorre: '#haber-veredicto .liquidacion-cadena-eslabon', escribe: 'caso', titulo: 'Cuánto va a cobrar', texto: 'Acá, alguien con tres años de sueldos cargados: el haber, el aporte a PAMI y lo que le queda en la mano.' },
      { objetivo: '#haber-veredicto .reparto', recorre: '#haber-veredicto .reparto-parte', titulo: 'De qué está hecho', texto: 'Cada parte se toca: se abre su cuenta, con la norma y la fuente.' },
      { vista: ficha('fechas-cese-section'), objetivo: '#fechas-cese-section button', tocar: 'Comparar', titulo: '¿Y si deja de trabajar otro mes?', texto: 'La fecha de cese cambia el índice que actualiza los sueldos. Iusia prueba los doce meses anteriores.' },
      { espera: 'Probando cada fecha…', vista: ficha('fechas-cese-section'), objetivo: '.cese-grafico', titulo: 'Un mes puede cambiar el haber', texto: 'Cada columna es una fecha: recorrelas y leé arriba cuánto cambia. Las rayadas todavía no cumplen los requisitos.' },
      { vista: ficha('remuneraciones-section'), objetivo: '#remuneraciones-section', opcional: true, titulo: 'Los sueldos que entraron', texto: 'Cada uno con su coeficiente y su importe actualizado. Se bajan en Excel, listos para presentar.' },
      { objetivo: '#haber-veredicto .placa-sigue', recorre: '#haber-veredicto .placa-sigue > a, #haber-veredicto .placa-sigue > button', titulo: 'Cómo sigue', texto: 'Llevá el haber a hoy, compará reclamos o controlá lo que otorgó ANSES. Los datos pasan solos.' },
    ],
  },
  '/conciliacion': {
    titulo: 'Comparar con ANSES',
    ejemplo: true,
    pasos: [
      { objetivo: '[data-guia="detalle"]', hoja: true, escribe: 'detalle', titulo: 'Lo que otorgó ANSES', texto: 'Con el PDF del detalle del beneficio se completa solo. También se copia a mano, y alcanza con lo que tengas.' },
      { objetivo: `${FORM_ANSES} button[type="submit"]`, tocar: 'Comparar', titulo: 'Un solo botón', texto: 'Iusia hace la misma cuenta con los datos del caso.' },
      { espera: 'Comparando las dos cuentas…', objetivo: '[aria-labelledby="conciliacion-veredicto"] .result-primary', titulo: 'Si ANSES pagó de menos', texto: 'Las dos cifras y la diferencia por mes.' },
      { objetivo: '.surface:has(> div > #conciliacion-causas)', titulo: 'De dónde sale', texto: 'Cuánto pesa cada causa. Acá falta un mes, hay un aguinaldo sin restar y se contó un año menos.' },
      { vista: ficha('conciliacion-meses-sec'), objetivo: '#conciliacion-meses', opcional: true, titulo: 'En qué mes empieza', texto: 'Los que no coinciden van marcados, con el motivo. Eso es lo que se reclama.' },
    ],
  },
  '/retiro-invalidez': {
    titulo: 'Retiro por invalidez',
    ejemplo: true,
    pasos: [
      { campos: { 'retiro.paso': 0 }, objetivo: `${FORM_RETIRO} .paso-panel`, escribe: 'persona', titulo: 'Quién es y desde cuándo', texto: 'La fecha de la invalidez decide qué sueldos cuentan. El porcentaje sale del dictamen de la comisión médica.' },
      { campos: { 'retiro.paso': 1 }, objetivo: `${FORM_RETIRO} .paso-panel`, hoja: true, escribe: 'sueldos', titulo: 'Los últimos cinco años', texto: 'Los sueldos de los 60 meses anteriores, desde la Historia Laboral o una planilla, y si aportaba con regularidad.' },
      { objetivo: `${FORM_RETIRO} button[type="submit"]`, tocar: 'Calcular', titulo: 'Y se calcula', texto: 'No hace falta tener un caso cargado.' },
      { espera: 'Calculando el retiro…', objetivo: '#retiro-veredicto .result-primary', titulo: 'Cuánto cobraría', texto: 'El 70 % del promedio si aportaba con regularidad, o el 50 % si era irregular con derecho.' },
      { vista: ficha('retiro-requirements'), objetivo: '[aria-labelledby="retiro-requisitos-titulo"]', titulo: 'Si cumple lo que se exige', texto: 'La incapacidad, la edad y los aportes, cada uno con su norma.' },
    ],
  },
  '/pension': {
    titulo: 'Pensión por fallecimiento',
    ejemplo: true,
    pasos: [
      { objetivo: `${FORM_PENSION} fieldset:has(#situacion)`, escribe: 'causante', titulo: 'Quién falleció', texto: 'Si ya estaba jubilado, alcanza con lo que cobraba. Si trabajaba, se cargan sus sueldos.' },
      { objetivo: `${FORM_PENSION} fieldset:has(> [data-guia="sumar-beneficiario"])`, escribe: 'familia', titulo: 'Quiénes quedan', texto: 'Cónyuge o conviviente, y cada hijo con su fecha de nacimiento.' },
      { objetivo: `${FORM_PENSION} button[type="submit"]`, tocar: 'Calcular', titulo: 'Y se reparte', texto: 'Con los porcentajes de la ley, según quiénes tienen derecho.' },
      { espera: 'Calculando la pensión…', objetivo: '#pension-veredicto .result-primary', titulo: 'Lo que cobra la familia', texto: 'La suma de las partes, en el mes de alta.' },
      { objetivo: '#pension-veredicto .reparto', recorre: '#pension-veredicto .reparto-parte', titulo: 'La parte de cada persona', texto: 'Quién tiene derecho, cuánto le toca y por qué. Un hijo mayor de 18 queda afuera, salvo que no pueda trabajar.' },
    ],
  },
  '/moratoria': {
    titulo: 'Moratoria',
    ejemplo: true,
    pasos: [
      { objetivo: `${FORM_MORATORIA} > .grid`, escribe: 'persona', titulo: 'Los trabajos ya están', texto: 'Los toma de la carga del caso. Solo faltan la fecha en que se pediría y la persona.' },
      { objetivo: `${FORM_MORATORIA} button[type="submit"]`, tocar: 'Calcular', titulo: 'Qué se puede regularizar', texto: 'Busca los meses sin aportes que cada ley permite pagar.' },
      { espera: 'Buscando los meses…', objetivo: '[aria-labelledby="moratoria-resumen"]', titulo: 'Cuánto falta para los 30 años', texto: 'En la barra, lo que ya tiene y lo que suma el plan.' },
      { objetivo: '.tablero-fichas', recorre: '.tablero-fichas > .ficha', titulo: 'Qué ley sirve', texto: 'Las que corresponden, con sus meses. De las otras dice por qué no.' },
      { objetivo: '[data-guia="sumar-meses"]', opcional: true, titulo: 'Y se suman al caso', texto: 'Un botón agrega esos meses a los servicios. Después se vuelve a calcular el haber.' },
    ],
  },
  '/indices': indices,
}

/** A qué recorrido corresponde una dirección: la de un caso o la de un cliente lleva su identificador. */
export const pantallaDe = (ruta: string) => ruta
  .replace(/^\/casos\/[^/]+\/entregas\/[^/]+$/, '/casos/:id/entregas/:entrega')
  .replace(/^\/(casos|clientes)\/(?!:id)[^/]+$/, '/$1/:id')

// Se arman una sola vez: la guía recuerda por identidad qué pasos opcionales no estaban en la pantalla.
const armados = new Map<string, Recorrido>()

/** El recorrido de una clave: el del primer caso o el de una pantalla. `vivo`: se puede mostrar con datos de ejemplo. */
export function recorridoDe(clave: string, vivo = false): Recorrido | undefined {
  if (clave === PRIMER_CASO) return primerCaso
  const pantalla = pantallaDe(clave)
  const enSuEstado = (vivo ? enVivo[pantalla] : undefined) ?? porPantalla[pantalla]
  if (!enSuEstado) return undefined
  const id = `${clave} ${enSuEstado.ejemplo ?? false}`
  if (!armados.has(id)) armados.set(id, { ...enSuEstado, pasos: enSuEstado.pasos.map((paso) => ({ ruta: clave, ...paso })) })
  return armados.get(id)
}
