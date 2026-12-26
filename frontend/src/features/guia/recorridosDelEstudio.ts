import type { Recorrido } from './recorridos'

const ESTUDIO = '#pestana-estudio'
const PREFERENCIAS = '#pestana-preferencias'
const PERFIL = '#pestana-perfil'
const CASOS = '[data-guia="pestana-casos"]'
const PAPELERA = '[data-guia="pestana-papelera"]'
/** La tarjeta que tiene ese título. */
const tarjeta = (titulo: `#${string}`) => `section[aria-labelledby="${titulo.slice(1)}"]`

/**
 * Las pantallas donde se trabaja con lo del estudio (DESIGN.md §11.20). Muestran los datos reales de la persona, así que
 * la guía abre pestañas y menús, pero no crea, mueve ni borra nada: lo que pasa después se ve en una escena chica.
 */
export const delEstudio: Record<string, Recorrido> = {
  '/casos': {
    titulo: 'Casos guardados',
    pasos: [
      { vista: CASOS, objetivo: '.casos-cifras', opcional: true, recorre: '.casos-cifras button:enabled', atajo: 'Qué espera algo', titulo: 'Qué está esperando algo', texto: 'Los casos detenidos, sin entregar o calculados con datos anteriores. Tocá un número para ver solo esos.' },
      { vista: CASOS, objetivo: '.casos-controles', opcional: true, titulo: 'Buscar y filtrar', texto: 'Por el nombre del caso o del cliente, por estado o por quién lo lleva.' },
      { vista: CASOS, objetivo: '.casos-tabla tbody tr', opcional: true, titulo: 'Abrir un caso', texto: 'Tocá la fila y volvés a donde quedó. El nombre lleva a su portada, con las etapas, las tareas y lo que se entregó.' },
      { vista: CASOS, objetivo: '.casos-tabla .fila-menu', abre: '.casos-tabla .fila-menu > button', incluye: '.casos-tabla .fila-menu-lista', recorre: '.casos-tabla .fila-menu-opcion', opcional: true, titulo: 'Más acciones', texto: 'Decir de qué cliente es y quién lo lleva, o moverlo a la papelera.' },
      { vista: CASOS, objetivo: '[aria-labelledby="casos-lista"] .state-empty', opcional: true, titulo: 'Acá van a estar tus casos', texto: 'El primero aparece solo cuando empezás a cargarlo: se guarda como borrador.' },
      { vista: PAPELERA, objetivo: '.papelera-aviso', incluye: '.papelera-vacia', escenita: 'papelera', atajo: 'La papelera', tema: 'la papelera', titulo: 'La papelera guarda 10 días', texto: 'Un caso que movés acá se puede restaurar, con todo lo que tenía. Pasados los 10 días se borra, y eso no se deshace.' },
    ],
  },
  '/casos/:id': {
    titulo: 'La portada del caso',
    pasos: [
      { objetivo: '.caso-portada-encabezado', titulo: 'De quién es y quién lo lleva', texto: 'El cliente y la persona responsable. Se cambian desde acá, sin abrir el caso.' },
      { objetivo: tarjeta('#portada-etapas'), recorre: '.portada-etapas > li[data-done], .portada-etapas > li[data-next]', atajo: 'Etapas', titulo: 'Qué está hecho y qué sigue', texto: 'Cada etapa dice cuándo se hizo y con qué datos. «Abrir» vuelve a ese resultado.' },
      { objetivo: tarjeta('#portada-tareas'), escenita: 'agenda', atajo: 'Tareas', titulo: 'Lo que falta hacer', texto: 'Un turno, una cédula, un papel que pedir. También podés pedirle a otra persona que lo revise.' },
      { objetivo: tarjeta('#portada-accesos'), opcional: true, escenita: 'acceso', atajo: 'Quién lo ve', titulo: 'Quién lo ve y quién lo cambia', texto: 'Al principio lo ve todo el estudio. Si lo reservás, solo quienes vos elijas y la persona titular.' },
      { objetivo: tarjeta('#portada-entregas'), opcional: true, atajo: 'Entregas', titulo: 'Qué se entregó y cuándo', texto: 'Cada impresión o descarga queda anotada con su copia, aunque después el caso se vuelva a calcular.' },
      { objetivo: tarjeta('#portada-constancias'), escenita: 'constancia', atajo: 'Constancias', titulo: 'Un sello para cada cálculo', texto: 'Al guardar, el cálculo queda sellado con su código. Cualquiera puede comprobar que el papel no se cambió.' },
    ],
  },
  '/casos/:id/entregas/:entrega': {
    titulo: 'Lo que se entregó',
    pasos: [
      { objetivo: '.entrega > .surface', titulo: 'La copia de lo entregado', texto: 'Está como salió ese día, aunque el caso haya cambiado. Se puede volver a imprimir.' },
      { objetivo: '.entrega-despues', opcional: true, titulo: 'Si después se volvió a calcular', texto: 'Lo entregado al lado de lo que dice hoy el caso, para saber si conviene avisarle al cliente.' },
    ],
  },
  '/clientes': {
    titulo: 'Clientes',
    pasos: [
      { objetivo: '[aria-labelledby="clientes-lista"]', escenita: 'cliente', titulo: 'Una persona, todos sus casos', texto: 'La ficha guarda el contacto y junta los casos de la misma persona, para no buscarlos uno por uno.' },
      { objetivo: '[aria-labelledby="clientes-lista"] .casos-controles', titulo: 'Se busca por nombre o por CUIL', texto: 'Si dos clientes se llaman igual, la lista te avisa.' },
      { objetivo: '.pagina-encabezado .boton-principal', titulo: 'Sumar un cliente', texto: 'Con el nombre alcanza. También podés crearlo al decir de quién es un caso ya guardado.' },
    ],
  },
  '/clientes/:id': {
    titulo: 'La ficha de un cliente',
    pasos: [
      { objetivo: tarjeta('#cliente-datos'), titulo: 'Sus datos', texto: 'El CUIL, el teléfono, el correo y una nota. Los ve todo el estudio.' },
      { objetivo: tarjeta('#cliente-casos'), titulo: 'Sus casos', texto: 'Empezá uno a su nombre o vinculá los que ya guardaste: no hay que volver a cargarlos.' },
    ],
  },
  '/agenda': {
    titulo: 'Agenda',
    pasos: [
      { vista: '.agenda-controles .casos-pestana:first-child', objetivo: '[aria-labelledby="agenda-lista"]', escenita: 'agenda', titulo: 'Qué hay que hacer y para cuándo', texto: 'Primero lo vencido, después lo de hoy y lo que viene. Al marcarla, la tarea queda hecha, con tu nombre.' },
      { objetivo: '.pagina-encabezado .boton-principal', opcional: true, titulo: 'Anotar una tarea', texto: 'Puede ser de un caso y tener quien la haga. La fecha la ponés vos: Iusia no calcula plazos.' },
      { objetivo: '#agenda-de', opcional: true, titulo: 'Las tuyas o las de todos', texto: 'También podés ver las que quedaron sin nadie a cargo.' },
      { vista: '.agenda-controles .casos-pestana:last-child', objetivo: '[aria-labelledby="agenda-lista"]', tema: 'las tareas hechas', titulo: 'Las que ya se hicieron', texto: 'Quedan guardadas, con quién las hizo y cuándo. Si marcaste una sin querer, se desmarca.' },
    ],
  },
  '/cuenta': {
    titulo: 'Tu cuenta',
    pasos: [
      { objetivo: '.app-account', abre: '.app-account', incluye: '.cuenta-menu', recorre: '.cuenta-menu-lista > li', atajo: 'El menú', titulo: 'Tu cuenta, desde cualquier pantalla', texto: 'Con tu nombre, arriba, llegás a todo: tus datos, el estudio, cómo se ve Iusia y salir.' },
      { vista: PERFIL, objetivo: tarjeta('#cuenta-retrato'), titulo: 'Cómo te ven', texto: 'Tu nombre aparece en los casos que guardás. El retrato es un grabado, como los de los billetes.' },
      { vista: PERFIL, objetivo: tarjeta('#cuenta-ingreso'), recorre: '.cuenta-metodo', atajo: 'Cómo ingreso', titulo: 'Cómo ingresás', texto: 'Con tu correo y una contraseña, con Google o con los dos. Abajo se cambia la contraseña.' },
      { vista: ESTUDIO, objetivo: tarjeta('#cuenta-estudio'), atajo: 'El estudio', tema: 'tu estudio', titulo: 'Quiénes trabajan con vos', texto: 'Las personas del estudio. Quien es titular invita a las demás con su correo.' },
      { vista: ESTUDIO, objetivo: tarjeta('#cuenta-copia'), opcional: true, atajo: 'Una copia de todo', titulo: 'Llevarte una copia de todo', texto: 'Un archivo con los clientes, los casos y sus resultados. Solo la puede bajar la persona titular.' },
      { vista: PREFERENCIAS, objetivo: tarjeta('#cuenta-tema'), recorre: `${tarjeta('#cuenta-tema')} .cuenta-tema`, atajo: 'Cómo se ve', tema: 'cómo se ve Iusia', titulo: 'Claro, oscuro o como tu equipo', texto: 'Más abajo se eligen las animaciones y el sonido del mazo.' },
      { vista: PREFERENCIAS, objetivo: tarjeta('#cuenta-privado'), escenita: 'privado', atajo: 'Modo privado', titulo: 'Para compartir la pantalla', texto: 'El modo privado desenfoca los nombres de los demás casos. Sirve si tenés un cliente al lado.' },
    ],
  },
  '/entrega': {
    titulo: 'Lo que se entrega',
    pasos: [
      { objetivo: 'main .state-empty', opcional: true, titulo: 'Primero hace falta un resultado', texto: 'Cuando calcules algo, acá se arma el documento para entregar.' },
      { vista: '[aria-label="Qué se imprime"] button:first-child', objetivo: '[aria-label="Qué se imprime"]', opcional: true, recorre: '[aria-label="Qué se imprime"] button', titulo: 'Para el cliente o para el expediente', texto: 'Una hoja simple, el informe técnico con sus normas o los dos juntos.' },
      { vista: '[aria-label="Qué se imprime"] button:first-child', objetivo: '.entrega .boton-principal', opcional: true, titulo: 'Imprimir o guardar en PDF', texto: 'Si el caso está guardado, queda anotado qué se entregó y cuándo.' },
    ],
  },
  '/guia': {
    titulo: 'La guía',
    pasos: [
      { objetivo: '.guia-portada', titulo: 'Un caso, de punta a punta', texto: 'Una pluma lo escribe delante tuyo, en las pantallas de verdad. No se guarda nada.' },
      { objetivo: '.guia-fichas-filtro', recorre: '.guia-chip', titulo: 'Por lo que tenés a mano', texto: 'Elegí qué te trajeron y quedan solo las herramientas que sirven para eso.' },
      { objetivo: '.guia-ficha', titulo: 'Cada una se puede ver funcionando', texto: '«Ver cómo se usa» abre la pantalla con su recorrido. En cualquier momento, «Guía», arriba, explica la que estés mirando.' },
    ],
  },
}
