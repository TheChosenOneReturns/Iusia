const marca = `<svg class="marca" viewBox="0 0 64 64" aria-hidden="true"><rect x="2" y="2" width="60" height="60" rx="16" fill="#6b2fd6"/><g fill="#fff"><rect x="16" y="47" width="32" height="4.5" rx="1.2"/><path d="M21 42.6h22l2 4.4H19z"/><rect x="23" y="21.4" width="18" height="21.4"/><path d="M19.5 17.6h25l-3 3.8h-19z"/><rect x="16" y="12.5" width="32" height="5.1" rx="1.2"/></g><path d="M27.6 24.2v15.8M32 24.2v15.8M36.4 24.2v15.8" stroke="#6b2fd6" stroke-width="1.5" stroke-linecap="round"/></svg>`
const nombre = '<span class="nombre"><b>IUS</b>IA</span>'
/** La pluma de la guía, con la punta en el 0,0. */
const pluma = (x, y, giro = 36, escala = 1.5) => `<g transform="translate(${x} ${y}) rotate(${giro}) scale(${escala})"><path d="M-4.1-25 -3.1-58C-2.8-63.5 2.8-63.5 3.1-58L4.1-25Z" fill="#5a25bd"/><path d="M-1.9-27 -1.5-56" stroke="#c9b5ff" stroke-width="1.1"/><path d="M-4.5-28.4h9v3.8h-9z" fill="#c9b5ff"/><path d="M0 0C-1-4.4-5.2-8.8-5.5-14.4-5.7-18.4-4.4-21.4-3.8-24.6H3.8C4.4-21.4 5.7-18.4 5.5-14.4 5.2-8.8 1-4.4 0 0Z" fill="#f3eeff" stroke="#5a25bd" stroke-width=".7"/><path d="M0-1.5V-12" stroke="#5a25bd" stroke-width=".7"/><circle cy="-13.4" r="1.5" fill="#5a25bd"/></g>`
/** El trazo de la pluma: entra por arriba donde salió de la hoja anterior. */
const trazo = (d, extra = '') => `<svg class="trazo" viewBox="0 0 794 1123" aria-hidden="true"><path d="${d}"/>${extra}</svg>`
const hoja = (modulo, contenido, clase = '') => `<section class="hoja ${clase}" data-modulo="${modulo}">${contenido}</section>`
const pregunta = (texto, herramienta, dice, etiqueta = 'h2') => `<header class="pregunta"><${etiqueta}>${texto}</${etiqueta}><p class="herramienta">${herramienta}</p><p class="dice">${dice}</p></header>`

export const paginas = ({ grabado, foto, contacto }) => [
  hoja('noche', `
    <div class="cabeza">${marca}${nombre}</div>
    ${trazo('M72 510C180 494 290 522 400 508S620 494 716 510C790 524 770 640 742 760S690 960 660 1123')}
    <h1>Cálculo previsional que se defiende número por número</h1>
    <p class="bajada">Para abogados, gestores y peritos que trabajan con jubilaciones, pensiones y sentencias.</p>
    ${grabado('palacio', 'palacio', 'xMidYMax slice')}`, 'es-noche es-tapa'),

  hoja('inicio', `
    ${trazo('M660 0C664 110 760 130 700 210S250 230 200 314 480 470 600 512 230 640 200 710 470 850 600 908 750 1020 730 1123')}
    <h2 class="titular">Del legajo al juzgado, en cuatro pasos</h2>
    <ol class="pasos">
      ${[['carga', 'Cargás el caso', 'Soltás la Historia Laboral de Mi ANSES, en PDF o en fotos, y elegís qué sumar. También se carga a mano.'],
        ['calculo', 'Iusia calcula', 'El haber, los requisitos y lo que queda en la mano, con la norma de cada paso.'],
        ['sentencia', 'Comparás y liquidás', 'Cada criterio en un mismo cuadro. Si hay sentencia, las diferencias mes por mes.'],
        ['entrega', 'Entregás', 'Una hoja que el cliente entiende, el informe para el expediente y la planilla.'],
      ].map(([lamina, titulo, texto], i) => `<li><div class="lamina">${grabado(`laminas/lamina-${lamina}`)}</div><div class="paso"><h3><span>${i + 1}</span>${titulo}</h3><p>${texto}</p></div></li>`).join('')}
    </ol>
    <p class="remate">El caso se carga una sola vez. Cada herramienta toma lo que necesita.</p>`),

  hoja('haber', `
    ${grabado('balanza', 'fondo es-arriba')}
    ${trazo('M730 0C752 40 758 160 756 280S60 460 44 560 38 900 50 980 90 1080 150 1123')}
    ${pregunta('¿Cuánto va a cobrar?', 'Haber inicial', 'El haber, lo que queda en la mano y de dónde sale cada importe.')}
    ${foto('haber', 'Haber inicial de un caso de ejemplo: $ 1.387.099,73', { corte: [0, 0, 38.5, 0] })}
    <p class="entre">Si el cliente o el juzgado preguntan por un número, se abre y muestra su cuenta, la norma y el enlace a la fuente:</p>
    ${foto('fundamento', 'El fundamento del haber: la fórmula, la norma y el enlace al Boletín Oficial', { corte: [0, 0, 41.6, 0] })}
    <div class="aparte"><h3>¿Y si deja de trabajar otro mes?</h3><p>Iusia prueba cada uno de los últimos doce. En este caso, cesar el 31 de mayo y no el 31 de octubre paga <b>$ 103.680,74 más por mes</b>.</p></div>`, 'es-haber'),

  hoja('derecho', `
    ${grabado('escudo', 'fondo es-arriba')}
    ${trazo('M150 0C90 4 44 10 42 90S38 440 44 510C60 600 730 600 754 700S758 1040 690 1123')}
    <div class="caso">${pregunta('¿Ya se puede jubilar?', 'Derecho a jubilarse', 'Si cumple, qué le falta y qué otras vías tiene.')}
    ${foto('derecho', 'Cumple los requisitos evaluados para jubilación ordinaria', { corte: [0, 0, 50.5, 0] })}</div>
    <div class="caso" data-modulo="haber">${pregunta('¿Qué régimen le conviene?', 'En qué régimen encuadra', 'Todas las vías, con lo que paga cada una. A esta docente, su régimen le paga <b>$ 406.817,78 más por mes</b> que el general.')}
    ${foto('encuadre', 'Régimen docente: $ 1.312.000,00. Régimen general: $ 905.182,22', { corte: [0, 0, 64.1, 0] })}</div>
    <div class="caso" data-modulo="moratoria">${pregunta('¿Le faltan aportes?', 'Moratoria', 'Cuántos meses faltan y cuáles se pueden regularizar.')}
    ${foto('moratoria', 'Faltan 28 meses con aportes. Con el plan se completan')}</div>`, 'es-tres'),

  hoja('retiro', `
    ${grabado('faro', 'fondo es-arriba')}${grabado('arbol', 'fondo es-abajo')}
    ${trazo('M690 0C730 10 756 40 754 120S750 220 700 250 60 250 44 330 40 480 44 560 730 740 754 860 730 1070 640 1123')}
    <div class="caso">${pregunta('¿No puede seguir trabajando?', 'Retiro por invalidez', 'El ingreso base, el retiro y sus requisitos.')}
    ${foto('retiro', 'Retiro por invalidez de un caso de ejemplo: $ 1.555.420,85', { corte: [0, 0, 41, 0] })}</div>
    <div class="caso" data-modulo="pension">${pregunta('¿Cuánto le toca a cada familiar?', 'Pensión por fallecimiento', 'Quién tiene derecho, qué parte le corresponde y por qué.')}
    ${foto('pension-partes', 'La parte de cada beneficiario de una pensión de ejemplo', { clase: 'es-tabla', corte: [11.2, 16, 4.4, 3.9] })}</div>`, 'es-dos'),

  hoja('noche', `
    ${grabado('balanza', 'fondo es-arriba')}
    ${trazo('M640 0C740 40 758 160 756 340S60 420 44 520 38 900 46 990 260 1080 320 1123')}
    ${pregunta('¿ANSES lo calculó bien?', 'Comparar con ANSES', 'Ponés lo que dice el detalle del beneficio al lado de la cuenta de Iusia. Si no coinciden, te dice cuánto y por qué.')}
    ${foto('anses', 'Iusia calcula $ 43.020,12 más por mes que lo que otorgó ANSES')}
    <p class="entre">Eso es lo que cobra de menos <b>cada mes</b>, según esta cuenta:</p>
    ${foto('anses-causas', 'De dónde sale la diferencia: un mes que falta, un aguinaldo sin restar y un año menos')}`, 'es-noche es-anses'),

  hoja('movilidad', `
    ${grabado('reloj', 'fondo es-arriba')}
    ${trazo('M320 0C180 6 44 12 44 90S42 210 60 260C110 340 730 330 754 430S758 900 750 1000 700 1090 600 1123')}
    <div class="caso">${pregunta('¿Cuánto tendría que cobrar hoy?', 'Movilidad', 'El haber de cada mes, por ley o como manda una sentencia.')}
    ${foto('movilidad', 'El haber de un caso de ejemplo, de $ 640.000,00 a $ 871.938,22', { corte: [18.6, 3.2, 7.2, 3.2] })}</div>
    <div class="caso" data-modulo="comparativo">${pregunta('¿Conviene reclamar?', 'Comparar escenarios', 'Antes de presentar nada, qué está en juego con cada criterio.')}
    ${foto('comparativo', 'El retroactivo de un caso de ejemplo con cada criterio: de $ 0,00 a $ 4.713.524,48', { corte: [0, 0, 7, 0] })}</div>`, 'es-dos'),

  hoja('liquidacion', `
    ${grabado('monedas', 'fondo es-arriba')}
    ${trazo('M600 0C690 6 754 12 754 90S754 230 730 260 70 280 44 380 38 800 44 980 160 1090 230 1123')}
    <div class="caso">${pregunta('¿Cuánto le deben?', 'Liquidación de sentencias', 'Diferencias, aguinaldo e intereses, contra lo que cobró.')}
    ${foto('liquidacion', 'Total de una liquidación de ejemplo: $ 3.550.999,47')}
    ${foto('liquidacion-meses', 'El detalle de cada mes: reajustado, diferencia, intereses y total', { clase: 'es-tabla', corte: [17.6, 13.2, 45.7, 3.5] })}</div>
    <div class="duo es-sueltas">
      <div data-modulo="calculadoras">${pregunta('¿Cuánto es ese importe hoy?', 'Calculadoras', 'Intereses, actualización y monedas.', 'h3')}${foto('calculadoras', 'Un importe con sus intereses', { corte: [0, 37, 27, 0] })}</div>
      <div data-modulo="indices">${pregunta('¿Cuánto valía el índice?', 'Índices oficiales', 'Siete series, comparadas y con su fuente.', 'h3')}${foto('indices', 'Variación mensual del IPC y del RIPTE', { corte: [32.4, 0, 8.4, 0] })}</div>
    </div>`, 'es-liquidacion'),

  hoja('inicio', `
    ${trazo('M230 0C140 6 44 12 44 90 44 260 60 330 200 380S640 440 640 540 330 690 260 800 420 930 480 980 600 1060 640 1123')}
    <h2 class="titular">Un cálculo, tres papeles que dicen lo mismo</h2>
    <ul class="papeles">
      <li>${foto('resumen-1', 'El resumen para el cliente', { clase: 'puede-salir', corte: [2, 0, 58.5, 0] })}<div><h3>Para el cliente</h3><p>Una sola hoja: el importe, qué se tuvo en cuenta y qué hay que saber.</p></div></li>
      <li>${foto('informe-2', 'Una hoja del informe', { clase: 'puede-salir', corte: [11, 0, 48.3, 0] })}<div><h3>Para el expediente</h3><p>El informe completo, con la norma y la fuente de cada paso. Y la planilla en Excel.</p></div></li>
      <li>${foto('constancia-1', 'La constancia sellada, con su código QR', { clase: 'puede-salir', corte: [2, 0, 67.6, 0] })}<div><h3>Para comprobarlo</h3><p>Una constancia con QR. Cualquiera ve, sin cuenta, si el papel es el que se emitió.</p></div></li>
    </ul>
    <p class="remate">Cuando la norma admite más de una lectura, Iusia dice cuál usó.</p>`, 'es-papeles'),

  hoja('noche', `
    ${trazo('M640 0C720 6 756 20 754 120S760 520 754 590 640 672 400 674 44 672 44 760 90 858 220 858 500 866 640 842', pluma(640, 842, 36, 1.8))}
    <h2 class="titular">Todo el estudio, en un lugar</h2>
    <ul class="estudio">
      <li><h3>Casos y clientes</h3><p>Cada persona con todos sus casos. Se retoman donde quedaron, en la computadora o en el celular.</p></li>
      <li><h3>Agenda</h3><p>Qué hay que hacer, para cuándo y quién se ocupa.</p></li>
      <li><h3>Tu equipo</h3><p>Invitás a quienes trabajan con vos y, si un caso es delicado, lo reservás.</p></li>
      <li><h3>Datos oficiales</h3><p>Topes, índices y tasas. Cada cálculo dice hasta qué mes llegan los que usó.</p></li>
      <li><h3>Los papeles del cliente</h3><p>Se leen en tu computadora, sin subir el archivo. Lo que guardás del caso queda cifrado.</p></li>
      <li><h3>Una guía adentro</h3><p>Te muestra cada herramienta funcionando, sobre la pantalla de verdad.</p></li>
    </ul>
    <div class="cierre">
      <h2>Empezá por el caso que tenés sobre el escritorio</h2>
      <div class="cabeza">${marca}${nombre}</div>
      ${contacto ? `<p class="contacto">${contacto}</p>` : ''}
    </div>
    ${grabado('biblioteca', 'biblioteca', 'xMidYMax slice')}
    <p class="aclaracion">Los casos de esta presentación son ficticios. Los importes los calculó Iusia con los datos oficiales de diciembre de 2026.</p>`, 'es-noche es-cierre'),
].join('\n')
