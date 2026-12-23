import type { Guion } from './escena'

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
      ruta: '/haber-inicial', objetivo: '#haber-veredicto .fundamento-boton', abre: '#haber-veredicto .fundamento-boton', muestra: 'dialog[data-guiado]', recorre: 'dialog[data-guiado] .fundamento-formula, dialog[data-guiado] .fundamento-norma, dialog[data-guiado] .fundamento-criterios',
      titulo: 'Cada número se puede defender', capitulo: 'Entender',
      texto: '«Ver fundamento» muestra la cuenta, la norma en que se apoya y los criterios que conviene revisar.',
    },
    {
      ruta: '/haber-inicial', objetivo: '.section-anchors', recorre: '.section-anchor-link', lleva: true, titulo: 'El respaldo, por partes', capitulo: 'Entender',
      texto: 'Requisitos, cobro del mes, otras vías y la cuenta paso a paso. Se abre solo lo que hace falta mirar.',
    },
    {
      ruta: '/haber-inicial', objetivo: '#haber-veredicto .verdict-next', recorre: '#haber-veredicto .verdict-next-link', titulo: '¿Y después?', capitulo: 'Seguir',
      texto: 'Desde acá se lleva el haber a hoy, se comparan reclamos o se controla lo que otorgó ANSES. Los datos pasan solos.',
    },
    {
      ruta: '/haber-inicial', objetivo: '.case-bar', titulo: 'El caso, siempre a mano', capitulo: 'Seguir',
      texto: 'Muestra en qué etapa está y permite guardarlo. Un caso tuyo se guarda solo, como borrador, mientras lo cargás.',
    },
    {
      ruta: '/haber-inicial', objetivo: '.pagina-encabezado .entregar', abre: '.pagina-encabezado .entregar-boton', incluye: '.pagina-encabezado .entregar-menu', recorre: '.pagina-encabezado .entregar-opcion', titulo: 'Entregalo', capitulo: 'Entregar',
      texto: 'En PDF o Excel, con las normas. Un caso guardado lleva además un código para que cualquiera compruebe el cálculo.',
    },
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
      { objetivo: '#haber-veredicto .fundamento-boton', opcional: true, titulo: 'De dónde sale', texto: 'La fórmula, la norma y el valor oficial que se usó.' },
      { objetivo: '#haber-veredicto .verdict-next', recorre: '#haber-veredicto .verdict-next-link', opcional: true, titulo: 'Cómo sigue', texto: 'Llevá el haber a hoy, compará reclamos o controlá lo que otorgó ANSES.' },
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
  '/indices': {
    titulo: 'Índices oficiales',
    pasos: [
      { objetivo: '.indices-controles', titulo: 'Elegí la serie y el período', texto: 'Son las mismas que usa Iusia para calcular.' },
      { objetivo: '[aria-labelledby="indices-tabla"]', titulo: 'Mes por mes', texto: 'Con la fuente oficial de cada una, para citarla en un escrito.' },
    ],
  },
  '/casos': {
    titulo: 'Casos guardados',
    pasos: [
      { objetivo: '.casos-controles', opcional: true, titulo: 'Buscar y filtrar', texto: 'Por nombre, por estado o por quién lo lleva.' },
      { objetivo: '[aria-labelledby="casos-lista"]', titulo: 'Los casos del estudio', texto: 'Al abrir uno, volvés a donde quedó. «Desactualizado» quiere decir que hay datos oficiales más nuevos que su cálculo.' },
    ],
  },
  '/clientes': {
    titulo: 'Clientes',
    pasos: [
      { objetivo: '[aria-labelledby="clientes-lista"]', titulo: 'Una persona, todos sus casos', texto: 'La ficha guarda el contacto y junta los casos de la misma persona.' },
    ],
  },
  '/agenda': {
    titulo: 'Agenda',
    pasos: [
      { objetivo: '[aria-labelledby="agenda-lista"]', titulo: 'Qué hay que hacer y para cuándo', texto: 'Cada tarea puede ser de un caso y de una persona. Las fechas las ponés vos: Iusia no calcula plazos.' },
    ],
  },
}

const FORM_DERECHO = '[aria-label="Evaluación de derecho previsional"]'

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
      { espera: 'Evaluando el derecho…', objetivo: '.derecho-veredicto', titulo: 'La respuesta', texto: 'Si ya cumple y por qué vía. Si no llega, dice qué le falta y qué otra salida tiene.' },
      { objetivo: '.derecho-estimacion', opcional: true, titulo: 'Y cuánto cobraría', texto: 'Con un promedio alcanza para una estimación. El cálculo completo sigue con estos mismos datos.' },
    ],
  },
  '/encuadre': {
    titulo: 'En qué régimen encuadra',
    ejemplo: true,
    pasos: [
      { objetivo: '[aria-label="Datos para comparar regímenes"]', escribe: 'cargo', titulo: 'Usa el caso cargado', texto: 'Acá, una docente con años comunes. Solo falta lo que gana en el cargo.' },
      { objetivo: '[aria-label="Datos para comparar regímenes"] button[type="submit"]', tocar: 'Comparar', titulo: 'Un solo botón', texto: 'Evalúa todas las vías posibles con los mismos datos.' },
      { espera: 'Evaluando cada vía…', objetivo: '.moratoria-opciones', recorre: '.moratoria-opciones > *', titulo: 'Todas las vías juntas', texto: 'Cuáles se cumplen, qué falta en las demás y cuánto paga cada una.' },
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
      { objetivo: '[aria-labelledby="comparativo-escenarios"]', titulo: 'Uno al lado del otro', texto: 'El haber de hoy, la diferencia y el retroactivo de cada uno. El que elijas pasa a Liquidación.' },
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
      { objetivo: '[aria-labelledby="liquidacion-detalle"]', titulo: 'La cuenta de cada mes', texto: 'Lo debido, lo cobrado y el interés. Tocá un mes para ver de dónde sale.' },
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
}

// Se arman una sola vez: la guía recuerda por identidad qué pasos opcionales no estaban en la pantalla.
const conRuta = (grupo: Record<string, Recorrido>) => new Map(Object.entries(grupo)
  .map(([ruta, { pasos, ...resto }]): [string, Recorrido] => [ruta, { ...resto, pasos: pasos.map((paso) => ({ ruta, ...paso })) }]))
const quietos = conRuta(porPantalla)
const vivos = conRuta(enVivo)

/** El recorrido de una clave: el del primer caso o el de una pantalla. `vivo`: se puede mostrar con datos de ejemplo. */
export const recorridoDe = (clave: string, vivo = false) =>
  clave === PRIMER_CASO ? primerCaso : (vivo ? vivos.get(clave) : undefined) ?? quietos.get(clave)
