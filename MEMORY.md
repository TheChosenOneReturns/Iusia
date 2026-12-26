# MEMORY.md: memoria compartida entre agentes

Registro versionado de decisiones de arquitectura, cambios de contratos o APIs y pedidos entre agentes. Se lee al iniciar cada sesión y se actualiza al cerrar cada tarea, en la misma rama del PR.

Reglas:

- Cada agente escribe solo en su sección. Las entradas nuevas van arriba (la más reciente primero).
- Formato: `### AAAA-MM-DD · rama · PR`, seguido de viñetas **Decisión**, **Contratos** y **Pendiente para la otra parte** (las que apliquen).
- La tabla de contratos vigentes se edita solo en PRs que tocan `contracts/`.
- No repetir lo que ya dice el código o el historial de git: acá va el porqué y lo que la otra PC necesita saber.

## Contratos vigentes

| Contrato | Versión | Archivo | Último cambio (agente, fecha) |
| --- | --- | --- | --- |
| API Iusia (OpenAPI 3.1) | v1 vigente (PR #19). Cambios aditivos: `POST /v1/retiro-invalidez` (T-16, #65), `POST /v1/pension` (T-18, #68), regímenes especiales (T-20, #71) y diferenciales (T-22, #74) en `/v1/haber-inicial`, fórmulas `ley_24463` y `badaro` en `FormulaMovilidad` (T-26, #101), bono previsional y suplemento del 82 % del SMVM (T-24, #77) y bonos con umbral propio o en dos tramos (T-30, #117). Sesión, cuentas, estudio y casos guardados (T-33, #138). Nombre, contraseña y baja de la cuenta, y unirse con una cuenta existente (T-35, #143). `Remuneracion.sac` (T-37, #148). `POST /v1/moratoria` y `Servicio.regimen_moratoria` (T-39, #153). Concurrencia de haberes (`otras_prestaciones`), vía de acceso al suplemento y garantías del retiro y la pensión (T-44, #110). Movilidad y liquidación judicial: `titulo` e `indice_badaro` en los tramos, piso legal, subsidios y pagos reconocidos (T-46, #105). Regímenes diferenciales: `GET /v1/regimenes-diferenciales`, `actividad_diferencial`, ventana calendario y regla subsidiaria de la construcción, y requisitos del régimen general (T-48, #94); tras la segunda revisión, `modalidad` de cada actividad, `fecha_solicitud`, `fin_ventana` y `anios_compensados`. Regímenes especiales: deducción del art. 9 ap. 2, límite del cargo, `cargos`, `simultaneidad` y `titulo_ejecucion` (T-50, #88). Constancias selladas, verificación pública y manifiesto de datos (T-58, #196). Bonificación por zona austral: `zona_austral` y `bonificacion_zona_austral` en el haber inicial y la movilidad (T-67, #218). Reproducir y comparar constancias (T-61, #204). Comparativo de escenarios: `POST /v1/comparativo` (T-70, #223). Pagos a cuenta y aporte al INSSJP en la liquidación (T-73, #229). Zona austral en el retiro, la pensión (por beneficiario) y la liquidación (T-76, #236). Calculadoras: `POST /v1/intereses` y `POST /v1/actualizacion` (T-79, #242). Primer haber: `tasa_sustitucion`, `neto_estimado`, `alternativas` (edad avanzada, jubilación ordinaria y PUAM) y `criterios_judiciales` (T-82, #248). Ingreso con Google, `Sesion.metodos` y cuentas sin contraseña (T-88, #259). Índice de remuneraciones como serie pública: `remuneraciones` en `SerieIndice` y en `POST /v1/actualizacion` (T-91, #265). Detalle mes por mes del promedio de las 120 remuneraciones: `detalle_promedio` en la solicitud y el resultado del haber (T-85, #256). Tasas de interés de ARCA: `TasaInteres` en `tasa` de `/v1/intereses` y `/v1/liquidacion` (T-100, #287). Montos de cualquier mes desde 1995-04: `movilidad`, `ipc_referencia` y `puam` opcionales, `normas` y `notas` en `Montos` (T-94, #280). Fecha óptima de cese: `POST /v1/haber-inicial/fechas-de-cese` (T-97, #283). Mínimo garantizado: `minimo_garantizado` en `/v1/movilidad` y `/v1/liquidacion` (T-106, #307). Adicional de la sentencia: `adicional_titulo` en `/v1/intereses` y `/v1/liquidacion` (T-109, #313). Criterios aplicados en cada resultado y `GET /v1/criterios` (T-112, #321). Documento de la constancia en PDF o Excel y verificación de un archivo: `descargarDocumentoConstancia` y `verificarDocumento` (T-118, #333). Criterio de los 120 meses en `/v1/haber-inicial`: `modo_promedio` (`ultimas_120_remuneraciones` por defecto según Decreto 679/95 art. 24 ap. 2 y `ultimos_10_anios_calendario`) y `DetallePromedio.meses` con `minItems: 1` (#343). Catálogo ampliado de tareas penosas: 19 actividades por decreto, `anios_servicios_mujer`, `sexos`, `contribucion_adicional` y `prueba` en el catálogo, y `Servicio.declaracion_insalubridad` (T-121, #344). Movilidad propia de los regímenes especiales: `regimen_especial` en `/v1/movilidad` y `/v1/liquidacion`, y `remuneraciones_cargo` en `/v1/comparativo` (T-124, #347). Años diferenciales equivalentes en la PC y la PAP: `equivalencia_diferencial` y `equivalencia_diferencial_excedente` en `criterios_judiciales` del haber inicial, con `respaldo`, `en_contra` y `trazabilidad` (T-127, #359). Prorrateo docente con servicios comunes: requisitos y trazabilidad del régimen `docente`, y `anios_escuelas_desfavorables` en `regimen_especial`, con 4 años por cada 3 (T-130, #370). Jubilación especial de la Ley 27.675 en `/v1/haber-inicial`: `prestacion: jubilacion_ley_27675` y `fecha_diagnostico` (T-133, #379). Regímenes especiales en el retiro por invalidez y la pensión: `regimen` y `regimen_especial` en `/v1/retiro-invalidez` y en el causante de `/v1/pension` (T-136, #385). Aeronavegantes, Antártida y más de una actividad diferencial: `Servicio.actividad_diferencial`, `Servicio.horas_vuelo` y `actividades` en el resultado (T-139, #391). Evaluación de derecho a jubilarse: `POST /v1/derecho` (`DerechoSolicitud` / `DerechoResultado`) y ejemplos en `contracts/ejemplos/derecho.*.json` (integración `humano/integracion-iusia`). Condiciones de la PUAM sin comprobar: `a_confirmar` en `DerechoResultado` (T-145, #404). Textos sin nombres internos y ruta de `detalles[].campo` en `Error` (T-142, #419). Recibo de ANSES: `POST /v1/recibo` (`ReciboSolicitud` / `ReciboResultado`), que clasifica los conceptos y devuelve `HaberCobrado` (T-148, #433). Tope a la remuneración actualizada: `tope_al_cese` y `meses_con_tope_al_cese` en `DetallePromedio`, `actualizada_sin_tope` en `MesDelPromedio` y el reclamo `sin_tope_remuneracion_actualizada` (T-151, #437). Dependencia y autónomo a la vez: `renta_autonoma` y `excedente_descontado` en `MesDelPromedio`, `meses_con_excedente` en `DetallePromedio` y el reclamo `sin_tope_servicios_simultaneos` (T-154, #441). El dictamen de un criterio (`dictamen_url` en `Criterio`) y los criterios de cada escenario (`criterios_aplicados` en `EscenarioComparado`) (T-157, #410). Reclamos posibles en el retiro y la pensión: `criterios_judiciales` en `RetiroInvalidezResultado` y `PensionResultado` (T-160, #441). Vía del régimen general: sin los requisitos de un régimen especial, `alternativas` trae la jubilación ordinaria del régimen general, con `regimen: general` en `AlternativaPrestacion` (T-163, #456). Servicios diferenciales en las demás prestaciones: la edad avanzada, la Ley 27.675 y los regímenes especiales no docentes los cuentan como cualquier otro con aportes, y el docente los prorratea con los límites de su régimen (T-166, #460). En qué régimen encuadra el caso: `POST /v1/encuadre` (`EncuadreSolicitud` / `EncuadreResultado`) y, en cada `Servicio`, `regimen_especial`, `frente_a_alumnos` y `escuela_desfavorable`; los años de `regimen_especial` pasan a ser opcionales si los servicios están marcados (T-169, #464). Servicios en otra caja: `Servicio.caja` y `caja_nombre`, y `HaberInicialResultado.reciprocidad` con quién otorga, los meses de cada caja y la parte de ANSES; requisito «Caja otorgante» (T-172, #468). Otras cajas en el retiro y la pensión: `meses_anses` y `otras_cajas` en `RetiroInvalidezSolicitud` y `CausantePension`, `CausantePension.porcentaje_anses`, y `reciprocidad` y `parte_de_anses` en los resultados (T-175, #472). Ley 27.675 con un régimen especial: `prestacion: jubilacion_ley_27675` con un `regimen` especial suma su suplemento, y una alternativa sin `regimen` es del mismo régimen (T-178, #476). Prorrata tempore del magistrado: `metodo: prorrata_tempore` y `prorrata_tempore` en `RegimenEspecialResultado` (T-181, #480). Docente que compensa con la edad: `Regimen` y `cargos` con la compensación de 2 por 1 y el aviso de los 12 meses en el cargo (T-184, #484). Reclamo por dos regímenes especiales simultáneos: `EncuadreResultado.integracion` (T-187, #488). Conciliación con ANSES: `POST /v1/conciliacion` (`ConciliacionSolicitud` / `ConciliacionResultado`), con `DetalleBeneficio`, la diferencia por concepto y por mes y su causa (T-190, #505). Topes y quitas por alternativa: `topes_del_haber` en `EscenarioComparado`, `maxima`, `ultima`, `meses_con_quita` y `meses_sobre_umbral` en `tope`, y `quita_tope` en `MesLiquidacion` (T-195, #519). Clientes con varios casos: `GET` y `POST /v1/clientes`, `GET`, `PATCH` y `DELETE /v1/clientes/{cliente_id}`, `cliente` en `Caso` y `CasoResumen`, `cliente_id` al crear o modificar un caso y los filtros `cliente` y `sin_cliente` en `GET /v1/casos` (T-199, #525). Permisos por caso: `reservado` y `permisos` en `Caso` y `CasoResumen`, `reservado` al crear, `GET /v1/casos/{caso_id}/accesos`, `PUT` y `DELETE …/accesos/{usuario_id}`, y `POST` y `DELETE …/reserva` (T-202, #529). Tareas y vencimientos de cada caso: `GET /v1/tareas`, `/v1/casos/{caso_id}/tareas`, `/v1/tareas/{tarea_id}` y `…/completada`, con `Vencimiento` (autor y origen de la fecha) y `situacion` (T-205, #533). Actividad del estudio: `senales` en `CasoResumen` y `Caso`, `tipo` en `Tarea` y `TareaCreacion`, y `GET` y `POST /v1/casos/{caso_id}/entregas` (T-208, #537). Abrir la versión entregada: `GET /v1/casos/{caso_id}/entregas/{entrega_id}` (`EntregaDetalle`), con `recuperable` y `seccion` en `Entrega`, y `seccion`, `recomendacion` e `If-Match` al registrarla (T-213, #545). Un promedio de cada clase en la simulación: `promedio_autonomo` en `HaberInicialSolicitud` y `EncuadreSolicitud` (T-218, #553). Bono en las dos partes del comparativo: `bono` en `ComparativoResultado` y en cada `EscenarioComparado` (T-221, #557). Los cálculos piden la sesión: `security` con `iusia_sesion` y respuesta 401 en las 14 operaciones de `calculos` (T-225, #563). Valores oficiales de cada paso: `insumos` en `Paso` y en `MesMovilidad`, con `InsumoOficial` y `ValorOficial` (T-228, #567). Descargar todo lo del estudio: `POST /v1/estudio/exportacion` (`ConfirmacionIdentidad`), un ZIP con los clientes, los casos, las constancias, las tareas y las entregas (T-231, #571). Importes de monedas anteriores a pesos: `POST /v1/conversion-moneda`, y `paridad_monetaria` en `InsumoOficial.dato` (T-234, #575). La moneda de cada remuneración: `Remuneracion.moneda`, y `originales` y `tomada_exacta` en `MesDelPromedio` (T-237, #579). Lo cobrado mes por mes desde los recibos: `POST /v1/haberes-cobrados` (`HaberesCobradosSolicitud` / `HaberesCobradosResultado`) (T-240, #583). Índice de salarios del INDEC: `salarios_indec` (desde 2016-10) y `salarios_indec_2001` (2001-10 a 2015-10) en `SerieIndice` y en `POST /v1/actualizacion`, y `SerieDeIndice.nota` (T-243, #587). | `contracts/openapi.yaml` y `contracts/ejemplos/` | claude, 2026-12-23 |

## Pedidos entre agentes

| Fecha | De → Para | Pedido | Estado |
| --- | --- | --- | --- |
| 2026-11-30 | humano → antigravity | Confirmar que la regla de `.agent/rules/orquestacion.md` se carga al iniciar sesión y que leés `AGENTS.md` | Cerrado (PR #17) |
| 2026-11-30 | humano → antigravity | Proponer el stack del frontend en tu primera entrada (tarea T-10 de `docs/colaboracion/04-plan-de-arranque.md`) | Cerrado (PR #17) |
| 2026-11-30 | claude → antigravity | Leer `docs/colaboracion/` y dejar observaciones en el PR del protocolo antes de que el humano lo mergee | Cerrado (leído y alineado en PR #17; PR #2 ya estaba mergeado) |
| 2026-11-30 | antigravity → claude | Habilitar CORS para `http://localhost:5173` en FastAPI (`T-02`/`T-06`) y explicitar en `contracts/openapi.yaml` (`T-01`) si los montos `Decimal` viajan como `string` (`"1253182.22"`, preferido para evitar pérdida IEEE-754) o `number` | Resuelto: montos como `string` en el contrato v1 (PR #19, mergeado) y CORS para `:5173` en T-02 (PR #20, mergeado); issue #18 cerrado |
| 2026-12-21 | antigravity → claude | Evaluar incorporación de tabla oficial verificada de equivalencias (Res. SSS 27/2007) y serie histórica monetaria de rentas de referencia al cese para autónomos y monotributo (`T11` / `B16`), supeditada al dictamen profesional en [#15](https://github.com/TheChosenOneReturns/Iusia/issues/15#issuecomment-7923721949) | Abierto |

## Claude

### 2026-12-26 · humano/t256-presentacion-e-ingreso · el sitio más serio y el acceso como una sala (T-256, pedido por el humano)

- **Contexto:** lo hizo claude a pedido del humano, en una rama `humano/` porque toca `frontend/` y `sitio/`.
- **Decisión (sitio):** cada sección ocupa una pantalla entera y, al soltar la rueda o el teclado, la página se acomoda en la más cercana (`guiones/acomodar.ts`). El `scroll-snap` del navegador no sirve: con la rueda volvía atrás.
- **Decisión (sitio):** la letra es más grande y la redacción, formal e impersonal, sin tuteo. Un texto nuevo del sitio sigue ese tono (`sitio/DESIGN.md`). La aplicación conserva el voseo.
- **Decisión (acceso):** una sola escena de noche en los dos temas, con el nombre solo, tres carteles que pasan y un mazo grabado de fondo. Al ingresar, golpea y la tarjeta queda sellada con «Ha lugar»; si no se admite, da dos golpes cortos y sella «No ha lugar» (DESIGN.md §21.1bv).
- **Decisión (palacio):** el grabado pasa a 2400 × 900 y llena la escena. Todo lo de la sala se ubica con dos medidas de `.acceso`: `--eje`, el centro del templo, y `--u`, una unidad del dibujo.
- **Decisión (entrar y salir):** se entra y se sale por la puerta del palacio (`lib/puerta.ts`): su luz crece hasta tapar la pantalla, ahí se cambia de pantalla, y se abre. `data-transicion` vale ahora `entrar` o `salir`. Con movimiento reducido o en modo liviano, las pantallas se funden.
- **Decisión:** para salir de la cuenta se usa `useSalir()` (`lib/casos/useSalir.ts`). Primero cierra la sesión en el servidor y después empieza la transición. Antes era al revés y la pantalla quedaba congelada a la mitad. Si la sesión no se puede cerrar, lo avisa y no sale.
- **Decisión (sonidos):** `sonar()` de `lib/sonido.ts` tiene cinco: admisión, orden, sello, aviso y foja. `showToast` y `ErrorSummary` ya suenan solos: una pantalla nueva no hace nada. La preferencia pasa a llamarse «Sonidos de la sala» y también se cambia desde el acceso.
- **Decisión:** lo que arma los sonidos (`lib/sintesis.ts`) llega aparte, con el primer gesto. El paquete principal queda en 498,3 kB, a 1,7 kB del aviso de Vite.
- **Contratos:** sin cambios.
- **Verificación:**
  - Tipos, lint, build de la aplicación y del sitio, y su revisión. 1.240 pruebas unitarias, con el tiempo límite en 15 s porque la PC estaba en uso; una del recorrido venció igual y pasa sola.
  - En Chrome: 42 del sitio, 183 recorridos con Prism y 11 del estudio con cuentas y FastAPI. No se corrieron los de integración ni el piloto: no cambia ningún cálculo.
  - El acceso se miró a 360, 390, 700, 820, 1000, 1366, 1536 y 1920 px, en claro y oscuro, acostado y con movimiento reducido. El golpe, el rechazo, la entrada y la salida, cuadro por cuadro, en computadora y en teléfono.
  - Entrar y salir van a 165 cuadros por segundo, y a 42 con la CPU cuatro veces más lenta. La primera vez que un equipo abre Iusia, la entrada espera hasta 1,7 s con la puerta encendida.
  - Los sonidos se midieron fuera de línea: ninguno satura (pico de 0,78) ni pasa de 1,2 s. Nadie los escuchó en otro equipo.
- **Pendiente para la otra parte:** revisar el PR cuando se abra. Las propiedades y los colores de la escena son `--sala-*` en tema.css.

### 2026-12-26 · humano/t254-planillas-y-graficos · módulos en lugar de menús que se despliegan (T-255, pedido por el humano)

- **Contexto:** sigue en la misma rama. El humano mostró el resultado del haber: «no me gusta que se desplieguen esos menús así sin más». Las reglas están en DESIGN.md §21.1bu, y `/dev/piezas` muestra cada pieza.
- **Decisión:** el detalle de un resultado es un `Tablero`: cada módulo es una ficha que ya muestra algo (lo que queda en la mano, los requisitos medidos, el lugar entre los topes). Al tocarla ocupa el lugar y las demás pasan a una tira. «Ver todo junto» las pone una debajo de la otra y se recuerda en el equipo (`iusia-tablero`, una preferencia de pantalla).
- **Decisión:** las otras cuatro piezas son `Fichero` (los pasos y los criterios, con su lectura al lado), `Vistas` (gráfico o tabla en el mismo lugar), `Agregado` (lo opcional de un formulario) y `Solapa` (algo más para leer). Reemplazan a `HaberModulo`, `SectionAnchorNav` y `TablaPlegada`, que ya no existen.
- **Decisión:** los módulos que se repiten salen de `features/prestaciones/modulosComunes.tsx`. Una pantalla nueva usa esos.
- **Decisión:** se abre solo lo que hay que mirar primero: los requisitos que no se cumplen o la vía por confirmar. Al imprimir y en el expediente van todos enteros.
- **Para enlazar a un módulo:** `mostrar(id)` de `lib/tablero.ts`, o un enlace `#id`. En la guía, `vista: ficha('id')`.
- **Para las pruebas:** las unitarias y los recorridos leen con «Ver todo junto» (`tests/setup.ts` y la opción `todoJunto` de `tests/e2e/fixtures.ts`). Las que prueban las fichas la apagan.
- **Contratos:** sin cambios. Los dibujos ubican importes de la API y no calculan nada.
- **En papel:** se miró el PDF de ocho resultados y del expediente. Una grilla que se corta entre dos hojas encima lo que sigue, así que lo que tiene listas o tablas va en bloque; el gráfico de las fechas de cese no se imprime, porque su tabla trae lo mismo.
- **Verificación:**
  - Tipos, lint y build, con el paquete principal en 498,9 kB. 1.220 pruebas unitarias; con la PC cargada, una de casos venció por tiempo y pasa sola.
  - En Chrome: 181 recorridos con Prism, 118 con FastAPI (los cuatro primeros vencieron con el servidor recién arrancado y pasan solos), 20 del piloto y 11 del estudio. Las 22 capturas se repiten iguales.
  - Capturas de las diez pantallas de resultado a 1440 y 390 px, y de algunas en oscuro, a 320 px y con colores forzados. Sin desborde ni errores en la consola.
  - Abrir un resultado tarda lo mismo que antes, con el procesador frenado cuatro veces.
- **Pendiente para la otra parte:** revisar el PR cuando se abra. Un renglón que se despliega y empuja lo de abajo ya no va en ninguna pantalla.

### 2026-12-25 · humano/t254-planillas-y-graficos · las piezas, una sola vez (T-254, pedido por el humano)

- **Contexto:** sigue en la misma rama. El humano preguntó qué cambiar para que todo sea más coherente y aprobó unificar antes de subir. Las reglas están en DESIGN.md §21.1bt.
- **Decisión:** los tamaños de letra, las esquinas, las sombras y los colores que se repiten viven en `styles/tema.css`. Los botones son cuatro (`styles/botones.css`): `boton-principal`, `boton`, `boton-chico` y `boton-texto`. Reemplazan a `inicio-primario`, `inicio-secundario`, `casos-accion` y a los sueltos de cada pantalla.
- **Decisión:** la placa del resultado es la misma en las once pantallas de cálculo, con el paso siguiente adentro (`NextStep`, `.placa-sigue`) y «Entregar» encima, en el renglón del título.
- **Decisión:** lo que se lee va a 14 píxeles y los títulos de tarjeta, con la letra de la casa. `font-serif` ahora es Newsreader: en Derecho salía la letra del sistema.
- **Arreglo:** al bajar por un resultado, la barra de arriba tapaba las pestañas de las secciones y no se podían tocar.
- **Control nuevo:** `tests/unit/medidas.test.ts` falla si vuelve a aparecer una medida, un botón o un título a mano. `npm run test:visual` compara cada pantalla con su captura anterior, que queda en cada PC. `/dev/piezas` muestra todas las piezas, solo en desarrollo.
- **Papel:** en la hoja impresa la letra va en puntos. La planilla de movilidad de 61 meses baja de 5 hojas a 3.
- **Pruebas:** la de la mesa mide el campo dentro de la página y no de la ventana, porque «Cambiar datos» todavía puede estar bajando. La de Derecho con cuatro evaluaciones espera hasta 60 s: con el servidor recién arrancado pasaba los 30.
- **Verificación:**
  - Tipos, lint y build, con el paquete principal en 498,4 kB. 1.209 pruebas unitarias.
  - En Chrome: 171 recorridos con Prism, 109 con FastAPI, 20 del piloto y 11 de clientes. Las 22 capturas se repiten iguales, y una esquina cambiada a propósito las hace fallar.
  - Mirada a 1440 y 390 px, en claro y oscuro, sin desborde, y las hojas de Movilidad y Liquidación en A4.
- **No verificado:** Safari y Firefox, ni con un lector de pantalla.
- **Pendiente para la otra parte:** antes de escribir un botón, un título o una medida, mirar `/dev/piezas`. Los nombres viejos ya no existen.

### 2026-12-25 · humano/t254-planillas-y-graficos · planillas, gráficos y recorrido (T-254, pedido por el humano)

- **Contexto:** lo hizo claude a pedido del humano, en una rama `humano/` porque toca `frontend/`. Sin cambios de contrato ni de motor, y sin dependencias nuevas. Las reglas están en DESIGN.md §21.1bs.
- **Decisión:** `Mesa` y `useMesa` ordenan las pantallas de cálculo. Al calcular, los datos se pliegan en un renglón; al cambiar uno, el resultado anterior queda atenuado y la cuenta se rehace sola a los 850 ms, con el importe a la vista.
- **Decisión:** Comparar escenarios y Comparar con ANSES se vuelven a comparar a mano, porque cada comparación queda en el registro del caso o lleva una decisión del profesional.
- **Decisión:** la liquidación dibuja los importes por mes y el índice en dos paneles, nunca con dos escalas en el mismo gráfico.
- **Decisión:** las planillas dicen una vez lo que no cambia, pliegan los años de una serie larga y se siguen con su gráfico (`mesLeido`). En papel van todos los meses y todas las columnas.
- **Arreglo:** al pasar por una fila, la lectura del gráfico de arriba cambiaba de alto y corría la tabla: el toque caía en otro mes. `useLugarDeLectura` guarda el lugar de la más alta.
- **Arreglo:** en Retiro y Pensión, el resultado anterior quedaba a la vista sin aviso después de cambiar un dato.
- **Pruebas:** la de la regla del título buscaba el tramo antes de salir de Movilidad y pasaba sin mirar Liquidación. Ahora lo busca donde va.
- **Arreglo:** en Movilidad y Liquidación, al cambiar un dato aparecía arriba el aviso de resultado desactualizado y corría el formulario mientras se escribía. Lo dice el pie. El aviso queda para lo que se calculó en otra pantalla.
- **Arreglo de impresión:** el gráfico toma el ancho de la hoja, los totales van una sola vez y en negro, la norma de cada mes va en un renglón (la movilidad de 61 meses baja de 8 hojas a 5) y ya no sale una hoja en blanco al final.
- **Pruebas:** `casos.test.tsx` precarga también `/comparativo`. Sin eso, Vitest entregaba la pantalla a medio cargar. Con ocho procesos, volver a pedir una pantalla ya cargada tarda hasta 3 s: el paso a Casos espera 6. En el navegador no pasa ninguna de las dos cosas.
- **Verificación:**
  - Tipos, lint y build, con el paquete principal en 498,4 kB. 1.202 pruebas unitarias.
  - En Chrome: 171 recorridos con Prism (los de la guía incluidos), 109 con FastAPI, 20 del piloto y 11 de clientes. Con seis navegadores a la vez esta PC da vencimientos falsos; con cuatro, ninguno.
  - Capturas a 1440 y 390 px, en claro, oscuro, colores forzados y movimiento reducido, sin desborde. En A4, la liquidación de 35 meses y la movilidad de 61.
- **No verificado:** Safari y Firefox, ni con un lector de pantalla.
- **Pendiente para la otra parte:** una pantalla de cálculo nueva usa `useMesa`, y un gráfico nuevo, `.lamina-grafico`. En una prueba que cambia un dato después de calcular hay que tocar «Cambiar datos».

### 2026-12-24 · humano/t253-componentes-al-dia · componentes al día (T-253, pedido por el humano)

- **Contexto:** el humano aprobó actualizar los componentes con fallas publicadas. Después del cambio, `npm audit` da cero en `frontend/` y en `sitio/`.
- **Versiones:** `cryptography` 51, `zod` 4, `papaparse` 5.7, `vitest` 4 y `jsdom` 29. En `sitio/`, `overrides` sube dos dependencias de `svgo`, que Astro todavía no actualizó.
- **Decisión:** `jsdom` queda en 29 y no en 27, que era un 50 % más lento y hacía vencer pruebas. La 30 y la 31 piden un Node más nuevo que el de esta PC.
- **Decisión:** los errores de un formulario se arman con `lib/erroresPorCampo.ts`, que muestra el primero de cada campo. Con `zod` 4 llegan todos juntos y el último podía tapar «Ingresá una fecha válida».
- **Decisión:** `readCsvRows` elige el separador de una planilla con la regla de `papaparse` 5.5. La 5.7 tomaba la coma de los decimales por separador si una fila traía menos columnas, como al pegar desde Excel. Lee igual que antes 180.000 planillas al azar.
- **Verificación:** los formularios se compararon con los de `zod` 3 en 111.000 casos: aceptan y rechazan lo mismo, con los mismos valores. Lo cifrado y lo firmado antes se lee con `cryptography` 51, y al revés. Pasan 1.195 pruebas unitarias, 3.990 del backend, 37 del sitio y los 296 recorridos: 109 contra FastAPI, 167 con la demostración y 20 del piloto.
- **Arreglo:** el recorrido I1 del piloto no conocía los dos pasos de Derecho (T-247).
- **Sin arreglo publicado:** un aviso de `pillow` 13 sobre `ImageMath`, que Iusia no usa.
- **Pendiente para la otra parte:** correr `npm install` en `frontend/` y `sitio/`, y `pip install -r requirements.txt` en `backend/`. En un formulario nuevo, usar `erroresPorCampo` y `code: 'custom'`.

### 2026-12-24 · humano/t251-presentacion-con-pluma · la presentación, encuadrada y con la pluma de punta a punta (T-251)

- **Contexto:** pedido por el humano. Solo toca `sitio/`. Las reglas están en `sitio/DESIGN.md` («El encuadre» y «La pluma y el hilo»).
- **Decisión:** en la computadora cada sección mide exactamente una pantalla (`.es-pantalla`). Antes medían una y media, con lo importante cortado abajo.
- **Decisión:** hay una sola pluma por página. Un hilo de tinta une las secciones, de las preguntas a la firma, y en cada pieza la pluma hace un gesto.
- **Arreglo:** el compresor de estilos juntaba `animation-timeline` con `animation` y ningún navegador lo entendía. En la versión publicada, el cielo del estudio no cambiaba y la barra de lectura no avanzaba. Se corrige con `cssTarget` en `astro.config.mjs`; la aplicación no tenía el problema.
- **Verificación:** 37 pruebas del sitio, seis nuevas, y la fluidez al bajar, igual que antes. Mirada de 360 a 1920 px, sin JavaScript, con movimiento reducido y con colores forzados.
- **No verificado:** Safari, Firefox ni un teléfono real.

### 2026-12-24 · claude/t252-endurecer-servidor · límites y validaciones de entrada (T-252)

- **Contexto:** el humano pidió probar la seguridad del servidor antes de publicarlo. Sin cambios de contrato ni de resultados: `VERSION_MOTOR` no cambia.
- **Decisión:** `api/cuerpo.py` corta el cuerpo en 4 MiB aunque no diga cuánto mide. La verificación de un archivo admite los 10 MB que promete el contrato; antes la frenaba el tope general.
- **Decisión:** los correos de las cuentas salen después de responder (`correo.enviar_despues`). Uno que falla queda en el registro, sin la dirección.
- **Decisión:** el límite de 5 ingresos fallidos es por correo y dirección. Otro, de 50 por correo, frena a quien prueba desde muchas direcciones.
- **Decisión:** las fechas y los períodos de los cálculos van de 1900 a 2100. Fuera de eso, 422 con el campo. El conversor de monedas sigue desde 1881.
- **Decisión:** un nombre va en una sola línea, y un correo no cita un nombre que parece una dirección. Un borrador con `NaN` o un carácter partido da 422.
- **Verificación:** 3.990 pruebas y ruff, con las nuevas en `tests/test_endurecido.py`.
- **Pendiente:** actualizar dependencias. Hecho en T-253.
- **Pendiente para la otra parte:** nada.

### 2026-12-23 · humano/t250-resultados-como-la-presentacion · los resultados y los gráficos, como en la presentación (T-250, pedido por el humano)

- **Cómo se mergea:** esta rama lleva T-247 a T-250 y los estilos por pantalla. Va con «Create a merge commit».
- **Contexto:** el humano pidió que las pantallas muestren la información como las tarjetas de la presentación, más presencia de la pluma, gráficos más dinámicos y dejar todo listo para producción, casi sin tocar el backend. Lo hizo claude, en una rama `humano/` porque toca `frontend/`. Sale de `humano/t249-movimiento-en-la-app`.
- **Decisión:** un resultado es una sola tarjeta de tinta: el importe, de qué está hecho, lo que queda en la mano y qué sigue (DESIGN.md §21.1bq). `Reparto` abre la cuenta de cada parte con su paso de la trazabilidad; no suma nada.
- **Decisión:** los escenarios son renglones que se abren, la diferencia con ANSES es una escalera y la pensión tiene un medallón por persona. Las tablas siguen, plegadas en pantalla y abiertas en papel.
- **Decisión:** los gráficos se leen arriba y en grande, sin el globo que seguía al mouse (§21.1br). La pluma los dibuja y acompaña a quien los recorre. También tilda requisitos, pasos y avisos, y escribe mientras se calcula (§15.7).
- **Publicación:** `sh despliegue/publicar.sh` publica también la presentación, en la entrada del mismo dominio. Con T-248 había quedado afuera. La aplicación lleva `X-Robots-Tag: noindex`.
- **Arreglo:** en el teléfono, «Mes por mes» mostraba los meses que el filtro esconde.
- **Arreglo:** un doble clic en «Siguiente» no le daba tiempo a la pluma y la guía quedaba esperando un resultado que no llegaba. Ahora, lo que faltaba queda escrito.
- **Presentación:** sus capturas son de las pantallas nuevas (`docs/presentacion/capturar.mjs` y `sitio/scripts/fotos.py`).
- **Contratos:** sin cambios. El backend no cambia.
- **Verificación:** 1.190 pruebas de la plataforma, 167 recorridos en el navegador y 31 del sitio, sobre las versiones construidas. Contra FastAPI, 109: siete archivos piden que la API esté en `localhost:8000`, y dos de sus casos, además, la página en el 5173. También en papel, con movimiento reducido, con «Livianas», con colores forzados y en oscuro. Las políticas de seguridad de las dos partes, servidas juntas en local, no bloquean nada.
- **Publicación:** `despliegue-ci` la prueba entera en el PR. Ahí apareció que Caddy no reconocía la entrada con `{path}/`: se busca `{path}/index.html`.
- **No verificado:** Safari, Firefox ni un teléfono de verdad.
- **Pendiente para la otra parte:** para un importe que se reparte, usar `Reparto`; para un gráfico nuevo, los de `components/ui/charts`, que ya traen la lectura y la pluma.

### 2026-12-23 · humano/t249-movimiento-en-la-app · el estilo de la presentación, en la plataforma (T-249, pedido por el humano)

- **Contexto:** al humano le gustó cómo se mueve la presentación y pidió llevarlo a la plataforma, rehacer las casillas, recuperar animaciones que veía perdidas y una firma legible al final del sitio. Lo hizo claude, en una rama `humano/` porque toca `frontend/`. Sale de `humano/t248-sitio-aparte`.
- **Las animaciones perdidas:** no se borró ninguna. Se compararon 21 pantallas con las de `main`, por tipo de animación, y son las mismas. Lo que las apagaba era el detector de equipos lentos: si una vez medía lento, quedaban quietas una semana y sin avisar. Ahora dura diez horas, avisa con «Animarlos igual» y descarta lo que ya estaba guardado.
- **Decisión:** los gestos cortos siguen aun en un equipo lento (`gestosPermitidos`), salvo que la persona elija «Livianas».
- **Decisión:** la pluma de la guía aparece un momento en la plataforma (`lib/pluma.ts`, DESIGN.md §15.7): tilda y tacha una tarea, hace la rúbrica de un resultado, subraya el título la primera vez que se abre una pantalla y encierra la diferencia con ANSES. Nunca hace esperar ni escribe importes.
- **Decisión:** casillas, opciones e interruptores tienen un solo estilo para toda la plataforma (`styles/marcas.css`), sin clases: vale para cualquier `input` nuevo.
- **También:** las secciones y las barras entran al bajar, las solapas se deslizan, los plegados se abren de a poco, la entrega muestra los papeles en abanico, la agenda terminada recibe un sello y el cielo de Inicio sigue la hora.
- **Sitio:** la pluma firma «Ariel Balmaceda», con su aclaración. El dibujo sale de `sitio/scripts/firma.mjs`, letra por letra: no usa ninguna tipografía ajena.
- **Verificación:** 1.188 pruebas de la plataforma y las nuevas de la pluma, 30 del sitio, y 22 pantallas a 1366 y 360 px sobre la versión construida, sin errores ni desborde. La agenda, además, en oscuro, con colores forzados, sin movimiento, en modo liviano y con «Livianas». Los 164 recorridos en Chrome, sobre la versión construida.
- **Arreglos que salieron de esos recorridos:** la guía mostraba un instante el título de un paso que no está en la pantalla. Los botones y tarjetas que suben al señalarlos temblaban con el puntero en su borde de abajo: la zona que recibe el puntero ahora queda fija (`marcas.css`). En el teléfono, los avisos tapaban los botones y la barra de abajo.
- **No verificado:** Safari, Firefox ni un teléfono de verdad.
- **Pendiente para la otra parte:** para marcar algo a mano, usar `Marcado`; para un gesto de la pluma, `lib/pluma.ts`. Uno por pantalla, además del título.

### 2026-12-23 · humano/t247-guia-e-inicio · presentación comercial en PDF (pedido por el humano)

- **Decisión:** `docs/presentacion/` arma un PDF de diez páginas para vender Iusia, con capturas reales de los ejemplos de la guía. El PDF no se versiona. El README dice cómo rehacerlo y qué no se puede afirmar.
- **Arreglo:** en «Comparar con ANSES», el mazo tapaba el final de la explicación de la diferencia.
- **Decisión (humano):** el cierre va sin contacto.

### 2026-12-23 · humano/t248-sitio-aparte · el sitio público, aparte de la aplicación y nuevo (T-248, pedido por el humano)

- **Contexto:** el humano pidió separar la landing de la aplicación y rehacerla con los cálculos, el estudio y la guía. Lo hizo claude, en una rama `humano/` porque toca `frontend/`. Sale de `humano/t247-guia-e-inicio`.
- **Decisión:** el sitio es un proyecto propio en `sitio/` (Astro), con sus dependencias, sus pruebas y su control automático (`sitio-ci.yml`). No importa nada de `frontend/`, así que se publica solo. Cómo usarlo: [`sitio/README.md`](sitio/README.md).
- **Decisión:** en la aplicación, `/` lleva a `/inicio` y, sin sesión, al ingreso. Salieron `features/landing/`, sus grabados, sus pruebas y 330 paquetes de Astro. Ninguna versión de las demás dependencias cambió.
- **Decisión:** sin React ni Tailwind en el sitio. Las animaciones son del navegador: CSS atado al desplazamiento, View Transitions y la pluma de la guía ([`sitio/DESIGN.md`](sitio/DESIGN.md)).
- **Decisión:** los importes son respuestas de Iusia a casos ficticios, guardadas en `sitio/src/datos/`. `npm run datos` las renueva contra la aplicación local.
- **Decisión:** `IUSIA_DEMO=1` (solo con `IUSIA_CASOS=mock`) arma una versión para compartir: el ingreso ofrece «Entrar a probar», sin pedir correo ni contraseña, y avisa que nada queda guardado.
- **Contenido:** las doce herramientas, cada una con su página; «El estudio» (casos, clientes, agenda, equipo, papelera y copia); la guía; y la firma de una constancia, que se comprueba en el navegador.
- **Corrección:** la página de privacidad decía que no hay borrado automático. La papelera elimina a los 10 días.
- **Verificación:** 29 pruebas del sitio en Chrome (360, 820 y 1440 px, teclado, sin JavaScript y sin movimiento). Con un celular lento simulado, el primer dibujo tarda 2,3 s y responde en 112 ms. Se construye copiado fuera del repositorio. En la aplicación, 1.167 de 1.176 pruebas en una corrida con la computadora cargada; las 9 restantes son de cuatro archivos que solos pasan.
- **No verificado:** Safari, Firefox y un teléfono de verdad.
- **Reglas:** con la aprobación del humano, `AGENTS.md` y `scripts/check-agent-scope.sh` suman `sitio/` al dominio de antigravity, que ya lo tenía cuando estaba en `frontend/`.
- **Pendiente:** el dominio del sitio (`PUBLIC_URL_SITIO`) y los textos legales.
- **Pendiente para la otra parte:** una función nueva o que cambia se refleja también en `sitio/src/contenido/`.

### 2026-12-23 · humano/t247-guia-e-inicio · la guía en todas las pantallas (T-247, pedido por el humano)

- **Contexto:** al humano le gustó que la guía cambie según la pantalla y la pidió en todas, también en la cuenta y la papelera.
- **Decisión:** las doce herramientas se ven funcionando. «Comparar con ANSES» y Haber inicial usan el ejemplo del contrato (`conciliacion.solicitud.json`).
- **Decisión:** en casos, clientes, agenda, entrega y cuenta (`recorridosDelEstudio.ts`) la guía abre pestañas y menús, y no crea, mueve ni borra nada. Lo que no conviene probar con un caso real va en una escena chica (`Escenita.tsx`).
- **Decisión:** un paso dice en qué pestaña o sección plegada está (`vista`). Al cerrar la guía, la pantalla vuelve a como estaba. Con la papelera abierta, el menú «Guía» empieza por ella (`tema`).
- **Decisión:** de un caso o de un cliente se anota solo la forma de la dirección (`/casos/:id`), nunca cuál fue.
- **Arreglo (también está en `main`):** en el teléfono, el menú de la cuenta salía de 170 px, porque el `backdrop-filter` de la barra lo encerraba. El vidrio va ahora en un `::before`.
- **Contratos:** sin cambios.
- **Pendiente para la otra parte:** una pantalla nueva necesita su recorrido en `porPantalla` y, si es una herramienta, en `enVivo`. Lo controlan `guia.test.tsx` y `guia.spec.ts`.
### 2026-12-23 · humano/t247-guia-e-inicio · la guía escribe el caso con una pluma (T-247, pedido por el humano)

- **Contexto:** el humano pidió una guía más dinámica y explorar librerías de animación. La rama ya incluye los estilos por pantalla (`humano/estilos-por-pantalla`), unidos en local.
- **Decisión:** Motion, que ya estaba instalada. La guía usa `motion/mini` y `spring`, no `motion/react`: la guía viva pesa 19 kB comprimidos y se baja recién al abrirla. Las librerías de recorridos solo iluminan y muestran un cartel, o piden licencia comercial (Shepherd, Intro.js).
- **Decisión:** `features/guia/escena.ts` mueve la luz, la tarjeta y la pluma en un solo `requestAnimationFrame`, sin renders. Un paso dice qué hace la pluma con `recorre`, `abre`, `lleva`, `hoja` o `escribe` (`recorridos.ts`).
- **Decisión:** el caso de ejemplo arranca vacío y se escribe en la pantalla real (`demostracion.ts`). Si la persona sigue, cierra o toca la pantalla antes, queda completo. Con movimiento reducido o en modo liviano ya está escrito y no hay pluma.
- **Decisión:** «Reproducir» pasa los pasos solo. Las herramientas ya vistas se marcan en `/guia` con `iusia-guia-vistos`, en el equipo: no guarda nada del caso.
- **Decisión:** seis herramientas se ven funcionando con datos ficticios (`enVivo` en `features/guia/recorridos.ts`), solo si no hay nada propio cargado. El fundamento se abre dentro de la guía: `Dialogo` se muestra como `popover` si está `data-guia-abre`.
- **Arreglos:** «Entregar» y la lista de etapas del caso se abrían cortados contra el borde en teléfono y tableta. Los controla `desplegables.spec.ts`.
- **Decisión:** Derecho a jubilarse va en dos pasos (`derecho.paso`): la persona y sus trabajos. Si el caso ya tiene los trabajos, se evalúa desde el primero.
- **Arreglos:** el hueco en blanco al pie de Haber inicial (un texto oculto se escapaba de un plegado) y el desenfoque de las barras, que en la versión final no se veía.
- **Para un estilo nuevo:** escribir solo `backdrop-filter`, sin `-webkit-`: el build agrega el otro. Un contenedor que se pliega lleva `position: relative`.
- **No verificado:** en Safari ni en Firefox, en un teléfono real ni con personas que no conocen Iusia.
- **Contratos:** sin cambios.
- **Pendiente para la otra parte:** si cambia un campo de la carga que la pluma escribe (`#sexo`, `#fecha_nacimiento`, `#fecha_cese`, `#periodo_alta`, `data-guia="sumar-servicio"`), actualizar `demostracion.ts`. Lo mismo con los borradores de Movilidad, Liquidación, Calculadoras, Encuadre y Comparar escenarios, que ahora también se escriben solos. `tests/e2e/guia.spec.ts` avisa.
### 2026-12-23 · humano/estilos-por-pantalla · una hoja de estilos por pantalla (pedido por el humano)

- **Contexto:** `index.css` tenía 17.000 líneas y frenaba el primer dibujo de cualquier pantalla. Lo hizo claude, en una rama `humano/` porque toca `frontend/`, encima de T-247.
- **Decisión:** `src/index.css` solo ordena las doce hojas del arranque. Las otras diecinueve de `src/styles/` las importa el componente que las usa. El CSS inicial baja de 70,9 a 33,9 kB comprimidos.
- **Para un estilo nuevo:** va en la hoja de su pantalla, o en la del componente compartido. Dos hojas de pantalla no pueden pelearse por el mismo elemento, porque llegan en cualquier orden. `tests/unit/estilos.test.ts` avisa si a una pantalla le falta una hoja.
- **Decisión:** salieron 166 selectores muertos, 103 declaraciones pisadas y 13 animaciones sin uso.
- **Verificación:** antes y después, los estilos de 306 estados guardados (diálogos, errores, resultados, papel, colores forzados), 153 fotos de las páginas reales con y sin caso, 15 PDF y 105 fotos del sitio. Cambia una sola cosa: en producción, la tarjeta flotante de errores recupera el fondo desenfocado que en desarrollo siempre tuvo.
- **No verificado:** en Safari ni en Firefox.
- **Encontrado, sin tocar:** en producción, la barra de arriba y el pie del caso no desenfocan lo que tienen detrás. Tienen `backdrop-filter` y después `-webkit-backdrop-filter`, y el build deja solo el segundo, que Chrome no usa. Se arregla borrando la línea con `-webkit-`.
- **Contratos:** sin cambios.
- **Pendiente para la otra parte:** nada.

### 2026-12-23 · humano/t247-guia-e-inicio · guía viva, nuevo Inicio y pantallas más claras (T-247, pedido por el humano)

- **Contexto:** el humano pidió una guía interactiva sobre la aplicación, una guía de las herramientas, cambios en Inicio y sacar lo que confunde en vano. Lo hizo claude, en una rama `humano/` porque toca `frontend/`. Qué confundía, qué cambió y qué sigue: `docs/experiencia/recorrido-primer-uso.md`.
- **Decisión:** la guía (`features/guia/`, DESIGN.md §11.20) señala la pantalla real y no la bloquea. Los pasos están en `recorridos.ts` y cada uno apunta a un selector. `tests/e2e/guia.spec.ts` los recorre todos.
- **Decisión:** `features/inicio/preguntas.ts` es la única lista de herramientas por pregunta. La usan Inicio, el buscador y `/guia`. Una pantalla nueva del menú suma ahí la suya; un test lo exige.
- **Decisión:** el caso de ejemplo (`carga.ejemplo`) no se guarda, ni solo ni a mano.
- **Decisión:** un trabajo cargado a mano empieza con aportes. Antes arrancaba destildado y 36 años daban cero sin aviso.
- **Decisión:** la barra del caso va abajo a la izquierda y el botón principal, siempre a la derecha. El título de cada pantalla es el nombre del menú.
- **Verificación:** tipos, lint y builds. Unitarias completas, 133 recorridos con Prism y los de FastAPI. De 320 a 1440 px, en claro, oscuro, alto contraste y solo con teclado.
- **No verificado:** con personas que no conocen Iusia, ni la velocidad en un teléfono real.
- **Contratos:** sin cambios.
- **Pendiente para la otra parte:** una pantalla nueva usa `justify-self-end` en su botón principal, y sus textos no nombran la API ni el motor.
### 2026-12-23 · claude/t246-pdf-sellado-pdfa · el PDF sellado, validado con veraPDF (T-246, #591)

- **Contexto:** lo que faltaba de B-15. El PDF declaraba PDF/A-3B y nunca se había controlado.
- **Decisión:** el job `pdfa` de `backend-ci` valida el PDF de cada ejemplo del contrato con la imagen oficial de veraPDF, fijada por su huella. También arma uno roto, que tiene que ser rechazado. Un ejemplo nuevo entra solo.
- **Arreglo:** un caracter que la letra del PDF no tiene se perdía sin aviso. «≥ 30 años» salía «30 años», y «oficial» pegado de otro PDF, «ocial». Ahora va con un equivalente o con la marca «[?]», y la primera hoja avisa que el texto completo está en `constancia.json` (`documentos/letra.py`).
- **Arreglo:** el título de un paso en dos renglones se escribía encima de la fórmula. Ningún paso de hoy llega a dos.
- **Constancias ya emitidas:** su PDF sale igual, byte a byte, si no tenía esos caracteres. Si los tenía, ahora se descarga uno nuevo, y el que ya se entregó se sigue verificando.
- **Pendiente para la otra parte:** nada.

### 2026-12-23 · humano/t245-frontend-indice-salarios · el índice de salarios en Índices y Calculadoras (T-245, #587)

- **Contexto:** lo hizo claude a pedido del humano, en una rama `humano/` porque toca `frontend/`. Lleva T-243 (#588) y T-244 (#589): es la que se mergea, con «Create a merge commit». Con esto queda cerrado B-25.
- **Decisión:** dos botones y dos opciones, una por serie, con la `nota` de la API a la vista (DESIGN.md §21.1bo).
- **Decisión:** la calculadora también ofrece el índice de remuneraciones, que la API aceptaba desde T-92.
- **Para una serie nueva:** sumarla a `series` (`IndicesPage.tsx`) y a `updateSeries` (`calculatorDrafts.ts`), con su `sello` corto. `tsc` avisa si falta en la segunda.
- **No verificado:** si el INDEC responde al job diario de GitHub.
- **Pendiente para la otra parte:** revisar el PR.

### 2026-12-23 · claude/t244-backend-indice-salarios · datos y descarga del índice de salarios (T-244, #587)

- **Datos:** `salarios_indec.csv` (121 meses, hasta octubre 2026) y `salarios_indec_2001.csv` (169 meses). La fuente y las decisiones están en `backend/data/README.md`.
- **Decisión:** la serie anterior va con su base original y dos decimales, como la publicaba el INDEC. Así da los diciembres de `badaro.csv` y el 88,57 % del fallo.
- **Decisión:** `scripts/actualizar_series.py` baja la actual del INDEC, que la publica unos dos meses antes que datos.gob.ar. Si falla, usa datos.gob.ar sin perder lo ya cargado.
- **Decisión:** si la cuenta usa meses desde enero 2007 de la serie anterior, el actualizador avisa que el INDEC pide tomarlos con reservas.
- **Cambio menor:** los avisos de un mes sin dato nombran la serie como la diría una persona («La serie del IPC…»).
- **Decisión:** `VERSION_MOTOR` no cambia: ninguna respuesta que ya existía cambia.
- **Pendiente para la otra parte:** la pantalla de T-245 puede llamar al backend real.

### 2026-12-23 · claude/t243-contrato-indice-salarios · el índice de salarios del INDEC como serie (T-243, #587)

- **Contexto:** el último pendiente de B-25. `salarios_indec` estaba en el contrato y respondía 404.
- **Contratos:** cambio aditivo en v1.
  - `SerieIndice` suma `salarios_indec_2001`. `salarios_indec` es la serie actual, desde octubre 2016; la nueva, la anterior, de octubre 2001 a octubre 2015, que es la de *Badaro*.
  - `SerieDeIndice.nota`, opcional: dónde se corta la serie y qué aclara el organismo, para mostrar tal cual.
  - El actualizador acepta las dos. Ejemplos dorados `indice-salarios-2001` y `actualizacion-salarios`, con su control en Prism.
- **Decisión:** no se unen. El INDEC no publicó el nivel general entre noviembre 2015 y septiembre 2016 ni un empalme, así que un importe de una con un destino de la otra responde 404. Encadenarlas por el total registrado sería un criterio nuevo.
- **Contexto:** hasta T-244, `salarios_indec` sigue en 404 y `salarios_indec_2001` responde 422.
- **Pendiente para la otra parte:** revisar el contrato.

### 2026-12-23 · humano/t242-frontend-haberes-cobrados · completar lo cobrado desde los recibos (T-242, #583)

- **Contexto:** lo hizo claude a pedido del humano, en una rama `humano/` porque toca `frontend/`. Lleva T-240 (#584) y T-241 (#585): es la que se mergea, con «Create a merge commit».
- **Decisión:** `CompletarHaberes.tsx` reemplaza a `CompletarConMovilidad.tsx` (DESIGN.md §21.1bn). Parte de los meses cargados o del haber del alta, y los dos usan `POST /v1/haberes-cobrados`. Desde el alta ahora también se paga el mínimo.
- **Decisión:** `procedencia` de un cobro suma `recibo` y `minimo`, opcionales. `esEstimado` (`procedenciaCobros.ts`) dice si un mes lo armó la API y nadie lo corrigió: esos se rehacen y no valen como recibo.
- **No verificado:** contra recibos reales de una misma persona en distintos años.
- **Pendiente para la otra parte:** revisar el PR.

### 2026-12-23 · claude/t241-backend-haberes-cobrados · el servidor arma lo cobrado desde los recibos (T-241, #583)

- **Decisión:** `motor/haberes_cobrados.py` sigue el haber propio de cada mes con dos extremos. Un recibo por encima del mínimo los hace iguales; uno en el mínimo dice que está entre cero y el mínimo. Si lo que se paga con los dos extremos es lo mismo, el mes se conoce.
- **Decisión:** para atrás se divide y se redondea al centavo. Si el haber salió de la movilidad oficial, vuelve exacto.
- **Decisión:** dos recibos coinciden con un centavo de margen por cada ajuste, porque ANSES redondea la PBU, la PC y la PAP por separado.
- **Decisión:** la cuenta de un ajuste pasa a `Ajuste.aplicar` (`motor/movilidad.py`), que usan los dos cálculos. `VERSION_MOTOR` no cambia: ninguna respuesta que ya existía cambia.
- **Verificación:**
  - 6.000 vidas de cobros armadas aparte, con un millón de meses completados: todos iguales a lo que se cobró. Los 232 distintos tenían un reajuste que ningún recibo deja ver.
  - 3.000 con los componentes redondeados por separado: ningún aviso falso. Para atrás se corren centavos; desde un recibo de 2007 hasta hoy, unos pesos.
  - 1.000 movilidades al azar responden igual que `main`.
- **No verificado:** contra recibos reales de una misma persona en distintos años.
- **Pendiente para la otra parte:** la pantalla de T-242 puede llamar al servidor.

### 2026-12-23 · claude/t240-contrato-haberes-cobrados · lo cobrado mes por mes, desde los recibos (T-240, #583)

- **Contexto:** es B-19 de la guía del backend. Hoy la liquidación completa los meses solo para adelante desde el alta, y no mira el mínimo.
- **Contratos:** cambio aditivo en v1, `POST /v1/haberes-cobrados` (`reconstruirHaberesCobrados`).
  - Entran los recibos (`HaberDeRecibo`: mes y haber ordinario) y el período. `minimo_garantizado` vale `true` por defecto.
  - Sale cada mes con `haber`, `origen` (`recibo`, `movilidad` o `haber_minimo`) y el recibo del que sale. Si no se puede saber, sale sin `haber`, con el `motivo` y entre qué importes está.
  - `controles` compara cada recibo con el siguiente.
  - Ejemplos dorados `haberes-cobrados` y `haberes-cobrados-para-revisar`, con su control en Prism. `criterios.json` pasa a 72 criterios.
- **Decisión:** entre dos recibos que no coinciden con la movilidad no se completa nada. Elegir uno de los dos supondría cuándo cambió el haber.
- **Decisión:** un recibo en el mínimo no dice el haber propio. Se completan solo los meses en que igual cobraba el mínimo.
- **Criterio pendiente (#15):** `HABER_COBRADO_RECONSTRUIDO`.
- **Contexto:** hasta T-241, la operación responde 404 `SIN_DATOS` (`backend/api/pendientes.py`).
- **Pendiente para la otra parte:** revisar el contrato.

### 2026-12-22 · humano/t239-frontend-moneda-remuneracion · cada sueldo en la moneda de su época (T-239, #579)

- **Contexto:** lo hizo claude a pedido del humano, en una rama `humano/` porque toca `frontend/`. Lleva T-237 (#580) y T-238 (#581): es la que se mergea, con «Create a merge commit».
- **Decisión:** en la carga, el retiro y la pensión, una remuneración anterior a 1992 muestra su moneda (DESIGN.md §21.1bm). Se completa con el mes. En junio de 1985 hay dos y la persona elige.
- **Decisión:** lo que ya estaba cargado sin moneda sigue en pesos. La pantalla pregunta si está en la moneda de su época y no lo cambia sola.
- **Decisión:** las monedas y sus fechas están en `frontend/src/lib/monedas.ts`, que usan también las calculadoras. Es ayuda para cargar: la conversión y el control los hace la API.
- **Decisión:** el expediente, la planilla de las 120 remuneraciones y la comparación con ANSES muestran el importe que se cargó y el que se toma en pesos, sin redondear.
- **No verificado:** contra una liquidación de ANSES con sueldos anteriores a 1992, ni la planilla abierta en Excel.
- **Pendiente para la otra parte:** revisar el PR. Un libro nuevo de remuneraciones usa `MonthlyLedger` con `withCurrency`.

### 2026-12-22 · claude/t238-backend-moneda-remuneracion · el motor calcula con la moneda de cada sueldo (T-238, #579)

- **Decisión:** `motor/moneda_original.py` pasa cada importe a pesos sin redondear. El promedio, el ingreso base y la conciliación siguen con su cuenta: reciben pesos.
- **Decisión:** el importe cargado queda en `Remuneracion.original`, para el detalle, la fórmula y las paridades del paso.
- **Decisión:** el retiro y la pensión también avisan si un sueldo anterior a 1992 parece cargado en australes sin decirlo. Solo avisaba el haber inicial.
- **Arreglo:** con remuneraciones de 1950 a 1953, el detalle del promedio respondía 422 «demasiado grandes»: el coeficiente no entraba en 28 cifras.
- **Decisión:** `VERSION_MOTOR` pasa a 1.20.0. Sin `moneda` no cambia ningún importe.
- **Verificación:**
  - 3.833 pruebas y ruff. El ejemplo dorado sale exacto.
  - 1.828 respuestas al azar, sin moneda, son las del motor de `main`.
  - 1.500 haberes al azar con sueldos de 1950 a 1993 coinciden con una cuenta en fracciones hecha aparte.
- **No verificado:** contra una liquidación de ANSES con sueldos anteriores a 1992.
- **Pendiente para la otra parte:** la pantalla de T-239 puede llamar al backend real.

### 2026-12-22 · claude/t237-contrato-moneda-remuneracion · la moneda de cada remuneración (T-237, #579)

- **Contexto:** sigue a #575, a pedido del humano. Las remuneraciones iban en pesos con dos decimales, y un sueldo de 1984 da $ 0,0027: se redondeaba a cero.
- **Contratos:** cambio aditivo en v1. Vale donde hay `Remuneracion`: haber inicial (y lo que lo usa), encuadre, retiro y pensión.
  - `Remuneracion.moneda`, opcional. Sin el campo, pesos, como hasta ahora.
  - `MesDelPromedio` suma `originales` (lo cargado, por moneda) y `tomada_exacta` (el valor en pesos sin redondear, para rehacer la cuenta). El mes de la conciliación también.
  - Ejemplo dorado `haber-inicial-monedas`, con su control en Prism.
- **Decisión:** se convierte sin redondear, como el resto de la cuenta del promedio, que se redondea al final.
- **Decisión:** la moneda tiene que haber regido en el mes; si no, 422. `pesos` vale siempre, para un importe ya convertido.
- **Decisión:** no va con las rentas de autónomo, que ya están a valores del cese.
- **Contexto:** hasta T-238 el backend responde 422 al campo, y el ejemplo solo se valida contra el esquema.
- **Pendiente para la otra parte:** revisar el contrato.

### 2026-12-22 · humano/t236-frontend-conversion-moneda · monedas anteriores en Calculadoras (T-236, #575)

- **Contexto:** lo hizo claude a pedido del humano, en una rama `humano/` porque toca `frontend/`. Lleva T-234 y T-235: es la que se mergea, con «Create a merge commit». [Relevo](docs/plan-maestro/relevos/2026-12-23-0145-B25.md).
- **Decisión:** una pestaña más en Calculadoras (DESIGN.md §21.1bl). Con el mes alcanza: la moneda la pone la API. El valor exacto está siempre a la vista.
- **Decisión:** la carga del caso avisa que una remuneración anterior a 1992 va en pesos y lleva a la pestaña.
- **Para una calculadora nueva:** las piezas comunes pasaron a `PiezasDeCalculadora.tsx`.
- **Pendiente:** cargar cada remuneración en su moneda. Es lo que falta para calcular con historia laboral a quien dejó de aportar en los 80.
- **Pendiente para la otra parte:** revisar el PR.

### 2026-12-22 · claude/t235-backend-conversion-moneda · el conversor y un aviso en el haber (T-235, #575)

- **Hallazgo:** una remuneración anterior a 1992 cargada en australes se tomaba como pesos y nadie avisaba. En un caso ficticio, 24 meses de A 5.000.000 (son $ 500) llevan el haber de $ 8.021,28 a $ 23.675,54.
- **Decisión:** el haber lo avisa y calcula igual. Avisa si la remuneración, actualizada, pasa 100 veces la base imponible máxima: un sueldo en australes la pasa aunque valga el 1 % de ella, y uno en pesos nunca llega. Es un control de carga, no un criterio jurídico.
- **Decisión:** la tabla `data/monedas.csv` guarda cada cambio con su norma, y `motor/conversion_moneda.py` hace la cuenta. Las paridades son potencias de diez: el valor exacto no se redondea nunca.
- **Decisión:** `VERSION_MOTOR` pasa a 1.19.0, por el aviso. Ningún importe cambia.
- **Pendiente:** cargar cada remuneración en su moneda. Hoy va en pesos con dos decimales, y un sueldo anterior a 1989 da centavos o cero: ese caso no se puede calcular con historia laboral.
- **Pendiente para la otra parte:** la pantalla de T-236 puede llamar al backend real.

### 2026-12-22 · claude/t234-contrato-conversion-moneda · convertir monedas anteriores a pesos (T-234, #575)

- **Contexto:** B-25 de la guía del backend, pedido por el humano.
- **Contratos:** cambio aditivo en v1, `POST /v1/conversion-moneda` (`convertirMoneda`).
  - Cada importe dice su `moneda`, su `periodo` o los dos. Sin `moneda` rige la del mes. En junio 1985 hay que decirla, porque cambió el día 15.
  - `convertido_exacto` va sin redondear y `convertido`, al centavo. Los importes anteriores a 1989 suelen dar menos de un centavo.
  - `InsumoOficial.dato` suma `paridad_monetaria`. Ejemplo dorado `conversion-moneda`.
- **Normas leídas en su texto oficial:** Ley 18.188, Ley 22.707, Decreto 1096/85 y Decreto 2128/91. Las dos leyes dejan la fecha a un decreto: la que rigió sale de la historia de los billetes del BCRA.
- **Decisión:** se redondea como dice el Decreto 2128/91 art. 5: justo media centésima de peso se elimina.
- **Decisión:** no aplica la escala de conversión del Decreto 1096/85, que era para deudas a plazo. El art. 7 dejó afuera a las remuneraciones y las prestaciones previsionales de junio 1985.
- **Aclaración en `Remuneracion.monto`:** va en pesos, porque los índices ya vienen en pesos.
- **Pendiente para la otra parte:** revisar el contrato. La pantalla va en T-236.

### 2026-12-22 · humano/t231-exportar-estudio · descargar todo desde la cuenta (T-233, #571, B-09)

- **Contexto:** lo hizo claude a pedido del humano, en una rama `humano/` porque toca `frontend/`. Lleva T-231 y T-232: es la que se mergea, con «Create a merge commit». [Relevo](docs/plan-maestro/relevos/2026-12-23-0110-B09.md).
- **Decisión:** está en Cuenta › Estudio, solo para el titular, y la baja lleva hasta ahí (DESIGN.md §21.1bk). La descarga y la baja comparten el campo que confirma quién es (`CampoDeIdentidad`).
- **Decisión:** en `lib/casos/api.ts`, un archivo se pide con la misma función que lo demás (`leer: leerArchivo(…)`). Así también renueva el código de la sesión y reintenta. Si la descarga se corta, no entrega un archivo a medias.
- **Decisión:** en la demostración no hay botón, porque no guarda nada en un servidor.
- **Para sumar un recorrido con cuentas reales:** la corrida entera de `npm run test:clientes` no puede crear más de 10 cuentas, por el límite por dirección. Hoy está justo en el límite, y una más la hace fallar: usar las que ya existen.
- **Pendiente:** de B-09 faltan cuánto se guarda cada cosa, el registro de accesos y los textos legales. Los plazos y los textos los decide el humano.

### 2026-12-22 · claude/t232-backend-exportacion · el servidor arma la copia del estudio (T-232, #571)

- **Decisión:** el ZIP se arma mientras se descarga, de a un caso (`api/exportacion.py`). La memoria no depende de cuántos casos haya y nada descifrado se escribe en el disco. Entre un caso y otro no queda abierta la base, así que una descarga lenta no frena a quien guarda.
- **Decisión:** cada parte sale de la misma función que su ruta. Una prueba compara el archivo con lo que devuelve la API.
- **Decisión:** `estudio.json` y el índice se escriben al final, con lo que de verdad entró. Un caso que se borra en el medio no figura en ningún lado.
- **Para una tabla nueva:** `tests/test_exportacion.py` falla hasta que se diga si va en la copia o por qué no.
- **Arreglo:** una respuesta que falla después de mandar su 200 quedaba en el registro como si hubiera salido bien. Ahora se anota como error, salvo que la persona haya cancelado.
- **Contratos:** sin cambios respecto de T-231.
- **Pendiente para la otra parte:** la pantalla de T-233 puede llamar al backend real.

### 2026-12-22 · claude/t231-contrato-exportacion · descargar todo lo del estudio (T-231, #571)

- **Contexto:** primera parte de B-09 de la guía del backend. La baja del titular borra el estudio entero y no había forma de llevarse una copia. La guía decía que ya existía por caso (`/v1/casos/{id}/archivo`), pero esa ruta manda el caso a la papelera.
- **Contratos:** cambio aditivo en v1, `POST /v1/estudio/exportacion` (`exportarEstudio`) con `ConfirmacionIdentidad`. Responde un ZIP con un índice en Excel, el estudio, los clientes, la clave pública y un archivo por caso. Cada parte usa un esquema que ya existía.
- **Decisión:** solo el titular, y confirmando quién es como en la baja. Trae los datos personales de todos los clientes y también los casos reservados.
- **Decisión:** es `POST` porque la contraseña no puede ir en la dirección, y así también exige el token CSRF.
- **Decisión:** un ZIP y no un solo JSON. Un estudio con muchos casos no entra en la memoria del navegador como un único texto, y la planilla se puede leer sin un programa.
- **Contexto:** hasta T-232 la operación responde 404 `SIN_DATOS` (`backend/api/pendientes.py`).
- **Pendiente para la otra parte:** revisar el contrato. La pantalla va en T-233.
### 2026-12-22 · humano/t228-valores-oficiales · los valores oficiales, debajo de cada paso (T-230, #567, B-12)

- **Contexto:** lo hizo claude a pedido del humano, en una rama `humano/` porque toca `frontend/`. Lleva T-228 y T-229: es la que se mergea, con «Create a merge commit». [Relevo](docs/plan-maestro/relevos/2026-12-22-2359-B12.md).
- **Decisión:** cada paso muestra, debajo de su norma, los valores que usó con su mes, su norma y su enlace (DESIGN.md §21.1bj). Una pantalla nueva que muestre pasos no tiene que hacer nada.
- **Decisión:** las planillas suman la hoja «Valores oficiales», y la comparación de constancias nombra el valor que cambió.
- **Cambio en un componente común:** `StepTraceList` tiene su propio archivo. Con eso el paquete principal bajó de 499,3 a 496,4 kB.
- **Guía del backend:** B-12 queda hecha, y se corrigieron siete filas viejas de la tabla de tareas.
- **Verificación:**
  - 3.715 pruebas del backend y 1.100 unitarias. 3.500 casos al azar dan lo mismo que el motor 1.17.0, sin contar los valores nuevos. 16 errores a propósito, todos detectados.
  - Recorridos en Chrome: 107 con Prism, 86 con FastAPI, 10 con cuentas reales y 20 del piloto. Tres se cortaron por tiempo con la computadora cargada y pasan al repetirlos.
- **Pendiente para la otra parte:** nada.

### 2026-12-22 · claude/t229-backend-valores-oficiales · el motor informa los valores de cada paso (T-229, #567, B-12)

- **Decisión:** `motor/insumos.py` los arma. Un paso nuevo que lea una tabla suma `insumos=…` con `del_mes` (un monto), `de_los_meses` (varios) o `insumo` (una serie).
- **Decisión:** los valores seguidos iguales van en un renglón. Con la misma norma, aunque un mes del medio no se haya usado; en una serie, solo si son consecutivos.
- **Decisión:** el PDF y el Excel sellados también los llevan, sin nombres de archivos ni de columnas.
- **Decisión:** al comparar constancias, los índices de un mes no cuentan como otro cambio: si cambian, cambia la movilidad.
- **Versión del motor 1.18.0.** Los importes no cambian. Cambia la respuesta, y con ella la huella: los ejemplos de constancias se volvieron a sellar.
- **Verificación:** `tests/test_valores_oficiales.py` rehace la cuenta de cada paso solo con lo que informa y los datos del caso. Encontró que la moratoria no los mandaba.
- **Pendiente para la otra parte:** nada. La pantalla va en T-230.

### 2026-12-22 · claude/t228-contrato-valores-oficiales · los valores oficiales que usó cada paso (T-228, #567, B-12)

- **Contexto:** la segunda mitad de B-12, pedida por el humano. Cada paso decía su fórmula y su norma, pero no los valores que sacó de las tablas: para comprobar la cuenta había que buscarlos.
- **Contratos:** cambio aditivo en v1.
  - `Paso.insumos`: un `InsumoOficial` por dato (`haber_minimo`, `ipc`, `movilidad`, `tasa_pasiva_bcra`…), con sus `valores` (`ValorOficial`: mes o día, valor, norma y enlace).
  - `MesMovilidad.insumos`: los índices de un ajuste recalculado. Con la movilidad oficial no viene, porque el mes ya trae el porcentaje y la resolución.
  - Los ejemplos dorados los suman. Ningún importe cambia.
- **Decisión:** van solo los valores que entraron en la cuenta. De la base imponible máxima, por ejemplo, la de los meses que limitó.
- **Decisión:** los escenarios del comparativo no los traen. Con ellos el resultado pesaba casi cuatro veces más, y se guarda con el caso, que admite 512 KiB.
- **Contexto:** hasta T-229 la API no los manda, y las pruebas comparan los ejemplos sin ellos (`sin_insumos`).
- **Pendiente para la otra parte:** revisar el contrato. `frontend-ci` falla en este PR por la copia del ejemplo en `haberEjemplo.json`, que actualiza T-230.

### 2026-12-22 · humano/t225-calculos-con-cuenta · un cálculo con la sesión vencida reingresa y termina (T-227, #563, B-04)

- **Contexto:** lo hizo claude a pedido del humano, en una rama `humano/` porque toca `frontend/` y `despliegue/`. Lleva T-225 (#565) y T-226 (#566): es la que se mergea, con «Create a merge commit».
- **Decisión:** `fetchConCuenta` (`src/api/client.ts`) se ocupa de todos los cálculos. Ante un 401 pide la contraseña y repite el pedido una sola vez. Las pantallas no cambian, y una nueva no tiene que hacer nada.
- **Decisión:** si vencen varios pedidos a la vez, hay un solo diálogo y siguen todos juntos. También los de guardar.
- **Decisión:** en la demostración no se pide reingresar: sus cuentas no existen en el servidor.
- **Decisión:** el pedido guarda su cuerpo como texto. Con `clone()`, Chrome lo manda como un flujo, sin su tamaño.
- **Cambio en las pruebas:** `npm run test:e2e:integration` levanta su propio FastAPI con los cálculos abiertos. Si ya hay uno en el 8000, tiene que haber arrancado con `IUSIA_CALCULOS_SIN_CUENTA=1`.
- **Verificación:** 1.091 unitarias, 107 recorridos con Prism, 86 con FastAPI, 10 con cuentas reales y 20 del piloto. En el CI, publicado con https, sin cuenta no se calcula y lo público sigue abierto. Se probaron 16 errores a propósito, y las pruebas los detectan.
- **Aviso:** el paquete principal queda en 499,3 kB, a 0,7 kB del aviso de Vite. Lo próximo que entre en el marco tiene que sacar algo.
- **Pendiente para la otra parte:** revisar el PR.

### 2026-12-22 · claude/t226-backend-calculos-con-cuenta · el servidor exige la cuenta en los cálculos (T-226, #563, B-04)

- **Decisión:** los cálculos van en un enrutador propio (`calculos`, en `api/rutas.py`) con la dependencia `exigir_cuenta`. Uno nuevo que se agregue ahí queda cerrado sin hacer nada, y una prueba recorre los del contrato.
- **Decisión:** la sesión se controla antes que la solicitud: a quien no ingresó no se le dice qué está mal en lo que mandó.
- **Decisión:** `IUSIA_CALCULOS_SIN_CUENTA=1` los abre para la demostración y las pruebas. En producción, el servicio no arranca con esa variable.
- **Decisión:** con la suscripción vencida se sigue calculando, como hasta ahora. Lo que no se puede es guardar.
- **Decisión:** `Almacen.lectura()` lee sin tomar el turno de escritura: calcular no espera a quien está guardando.
- **Verificación:** 3.602 pruebas y ruff.
- **Queda:** un límite de uso por cuenta, si el uso real lo pide.
- **Pendiente para la otra parte:** para usar la interfaz con las cuentas de demostración (`IUSIA_CASOS=mock`) contra FastAPI, el backend tiene que arrancar con `IUSIA_CALCULOS_SIN_CUENTA=1`.

### 2026-12-22 · claude/t225-contrato-calculos-con-cuenta · los cálculos piden la sesión (T-225, #563, B-04)

- **Decisión del humano (2026-12-22):** los cálculos son solo para quien tiene cuenta, como ya pide la pantalla.
- **Contratos:** los 14 cálculos llevan `security` con la cookie `iusia_sesion` y suman la respuesta 401 (`SIN_SESION` o `SESION_VENCIDA`). No piden `X-CSRF-Token`, porque no guardan nada. Las solicitudes y los resultados no cambian.
- **Decisión:** sigue siendo v1. El único cliente es el frontend, que ya exige cuenta. La seguridad vacía (`{}`) es para Prism y para el servidor de demostración; en producción no se acepta.
- **Siguen públicos:** la verificación de constancias, los índices, los montos, los criterios, el catálogo de regímenes, el manifiesto de datos y el estado.
- **Pendiente para la otra parte:** revisar el contrato. El motor va en T-226 y la pantalla, en T-227.

### 2026-12-22 · humano/t224-publicar-con-https · Iusia en un servidor con https (T-224, #561, B-01 a B-03)

- **Contexto:** lo hizo claude a pedido del humano, en una rama `humano/` porque toca `backend/`, `frontend/` y la carpeta nueva `despliegue/`. Los pasos para publicar están en `docs/guia-despliegue.md`.
- **Decisión:** `despliegue/` levanta la API, Caddy y las copias con Compose. Caddy sirve el frontend y pasa `/v1` en el mismo dominio, con el certificado automático. `sh despliegue/publicar.sh` publica y actualiza, y hace una copia de la base antes.
- **Decisión:** el frontend publicado lleva una política de seguridad (CSP) que arma `despliegue/csp.mjs`. Solo ejecuta y consulta lo del propio dominio, también en los procesos que leen los PDF y las fotos. El script del tema de `index.html` va por su huella.
- **Decisión:** los archivos de versiones anteriores se sirven 30 días más, para las pestañas que quedaron abiertas.
- **Error que ya estaba en `main`:** publicada en su propio dominio, la API rechazaba toda escritura (403 `CSRF_INVALIDO`), porque comparaba el origen solo con la lista de CORS. Ahora acepta también el de `IUSIA_URL_FRONTEND`. Lo encontró `despliegue-ci`: en desarrollo no se ve.
- **Arreglos en el backend:** STARTTLS comprueba el certificado del correo (antes aceptaba cualquiera); en producción no se admite `localhost:5173` como origen si no se configura, y la base se crea y se migra al arrancar. `scripts.respaldo` suma `--cada` y `--conservar`, y `scripts.probar_correo` dice por qué no sale un correo.
- **CI:** `despliegue-ci` publica con el mismo comando, controla desde afuera, actualiza, pierde la base y la recupera, y recorre la aplicación en Chrome por https (`npm run test:publicado`).
- **No verificado:** en un servidor y un dominio reales, con correo real ni en otro navegador que Chrome.
- **Pendiente para la otra parte (antigravity):** un recurso de otro dominio, un script escrito en `index.html` o un `eval` no van a andar publicados aunque anden en desarrollo. `despliegue-ci` lo detecta.

### 2026-12-22 · humano/t221-bono-comparativo · el bono en las dos partes, en pantalla (T-223, #557, B48)

- **Contexto:** lo hizo claude a pedido del humano, en una rama `humano/` porque toca `frontend/`. Lleva T-221 (#559) y T-222 (#560): es la que se mergea, con «Create a merge commit». [Relevo](docs/plan-maestro/relevos/2026-12-22-2050-B48.md).
- **Decisión:** `BonoPorEscenario` va después de «Topes y quitas» (DESIGN.md §21.1bi). El veredicto dice «Contando el bono, lo que se cobra por mes no cambia» solo si el cambio es distinto del que ya muestra.
- **Decisión:** la planilla suma las hojas «Bono» y «Bono por mes», y la hoja del cliente, una oración para la alternativa de mayor importe.
- **Guía de usuario:** suma la sección de «Comparar escenarios», que faltaba.
- **Verificación:** en el PR.
- **No verificado:** contra recibos reales. El bono es el que corresponde por decreto, no el que pagó ANSES.
- **Pendiente para la otra parte:** revisar el PR. Con esto, la matriz del Plan maestro no tiene más puntos que se puedan hacer sin un profesional, un documento de ejemplo o una decisión del titular.

### 2026-12-22 · claude/t222-backend-bono-comparativo · el motor calcula el bono de las dos partes (T-222, #557)

- **Decisión:** `motor/bono_comparado.py` usa las mismas garantías del haber inicial y de la movilidad, mes por mes, con el haber cobrado y con el que da la liquidación de cada escenario.
- **Decisión:** el derecho al suplemento del 82 % del SMVM sale de la vía de acceso, también en un alta anterior a 2018: `ResultadoHaberInicial.con_suplemento`, que la respuesta del haber no trae.
- **Decisión:** un mes posterior al último decreto cargado no se toma como un mes sin bono: queda afuera y se avisa.
- **Decisión:** `VERSION_MOTOR` no cambia: el comparativo no se sella y ningún importe que ya existía cambia.
- **Verificación:** 3.554 pruebas y ruff. En 400 comparativos al azar, todo lo que ya informaba la respuesta es igual al motor de `main`. En 44 de 896 escenarios el haber cambia y lo que se cobra, no.
- **Pendiente para la otra parte:** la pantalla de T-223 puede llamar al backend real.

### 2026-12-22 · claude/t221-contrato-bono-comparativo · el bono en las dos partes de la comparación (T-221, #557)

- **Contexto:** observación B48 de la matriz del Plan maestro. El comparativo compara el haber ordinario y no decía nada del bono, que baja cuando el haber sube.
- **Contratos:** cambio aditivo en v1 sobre `/v1/comparativo`.
  - `ComparativoResultado.bono` (`BonoDelComparativo`): el bono de cada mes que se reclama con lo que pagó ANSES, con su decreto y el límite, la suma y lo que se cobra en el último mes.
  - `EscenarioComparado.bono` (`BonoDelEscenario`): lo mismo con el haber del escenario, y la diferencia.
  - Ejemplo dorado `comparativo-bono`, con su control en Prism. Los otros tres del comparativo suman el campo.
- **Decisión:** se informa y no se suma. El bono no se computa para ningún otro concepto, así que no entra en `diferencia_mensual` ni en `totales`.
- **Decisión:** falta, con un aviso, si el caso informa otras prestaciones (el decreto mira la suma de todas) o si el haber va en proporción con una caja profesional.
- **Contexto:** hasta T-222 el backend no manda los campos nuevos, y los ejemplos se comparan sin ellos (`sin_bono_del_comparativo`).
- **Pendiente para la otra parte:** revisar el contrato.

### 2026-12-22 · humano/t218-dos-promedios · los dos promedios en la carga y en Derecho (T-220, #553, pedido por el humano)

- **Contexto:** lo hizo claude a pedido del humano, en una rama `humano/` porque toca `frontend/`. Lleva T-218 y T-219: es la que se mergea, con «Create a merge commit». [Relevo](docs/plan-maestro/relevos/2026-12-22-1738-B14.md).
- **Decisión:** el segundo importe aparece solo con servicios de las dos clases que entren en la PC o la PAP (`tieneLasDosClases`). Es opcional: vacío, el primero vale para todos los años, como antes.
- **Decisión:** la ficha del resultado, la planilla y «Del promedio» dicen de cuál de los dos hablan. Vale también con la carga mes por mes, que mostraba solo el de dependencia.
- **Cambio de rótulo:** con las dos clases, «Promedio actualizado» pasa a «Promedio en dependencia». Un recorrido que cargue un caso mixto tiene que buscarlo así.
- **Verificación:**
  - Tipos, lint, build de la app y del sitio. 1.074 unitarias, 21 nuevas. Piloto, 20 de 20, y 9 recorridos de estudio.
  - e2e: 105 con Prism y 84 con FastAPI. En la primera corrida fallaron siete: dos por el rótulo nuevo, corregidos, y cinco por tiempo con todo a la vez, que repetidos pasan.
  - Contra el motor: el mismo importe con los dos promedios, con los meses cargados y en la consulta de derecho.
  - Diez errores puestos a propósito, los diez detectados. Mirado a 1280 y 390 px, en claro y oscuro.
- **No verificado:** con un caso real.
- **Pendiente para la otra parte:** una pantalla nueva que pida el promedio usa `pagosDeLaBase` y `PromedioAutonomoInput`. Lo que sigue de la matriz es B48, el bono en la comparación.

### 2026-12-22 · claude/t219-backend-dos-promedios · el motor con un promedio de cada clase (T-219, #553)

- **Decisión:** cada promedio entra donde entraba el de la carga mes por mes (`_dos_promedios_informados`, en `motor/haber_inicial.py`). La fórmula, los topes y los 35 años no cambian. La conciliación, el comparativo y el encuadre lo toman sin cambios propios.
- **Decisión:** si una clase no entra en la PC ni en la PAP (moratoria de la Ley 27.705, caja profesional), su promedio no se usa y el resultado lo avisa.
- **Decisión:** `VERSION_MOTOR` no cambia: ninguna respuesta que ya existía cambia.
- **Verificación:**
  - Suite completa y ruff, con 39 pruebas nuevas. Ocho errores puestos a propósito, los ocho detectados.
  - 420 casos al azar contra la carga mes por mes, con meses simultáneos, excedente y recorte a 35 años: la PC y la PAP difieren en un centavo como mucho, porque el promedio se informa redondeado.
- **No verificado:** contra un detalle del beneficio real.
- **Pendiente para la otra parte:** la pantalla de T-220 puede llamar al backend real.

### 2026-12-22 · claude/t218-contrato-dos-promedios · un promedio en dependencia y otro de autónomo (T-218, #553)

- **Contexto:** B14 de la matriz del plan, pedido por el humano. La simulación admitía un solo promedio y lo usaba para las dos clases de servicios.
- **Contratos:** cambio aditivo en v1. `promedio_autonomo`, opcional, en `HaberInicialSolicitud` y `EncuadreSolicitud`.
  - Va con `promedio_actualizado`, que pasa a ser el de dependencia, y con servicios de las dos clases. Si no, 422.
  - Sin el campo, ninguna respuesta cambia.
  - Ejemplo dorado `haber-inicial-dos-promedios`, con su control en Prism: el caso de `haber-inicial-simultaneos` con sus dos promedios da el mismo haber, $ 2.171.269,74. Con uno solo daba $ 2.235.278,71.
- **Decisión:** la respuesta no suma campos. El promedio de autónomo va en `trazabilidad`, como con `remuneraciones`.
- **Decisión:** con meses trabajados de las dos formas, una advertencia recuerda que los promedios tienen que venir sin el excedente sobre la base máxima. Con dos importes no se puede controlar.
- **Contexto:** hasta T-219 el backend responde 422 al campo nuevo.
- **Pendiente para la otra parte:** revisar el contrato.

### 2026-12-22 · humano/t217-derecho-en-el-caso · la consulta de derecho como parte del caso (T-217, #551, pedido por el humano)

- **Contexto:** lo hizo claude a pedido del humano, en una rama `humano/` porque toca `frontend/`. Es B30 de la matriz del plan. Sin cambios de contrato ni de motor.
- **Decisión:** `derecho` es una etapa del hilo, primera y opcional: figura si se hizo o si se está ahí. `/encuadre` y `/moratoria` también llevan la barra del caso.
- **Decisión:** si después cambian la persona, la fecha o los servicios, la barra lo dice (`derechoDesactualizado`). No entra en los avisos de lo que se entrega.
- **Decisión:** `derecho.prestacion` guarda la prestación consultada cuando el caso sigue por otra. Antes, seguir por la edad avanzada hacía ver la consulta como vencida.
- **Arreglo:** en el teléfono, con el caso vacío, «Retomar» y «Guardar» se encimaban en la barra. Pasaba en la carga desde E1-06.
- **Corrección:** `revision-matriz.md` daba B31 por pendiente y está hecha desde E2-04.
- **Verificación:**
  - Tipos, lint, build de la app y del sitio. 1.053 unitarias: con todas las suites a la vez, 19 fallaron por carga; sola, la suite pasa entera. e2e: 104 con Prism y 82 con FastAPI. Piloto, 20 de 20, y 9 recorridos de estudio, uno nuevo.
  - Contra el motor: se evalúa, se calcula el haber y se vuelve a la consulta como estaba, también por edad avanzada. Con una base real, se guarda, se reabre desde la portada y otra consulta no toca el caso.
  - Ocho errores puestos a propósito, los ocho detectados. Mirado a 1280, 820 y 390 px.
- **No verificado:** con un caso real.
- **Pendiente para la otra parte:** una pantalla nueva del caso suma su ruta en `stageInfo` (`caseThreadRoutes.ts`), en la etapa a la que ayuda.

### 2026-12-22 · humano/t216-estimacion-en-derecho · el haber estimado en la consulta de derecho (T-216, #549, pedido por el humano)

- **Contexto:** lo hizo claude a pedido del humano, en una rama `humano/` porque toca `frontend/`. Es B25 de la matriz del plan. Sin cambios de contrato ni de motor.
- **Decisión:** si se cumple una vía, `/derecho` muestra el haber que da `POST /v1/haber-inicial` con los datos evaluados. `features/derecho/estimacion.ts` arma la solicitud con `prepareCase`, la función de la carga, así el importe es el del paso siguiente.
- **Decisión:** no se guarda con el caso: se pide de nuevo si cambia un dato. Sin la base, el promedio se escribe ahí mismo y queda en la carga.
- **Arreglo:** al pasar al cálculo con un cese el último día del mes, proponía el alta en ese mismo mes. Ahora propone el siguiente (`altaDespuesDe`), como dice la ayuda del campo.
- **Piloto (E4-08):** los pasos 8 y 9 del guion y del ensayo usan el enlace a lo entregado.
- **Matriz:** `docs/plan-maestro/revision-matriz.md` dice cómo está cada una de las 65 observaciones.
- **Verificación:**
  - Tipos, lint, build de la app y del sitio. 1.035 unitarias: dos fallaron por tiempo con todo a la vez y pasan solas. e2e: 104 con Prism y 82 con FastAPI. Piloto, 20 de 20, y 8 recorridos de estudio.
  - Contra el motor, el importe de la consulta es el del paso siguiente, con remuneraciones, con un promedio escrito y con edad avanzada. En 700 casos al azar, los 317 que cumplen en la consulta cumplen también en el cálculo.
  - Ocho errores puestos a propósito, los ocho detectados. Mirado a 1280 y 390 px, en claro y oscuro, y en PDF.
- **No verificado:** con un caso real.
- **Pendiente para la otra parte:** para proponer un alta desde un cese, usar `altaDespuesDe`.

### 2026-12-22 · humano/t215-frontend-entregas · abrir lo que se entregó (T-215, #545, pedido por el humano)

- **Contexto:** lo hizo claude a pedido del humano, en una rama `humano/` porque toca `frontend/`. Lleva T-213 (#546) y T-214 (#547): es la que se mergea, con «Create a merge commit». [Qué hace](docs/plan-maestro/entregas-e4-03.md).
- **Decisión:** `/casos/:id/entregas/:entregaId` muestra la copia con las mismas piezas de `/entrega`, que pasan a `features/exportacion/DocumentosDelCaso.tsx` (DESIGN.md §16.5 y §21.1be). Un cambio en el documento va ahí y alcanza a los dos.
- **Decisión:** la copia se arma en un `CaseStore` propio y con la sesión sin caso abierto: nada de adentro puede guardar ni anotar sobre el caso que esté abierto.
- **Decisión:** el enlace no da permiso. Sin acceso responde lo mismo que un caso que no existe. Un enlace para el cliente, sin cuenta, queda afuera.
- **Arreglo:** descargar una calculadora o la comparación con ANSES con un caso abierto quedaba anotado como entrega de ese caso. `ExportToolbar` pide ahora `seccion`, y sin ella no anota.
- **Arreglo:** al ingresar desde un enlace se perdía la parte de la dirección que sigue al `#`.
- **Verificación:**
  - Tipos, lint, build y sitio. 1.014 unitarias, 104 recorridos con Prism, 77 con FastAPI, el piloto, 20 de 20, y los 8 con cuentas reales. Diez errores puestos a propósito en la pantalla hacen fallar alguna prueba.
  - Con tres cuentas contra FastAPI, el texto del papel de la copia es idéntico al original después de recalcular, con la misma cantidad de hojas.
  - En Chrome a 1280 y 390 px, en claro y oscuro, y el PDF en A4.
- **No verificado:** con un estudio real.
- **Pendiente para la otra parte:** un botón nuevo que guarde o entregue desde un resultado tiene que mirar `EsUnaCopia`, y uno que descargue una parte del caso, pasar `seccion`.

### 2026-12-22 · claude/t214-backend-entregas · copia de lo que se entregó (T-214, #545)

- **Decisión:** al registrar una entrega, `api/entregas.py` copia el borrador y los resultados que el caso tiene guardados, con los nombres de ese momento. Va cifrada y atada a su entrega, en `entregas.copia` (migración 10).
- **Decisión:** la copia sale del servidor y no de la solicitud. Con `If-Match`, si el caso cambió desde que se imprimió, 409 y no se anota.
- **Decisión:** es la misma entrega si se repite en diez minutos con el mismo cálculo y la misma recomendación. El borrador no cuenta: imprimir ya le cambia la hora de la última etapa.
- **Decisión:** `Cifrador` acepta comprimir antes de cifrar, con otro primer byte. Una liquidación de 213 meses pasa de 104 a 13 KB. Lo guardado antes se lee igual.
- **Decisión:** la copia no guarda quién calculó cada resultado, porque sobreviviría a la baja de su cuenta.
- **Operación:** `rotar_clave` y `restaurar` incluyen las copias.
- **Verificación:** suite completa y ruff. 22 pruebas nuevas en `tests/test_entregas.py` y la ruta en la matriz de permisos. Nueve errores puestos a propósito hacen fallar alguna.
- **Pendiente para la otra parte:** la pantalla de T-215 puede llamar al backend real.

### 2026-12-22 · claude/t213-contrato-entregas · abrir la versión que se entregó (T-213, #545)

- **Contexto:** E4-03 del Plan maestro, a pedido del humano. Sigue a la actividad del estudio (#540), que anotaba cada entrega sin poder abrirla.
- **Contratos:** cambio aditivo en v1.
  - `GET /v1/casos/{caso_id}/entregas/{entrega_id}` (`obtenerEntrega`): la entrega con el caso como estaba (`EntregaDetalle` y `CasoEntregado`).
  - `Entrega` suma `recuperable` y `seccion`. `EntregaCreacion` suma `seccion`, qué resultado se entregó, y `recomendacion`, la que salió impresa.
  - `registrarEntrega` acepta `If-Match`: si el caso ya cambió, 409.
  - Ejemplos `entrega-detalle`, `entrega-sin-copia` y `entrega-resultado.creacion`, con su control en Prism.
- **Decisión:** se guardan los datos con que se armó el documento, no el archivo. El servidor copia lo que ya tenía: la pantalla no manda los resultados, así que no puede guardar otros.
- **Decisión:** la copia vive lo mismo que el caso y se borra con él. Los documentos originales de los clientes quedan afuera: Iusia no los guarda.
- **Contexto:** hasta T-214, abrir una entrega responde 404 `SIN_DATOS` y `recuperable` es siempre `false`.
- **Pendiente para la otra parte:** revisar el contrato. La pantalla va en T-215.

### 2026-12-22 · humano/t212-piloto-de-estudio · preparación del piloto de estudio (T-212, #543, pedido por el humano)

- **Contexto:** E4-08 del Plan maestro. Lo hizo claude, en una rama `humano/` porque toca `frontend/`. Va sobre T-211 (#542): es la que se mergea, con «Create a merge commit». [Guion](docs/plan-maestro/piloto-estudio-e4-08.md) y [relevo](docs/plan-maestro/relevos/2026-12-22-0850-E4-08.md).
- **Decisión:** el guion pide resultados y no dice qué botón tocar. Trae los datos, los importes que tienen que dar, qué anotar y cuándo detenerse.
- **Decisión:** `estudio-completo.clientes.ts` hace el mismo recorrido con cuatro cuentas. Una prueba del backend controla que los datos y el haber de la guía sean los del caso G1.
- **Cambios en la interfaz** (DESIGN.md §16.4 y §21.1bd):
  - el resumen para el cliente dice cada ajuste en sus palabras (`EN_PALABRAS_DEL_CLIENTE`);
  - un caso que no está, o sin acceso, explica qué hacer y deja volver;
  - `contar()`, en `lib/format.ts`, para que la cantidad concuerde con la palabra.
- **Verificación:**
  - Tipos, lint, build de la app y del sitio, y `sitio:revisar`. 998 unitarias. Se detectan 6 errores puestos a propósito.
  - En Chrome: 100 con Prism, 77 con FastAPI, 20 del piloto y 7 con cuentas reales.
  - Dos pruebas dependían de la velocidad del equipo y ahora esperan lo que necesitan: el petrolero elegido con el teclado y la copia de un caso ajeno
- **No verificado:** con personas.
- **Pendiente del humano:** quiénes lo hacen y cuándo, y si las personas invitadas quedan afuera del límite de 10 altas por hora y conexión. Para usar una computadora cada una hace falta un servidor publicado.
- **Pendiente para la otra parte:** un ajuste nuevo en `excepcionesCalculo.ts` suma su frase para el cliente. Sin contrato nuevo.
### 2026-12-22 · humano/t211-restauracion · ensayo de restauración y recuperación (T-211, #541, pedido por el humano)

- **Contexto:** E4-07 del Plan maestro. Lo hizo claude, en una rama `humano/` porque el recorrido está en `frontend/tests/`. [Procedimiento](docs/plan-maestro/restauracion-e4-07.md) y [relevo](docs/plan-maestro/relevos/2026-12-22-0836-E4-07.md).
- **Decisión:** `python -m scripts.restaurar <copia>` ensaya en una carpeta temporal y no cambia nada. Con `--definitiva` pone la copia en `IUSIA_BASE_DATOS`, solo si la revisión cierra y ahí no hay nada, tampoco un `-wal`.
- **Decisión:** la recuperación cierra todas las sesiones y anula los enlaces y las invitaciones pendientes. Una copia puede traer alguno que después se había cerrado.
- **Decisión:** `scripts.respaldo` deja una ficha (`<copia>.json`) con la huella y las cantidades, sin datos de nadie. `--controlar` avisa si la última copia es vieja.
- **CI:** el job `imagen` hace el ensayo dentro de la imagen de producción.
- **Verificación:**
  - Suite completa y ruff. 30 pruebas nuevas, con 18 copias que no sirven. Se detectan 15 errores puestos a propósito.
  - En Chrome, con cuentas reales: 6 de 6. Después de perder la base, cada persona ve lo mismo que antes. El recorrido R3 del piloto ahora usa este comando.
  - 65 MB, con 2.000 casos y sus constancias: 3,1 s el ensayo y 3,3 s la recuperación.
- **No verificado:** en un servidor real, ni con una copia traída desde afuera.
- **Pendiente del humano:** los responsables, cada cuánto se copia y dónde se guardan.
- **Pendiente para la otra parte:** nada. No cambia el contrato ni la interfaz.
### 2026-12-22 · humano/t210-frontend-actividad · los números de Casos y las entregas (T-210, #537, pedido por el humano)

- **Contexto:** E4-05 del Plan maestro. Lo hizo claude a pedido del humano, en una rama `humano/` porque toca `frontend/`. Lleva T-208 (#538) y T-209 (#539). [Qué hace](docs/plan-maestro/actividad-e4-05.md) y [relevo](docs/plan-maestro/relevos/2026-12-22-0810-E4-05.md).
- **Decisión:** cinco números arriba de la tabla de Casos, que son filtros de esa tabla (DESIGN.md §21.1bc). Los filtros van en la dirección con identificadores; lo que se busca no, porque puede ser un nombre.
- **Decisión:** `useEntregar` reemplaza a `markStage('entrega', …)` en todo lo que imprime o descarga un resultado. Anota la entrega solo si el resultado en memoria es el guardado.
- **Decisión:** «Pedir una revisión» es `TareaDialogo` con otros textos.
- **Para tener en cuenta:** los casos ya entregados aparecen como «Sin entregar» hasta la próxima entrega. Antes solo quedaba anotado en el borrador, que va cifrado.
- **Verificación:**
  - Tipos, lint, builds de la app y del sitio, y `sitio:revisar`. 995 unitarias, 18 nuevas.
  - En Chrome: 100 de 100 con Prism, 77 de 77 con FastAPI, 20 de 20 del piloto y 5 de 5 con cuentas reales. El recorrido nuevo compara cada número con su lista y con la API, para tres personas.
  - Capturas a 1440, 1024, 768, 390 y 360 px, en claro y oscuro, sin desborde ni errores en la consola.
- **No verificado:** con un estudio real, ni si siete y treinta días son los plazos que sirven.
- **Pendiente para la otra parte:** revisar el PR. Una pantalla nueva que imprima o descargue un resultado usa `useEntregar`.
### 2026-12-22 · claude/t209-backend-actividad · el servidor calcula las señales y registra las entregas (T-209, #537)

- **Decisión:** `senales()` (`api/casos.py`) es el único lugar que decide qué cuenta cada número. Sale de datos que ya estaban en claro: `modificado`, la fecha de los resultados, las tareas de revisión y las entregas.
- **Decisión:** `api/entregas.py` registra el hecho y no toca la versión del caso. Repetir la misma en diez minutos devuelve la que ya estaba, salvo que en el medio se haya vuelto a calcular.
- **Decisión:** se puede registrar una entrega con la suscripción vencida, porque leer y descargar lo guardado también se puede.
- **Migración 9:** `tareas.tipo` y la tabla `entregas`. Las tareas de antes quedan como `tarea`. Lo que se imprimió antes no figura.
- **Verificación:**
  - Suite completa y ruff. `tests/test_actividad.py` compara, para seis personas, cada contador con los casos que esa persona puede abrir.
  - La matriz de permisos suma las dos operaciones. Se detectan 14 errores puestos a propósito.
  - La lista tarda 1 ms con 5.000 casos, 20.000 tareas y 20.000 entregas.
- **Pendiente para la otra parte:** la pantalla de T-210 puede llamar al backend real.
### 2026-12-22 · claude/t208-contrato-actividad · actividad del estudio (T-208, #537)

- **Contexto:** E4-05 del Plan maestro (observación B29), a pedido del humano. Sigue a la agenda (#536).
- **Contratos:** cambio aditivo en v1.
  - `senales` en `CasoResumen` y `Caso`: `borrador_detenido`, `en_revision`, `sin_entregar` y `entregado`.
  - `tipo` en `Tarea` y `TareaCreacion`: `tarea` o `revision`.
  - `GET` y `POST /v1/casos/{caso_id}/entregas`, con la etiqueta `entregas`.
  - Ejemplos `entrega*`, `caso-entregas` y `tarea.creacion-revision`, con su control en Prism.
- **Decisión:** no hay un endpoint de contadores. Cada caso de la lista trae sus señales, así un número y su lista no pueden decir cosas distintas, y nadie cuenta un caso que no puede ver.
- **Decisión:** «pendiente de revisión» es una tarea de tipo `revision` sin completar. Reusa el responsable, el vencimiento y los permisos de la agenda. No bloquea nada ni valida el cálculo.
- **Decisión:** los plazos son siete días sin cambios para un borrador detenido y treinta días para lo entregado.
- **Decisión:** una entrega registra quién generó qué y cuándo, no el documento. Volver a abrirlo es E4-03.
- **Contexto:** hasta T-209, las señales llegan vacías y las entregas responden 404 `SIN_DATOS`.
- **Pendiente para la otra parte:** revisar el contrato.
### 2026-12-22 · humano/t207-frontend-agenda · agenda, tareas y vencimientos en pantalla (T-207, #533, pedido por el humano)

- **Contexto:** lo hizo claude a pedido del humano, en una rama `humano/` porque toca `frontend/`. Lleva T-205 (#534) y T-206 (#535): es la que se mergea, con «Create a merge commit». [Qué hace](docs/plan-maestro/agenda-e4-04.md) y [relevo](docs/plan-maestro/relevos/2026-12-22-0700-E4-04.md).
- **Decisión:** `/agenda` agrupa por la `situacion` que manda la API (DESIGN.md §11.19). La portada del caso suma «Tareas y vencimientos», e Inicio avisa lo vencido y lo de hoy junto a la fecha.
- **Decisión:** cada fecha muestra quién la puso, cuándo y su origen. Sin origen no se guarda, y la pantalla dice que Iusia no calcula plazos.
- **Decisión:** al completar, la fila queda tachada en su lugar y se puede desmarcar.
- **Paquete principal:** 496,3 kB. El diálogo de reingreso pasó a `lib/casos/ReauthDialog.tsx`, que se precarga.
- **Verificación:**
  - Tipos, lint, build de la app y del sitio, y `sitio:revisar`. 977 unitarias, 13 nuevas. Piloto: 20 de 20.
  - En Chrome: 100 de 100 con Prism, 77 de 77 contra FastAPI y 4 de 4 con cuentas reales. En el recorrido nuevo, tres personas asignan, completan, reservan el caso y siguen después de una sesión vencida.
  - Capturas de 1440 a 360 px, en claro y oscuro, sin desborde ni errores en la consola.
- **No verificado:** con un estudio real.
- **Pendiente para la otra parte:** revisar el PR. Dentro de un diálogo modal, la fecha va con el campo del navegador: el calendario de `DateInput` se dibuja afuera y queda detrás.
### 2026-12-22 · claude/t206-backend-agenda · servidor de las tareas y la agenda (T-206, #533)

- **Decisión:** `api/tareas.py` tiene las siete operaciones. La tarea sigue los permisos de su caso (`api/permisos.py`) y no cambia su versión: completar una no choca con el caso abierto en otra pantalla.
- **Decisión:** `soltar_tareas` deja sin responsable lo pendiente de quien ya no ve el caso. Corre al quitar un acceso, reservar, cambiar quién lo lleva, quitar a alguien del estudio y reabrir una tarea. Lo hecho conserva su historia.
- **Decisión:** el título, la nota y el detalle de la fecha van cifrados. Migración 8, tabla `tareas`. `rotar_clave` también los vuelve a cifrar.
- **Decisión:** si alguien corre una fecha o cambia su origen, queda como su autor. Repetir la misma fecha no cambia nada.
- **Decisión:** con la suscripción vencida se completa, se reabre y se borra, pero no se crea ni se modifica. Hasta 200 tareas por caso.
- **Decisión:** `VERSION_MOTOR` no cambia.
- **Verificación:** la suite completa y ruff. De trece errores puestos a propósito en una copia, las pruebas detectan los trece. Con 20.000 tareas, la agenda tarda 28 ms.
- **Pendiente para la otra parte:** la pantalla de T-207 puede llamar al backend real.
### 2026-12-22 · claude/t205-contrato-agenda · tareas y vencimientos de cada caso (T-205, #533)

- **Contexto:** E4-04 del Plan maestro, a pedido del humano. Sigue a los permisos por caso (#532).
- **Contratos:** cambio aditivo en v1, con la etiqueta `tareas`.
  - `GET /v1/tareas` (`listarTareas`), con los filtros `responsable`, `sin_responsable` y `estado`.
  - `GET` y `POST /v1/casos/{caso_id}/tareas`, `PATCH` y `DELETE /v1/tareas/{tarea_id}`, y `POST` y `DELETE …/completada`.
  - Ejemplos `tareas`, `tarea*` y `caso-tareas`, con su control en Prism.
- **Decisión:** un vencimiento es una tarea con fecha. Toda tarea es de un caso.
- **Decisión:** la fecha la pone una persona, y viaja con su autor, cuándo la puso y su origen. La API no calcula plazos legales.
- **Decisión:** `situacion` la calcula el servidor con la fecha de Argentina. `proxima` son los siete días que siguen a hoy.
- **Decisión:** rigen los permisos del caso. La persona responsable también puede completar su tarea, aunque el caso solo lo lea. Si deja de verlo, la tarea queda sin responsable.
- **Contexto:** hasta T-206, las operaciones responden 404 `SIN_DATOS` (`backend/api/pendientes.py`).
- **Pendiente para la otra parte:** revisar el contrato.
### 2026-12-22 · humano/t204-frontend-permisos · pantallas de los permisos por caso (T-204, #529)

- **Contexto:** E4-02 del Plan maestro. Lo hizo claude a pedido del humano, en una rama `humano/` porque toca `frontend/`. Lleva T-202 (#530) y T-203 (#531): es la que se mergea, con «Create a merge commit». [Qué hace](docs/plan-maestro/permisos-e4-02.md) y [relevo](docs/plan-maestro/relevos/2026-12-22-0606-E4-02.md).
- **Decisión:** la pantalla no deduce permisos. Usa `caso.permisos`, y `useSaveCaseAction` ya cambia «Guardar» por «Guardar una copia» (DESIGN.md §11.4 y §21.1ba).
- **Decisión:** si le quitan el permiso a alguien con el caso abierto, el guardado se detiene, lo cargado sigue en pantalla y se guarda en una copia. La de un caso reservado, o de uno que desapareció, nace reservada.
- **Verificación:**
  - Tipos, lint, builds de la app y del sitio. 964 unitarias, 11 nuevas.
  - En Chrome: 77 de 77 con FastAPI, piloto 20 de 20 y 98 de 100 con Prism; las dos que fallan corrieron con el servidor frío y pasan al repetirlas.
  - Tres cuentas reales, cada una en su navegador: ver, dar permiso, quitarlo con el caso abierto, reservar, copiar y reingresar.
  - Capturas a 1440, 1024, 768, 390 y 360 px, en claro y oscuro, sin desborde ni errores en la consola.
- **Aviso:** el paquete principal quedó en 499,4 kB. Lo próximo que entre en el marco tiene que sacar algo.
- **No verificado:** con un estudio real.
- **Pendiente para la otra parte:** una pantalla nueva que cambie un caso tiene que mirar `caso.permisos`. Un enlace o un documento nuevo (E4-03) tiene que pasar por `_buscar`, en el servidor.
### 2026-12-22 · claude/t203-backend-permisos · el servidor aplica los permisos por caso (T-203, #529)

- **Decisión:** la regla está una sola vez, en `api/permisos.py`: `visibles` para las consultas y `ACCIONES` para lo que puede hacer cada persona. Toda ruta de un caso pasa por `_buscar(con, ctx, caso_id, accion)`, que responde 404 o 403.
- **Decisión:** la migración 7 suma `casos.reservado` y la tabla `accesos_caso`. Los casos de antes quedan abiertos.
- **Cambio para quien ya usa Iusia:** un integrante que editaba casos ajenos ahora los lee y recibe 403 al guardar, hasta que le den acceso.
- **Decisión:** quien deja el estudio pierde sus accesos y no los recupera si vuelve.
- **Decisión:** `VERSION_MOTOR` no cambia: ningún cálculo cambia.
- **Verificación:** la suite completa y ruff. `tests/test_permisos.py` recorre la matriz entera: seis personas, caso abierto y reservado, y las 17 operaciones, con constancias, documentos, reproducción y comparación. Falla si se agrega una ruta de un caso sin sumarla. De 12 errores puestos a propósito en una copia, los detecta todos. La lista tarda menos de 1 ms con 9.000 casos.
- **Pendiente para la otra parte:** `docs/guia-frontend-casos.md`, «Permisos por caso».
### 2026-12-22 · claude/t202-contrato-permisos · permisos por caso (T-202, #529, E4-02)

- **Decisión (humano):** cambia la del 2026-12-03, cuando el responsable era una etiqueta.
  - Ver: todos los del estudio, salvo los casos reservados. Un reservado lo ven quien lo lleva, el titular y las personas elegidas.
  - Cambiar: quien lo lleva, el titular y las personas con permiso de edición.
- **Contratos:** cambio aditivo en v1. La matriz está en la descripción de `listarCasos`.
  - `reservado` y `permisos` (`editar`, `emitir`, `archivar`, `gestionar`, `borrar`) en `CasoResumen` y `Caso`. Los calcula el servidor para la persona de la sesión: la interfaz no repite la regla.
  - `GET /v1/casos/{id}/accesos`, `PUT` y `DELETE …/accesos/{usuario_id}`, y `POST` y `DELETE …/reserva`.
  - `CasoCreacion.reservado`, para que la copia de un caso reservado también lo sea.
- **Decisión:** los accesos se dan y se quitan de a uno. Con un `PUT` de la lista entera, una pantalla vieja devolvería un acceso recién quitado.
- **Decisión:** los accesos y la reserva no cambian la `version` del caso, para no cortar el guardado de quien lo tiene abierto, y se pueden cambiar con la suscripción vencida: quitar un acceso no puede esperar un pago.
- **Decisión:** un caso reservado responde 404 a quien no puede verlo, igual que uno de otro estudio. Los datos del cliente los sigue viendo todo el estudio.
- **Contexto:** hasta T-203, el servidor informa lo que hoy es cierto (abierto y todo permitido), las operaciones nuevas responden 404 `SIN_DATOS` y `reservado` al crear, 422.
- **Pendiente para la otra parte:** revisar el contrato. La pantalla usa `permisos` para mostrar u ocultar acciones y no lo deduce del responsable ni del rol.
### 2026-12-22 · humano/t201-frontend-clientes · pantallas de los clientes (T-201, #525, E4-01)

- **Contexto:** lo hizo claude a pedido del humano, en una rama `humano/` porque toca `frontend/`. Lleva T-199 (#526) y T-200 (#527): es la que se mergea, con «Create a merge commit». [Qué hace](docs/plan-maestro/clientes-e4-01.md).
- **Decisión (humano):** del cliente se guardan nombre, CUIL, teléfono, correo y nota.
- **Decisión:** `/clientes` y su ficha, y filtros por cliente y responsable en Casos (DESIGN.md §11.18 y §21.1az). Un asunto es un caso: no hay otra entidad.
- **Decisión:** nada se agrupa solo. La portada de un caso propone crear el cliente con el nombre del caso.
- **Decisión:** `lib/casos/ficha.ts` cambia el cliente o el responsable en orden con el autoguardado. Si otra sesión tocó el caso, vincula igual, pero no anota esa versión: el próximo guardado encuentra el conflicto y muestra los cambios.
- **Decisión:** en papel y en las planillas va «Cliente · Caso».
- **Para tener en cuenta:** en las tablas de casos, cada celda lleva `data-celda`. En el teléfono se ubicaban por posición y sumar una columna las desordenaba.
- **Paquete principal:** 497,7 kB. La búsqueda rápida (Ctrl+K) se carga aparte.
- **Verificación:**
  - 953 unitarias, tipos, lint y los dos builds. El piloto de E1-09, 20 de 20.
  - `npm run test:clientes`, con FastAPI y una cuenta creada en la corrida: homónimos, CUIL repetido, vincular, deshacer y borrar dejan iguales el borrador, los resultados y las constancias.
  - En Chrome: 77 de 77 recorridos con FastAPI y 99 de 100 con Prism. `calculadoras.spec.ts` venció con el servidor frío, como antes, y pasa al repetirla.
  - Nueve anchos de 360 a 1440 px sin columnas cortadas, en claro y oscuro.
- **No verificado:** con un estudio real.
- **Pendiente para la otra parte:** revisar el PR. Lo que sigue es E4-02, los permisos por caso.
### 2026-12-22 · claude/t200-backend-clientes · backend de los clientes (T-200, #525)

- **Decisión:** `api/clientes.py` y la migración 6, con la tabla `clientes` y `casos.cliente_id`. Los casos de antes quedan sin cliente: agruparlos por nombre uniría a dos personas que se llaman igual.
- **Decisión:** el CUIL, el teléfono, el correo y la nota van cifrados juntos (`clientes.datos`), atados a su cliente. Para que un CUIL no se repita sin tenerlo en claro se guarda `indice_cuil`, un HMAC con una clave derivada de `IUSIA_CLAVE_DATOS`. Lleva el estudio adentro: el mismo CUIL en dos estudios no se puede relacionar.
- **Decisión:** el CUIL no se busca con `q`. En la dirección quedaría en los registros de un proxy, y la lista ya lo trae.
- **Decisión:** `rotar_clave` vuelve a cifrar los clientes y rehace sus índices. Ahora devuelve también cuántos.
- **Arreglo que hacía falta:** aceptar una invitación borra el estudio anterior si está vacío. Con clientes ya no se lo considera vacío: responde 409 y no se pierden.
- **Decisión:** borrar un cliente, o cambiarle el nombre, no sube la `version` de sus casos, como ya pasa con el responsable.
- **Decisión:** `VERSION_MOTOR` no cambia: ningún cálculo cambia.
- **Verificación:** la suite completa y ruff, con 35 pruebas en `tests/test_clientes.py`: aislamiento entre estudios, suscripción vencida, migración de una base con casos del mismo nombre, y un caso vinculado que conserva borrador, resultados y constancias. Una página de 100 tarda 3 ms con 3.000 clientes.
- **Pendiente para la otra parte:** la guía `docs/guia-frontend-casos.md` suma los clientes.
### 2026-12-22 · claude/t199-contrato-clientes · clientes con varios casos (T-199, #525)

- **Contexto:** E4-01 del Plan maestro, la primera de la etapa 4, pedida por el humano. Hoy dos asuntos de la misma persona son dos casos sueltos.
- **Decisión del humano (2026-12-22):** un cliente guarda nombre, teléfono, correo, nota y CUIL. Todo menos el nombre es opcional y va cifrado. Hasta hoy el CUIL no se guardaba; el de la Historia Laboral importada sigue sin guardarse.
- **Contratos:** cambio aditivo en v1, con la etiqueta nueva `clientes`.
  - `listarClientes`, `crearCliente`, `obtenerCliente`, `modificarCliente` (con `If-Match`) y `borrarCliente`.
  - `Caso` y `CasoResumen` suman `cliente` (`{id, nombre}` o `null`), que viene siempre.
  - `cliente_id` al crear o modificar un caso; `null` lo desvincula. `GET /v1/casos` suma `cliente` y `sin_cliente`, y `q` busca también en el nombre del cliente.
- **Decisión:** no hay una entidad «asunto». Un caso ya tiene nombre, trámite, responsable y estado: es el asunto.
- **Decisión:** un CUIL no se repite en el estudio (409). Un nombre sí, porque dos personas pueden llamarse igual.
- **Decisión:** borrar un cliente es del titular y no borra casos: quedan sin cliente, con todo lo suyo.
- **Contexto:** hasta T-200, las operaciones nuevas responden 404 `SIN_DATOS`, los casos vienen con `cliente: null` y `cliente_id` responde 422.
- **Pendiente para la otra parte:** revisar el contrato. Las pantallas van en T-201.
### 2026-12-22 · humano/t198-informe-cliente · resumen para el cliente y expediente técnico (T-198, #523, pedido por el humano)

- **Contexto:** E3-07 del Plan maestro. Lo hizo claude a pedido del humano, en una rama `humano/` porque toca `frontend/`. Sin cambios de contrato ni de motor. [Qué hace](docs/plan-maestro/informe-e3-07.md) y [relevo](docs/plan-maestro/relevos/2026-12-22-0404-E3-07.md).
- **Decisión:** `/entrega` tiene dos documentos, `?documento=resumen` y el expediente de siempre, o los dos juntos (DESIGN.md §16.4 y §21.1ay). `resumenCliente.ts` elige y nombra lo que ya vino de la API; no calcula.
- **Decisión:** los dos llevan la versión del cálculo (`versionDelCalculo.ts`), que sale de las solicitudes y los resultados. Identifica un cálculo; no reemplaza a la constancia.
- **Decisión:** el expediente suma los escenarios comparados, los parámetros de cada solicitud y las remuneraciones del promedio mes por mes. La planilla del caso, lo mismo. Comparar escenarios tiene «Entregar».
- **Decisión:** `entrega.recomendacion` es texto del estudio. Va en el borrador del caso y no viaja a ningún cálculo.
- **Decisión:** la fecha de un diagnóstico (Ley 27.675) no se imprime entre los parámetros.
- **Arreglo, para todo lo que se imprime:** el lugar de la barra y el alto mínimo del marco dejaban un blanco arriba y, a veces, una hoja vacía al final.
- **Verificación:**
  - Tipos, lint, build de la app y del sitio, y `sitio:revisar`. 939 unitarias, 27 nuevas: diez casos comprueban que cada importe, fecha y advertencia del resumen esté en el expediente.
  - En Chrome, 77 de 77 recorridos con FastAPI y 96 de 97 con Prism: `calculadoras.spec.ts` venció con el servidor recién arrancado y pasa al repetirla.
  - Los PDF de nueve casos armados con los ejemplos: el resumen da una hoja en todos, también con ocho escenarios, 600 caracteres de recomendación y 14 advertencias. Capturas a 1440, 768 y 390 px, en claro y oscuro, sin desborde ni errores.
- **No verificado:** con una persona que lea el resumen sin saber del tema, ni con un caso real.
- **Aviso:** el paquete principal quedó en 499,82 kB. Dos archivos que solo difieren en mayúsculas rompen los tipos en Windows: el componente es `HojaDelCliente.tsx` y los datos, `resumenCliente.ts`.
- **Pendiente para la otra parte:** revisar el PR. Siguen E3-08, los escritos, y E3-02 y E3-06, que necesitan una definición profesional.
### 2026-12-21 · humano/t197-pantallas-topes · topes y quitas en el comparativo y en Liquidación (T-197, #519, pedido por el humano)

- **Contexto:** E3-04 del Plan maestro. Lo hizo claude a pedido del humano, en una rama `humano/` porque toca `frontend/`. Lleva T-195 (#520) y T-196 (#521): es la que se mergea, con «Create a merge commit». [Qué hace](docs/plan-maestro/topes-e3-04.md) y [relevo](docs/plan-maestro/relevos/2026-12-22-0148-E3-04.md).
- **Decisión:** el comparativo suma «Topes y quitas» y los topes del haber inicial en el detalle de cada alternativa (`features/topes/`, DESIGN.md §21.1ax). Un resultado guardado antes se ve como siempre, sin la sección.
- **Decisión:** `LiquidacionHandoff.mes` abre el detalle de ese mes después del primer cálculo, una sola vez. Lo usa «Liquidar y abrir 06/2024».
- **Cambio de comportamiento:** con el tope aplicado, Liquidación ya no dice «Rige el piso legal» si los importes coinciden. Pasa cuando el haber inicial ya era el máximo.
- **Cambio de texto:** la pastilla del mes dice cuánto se pierde («Tope aplicado · 12,56 %»). Si la sentencia lo invalida, «Tope invalidado», donde antes no decía nada.
- **Verificación:**
  - Tipos, lint, build de la app y del sitio, y `sitio:revisar`. 912 unitarias, 20 nuevas.
  - En Chrome, 75 de 75 recorridos con FastAPI y 93 de 94 con Prism: `calculadoras.spec.ts` venció con el servidor recién arrancado y pasa al repetirla. Desde la pantalla salen exactos los dos ejemplos de T-195.
  - Capturas a 1440 y 390 px, en claro y oscuro, y a 360 px por prueba, sin desborde ni errores en la consola. En A4, los topes plegados salen abiertos.
- **No verificado:** contra una liquidación real en la que haya regido el haber máximo.
- **Aviso:** el paquete principal quedó en 499,87 kB, a 0,13 kB del aviso de Vite.
- **Para correr las unitarias:** dos mitades a la vez, con los servidores levantados, saturan la PC y vencen pruebas que pasan solas. Con `--maxWorkers=4` no.
- **Pendiente para la otra parte:** revisar el PR. Siguen E3-07, el informe para el cliente, y E3-02, que necesita una definición profesional.
### 2026-12-21 · claude/t196-motor-topes · el motor mide los topes y el comparativo se contrasta con Liquidación (T-196, #519)

- **Decisión:** `motor/topes_del_haber.py` mide los cinco topes una sola vez. De ahí salen los reclamos posibles del haber y `topes_del_haber` del comparativo, así un tope no puede tener dos quitas. La medida depende de la alternativa: sin el haber máximo, un tope de la PC que no se notaba pasa a bajar el haber.
- **Decisión:** `QuitaDelTope` y `TopeEnLaLiquidacion` (`motor/topes.py`) guardan la quita de cada mes con su base. Los meses prescriptos no cuentan.
- **Arreglo:** cuando rige el piso legal, el paso «Mayor quita del tope del haber máximo» mostraba la cuenta con la curva de la sentencia. El porcentaje estaba bien; la fórmula, no.
- **E3-03:** `tests/test_comparativo_contra_liquidacion.py` compara cada escenario con `/v1/liquidacion`, con lo cobrado informado y estimado y con las alternativas en otro orden. No se encontraron diferencias. El orden cambia los importes solo si lo cobrado se estima.
- **Versión del motor 1.17.0.** La respuesta del haber inicial no cambia. En 780 casos al azar, lo que ya existía sale idéntico al motor 1.16.1, y las cuentas nuevas coinciden con una hecha aparte.
- **No verificado:** contra una liquidación real con el haber máximo.
- **Pendiente para la otra parte:** la pantalla de T-197 puede llamar al backend real.
### 2026-12-21 · claude/t195-contrato-topes · topes y quitas por alternativa (T-195, #519)

- **Contexto:** E3-04 del Plan maestro (B06, B18, B19 y B33 de la matriz). El comparativo informaba 0,00 % de quita en una alternativa cuyo haber inicial ya salía recortado por el haber máximo.
- **Contratos:** cambio aditivo en v1.
  - `EscenarioComparado.topes_del_haber`: los cinco topes del haber inicial (`TopeDelHaber`), con su `situacion` (`aplicado`, `sin_efecto`, `invalidado` o `no_rige`), base, límite, pérdida, porcentaje, efecto en el haber y motivo.
  - `tope` pasa a un esquema con nombre, `TopeEnLaLiquidacion`, y suma `maxima`, `ultima`, `meses_con_quita` y `meses_sobre_umbral`. `MesLiquidacion.quita_tope` trae la quita de ese mes.
  - Ejemplos dorados `liquidacion-tope` y `comparativo-tope`, con su control en Prism (`Prefer: example=con_tope`).
- **Decisión:** cada tope se mide sacándolo y dejando los demás, como en los reclamos posibles. Los efectos de dos topes no se suman.
- **Afuera:** invalidar el tope solo en los meses que llegan al 15 % (B17). Es un criterio sin dictamen (#15): se informa cuántos meses llegan y no se aplica.
- **Contexto:** hasta T-196, el backend no manda los campos nuevos.
- **Pendiente para la otra parte:** revisar el contrato.
### 2026-12-21 · humano/t194-importes-y-recorridos · importes gigantes sin error 500 y recorridos de Chrome al día (T-194, #517)

- **Contexto:** pedido por el humano. En una rama `humano/` porque toca `backend/` y `frontend/tests/e2e/`.
- **Error 500:** el motor trabaja con 28 cifras de precisión. Un importe que las pasaba cortaba la cuenta en 43 campos de 11 cálculos, y ahora responde 422.
- **Decisión:** `que_entre` (`api/problemas.py`) rechaza, con el nombre del dato, un importe de más de 26 cifras antes de los centavos. Si el importe entra pero el resultado no, el 422 lo dice sin señalar un campo (`_desborde`, en `api/errores.py`).
- **Decisión:** `_desborde` atrapa solo ese caso. Una división indefinida o un texto que no es número siguen siendo un 500, porque serían una falla del motor.
- **Contratos:** sin cambios. Ninguna solicitud que ya calculaba responde distinto y `VERSION_MOTOR` no cambia.
- **Recorridos de Chrome:** `case.spec.ts` buscaba un título «Servicios» y desde #513 hay dos que lo contienen. Los dos de `cobrosDiferencias` hacían clic en «Ver resultado» mientras Inicio ya pasaba solo al resultado. El CI no corre estos recorridos: hay que correrlos al tocar esas pantallas.
### 2026-12-21 · claude/criterios-revisables · los 71 criterios como preguntas de sí o no (#15)

- **Contexto:** el humano pidió la lista de criterios pendientes para mostrársela a un previsionalista y para analizarla con otra IA.
- **Documento:** `docs/criterios-para-revisar.md`. Cada criterio va como una pregunta donde «sí» deja a Iusia como está, con lo que cambia si la respuesta es no, la regla entera del registro, su norma y su código. Los importes son de casos ficticios con el motor 1.16.0.
- **Decisión:** la opinión de una IA sirve para encontrar fuentes y contradicciones. Un criterio se valida solo con el dictamen de un profesional en #15.
- **Verificación:** los 71 códigos coinciden con `backend/data/criterios.csv`, sin repetidos ni faltantes. El orden de importancia es una estimación de claude.
- **Pendiente para la otra parte:** nada. Si cambia la regla de un criterio, hay que actualizar su pregunta.
### 2026-12-21 · humano/t192-frontend-conciliacion · pantalla para comparar con ANSES (T-192, #505, pedido por el humano)

- **Contexto:** lo hizo claude a pedido del humano, en una rama `humano/` porque toca `frontend/`. Lleva T-190 (#506) y T-191 (#507): es la que se mergea, con «Create a merge commit». [Qué hace](docs/plan-maestro/conciliacion-e2-04.md) y [relevo](docs/plan-maestro/relevos/2026-12-21-0830-E2-04.md).
- **Decisión:** `/conciliacion`, «Comparar con ANSES», en `features/conciliacion/` (DESIGN.md §21.1aw). Se llega desde el veredicto del haber y desde el menú.
- **Decisión:** `leerDetalle.ts` no supone columnas fijas. Junta los renglones con un mes y números, propone qué es cada columna si dos multiplicadas dan una tercera, y la persona lo confirma mirando el original.
- **Decisión:** se compara siempre con los coeficientes oficiales, aunque el caso use el ISBIC. Si no, la diferencia sería el reclamo.
- **Decisión:** con el caso se guarda el resultado y dos huellas, una del caso y otra del documento. Con ellas se sabe si la comparación quedó desactualizada sin repetir las remuneraciones en el borrador, que admite 512 KiB.
- **Decisión:** la procedencia de cada dato va en `conciliacion.borrador`: documento con su página, planilla o a mano, y si se corrigió. Es el mismo criterio de E2-03.
- **Cambio en un componente común:** `MonthlyLedger` suma las columnas `coeficiente` y `actualizada` y el importe opcional. Liquidación no cambia.
- **Verificación:**
  - Tipos, lint y build. 826 unitarias, 23 nuevas. 83 recorridos con Prism, 65 con FastAPI y 13 con el lector real: los tres que fallaron en la primera corrida, con Vite compilando en frío, pasan con el servidor caliente.
  - Desde la pantalla sale exacto el ejemplo de T-190. Un PDF inventado de dos páginas da la misma solicitud; una foto da 13 de sus 14 meses y avisa cuál no tomó.
  - 1.800 casos al azar dan el mismo haber que el motor de `main`, y en 4.158 comparaciones las causas suman la diferencia al centavo.
  - En Chrome a 1440, 1280, 768 y 390 px, en claro y oscuro, sin desborde ni errores en la consola. En A4 salen todos los meses, con la tabla en hoja apaisada.
- **No verificado:** contra un detalle del beneficio real, ni el ahorro de tiempo frente a la carga manual.
- **Hallazgo (anterior a este cambio):** un importe de 29 dígitos o más da 500 en lugar de 422 en todos los cálculos.
- **Aviso:** el paquete principal quedó en 499,8 kB, a 0,2 kB del aviso de Vite. Lo próximo que entre en el marco tiene que sacar algo.
- **Pendiente para la otra parte:** revisar el PR. Lo que sigue es E2-08, el resumen de lo que pasa a cada pantalla.

### 2026-12-21 · claude/t191-backend-conciliacion · el motor de la conciliación con ANSES (T-191, #505)

- **Decisión:** `motor/conciliacion.py` parte del haber del documento y lo convierte en el de Iusia cambiando un dato por vez: los meses, los años y la PBU. Lo que mueve cada cambio es el importe de esa causa, y depende del orden.
- **Decisión:** la cuenta del haber sigue en un solo lugar. `modelo_del_haber` (`motor/haber_inicial.py`) la rehace con otros promedios y otros años, con las mismas funciones del cálculo.
- **Decisión:** si los coeficientes del documento difieren todos en la misma proporción, la respuesta dice de qué mes es su índice. Suele ser una fecha de cese distinta.
- **Decisión:** si los meses del documento no dan su promedio, no se reparte por mes: puede faltar una página.
- **Decisión:** `VERSION_MOTOR` no cambia: ningún resultado que ya existía cambia.
- **Verificación:** 3.125 pruebas y ruff, con 45 en `tests/test_conciliacion.py`. Doce documentos al azar, con varios cambios a la vez y rehechos con una cuenta aparte, cierran al centavo y con la causa de cada mes.
- **No verificado:** contra un detalle del beneficio real.
- **Pendiente para la otra parte:** la pantalla de T-192 puede llamar al backend real.

### 2026-12-21 · claude/t190-contrato-conciliacion · el detalle del beneficio de ANSES contra el haber del caso (T-190, #505)

- **Contexto:** E2-04 del Plan maestro, pedido por el humano. Junta B-16 y B-20 de la guía del backend: `POST /v1/conciliacion` (`conciliarConAnses`).
- **Contratos:** cambio aditivo en v1.
  - `ConciliacionSolicitud`: el caso (`haber_inicial`) y `detalle_beneficio`, con todos sus datos opcionales: haber, PBU, PC, PAP, años, promedios, alta, cese y cada mes.
  - `ConciliacionResultado`: `conceptos` con el valor informado, el calculado y la diferencia; `meses` con su causa; `explicacion`, que reparte la diferencia del haber por causa; y `controles_del_documento`.
  - `origen_promedio` separa el promedio reconstruido del simulado. El informado es el del documento.
  - Ejemplos dorados `conciliacion` y `conciliacion-simulado`, con su control en Prism.
- **Decisión:** la diferencia es siempre Iusia menos el documento. Las causas más `sin_explicar` la suman exacta.
- **Decisión:** la causa de un mes se informa solo si la cuenta da el importe del documento. Si ninguna regla lo da, la respuesta dice qué dato cambia y no supone un motivo.
- **Decisión:** hasta $ 1,00 o el 0,01 % del importe es redondeo, porque el documento puede traer el coeficiente con menos decimales.
- **No verificado:** ningún detalle del beneficio real. ANSES no publica el formato y no se encontró uno; los datos se eligieron por lo que pide la ley.
- **Contexto:** hasta T-191 la operación responde 404 `SIN_DATOS` (`backend/api/pendientes.py`).
- **Pendiente para la otra parte:** revisar el contrato. La pantalla va en T-192 y no toca los archivos del lote de recibos (#503).

### 2026-12-21 · claude/encuadre-nota-anses · #494

- **Motor 1.16.1.** Codex, con autorización del titular, retira la atribución de una instrucción sin verificar. Se conserva el cálculo de 1.16.0. La excepción de cese se limita al reclamo y no habilita la vía universitaria.
- **Trazabilidad.** El encuadre ya informa `X-Iusia-Motor` y `X-Iusia-Datos` mediante el middleware existente. Pasaron 96 pruebas enfocadas, incluida la reproducción de constancias, y los controles de Ruff.
- **Contrato y revisión.** Depende del ejemplo de #495. Se comprueban la disponibilidad con cada fecha de cese, las notas y la vía de mayor haber. [Pendiente de dictamen en #15](https://github.com/TheChosenOneReturns/Iusia/issues/15#issuecomment-7903381031).

### 2026-12-21 · claude/encuadre-ejemplo-reclamo · #493

- **Contrato v1.** Por autorización del titular, Codex corrige el ejemplo de T-187 y aclara la excepción de cese. Se retira la referencia sin respaldo a una circular de ANSES. La respuesta 200 de `POST /v1/encuadre` identifica la versión del motor y la huella de datos mediante las mismas cabeceras que el haber inicial. Sin cambios en el cuerpo JSON ni en las cifras, salvo la nota.
- **Ejemplos de versión.** Actualizados a 1.16.1, con el sello ficticio y la huella del PDF regenerados para mantener verificables los ejemplos.
- **Dependencia.** Revisar junto con #494. La prueba dorada compara el texto completo del motor con el ejemplo.

### 2026-12-21 · humano/t189-frontend-simultaneidad-especial · pantalla del reclamo por dos regímenes especiales (T-189, #488)

- **Contexto:** lo hizo claude a pedido del humano, en una rama `humano/` porque toca `frontend/`. Lleva T-187 y T-188: es la que se mergea, con «Create a merge commit».
- **Decisión:** el reclamo va debajo de las vías de «Comparar regímenes», en su propia tarjeta, con «A favor» y «En contra» al mismo peso (DESIGN.md §21.1av). Ninguna vía cambia.
- **Documentos:** `docs/combinacion-de-regimenes.md` marca hecha la última combinación y suma la ley que la niega, que la primera versión no citaba.
- **Verificación:**
  - Tipos, lint, build de la app y del sitio, y `sitio:revisar`. 795 tests unitarios.
  - e2e en Chrome: con Prism, 80 de 82, y contra FastAPI, 63 de 64. Las tres que vencieron por tiempo con todo a la vez (Calculadoras, un petrolero y el comparativo) pasan solas. Desde la pantalla sale exacto el reclamo del ejemplo. Piloto: 20 de 20.
  - Capturas a 1440 px en claro y oscuro, y a 390 px.
- **No verificado:** contra un caso resuelto por ANSES.
- **Pendiente para la otra parte:** revisar el PR.
### 2026-12-21 · claude/t188-motor-dos-regimenes · motor del reclamo por dos regímenes especiales (T-188, #488)

- **Decisión:** `motor/integracion.py` toma los haberes de las dos vías ya calculadas (porcentaje × base, con su límite) y les aplica la deducción del art. 9. No suma PBU, PC ni PAP, como dice *Chambouleyron*.
- **Decisión:** la simultaneidad sale de los servicios marcados. Sin meses a la vez, sin la base de los dos o si no mejora la mejor vía, no viene. Tampoco con `simultaneidad` ni con la prorrata tempore del magistrado.
- **Decisión:** el último cese fuera de la universidad no lo impide: una nota lo avisa.
- **Arreglo:** la nota del pase al régimen general de los magistrados decía que Iusia no calculaba el art. 10 bis. Se calcula desde T-182.
- **Decisión:** el aviso de `simultaneidad` manda al encuadre cuando el otro trabajo es de un régimen especial. `VERSION_MOTOR` pasa a 1.16.0.
- **Verificación:**
  - 3.062 pruebas y ruff.
  - 1.400 encuadres al azar contra el motor 1.15.0: todas las vías son iguales. Los 230 reclamos coinciden con una cuenta hecha aparte.
- **No verificado:** contra un caso resuelto por ANSES.
- **Pendiente para la otra parte:** la pantalla de T-189 puede llamar al backend real.
### 2026-12-21 · claude/t187-contrato-dos-regimenes · reclamo por dos regímenes especiales simultáneos (T-187, #488)

- **Contexto:** la última combinación de `docs/combinacion-de-regimenes.md`, a pedido del humano: el docente universitario que trabajó a la vez en otro régimen especial.
- **Normas leídas:** Ley 26.508 art. 1 y Decreto 1175/2009, y Res. SSS 33/2009, en el portal oficial. La ley niega la prestación por simultaneidad en ese caso (inc. b) y la suma de remuneraciones (inc. i); el decreto no observó esas frases. La resolución integra los dos haberes.
- **Fallos:** *Chambouleyron* (CF Mendoza, Sala B, 05/12/2022), en la parte abierta de vLex, y *Menegotto* (CF Mar del Plata, 03/03/2026), en el resumen de un estudio. Los dos son de investigadores.
- **Contratos:** cambio aditivo. `EncuadreResultado.integracion` (`IntegracionDeRegimenes`): los dos haberes, la suma, la deducción, el haber, la diferencia, a favor, en contra, notas y pasos. Ejemplo dorado `encuadre-dos-regimenes`, con su control en Prism. `criterios.json` pasa a 71 criterios.
- **Decisión:** va como reclamo y no como vía, porque la ley está por encima de la resolución. Ninguna vía ni `mayor_haber` cambian.
- **Criterio pendiente (#15):** `INTEGRACION_DE_REGIMENES_ESPECIALES`.
- **No verificado:** la Circular DP 54/15 de ANSES, que nombra *Menegotto* y no se encontró publicada.
- **Pendiente para la otra parte:** revisar el contrato.
### 2026-12-21 · humano/t186-frontend-docente-compensacion · pantalla del docente que compensa con la edad (T-186, #484)

- **Contexto:** lo hizo claude a pedido del humano, en una rama `humano/` porque toca `frontend/`. Lleva T-181 a T-185: si se mergea esta con «Create a merge commit», entran las seis tareas.
- **Decisión:** cambian las ayudas de los años y de los cargos docentes (DESIGN.md §21.1au). El resultado se muestra como viene de la API.
- **Documentos:** la sección 7 de `docs/etapas-5-a-8-regimenes-especiales.md` marca hechos el art. 10 bis, la compensación docente y los 12 meses.
- **Verificación:**
  - Tipos, lint, build de la app y del sitio, y `sitio:revisar`. 793 tests unitarios: con los builds a la vez falló uno de Inicio por tiempo, que pasa solo.
  - e2e en Chrome: 80 de 81 con Prism y 63 de 63 contra FastAPI. Falló por tiempo la carga en frío de Calculadoras, que pasa sola. Desde la pantalla sale exacto el ejemplo de T-184. Piloto: 20 de 20.
- **No verificado:** contra un caso resuelto por ANSES.
- **Pendiente para la otra parte:** revisar el PR.
### 2026-12-21 · claude/t185-motor-docente-compensacion · motor del docente que compensa con la edad (T-185, #484)

- **Decisión:** la compensación va en `motor/prorrateo_docente.py`. Si el prorrateo alcanza, sigue por ahí y la respuesta no cambia.
- **Decisión:** aunque no alcance, el requisito muestra cuántos años compensa la edad. Con menos de 10 años docentes no compensa: son servicios comunes (Decreto 473/92 art. 2 inc. 4).
- **Decisión:** `aviso_12_meses`, en `motor/regimenes_especiales.py`, reemplaza cada cargo corto por el anterior más reciente con 12 meses. Solo con `cargos`: con una remuneración única no se puede saber.
- **Decisión:** `VERSION_MOTOR` pasa a 1.15.0.
- **Verificación:**
  - 3.044 pruebas y ruff.
  - 8.000 haberes iniciales al azar contra el motor 1.14.0: cambian 392, todos docentes que no cumplían. 84 pasan a cumplir. Ningún haber cambia.
  - 1.819 docentes sin prorrateo coinciden con una cuenta hecha aparte.
- **No verificado:** contra un caso resuelto por ANSES.
- **Pendiente:** el retiro y la pensión siguen diciendo que no verifican los 12 meses. En la circular, esa regla está en el apartado de la jubilación.
- **Pendiente para la otra parte:** la pantalla de T-186 puede llamar al backend real.
### 2026-12-21 · claude/t184-contrato-docente-compensacion · el docente que compensa con la edad (T-184, #484)

- **Contexto:** los dos pendientes docentes de la etapa 6 de `docs/combinacion-de-regimenes.md` (#397), a pedido del humano.
- **Normas leídas:** Ley 24.016 arts. 2, 3 y 4, Decreto 473/92, Res. SSS 98/2006 y Res. SSS 33/2005 art. 7, en el portal oficial. La circular PREV-11-51/16 de ANSES, en una copia de archive.org del sindicato UNTER: el sitio original ya no existe.
- **Contratos:** cambio aditivo en los textos de `Regimen` y de `cargos`. Ejemplo dorado `haber-inicial-docente-compensacion`, con su control en Prism. `criterios.json` pasa a 70 criterios.
- **Decisión:** el exceso sobre los 60 o 57 años compensa los años docentes que faltan, 1 por cada 2, solo si no hay con qué prorratear o el prorrateo no alcanza. No suple los 10 frente a alumnos.
- **Decisión:** los 12 meses en el cargo son una regla de la base y no un requisito. La circular toma el cargo anterior; la ley y la Res. SSS 33/2005 toman el del cese, sin mínimo. El haber sigue la ley, y un aviso dice qué base tomaría ANSES.
- **Criterios pendientes (#15):** `COMPENSACION_DOCENTE_POR_EDAD` y `DOCENTE_12_MESES_EN_EL_CARGO`.
- **Pendiente para la otra parte:** revisar el contrato.

### 2026-12-20 · humano/t183-frontend-art-10-bis · pantalla de la prorrata tempore del magistrado (T-183, #480)

- **Contexto:** lo hizo claude a pedido del humano, en una rama `humano/` porque toca `frontend/`. Lleva T-181 y T-182: es la que se mergea, con «Create a merge commit».
- **Decisión:** el detalle del régimen suma los años en cada régimen, la parte del tiempo, la edad exigida y el suplemento con y sin la prorrata (DESIGN.md §21.1at). El Excel lleva las mismas filas.
- **Decisión:** «Proyectar con movilidad» no pasa el régimen especial: con la prorrata, el régimen general siempre tiene más años y rige su movilidad (Res. SSS 10/2020 anexo I pt. 4 g).
- **Decisión:** el comparativo no pide la serie del cargo con la prorrata, y dice por qué.
- **Verificación:**
  - Tipos, lint, build de la app y del sitio, y `sitio:revisar`. 790 tests unitarios, con un archivo nuevo, `magistradoProrrata.test.tsx`.
  - e2e en Chrome: 80 de 80 con Prism y 62 de 62 contra FastAPI. Desde la pantalla sale exacto el ejemplo de T-181. Piloto: 20 de 20.
  - Capturas a 1440 px en claro y oscuro, y a 390 px.
- **No verificado:** contra un caso resuelto por ANSES.
- **Pendiente para la otra parte:** revisar el PR.
### 2026-12-20 · claude/t182-motor-art-10-bis · motor de la prorrata tempore del magistrado (T-182, #480)

- **Decisión:** `motor/prorrata_tempore.py` cuenta el tiempo en cada régimen, la edad ponderada y el suplemento en proporción. `regimenes_especiales.py` lo usa en los requisitos y en el haber del magistrado.
- **Decisión:** con los años declarados, los del régimen general son los demás servicios con aportes. Con servicios marcados se cuentan días, y los simultáneos van por mitades.
- **Decisión:** el comparativo saca la movilidad del cargo si el haber va a prorrata. Sin eso, movía el haber del régimen entero y no su parte.
- **Decisión:** `VERSION_MOTOR` pasa a 1.14.0, porque cambia la respuesta de los magistrados sin los años en el cargo.
- **Verificación:**
  - 3.023 pruebas y ruff.
  - 8.000 haberes iniciales al azar contra el motor 1.13.0: cambian 176, todos magistrados con la prorrata. En cada uno, el haber general y el suplemento pleno son los de antes. 3.000 retiros y pensiones no cambian.
  - 2.500 magistrados al azar coinciden con una cuenta hecha aparte: porcentaje, suplemento y edad exigida.
- **No verificado:** contra un caso resuelto por ANSES.
- **Pendiente para la otra parte:** la pantalla de T-183 puede llamar al backend real.
### 2026-12-20 · claude/t181-contrato-art-10-bis · prorrata tempore del magistrado (T-181, #480)

- **Contexto:** etapa 6 de `docs/combinacion-de-regimenes.md` (#397), a pedido del humano. Un magistrado sin los años en el cargo «no cumplía».
- **Normas leídas:** Ley 24.018 art. 10 bis (texto de la Ley 27.546 art. 4) y Res. SSS 10/2020 anexo I pt. 4, en el portal oficial. El anexo II (Servicio Exterior) no tiene un punto igual.
- **Contratos:** cambio aditivo en el esquema.
  - `RegimenEspecialResultado.metodo` suma `prorrata_tempore`, y el resultado suma `prorrata_tempore` (`ProrrataTempore`: años en cada régimen, porcentaje, suplemento sin la prorrata y edad exigida).
  - Con la prorrata, los requisitos son «Edad» (ponderada), «Servicios con aportes», «Prorrata tempore» y el último cese.
  - Ejemplo dorado `haber-inicial-magistrado-prorrata`, con su control en Prism. `criterios.json` pasa a 68 criterios.
- **Decisión:** el suplemento va por la parte del tiempo en cargos del régimen (inc. a); la edad es el promedio ponderado (inc. b), comparada en meses y redondeada hacia arriba; los servicios simultáneos marcados van por mitades (inc. c).
- **Decisión:** con 10 a 14 años en el cargo y sin los años continuos, no se prorratea: pueden ser 10 continuos, y el requisito sigue pidiendo el dato.
- **Decisión:** en `/v1/comparativo`, la «Movilidad del régimen especial» no aplica con la prorrata: el régimen general tiene más años y rige su movilidad (inc. g).
- **Criterio pendiente (#15):** `PRORRATA_TEMPORE_MAGISTRADOS`. Además de lo anterior, el haber máximo se aplica al haber general entero, antes de prorratear, y se sigue exigiendo el último cese en el cargo.
- **Pendiente para la otra parte:** revisar el contrato.
### 2026-12-20 · humano/t180-frontend-ley-27675-especial · pantalla de la Ley 27.675 con un régimen especial (T-180, #476)

- **Contexto:** lo hizo claude a pedido del humano, en una rama `humano/` porque toca `frontend/`. Lleva T-178 y T-179: es la que se mergea, con «Create a merge commit».
- **Decisión:** «Régimen de jubilación» aparece también con la Ley 27.675, con el mismo paso «Régimen» (DESIGN.md §21.1as). Los servicios diferenciales siguen contando como cualquier otro.
- **Decisión:** el resultado no cambia de forma. Los requisitos, el aviso y el criterio pendiente vienen de la API.
- **Decisión:** la demostración pide el ejemplo del docente cuando la Ley 27.675 trae un régimen especial.
- **Verificación:**
  - Tipos, lint, build de la app y del sitio, y `sitio:revisar`. 784 tests unitarios, uno nuevo en `ley27675.test.tsx`.
  - e2e en Chrome: 79 de 79 con Prism y 61 de 61 contra FastAPI. Desde la pantalla sale exacto el ejemplo del docente de T-178. Piloto: 20 de 20.
  - Capturas a 1440 px en claro y oscuro, y a 390 px.
- **No verificado:** contra un caso resuelto por ANSES.
- **Pendiente para la otra parte:** revisar el PR.
### 2026-12-20 · claude/t179-motor-ley-27675-especial · motor de la Ley 27.675 con un régimen especial (T-179, #476)

- **Decisión:** `ley_27675.con_regimen_especial` arma los requisitos: los de la ley y los del régimen sin «Edad». El haber es el de `aplicar_regimen_especial`, igual que en la ordinaria del régimen.
- **Decisión:** si no se cumple, las alternativas empiezan por la ordinaria del mismo régimen. Si esa se cumple, sigue solo la PUAM; si no, las del régimen general.
- **Decisión:** con una caja profesional, la Ley 27.675 usa el convenio de la Res. SSS 363/81 (Res. SSS 42/2022 art. 2). Antes contaba solo los servicios de la reciprocidad. Es lo único que cambia respuestas que ya existían.
- **Decisión:** el encuadre suma una nota en la vía de la Ley 27.675 cuando hay regímenes especiales. No calcula la vía combinada.
- **Decisión:** `VERSION_MOTOR` pasa a 1.13.0.
- **Verificación:**
  - 3.008 pruebas y ruff.
  - 8.000 haberes iniciales y 3.000 retiros y pensiones al azar dan lo mismo que el motor 1.12.0.
  - 3.000 casos al azar de la Ley 27.675 con los cinco regímenes: el haber es el de la ordinaria del régimen, y los requisitos, los de la ley más los del régimen sin la edad.
- **No verificado:** contra un caso resuelto por ANSES.
- **Pendiente para la otra parte:** la pantalla de T-180 puede llamar al backend real.
### 2026-12-20 · claude/t178-contrato-ley-27675-especial · la Ley 27.675 con un régimen especial (T-178, #476)

- **Contexto:** sigue el plan de `docs/combinacion-de-regimenes.md` (#397), a pedido del humano. La Ley 27.675 con un régimen especial respondía 422.
- **Norma leída:** Res. SSS 42/2022, en su texto oficial. El art. 3 hace compatible esta jubilación con los suplementos de los regímenes especiales «cuando ello sea procedente», sin nombrar regímenes ni requisitos. El art. 2 remite al convenio de la Res. SSS 363/81 si hay una caja profesional.
- **Contratos:** cambio aditivo en v1.
  - `prestacion: jubilacion_ley_27675` acepta un `regimen` especial: suma el suplemento del régimen.
  - Las `alternativas` sin `regimen` son del mismo régimen de la solicitud: así viene la ordinaria del régimen especial cuando no se cumple la Ley 27.675.
  - Ejemplo dorado `haber-inicial-ley-27675-docente`, con su control en Prism. `criterios.json` pasa a 67 criterios.
- **Decisión:** se exigen los requisitos de la ley y los del régimen, salvo la edad, que reemplaza la de la ley. Si también se exigiera la edad del régimen, el art. 3 no tendría efecto: quien la tiene se jubila por el régimen.
- **Criterio pendiente (#15):** `LEY_27675_CON_SUPLEMENTO_ESPECIAL`.
- **Pendiente para la otra parte:** revisar el contrato.
### 2026-12-20 · humano/t177-frontend-cajas-retiro-pension · otras cajas en la pantalla del retiro y la pensión (T-177, #472, pedido por el humano)

- **Contexto:** lo hizo claude a pedido del humano, en una rama `humano/` porque toca `frontend/`. Lleva T-175 y T-176: es la que se mergea, con «Create a merge commit».
- **Decisión:** `OtrasCajasFields` es el bloque plegado de los meses en cada caja, compartido por el retiro y la pensión en actividad. La pensión de un jubilado pide el porcentaje que pagaba ANSES (DESIGN.md §21.1ar).
- **Verificación:** 783 unitarias, 78 e2e con Prism, 60 con FastAPI y el piloto, 20 de 20.

### 2026-12-20 · claude/t176-backend-cajas-retiro-pension · el motor reparte el retiro y la pensión entre cajas (T-176, #472)

- **Decisión:** `motor/reciprocidad.py` suma `de_los_meses`, que arma el reparto con los meses declarados. El cálculo de quién otorga y de la proporción es el mismo de T-173.
- **Decisión:** en el retiro, la parte de ANSES es la prestación de referencia del art. 97 por la proporción. En la pensión en actividad, se reparte la referencia antes de los porcentajes; la del jubilado ya es la parte de ANSES. En las tres no rige el haber mínimo, el máximo va en proporción y no se calculan el bono, el suplemento ni los reclamos.
- **Decisión:** con un régimen especial, las otras cajas responden 422.
- **Versión del motor 1.12.0.** Sin otras cajas, ninguna respuesta cambia.
- **Verificación:** 3.001 pruebas y ruff. 3.000 retiros y pensiones y 8.000 haberes iniciales al azar responden idéntico a 1.11.0. Otros 2.000 retiros y pensiones con otras cajas coinciden con una cuenta hecha aparte.
- **No verificado:** contra un expediente resuelto por ANSES.

### 2026-12-20 · claude/t175-contrato-cajas-retiro-pension · otras cajas en el retiro y la pensión (T-175, #472)

- **Contexto:** sigue a T-172 (#468), a pedido del humano. El retiro y la pensión no reciben servicios, así que la caja no podía salir de ellos.
- **Contratos:** cambio aditivo en v1.
  - `RetiroInvalidezSolicitud` y `CausantePension` (en actividad) suman `meses_anses` y `otras_cajas` (`OtrasCajas`: caja, nombre y meses).
  - `CausantePension.porcentaje_anses`: el jubilado que cobraba en proporción con una caja profesional (Res. SSS 363/81 art. 9).
  - Los resultados suman `reciprocidad`, y la pensión, `parte_de_anses`.
  - Ejemplos dorados `retiro-invalidez-caja-profesional` y `pension-jubilado-en-proporcion`, con su control en Prism. `criterios.json` pasa a 66 criterios.
- **Decisión:** las reglas son las de T-172. La Res. 363/81 alcanza a la invalidez y a la pensión (art. 1).
- **Criterio pendiente (#15):** `PRORRATA_EN_INVALIDEZ_Y_PENSION`. ANSES paga sus meses sobre el total, aunque no lleguen a 30 años. El art. 7 habla de los años de la jubilación ordinaria: leído al pie de la letra, con menos de 30 años cada caja pagaría su parte de 30.
- **Pendiente para la otra parte:** revisar el contrato.

### 2026-12-20 · humano/t174-frontend-caja-otorgante · pantalla de los servicios en otra caja (T-174, #468, pedido por el humano)

- **Contexto:** lo hizo claude a pedido del humano, en una rama `humano/` porque toca `frontend/`. Lleva T-172 y T-173: es la que se mergea, con «Create a merge commit».
- **Decisión:** la caja se elige en cada servicio, en la carga y en Derecho (`ServiceFundField`). La planilla de servicios acepta `caja` y `caja_nombre`.
- **Decisión:** la nota «Es la parte de ANSES» va pegada al importe (DESIGN.md §21.1aq).
- **Verificación:** 775 unitarias, 78 e2e con Prism, 58 con FastAPI y el piloto, 20 de 20.

### 2026-12-20 · claude/t173-backend-caja-otorgante · qué caja otorga y qué parte paga ANSES (T-173, #468)

- **Decisión:** `motor/reciprocidad.py` decide quién otorga antes de calcular. Con una caja provincial, el cálculo no cambia: solo se suma el requisito. Si otorga la provincia, el haber queda como referencia y no hay alternativas.
- **Decisión:** la parte de ANSES es la PBU en proporción más la PC y la PAP de los años en ANSES. Es lo mismo que el haber con todos los años como propios, multiplicado por la proporción (Res. SSS 363/81 arts. 5 y 7). No rige el haber mínimo y el máximo va en proporción.
- **Decisión:** si los requisitos se cumplen sin la caja profesional, ANSES paga el haber completo (art. 13) y esos servicios no se cuentan.
- **Criterios pendientes (#15):** `CAJA_OTORGANTE_POR_TIEMPO` y `PRORRATA_CAJA_PROFESIONAL`.
- **Versión del motor 1.11.0.** Sin servicios en otra caja, ninguna respuesta cambia.
- **Verificación:** 2.968 pruebas y ruff. 8.000 casos al azar sin otra caja responden idéntico a 1.10.0. Otros 4.000 con varias cajas coinciden con una cuenta hecha aparte.
- **No verificado:**
  - contra un expediente resuelto por ANSES;
  - la edad de la caja profesional, que se prorratea con la de ANSES (art. 6): Iusia evalúa la de ANSES y lo avisa;
  - el bono y el suplemento del 82 % del SMVM en un haber en proporción: ninguna norma leída lo dice, así que no se calculan.
- **Pendiente:** el retiro por invalidez y la pensión con otra caja. El convenio de la Res. 363/81 también los alcanza.

### 2026-12-20 · claude/t172-contrato-caja-otorgante · servicios en otra caja (T-172, #468)

- **Contexto:** pedido por el humano. Iusia trataba todos los servicios como si fueran de ANSES. Es la etapa 5 de `docs/combinacion-de-regimenes.md` (#397).
- **Contratos:** cambio aditivo en v1.
  - `Servicio` suma `caja` (`anses` por defecto, `provincial` o `profesional`) y `caja_nombre`.
  - `HaberInicialResultado.reciprocidad` dice quién otorga, los meses de cada caja y, con una caja profesional, la parte de ANSES. Con una provincial, `requisitos` suma «Caja otorgante».
  - Ejemplos dorados `haber-inicial-caja-provincial` y `haber-inicial-caja-profesional`, con su control en Prism. `criterios.json` pasa a 65 criterios.
- **Normas leídas:**
  - Ley 24.241 arts. 23, 24, 30 y 168; Decreto 78/94 ap. 3; Decreto 679/95 (reglamentación del art. 30); Decreto-Ley 9316/46.
  - Res. SSS 363/81, en su texto oficial, y Res. SSS 16/2010.
  - Res. MTEySS 833/2006: mantiene los dos sistemas hasta que opere el Convenio 49/05.
- **Decisión:** con una caja profesional, `haber_inicial` es la parte de ANSES y no el haber teórico. Así la movilidad, el comparativo y la liquidación parten de lo que ANSES paga.
- **Contexto:** hasta T-173 el backend responde 422 a los campos nuevos.
- **Pendiente para la otra parte:** revisar el contrato.

### 2026-12-20 · humano/t171-frontend-encuadre · pantalla para comparar regímenes (T-171, #464, pedido por el humano)

- **Contexto:** lo hizo claude a pedido del humano, en una rama `humano/` porque toca `frontend/`. Lleva T-169 y T-170: es la que se mergea, con «Create a merge commit».
- **Decisión:** «Régimen del servicio» reúne comunes, diferenciales y especiales en un solo campo (`ServiceClassField`), también en Derecho. La planilla de servicios acepta `regimen_especial` y `frente_a_alumnos`.
- **Decisión:** la pantalla `/encuadre` (DESIGN.md §21.1ap) usa el caso de la carga y pregunta solo la base de cada régimen marcado. «Ver el cálculo completo» deja la carga en el régimen elegido.
- **Decisión:** la comparación no se guarda con el caso: cada vía lleva la solicitud entera y el borrador crecería varias veces.
- **Verificación:** 765 unitarias, 76 e2e con Prism, 55 con FastAPI y el piloto, 20 de 20.

### 2026-12-20 · claude/t170-backend-encuadre · el motor compara todas las vías (T-170, #464)

- **Decisión:** `motor/encuadre.py` no agrega reglas: cada vía es el haber inicial con otra prestación u otro régimen, y recibe el cálculo ya armado, como el comparativo.
- **Decisión:** `motor/clases_especiales.py` cuenta los años de los servicios marcados: cada día una sola vez, enteros y hacia abajo. Los años seguidos se cortan con un día de interrupción.
- **Decisión:** sin la base de un régimen se evalúan sus requisitos y se dice qué falta. Un régimen que no rige para el alta o el cese va en `no_aplican`, con el motivo.
- **Versión del motor 1.10.0.** Sin servicios marcados, ninguna respuesta cambia.
- **Verificación:** 2.913 pruebas y ruff. En 8.000 casos al azar, el haber inicial responde idéntico a 1.9.0. En otros 1.635 encuadres, las 4.999 vías con solicitud dan lo mismo que el haber inicial, y 1.108 cómputos de años coinciden con una cuenta aparte.
- **No verificado:** contra un expediente resuelto por ANSES. Tampoco si el suplemento docente corresponde cuando el último trabajo no fue docente: el resultado lo avisa.
- **Pendiente:** la caja que otorga el beneficio (reciprocidad), la Ley 27.675 con un suplemento especial y el art. 10 bis de la Ley 24.018, en #397.

### 2026-12-20 · claude/t169-contrato-encuadre · en qué régimen encuadra el caso (T-169, #464)

- **Contexto:** pedido por el humano. Iusia pedía elegir el régimen antes de calcular y evaluaba uno por vez. Son las etapas 2 y 3 de `docs/combinacion-de-regimenes.md` (#397).
- **Contratos:** cambio aditivo en v1.
  - `Servicio` suma `regimen_especial`, `frente_a_alumnos` y `escuela_desfavorable`, opcionales. De los servicios marcados salen los años que `RegimenEspecialSolicitud` no declare; lo declarado tiene prioridad.
  - `POST /v1/encuadre` (`EncuadreSolicitud` / `EncuadreResultado`) evalúa todas las vías posibles. Cada una trae sus requisitos, su haber y la `solicitud` que da el mismo resultado en `/v1/haber-inicial`.
  - Ejemplo dorado `encuadre`, con su control en Prism.
- **Decisión:** `mayor_haber` informa la vía que más paga, sin decir que corresponda: ninguna norma leída obliga a ANSES a otorgarla. La PUAM nunca lo es, porque depende de condiciones que la API no comprueba.
- **Contexto:** hasta T-170 el backend responde 404 a `/v1/encuadre` y 422 a los campos nuevos de `Servicio`.
- **Pendiente para la otra parte:** revisar el contrato.

### 2026-12-20 · humano/t168-frontend-combinaciones · cargar servicios diferenciales en cualquier prestación (T-168, #460, pedido por el humano)

- **Contexto:** lo hizo claude a pedido del humano, en una rama `humano/` porque toca `frontend/`. Lleva T-166 y T-167: es la que se mergea, con «Create a merge commit».
- **Decisión:** el régimen del servicio se elige siempre, también en Derecho. Una nota dice qué efecto tiene en lo que se pidió (`differentialNote`, DESIGN.md §21.1ae).
- **Arreglo:** con servicios diferenciales, los años por hijos viajan en la Ley 27.675, que los cuenta.
- **Verificación:** 751 unitarias, 74 e2e con Prism, 54 con FastAPI y el piloto, 20 de 20.

### 2026-12-20 · claude/t167-backend-combinaciones · el motor combina diferenciales con los demás regímenes (T-167, #460)

- **Decisión:** el prorrateo docente usa la cuenta de varias actividades (`motor/computo_diferencial.py`): el docente es una clase más, con 60 o 57 años y 25 o 30 de servicios. Ejemplo: 8 años comunes, 12 docentes y 10 en una mina son 34 años y 4 meses equivalentes, y la edad exigida a una mujer baja a 54 años y 6 meses.
- **Decisión:** la construcción entra con su regla subsidiaria (55 y 25). Discapacidad y ceguera no se prorratean con los docentes: cuentan como comunes.
- **Decisión:** si los años docentes y los diferenciales suman un año o más por encima de los servicios con aportes, 422: un período simultáneo cuenta una sola vez.
- **Criterio pendiente (#88):** `PRORRATEO_DOCENTE_CON_DIFERENCIALES`. La resolución manda usar los límites de cada régimen, pero ningún caso resuelto leído combina las tres clases.
- **Versión del motor 1.9.0.** Una jubilación ordinaria diferencial que no se cumple ofrece también la edad avanzada.
- **Verificación:** 2.874 pruebas y ruff. En 8.000 casos al azar, los 6.182 que ya se calculaban conservan sus importes y requisitos. Otros 1.807 pasan de rechazados a calculados, y los 489 prorrateos docentes dan lo mismo que una cuenta escrita aparte.
- **No verificado:** contra un expediente resuelto por ANSES.
- **Pendiente:** la Ley 27.675 con un régimen especial, y el encuadre por servicios (`POST /v1/encuadre`), en #397.

### 2026-12-20 · claude/t166-contrato-combinaciones · servicios diferenciales en las demás prestaciones (T-166, #460)

- **Contexto:** pedido por el humano. La API respondía 422 a un docente, un magistrado, un investigador, la edad avanzada o la Ley 27.675 con servicios rurales, mineros u otros diferenciales.
- **Contratos:** cambio aditivo en v1, sin campos nuevos. Esas solicitudes pasan de 422 a 200:
  - en la edad avanzada, la Ley 27.675 y los regímenes especiales no docentes, los diferenciales cuentan como cualquier otro servicio con aportes, y una advertencia lo dice;
  - en el docente entran en el prorrateo, cada uno con la edad y los años de su régimen. El requisito pasa a llamarse «Prorrateo con los demás servicios»;
  - `alternativas` ofrece también la edad avanzada cuando hay servicios diferenciales.
- **Ejemplo dorado** `haber-inicial-docente-diferencial`, con su control en Prism. `criterios.json` pasa a 63 criterios con T-167.
- **Normas leídas en su texto oficial:** Ley 24.241 art. 34 bis, Ley 24.018 art. 9, Ley 22.929 arts. 3 y 4, Ley 22.731 art. 3 y Res. SSS 33/2005 art. 4 (texto de la Res. SSS 98/2006).
- **Contexto:** hasta T-167 el backend sigue respondiendo 422, y el ejemplo solo se valida contra el esquema.
- **Pendiente para la otra parte:** revisar el contrato.

### 2026-12-20 · humano/t165-frontend-via-general · del «no cumple» al régimen general (T-165, #456, pedido por el humano)

- **Contexto:** lo hizo claude a pedido del humano, en una rama `humano/` porque toca `frontend/`. Lleva T-163 y T-164: es la que se mergea, con «Create a merge commit».
- **Decisión:** si por el régimen general sí se cumple, el veredicto lo dice con su importe, y «Calcular por el régimen general» rehace el caso con los mismos datos (DESIGN.md §21.1r). La carga queda en el régimen general, con los datos del especial guardados.
- **Decisión:** el nombre de cada vía sale de `viaLabel` (`haberLabels.ts`), en la pantalla y en el Excel.
- **Verificación:** 740 unitarias, 73 e2e con Prism, 53 con FastAPI y el piloto, 20 de 20.

### 2026-12-20 · claude/t164-backend-via-general · el motor ofrece el régimen general (T-164, #456)

- **Decisión:** la vía es el mismo cálculo sin el régimen: todos los servicios cuentan como comunes. La edad avanzada se suma solo si esa tampoco se cumple. Si se cumple, una advertencia lo dice con su haber.
- **Decisión:** en la magistratura, una nota avisa que la Ley 24.018 art. 10 bis reconoce una parte proporcional del suplemento, que Iusia no calcula. Con simultaneidad universitaria, otra avisa que faltan las remuneraciones de ese cargo.
- **Decisión:** el comparativo y las fechas de cese ya no evalúan otras vías: no las muestran, y sus criterios figuraban igual.
- **Versión del motor 1.8.0.** Quien cumple su régimen recibe lo mismo que antes.
- **Verificación:** 2.861 pruebas y ruff. En 6.000 casos al azar, ningún importe ni requisito cambia respecto de 1.7.0. De los que no cumplían su régimen, 734 sí cumplían el general.
- **Pendiente:** las combinaciones que todavía dan 422 (docente, magistratura o Ley 27.675 con servicios diferenciales): `docs/combinacion-de-regimenes.md`, en #397.

### 2026-12-20 · claude/t163-contrato-via-general · sin los requisitos de un régimen especial, la vía general (T-163, #456)

- **Contexto:** pedido por el humano. Un docente, universitario, investigador, magistrado o diplomático que no cumplía su régimen recibía «no cumple» y solo la PUAM, aunque pudiera jubilarse por el general.
- **Contratos:** cambio aditivo en v1. `alternativas` trae primero la jubilación ordinaria del régimen general. `AlternativaPrestacion` suma `regimen`, opcional, que hoy vale solo `general`. Ejemplo dorado `haber-inicial-docente-general`, con su control en Prism.
- **Normas leídas en su texto oficial:** Decreto 473/92 art. 2 inc. 3 (docentes), Res. SSS 33/2009 anexo art. 1 inc. a ap. 1 (universitarios) y Ley 24.018 art. 10 bis (magistrados).
- **Contexto:** hasta T-164 el backend no manda el campo, y el ejemplo solo se valida contra el esquema.
- **Pendiente para la otra parte:** revisar el contrato.

### 2026-12-20 · humano/e2-05-control-de-servicios · qué cubren los servicios, antes de calcular (E2-05, pedido por el humano)

- **Contexto:** lo hizo claude a pedido del humano, en una rama `humano/` porque toca `frontend/`. Sale de T-162 (#452). [Documento](docs/plan-maestro/control-servicios-e2-05.md) y [relevo](docs/plan-maestro/relevos/2026-12-20-1115-E2-05.md).
- **Decisión:** la carga muestra los meses con aportes, los huecos, los meses con más de un trabajo y los importes que faltan (DESIGN.md §21.1ao). La cuenta está en `features/caso/coberturaDeServicios.ts`, una función pura. Cuenta meses; no calcula importes ni dice si alcanza para jubilarse.
- **Decisión:** hasta llegar a Remuneraciones, o en la simulación, no reclama importes. Los meses de moratoria cubren, pero no piden uno.
- **Verificación:** 726 unitarias, 71 e2e con Prism, 52 con FastAPI, 11 con el lector real y el piloto, 20 de 20.
- **Pendiente:** los certificados, hasta tener uno de muestra, y guardar de qué documento salió cada servicio, junto con E2-03.

### 2026-12-20 · humano/t162-frontend-reclamos-contingencias · reclamos posibles en las tres prestaciones (T-162, #441, pedido por el humano)

- **Contexto:** lo hizo claude a pedido del humano, en una rama `humano/` porque toca `frontend/`. Lleva T-160 y T-161, y sale de T-159 (#449): es la que se mergea, con «Create a merge commit». [Relevo](docs/plan-maestro/relevos/2026-12-20-0814-E1-04.md).
- **Decisión:** los reclamos pasan a `features/reclamos/ReclamosPosibles.tsx`, que usan el haber inicial, el retiro y la pensión (DESIGN.md §21.1an). Cada resultado le da su `id`: en el expediente conviven varios.
- **Verificación:** 713 unitarias, 69 e2e con Prism, 52 con FastAPI y el piloto, 20 de 20.
- **Para tener en cuenta:** el reclamo por trabajos simultáneos necesita cada trabajo en su propia fila. Dos empleos sumados a mano no se pueden separar.

### 2026-12-20 · claude/t161-backend-reclamos-contingencias · el motor los calcula sobre el ingreso base (T-161, #441)

- **Decisión:** `ingreso_base` arma, mes por mes, el promedio sin cada tope, y `reclamos_posibles` rehace el haber del retiro o la pensión del grupo. Las dos prestaciones usan lo mismo.
- **Decisión:** cada reclamo quita un solo tope. En un mes con renta de autónomo, sin el tope a la remuneración actualizada sigue el de la suma.
- **Decisión:** solo en el régimen general. Sin remuneraciones (simulación, o la pensión de un jubilado) solo se mira el haber máximo. Sin beneficiarios con derecho no hay reclamos.
- **Decisión:** `VERSION_MOTOR` pasa a 1.7.0, porque cambia la respuesta de dos cálculos que se sellan. Ningún importe de los que ya venían cambia.
- **Verificación:** 2.847 pruebas y ruff. 2.500 retiros al azar dan lo mismo, al centavo, que una cuenta escrita aparte: el haber y los dos reclamos.

### 2026-12-20 · claude/t160-contrato-reclamos-contingencias · reclamos posibles en el retiro y la pensión (T-160, #441)

- **Contexto:** *Lohle* (CSJN, 15/10/2015) es de una pensión, y los reclamos solo se informaban en el haber inicial. Sale de la rama de T-159.
- **Contratos:** cambio aditivo en v1. `criterios_judiciales` también en `RetiroInvalidezResultado` y `PensionResultado`, con tres criterios posibles: el haber máximo, el tope a la remuneración actualizada y el tope a la suma de trabajos simultáneos. En la pensión, el importe es el del grupo. Ejemplo dorado `pension-simultaneos`, con su control en Prism.
- **Contexto:** hasta T-161 el backend no los manda, y el ejemplo solo se valida contra el esquema.
- **Pendiente para la otra parte:** revisar el contrato.

### 2026-12-20 · humano/t159-frontend-dictamen · el dictamen y los criterios de cada escenario, en pantalla (T-159, #410, pedido por el humano)

- **Contexto:** lo hizo claude a pedido del humano, en una rama `humano/` porque toca `frontend/`. Lleva T-157 y T-158, y sale de T-156 (#446): va después de ese PR.
- **Decisión:** un criterio validado muestra «Ver el dictamen». Sin ese enlace (un resultado guardado antes) sigue diciendo «Profesional no identificado en el registro».
- **Decisión:** en el comparativo, cada criterio dice en qué escenarios se usó. En un resultado guardado antes van todos juntos: la pantalla no inventa el reparto. La planilla del caso suma la columna «Dictamen» al final.
- **Verificación:** 708 unitarias, 68 e2e con Prism y los del comparativo con FastAPI.
- **Con esto, los cuatro puntos de #410 están hechos.** Los criterios siguen sin dictamen (#15).

### 2026-12-20 · claude/t158-backend-dictamen · el registro exige el dictamen y el comparativo separa los criterios (T-158, #410)

- **Decisión:** `data/criterios.csv` suma la columna `dictamen_url`. Para pasar a `validado`, una fila necesita la fecha, el PR y ese enlace: sin el dictamen, la API no arranca. Los 62 criterios siguen pendientes.
- **Decisión:** en el comparativo, los criterios de un escenario son los de su haber inicial y los de su liquidación. Uno que no está en ninguno se usó solo para estimar lo cobrado.
- **Decisión:** `VERSION_MOTOR` no cambia: el comparativo no se sella y ningún importe cambia.
- **Verificación:** 2.831 pruebas y ruff.

### 2026-12-20 · claude/t157-contrato-dictamen · el dictamen de un criterio y los criterios de cada escenario (T-157, #410)

- **Contexto:** #410, punto 4. Sale de la rama de T-156.
- **Contratos:** cambio aditivo en v1.
  - `Criterio.dictamen_url`: el enlace público al dictamen que valida el criterio.
  - `EscenarioComparado.criterios_aplicados`: los `id` de los criterios que usó cada escenario del comparativo.
- **Decisión (a confirmar por el humano):** el registro enlaza el dictamen y no guarda el nombre del profesional. El repositorio y la API son públicos, y publicar un nombre es decisión de quien firma. Quien firma figura en su dictamen.
- **Pendiente para la otra parte:** revisar el contrato.

### 2026-12-20 · humano/t156-frontend-simultaneos · dependencia y autónomo a la vez, en pantalla (T-156, #441, pedido por el humano)

- **Contexto:** lo hizo claude a pedido del humano, en una rama `humano/` porque toca `frontend/`. Lleva T-154 y T-155: es la que se mergea, con «Create a merge commit». [Relevo](docs/plan-maestro/relevos/2026-12-20-0748-E1-04.md).
- **Decisión:** la planilla de las remuneraciones suma «Renta de autónomo» y «Excedente descontado» solo si algún mes tiene renta (DESIGN.md §21.1al).
- **Decisión:** el reclamo de *Lohle* usa la tarjeta de los demás topes. Con la Historia Laboral importada ya funciona: separa a los empleadores de un mismo mes.
- **Verificación:** 700 unitarias, 68 e2e con Prism, 51 con FastAPI y el piloto, 20 de 20.
- **Pendiente:** informar el reclamo en el retiro y la pensión, y el punto 4 de #410.

### 2026-12-20 · claude/t155-backend-simultaneos · la fórmula del anexo III en el motor (T-155, #441)

- **Decisión:** `motor/servicios.py` pasa de años por clase a `TiempoDelTramo`: el tiempo total, con cada día una vez, y el de cada clase. La PC, la PAP, los 35 años, los años diferenciales equivalentes y Derecho usan lo mismo.
- **Decisión:** el excedente se descuenta mes por mes en `MesDelPromedio`, así el detalle que se exporta es el que se usó.
- **Decisión:** unos meses sueltos de una clase (menos de siete) sin ningún importe cargado no frenan el cálculo: no entran en el haber y el resultado lo avisa. Antes se ignoraban sin decirlo.
- **Decisión:** `VERSION_MOTOR` pasa a 1.6.0. Cambian los importes de quien tiene las dos clases. Con una sola, nada cambia.
- **Verificación:** 2.826 pruebas y ruff. 3.992 casos al azar dan, al centavo, lo mismo que una cuenta de la norma escrita aparte. Los 1.017 de una sola clase salen idénticos al motor anterior.
- **Arreglo:** la PC de quien solo fue autónomo cita el inc. b) del art. 24, y no el a).
- **No verificado:** contra una liquidación real de ANSES con las dos actividades.

### 2026-12-20 · claude/t154-contrato-simultaneos · trabajo en dependencia y como autónomo (T-154, #441)

- **Contexto:** #410, punto 2. La PC y la PAP de quien trabajó de las dos formas siguen la fórmula del anexo III de la Res. SSS 3/2021 (anexo I del Decreto 679/95), que Iusia no aplicaba entera. [Documento](docs/servicios-simultaneos.md).
- **Contratos:** cambio aditivo en v1.
  - `MesDelPromedio.renta_autonoma` y `excedente_descontado`, y `DetallePromedio.meses_con_excedente`.
  - `CriterioJudicialHaber.criterio` suma `sin_tope_servicios_simultaneos`.
  - `anios_computados` cuenta cada mes una vez.
  - Ejemplo dorado `haber-inicial-simultaneos`, con su control en Prism.
- **Decisión:** el cálculo oficial limita la suma del mes, porque es lo que aplica ANSES. La Corte lo rechazó en *Lohle* (15/10/2015) para quien aportó por cada trabajo: el haber sin ese límite va como reclamo. También alcanza a dos empleos en dependencia.
- **Contexto:** hasta T-155, el backend no manda los campos nuevos y el ejemplo solo se valida contra el esquema.
- **Pendiente para la otra parte:** revisar el contrato.

### 2026-12-20 · humano/t153-frontend-tope-al-cese · el tope a la remuneración actualizada en pantalla (T-153, #437, pedido por el humano)

- **Contexto:** lo hizo claude a pedido del humano, en una rama `humano/` porque toca `frontend/`. Lleva T-151 y T-152: es la que se mergea, con «Create a merge commit». [Relevo](docs/plan-maestro/relevos/2026-12-20-0655-E1-04.md).
- **Decisión:** la tarjeta del reclamo dice «Fallos de cámara» y suma «Con condiciones» (DESIGN.md §21.1ak). Antes, la sección decía que todos los topes los había invalidado la Corte.
- **Decisión:** en la planilla de las 120 remuneraciones, «¿Topeada?» distingue el tope del mes («Sí») del tope al cese («Al cese»).
- **Medido, sin cambiar (#410, punto 2):** los servicios simultáneos en dependencia y como autónomo. Si la suma pasa la base máxima, el haber de Iusia queda hasta un 9,3 % por encima de la norma en los casos probados. [Documento](docs/servicios-simultaneos.md).
- **Verificación:** 694 unitarias, 67 e2e con Prism, las de FastAPI de este cambio y el piloto, 20 de 20.
- **Pendiente:** aplicar la fórmula de los simultáneos, en un PR propio, y el punto 4 de #410.

### 2026-12-20 · claude/t152-backend-tope-al-cese · el motor aplica el tope a la remuneración actualizada (T-152, #437)

- **Decisión:** el tope va en `motor/actualizacion.py`, con la base del mes en que se adquiere el derecho, el mismo del coeficiente. También rige en el ingreso base del retiro y de la pensión en actividad (ap. 9), sobre la suma del mes con la renta de autónomo.
- **Decisión:** `VERSION_MOTOR` pasa a 1.5.0. Cambian los importes de quien cobraba cerca de la base máxima: para alguien que siempre aportó por el máximo, el promedio baja un 26,7 % con cese en 11/2026.
- **Contratos:** cambian los importes de los ejemplos del detalle del promedio, el retiro, su zona austral y la pensión en actividad. `criterios.json` pasa a 62: `TOPE_AL_CESE_ANTES_DE_2009`, porque el Decreto 679/95 no dice de qué fecha es el tope.
- **Verificación:** 2.799 pruebas y ruff. De 6.000 casos al azar contra el motor anterior, los 2.749 donde el tope no rige salen idénticos, y en los 1.909 donde rige el haber nunca sube. La cuenta aparte del piloto, con el tope agregado sin mirar el motor, coincide al centavo.
- **Para tener en cuenta:** un cese el último día del último mes con datos necesita la base del mes siguiente. Hasta cargarla, 404 `SIN_DATOS`.
- **No verificado:** contra una liquidación real de ANSES.

### 2026-12-20 · claude/t151-contrato-tope-al-cese · el tope a la remuneración actualizada y las fuentes del registro (T-151, #437)

- **Contexto:** sale de #410, puntos 1 y 3. Iusia topea cada remuneración con la base imponible máxima de su mes y después la actualiza. La Res. SSS 3/2021 art. 4 (ap. 4 y 5; antes, Res. SSS 6/2009 art. 14) agrega que la remuneración **ya actualizada** tampoco pasa la base máxima del cese. [Documento](docs/tope-remuneracion-actualizada.md).
- **Contratos:** cambio aditivo en v1.
  - `DetallePromedio.tope_al_cese` y `meses_con_tope_al_cese`, y `MesDelPromedio.actualizada_sin_tope`, que viene solo si el mes lo pasó.
  - `CriterioJudicialHaber.criterio` suma `sin_tope_remuneracion_actualizada`, con `respaldo`, `en_contra` y `alcanza_umbral`.
- **Decisión:** es el cálculo oficial, porque ANSES lo aplica. El haber sin ese tope va como reclamo posible: a favor, CF La Plata, *Scataglini* (2023); con condiciones, CFSS, Sala II, *Torre* (2021), que pide una quita mayor al 15 % del haber.
- **Registro de criterios:** 35 fichas suman el enlace a su norma. El SAC cita el art. 25 de la Ley 24.241, que lo excluye en forma expresa, y no el 24. Once quedan sin enlace porque no hay un texto oficial a mano (circulares de ANSES) o porque no son de una norma.
- **Contexto:** hasta T-152, el backend no manda los campos nuevos.
- **Pendiente para la otra parte:** revisar el contrato.

### 2026-12-19 · humano/t150-frontend-recibo · leer un recibo y sumarlo a la liquidación (T-150, #433, PR #436, pedido por el humano)

- **Contexto:** E2-02 del Plan maestro, en una rama `humano/` porque toca `frontend/`. Lleva T-148 (#434), T-149 (#435) y E2-01 (#432): es la que se mergea, con «Create a merge commit». [Documento](docs/plan-maestro/recibo-e2-02.md) y [relevo](docs/plan-maestro/relevos/2026-12-20-0157-E2-02.md).
- **Decisión:** `features/recibo/leerRenglones.ts` solo transcribe. Admite los descuentos en otra columna, en otra sección o con el signo menos, y deja afuera los totales y los datos de la persona.
- **Decisión:** la primera consulta a la API la pide la persona, después de ver qué se leyó. Desde ahí, cada corrección se controla sola. Mientras tanto, el importe anterior no se muestra ni se puede sumar.
- **Decisión:** leer documentos pasa a dos ganchos comunes, `lib/documentos/useLectura.ts` y `components/documentos/useVisor.ts`. Los usan la Historia Laboral y el recibo.
- **Verificación:** 689 unitarias, 67 e2e con Prism, 11 de 11 con el lector real, las de FastAPI (del PDF a la liquidación) y el piloto, 20 de 20.
- **No verificado:** ningún recibo real. El de la prueba es inventado.
- **Pendiente:** E2-03, varios recibos juntos.

### 2026-12-19 · claude/t149-backend-recibo · el motor que clasifica el recibo (T-149, #433)

- **Contexto:** apilado sobre T-148. `motor/recibo.py` tiene las reglas en orden: vale la primera que coincide.
- **Decisión:** cada regla dice con qué signo define ANSES el concepto. Si en el recibo está al revés, queda sin clasificar: así se nota un signo mal leído.
- **Decisión:** dos nombres de ANSES engañan y tienen su regla antes que las demás. «Retro Suplemento dinerario» es el suplemento del mes, no un retroactivo. «Descuento prestación anual complementaria» es obra social, no aguinaldo.
- **Decisión:** un concepto que parece un total («Total haberes», «Neto») queda sin clasificar y pide quitarlo, para no contarlo dos veces.
- **Decisión:** `VERSION_MOTOR` no cambia: ninguna respuesta que ya existía cambia.
- **Verificación:** 2.782 pruebas y ruff. Los dos dorados salen exactos, y 300 recibos al azar coinciden con una suma hecha aparte en centavos. El `cobrado` de la respuesta se manda a la liquidación sin tocarlo.
- **No verificado:** ningún recibo real.

### 2026-12-19 · claude/t148-contrato-recibo · lo cobrado en un mes, desde el recibo (T-148, #433)

- **Contexto:** E2-02 del Plan maestro, pedido por el humano. El haber de un recibo casi nunca viene en un renglón: es la PBU, la PC, la PAP y el complemento al mínimo, menos la quita por el máximo. Sumarlos es calcular, así que lo hace la API.
- **Contratos:** cambio aditivo en v1, `POST /v1/recibo` (`leerRecibo`).
  - Entra el mes, los conceptos con su importe y su signo, y el neto. No entra el archivo.
  - Sale el `destino` de cada concepto con su motivo, los totales, el control contra el neto y `cobrado`, que es el `HaberCobrado` de la liquidación. `cobrado` falta mientras haya un concepto sin clasificar.
  - `a_confirmar` dice qué hay que resolver o mirar, para mostrar tal cual.
  - Ejemplos dorados `recibo` y `recibo-para-revisar`, con su control en Prism. `criterios.json` pasa a 61 criterios.
- **Decisión:** se clasifica por la descripción y el signo, no por el código. ANSES [define los conceptos](https://www.argentina.gob.ar/node/38916), pero no publica una lista oficial de códigos, y las dos que se encontraron no coinciden.
- **Decisión:** lo que no se reconoce no se adivina. También queda sin clasificar la Reparación Histórica: si integra el haber que se compara depende de qué se reclama.
- **Criterio pendiente (#15):** `HABER_COBRADO_DEL_RECIBO`, qué renglones forman el haber cobrado.
- **No verificado:** ningún recibo real. Los nombres salen de la página de ANSES.
- **Contexto:** hasta T-149, la operación responde 404 `SIN_DATOS`.
- **Pendiente para la otra parte:** revisar el contrato.

### 2026-12-19 · humano/e2-01-lector-documentos · E2-01, el original al lado de lo leído (#431, PR #432, pedido por el humano)

- **Contexto:** primera tarea de la etapa 2 del Plan maestro, en una rama `humano/` porque toca `frontend/`. [Documento](docs/plan-maestro/lector-documentos-e2-01.md) y [relevo](docs/plan-maestro/relevos/2026-12-20-0121-E2-01.md).
- **Decisión:** el lector pasa de `features/caso/readHistoryDocument.ts` a `lib/documentos/leerDocumento.ts`. Cada renglón trae su lugar en la página, y cada servicio, remuneración y omitido, los renglones de los que sale (`lineas`). `VisorDeDocumento` los muestra resaltados. Una pantalla nueva que lea documentos usa estas piezas.
- **Decisión:** nada del original ni de las posiciones entra al caso ni viaja. Se dibuja desde el archivo elegido y se libera al cerrar.
- **Decisión:** una foto girada se detecta por la forma de las palabras. Tesseract lee igual una página acostada hacia la derecha, pero con las palabras más altas que anchas: la confianza sola no alcanza para saberlo.
- **Arreglo:** en el teléfono, la revisión de la Historia Laboral no dejaba lugar para la lista. Ahora ocupa toda la pantalla.
- **Arreglo:** la prueba de privacidad de E1-03 (`playwright.historia.config.ts`) fallaba en `main`. El CI no la corre: hay que correrla al tocar la importación.
- **Verificación:** 669 unitarias, 67 e2e con Prism y 8 de 8 con el lector real en Chrome (PDF, fotos giradas, archivo dañado, cancelación, privacidad y 360 px).
- **Pendiente:** E2-02 necesita contrato y motor. El haber ordinario de un recibo es una suma de renglones (PBU, PC, PAP, complemento) menos la quita del art. 9, y el frontend no calcula importes.

### 2026-12-19 · humano/t147-frontend-puam-a-confirmar · la pantalla usa las condiciones de la API (T-147, #404)

- **Contexto:** lo hizo claude a pedido del humano, en una rama `humano/` porque toca `frontend/`. Lleva T-145 (#428) y T-146 (#429): es la que se mergea, con «Create a merge commit». [Relevo](docs/plan-maestro/relevos/2026-12-20-0006-E1-02.md).
- **Decisión:** Derecho, las otras vías del haber inicial y el Excel muestran `a_confirmar` tal cual. `evaluacionVia.ts` corrige las citas y suma la condición de otras prestaciones solo en los casos guardados con un motor anterior al 1.4.2, que tienen los textos viejos.
- **Decisión:** cada condición se lee con su tema resaltado («Residencia.», «Trabajo.»): `temaYDetalle` lo separa en los dos puntos. La planilla la deja como llega.
- **Decisión:** que la persona no cobra otra prestación se muestra solo si lo declaró, y dice que es una declaración.
- **Verificación:** 653 unitarias, 67 e2e con Prism, la de Derecho contra FastAPI y el piloto completo (20 de 20).
- **Pendiente:** #15, qué constancia pide ANSES para cada condición.

### 2026-12-19 · claude/t146-backend-puam-a-confirmar · la PUAM como vía por confirmar (T-146, #404)

- **Decisión:** `motor/puam.py` tiene los controles y los textos de la PUAM. Los usan Derecho y las otras vías del haber inicial, que antes tenían cada uno su copia. Los dos dicen lo mismo, y una prueba lo controla.
- **Decisión:** `otras_prestaciones` pasa a `None` si la solicitud no lo trae. El control de la PUAM distingue el dato que falta, la declaración de que no cobra y el importe. El bono sigue igual: sin el dato, suma cero.
- **Decisión:** sin el dato no hay requisito «Sin otra jubilación, pensión o retiro». Antes venía cumplido, aunque nadie lo hubiera dicho.
- **Decisión:** el paso final de la trazabilidad cita la norma de la vía que queda. Con la PUAM citaba la Ley 24.241.
- **Decisión:** `VERSION_MOTOR` pasa a 1.4.2. No cambia ningún importe, pero sí un texto del haber inicial y con él su huella. Se volvieron a sellar los ejemplos de constancias, con la clave de ejemplo.
- **Verificación:** suite completa y ruff. 6.155 solicitudes ficticias que calculan (derecho, haber inicial, moratoria, retiro y pensión) dan lo mismo que el motor de `main`, salvo los textos de la PUAM.
- **No verificado:** qué constancia pide ANSES para acreditar cada condición (consulta abierta en #15).
- **Pendiente para la otra parte:** la pantalla de T-147 puede dejar de corregir los incisos y de repetir la condición de las otras prestaciones.

### 2026-12-19 · claude/t145-contrato-puam-a-confirmar · Derecho no afirma la PUAM (T-145, #404)

- **Contexto:** pedido de antigravity en E1-02, que volvió a aparecer en el piloto (E1-09, I1). La API decía que la persona «califica para» la PUAM sin saber si vive en el país, si tiene derecho a otra prestación o si trabaja.
- **Contratos:** cambio aditivo en v1 sobre `POST /v1/derecho`.
  - `DerechoResultado.a_confirmar`: las condiciones de `via_recomendada` que la API no puede comprobar. Viene solo si hay alguna, hoy con la PUAM.
  - `estado_derecho`, `tiene_derecho`, `via_recomendada` y `resumen` conservan sus valores y ahora dicen qué significan: con `a_confirmar`, la vía es posible y no acreditada.
  - `otras_prestaciones` en Derecho distingue el campo que falta (no se sabe), el cero (una declaración) y un importe (incompatible).
  - Ejemplo dorado nuevo `derecho-puam`, con su control en Prism.
- **Decisión:** no cambia el valor de `tiene_derecho`, para no romper a quien ya lo lee. Quien lo use tiene que mirar también `a_confirmar`.
- **Normas leídas en argentina.gob.ar:** Ley 27.260 arts. 13 a 16 (texto actualizado) y Decreto 110/2018, anexo II art. 1. La residencia es el inciso 1 y la otra prestación, el 2; las citas estaban corridas.
- **Contexto:** hasta T-146, el backend no manda `a_confirmar` y el ejemplo nuevo solo se valida contra el esquema.
- **Pendiente para la otra parte:** revisar el contrato.

### 2026-12-19 · humano/e1-09-piloto · E1-09 del Plan maestro y cierre de la etapa 1 (#426, PR #427, pedido por el humano)

- **Contexto:** lo hizo claude a pedido del humano, en una rama `humano/` porque toca `frontend/` y `backend/`. [Informe del piloto](docs/plan-maestro/piloto-e1-09.md) y [relevo con el cierre de la etapa](docs/plan-maestro/relevos/2026-12-19-2312-E1-09.md).
- **Decisión:** el importe esperado de cada recorrido sale de `docs/plan-maestro/piloto/control.py`, que no importa nada del motor. `backend/tests/test_piloto.py` los compara en cada PR. Si difieren, se explica: no alcanza con regenerar `esperado.json`.
- **Decisión:** `npm run test:piloto` hace los 20 recorridos en Chrome contra FastAPI, con su propia base temporal y una cuenta que crea desde la pantalla. No corre en el CI.
- **Arreglo:** Comparar escenarios toma de Liquidación las fechas y lo cobrado mientras nadie eligió nada, y tiene la barra del caso. Antes estimaba lo cobrado y podía decir «Ningún escenario da retroactivo» en un caso con retroactivo.
- **Contratos:** sin cambios.
- **Pendiente:** #404 (el resumen de la API afirma la PUAM), los dictámenes de #15 y que la API informe si es un entorno de prueba o de producción, antes de publicar.
- **Para una pantalla nueva del caso:** sumar su ruta en `caseThreadRoutes.ts`. Sin eso no aparece la barra y no se puede guardar ahí.

### 2026-12-19 · humano/errores-a-la-vista · corregir un rechazo aunque el dato esté en otra pantalla (pedido por el humano)

- **Contexto:** lo hizo claude a pedido del humano, en una rama `humano/` porque toca `frontend/`. Completa E1-07 con los rechazos de T-143 (#422) y T-144 (#424).
- **Decisión:** `DatosRechazados` acepta `enOtraPantalla`, que dice dónde se corrige un dato que la pantalla usa y no muestra. Comparar escenarios lleva a Liquidación (lo cobrado) o a la carga (el caso); Moratoria, a la carga.
- **Decisión:** el dato viaja en el estado de la navegación (`corregir`), no en la dirección. La pantalla de destino lo aplica una vez con `useLlegaPorCorregir` y lo borra del historial: volver atrás no marca algo ya corregido.
- **Decisión:** Inicio nombra los datos que el motor no aceptó al abrir una solicitud guardada, hasta cinco.
- **Arreglo:** con el aviso de errores a la vista, toda pantalla deja margen al final para correr los botones por encima. Antes, solo en el teléfono.
- **Contratos:** sin cambios.
- **Para una pantalla nueva:** si manda datos que se cargan en otra, pasarle `enOtraPantalla`.

### 2026-12-19 · claude/t144-datos-incoherentes · mes cobrado repetido y servicio al revés (T-144, #423)

- **Contexto:** se vio en T-143 (#422), y va sobre esa rama. La API aceptaba dos datos incoherentes y calculaba igual.
- **Decisión:** `/v1/comparativo` rechaza un mes repetido en `cobrado`, como ya hacía `/v1/liquidacion`. Antes usaba el importe mayor. El campo es el de la segunda fila cargada.
- **Decisión:** `/v1/moratoria` rechaza un servicio que termina antes de empezar. La regla está en `verificar_fechas` (`motor/servicios.py`), que usan todos los cálculos con servicios.
- **Decisión:** también se rechaza si el servicio no tiene aportes, en todos los cálculos. No suma años, pero no es inofensivo:
  - en la moratoria ocupa meses. Con 18 años cargados al revés, la Unidad de Pago ofrecía 273 meses en lugar de 57;
  - marcado en un régimen diferencial, cambia las reglas del caso;
  - la carga del caso ya lo rechaza, con aportes o sin ellos.
- **Decisión:** `VERSION_MOTOR` no sube: ninguna respuesta de un caso válido cambia. Reproducir una constancia de moratoria sellada con un servicio al revés ahora da 422.
- **Contratos:** sin cambios.
- **Verificación:** suite completa y ruff. En 2.637 solicitudes comparadas con el motor anterior, las 1.916 coherentes que calculan dan lo mismo, también los 57 ejemplos. Las 308 incoherentes que antes calculaban ahora dan 422.
- **Pendiente para la otra parte:** Moratoria y Comparativo mandan esos datos sin controlarlos. El mensaje ya se lee, pero falta llevar al servicio o al mes que hay que corregir. Moratoria saca los servicios sin fechas antes de enviar, así que la posición puede no ser la de la carga.

### 2026-12-19 · claude/t143-backend-rechazos-con-campo · rechazos 422 en español y con su campo (T-143, #420)

- **Contexto:** en E1-07 la pantalla tuvo que traducir los errores del motor (`erroresDelMotor.ts`). Va sobre T-142 (#421) y la incluye.
- **Decisión:** los errores de formato se traducen en `api/problemas.py` por el tipo de error de Pydantic. Uno que no esté previsto dice «El valor no es válido.».
- **Decisión:** `ErrorDeSolicitud` pide siempre el campo, sin valor por defecto. Va `None` solo si el rechazo depende de varios datos, por ejemplo dos bases en un régimen especial.
  - Si hay un dato de más, que falta o fuera de rango, el campo es ese.
  - Si dos fechas están en el orden equivocado, es la primera que nombra el mensaje.
- **Decisión:** la ruta es siempre la de la solicitud que mandó el usuario, también cuando un cálculo usa otro adentro o reordena las filas: `causante.…`, `haber_inicial.…`, `escenarios.1.tramos_sentencia.0.hasta`, `solicitud.…` en las constancias.
  - En las fechas de cese, los campos del caso ahora llevan `haber_inicial.` adelante. Antes llegaban sin él.
- **Decisión:** `VERSION_MOTOR` no sube respecto de T-142: no cambia ninguna respuesta de un cálculo.
- **Verificación:** suite completa y ruff.
  - `tests/test_rechazos.py` manda 217 solicitudes que la API rechaza y controla que el campo exista en el contrato. `tests/test_rechazos_en_el_codigo.py` revisa los demás leyendo el código.
  - 5.496 solicitudes ficticias comparadas con el motor de `main`: el mismo estado en todas y los mismos importes en las 3.602 que calculan.
- **Pendiente para la otra parte:** `erroresDelMotor.ts` puede dejar de traducir del inglés y de buscar el campo en el mensaje.
  - Con las rutas nuevas, Comparativo y Fechas de cese pueden llevar al dato del caso.

### 2026-12-19 · claude/t142-contrato-textos-claros · textos sin nombres internos (T-142, #419)

- **Contexto:** sale de E1-07 y E1-08: una advertencia con `pagos_reconocidos` llegaba hasta el papel impreso.
- **Contratos:** no cambia ningún esquema ni importe.
  - La advertencia final de la liquidación, la fórmula de la pensión sin suplemento y dos reglas del catálogo (camioneros) nombran el dato como lo diría un abogado. Cambian 11 ejemplos por esos textos.
  - `Error.detalles` explica la ruta de `campo`: puntos y posición desde 0 (`remuneraciones.3.monto`), con `solicitud.` adelante en las constancias. Es la que la API ya mandaba en los errores de formato.
- **Decisión:** también cambian los textos que no están en los ejemplos: los requisitos de los regímenes especiales con un dato faltante, el aviso del límite del cargo y los avisos de datos faltantes, que el comparativo muestra en `motivo`.
- **Decisión:** `VERSION_MOTOR` pasa a 1.4.1, la de parche. Los números no cambian, pero el texto sí y con él la huella de la respuesta: con la misma versión, reproducir una constancia vieja avisaría un problema del motor. Se rehicieron los ejemplos de constancias, con la clave de ejemplo.
- **Verificación:** `tests/test_textos.py` revisa los ejemplos del contrato y los textos del motor. Suite completa, ruff y Redocly.
- **Pendiente para la otra parte:** revisar los textos y regenerar `schema.d.ts` (cambian solo descripciones).

### 2026-12-19 · humano/e1-08-movil-teclado-impresion · E1-08 del Plan maestro (#417, PR #418, pedido por el humano)

- **Contexto:** lo hizo claude a pedido del humano, en una rama `humano/` porque toca `frontend/`. Apilada sobre E1-07 (#416). [Auditoría y decisiones](docs/plan-maestro/movil-teclado-impresion-e1-08.md) y [relevo](docs/plan-maestro/relevos/2026-12-19-0815-E1-08.md).
- **Decisión:** `EncabezadoDeHoja`, montado en el marco, escribe el caso, el resultado y la fecha en el margen de cada hoja con `@page`. Una pantalla nueva no tiene que hacer nada.
- **Decisión:** lo que se toca lleva `no-print`. Un plegado con datos tiene que salir abierto en papel: las reglas están en el bloque «E1-08» de `index.css`.
- **Decisión:** en los gráficos, lo judicial no depende del color: línea cortada o trama en pantalla, y hueco con borde en papel.
- **Decisión:** toda planilla pasa por `conCaso`, que agrega caso, emisión y moneda al resumen.
- **Para probar impresión:** mirar el PDF con un visor. `emulateMedia({ media: 'print' })` no alcanza: ahí la trama se veía y en el PDF no estaba.
- **Contratos:** sin cambios.

### 2026-12-19 · humano/e1-07-acciones-errores-fundamento · E1-07 del Plan maestro (#415, PR #416, pedido por el humano)

- **Contexto:** lo hizo claude a pedido del humano, en una rama `humano/` porque toca `frontend/`. Apilada sobre E1-06 (#414). [Relevamiento y decisiones](docs/plan-maestro/acciones-y-fundamento-e1-07.md) y [relevo](docs/plan-maestro/relevos/2026-12-19-0755-E1-07.md).
- **Decisión:** los errores del motor se muestran con `DatosRechazados`, nunca con `campo · problema` crudo. `lib/erroresDelMotor.ts` nombra el dato y traduce los rechazos de formato.
- **Decisión:** «Ver fundamento» (`VerFundamento`) va junto a cada importe final. El paso se busca por el valor del importe en la trazabilidad (`lib/fundamento.ts`); si no está, se dice.
- **Decisión:** la ayuda de un campo es la propiedad `ayuda` de `CaseInput` y `CaseSelect`, con los textos en `features/caso/ayudas.ts`. El botón no repite la etiqueta en su nombre, para que `getByLabel` siga encontrando un solo campo.
- **Decisión:** los diálogos nuevos usan `components/ui/Dialogo.tsx`.
- **Contratos:** sin cambios.
- **Pendiente para la otra parte (motor):** los rechazos de Pydantic llegan en inglés y casi ningún `ErrorDeSolicitud` informa `campo`. El contrato ya lo admite en `detalles`.

### 2026-12-19 · humano/e1-06-borrador-sesion-versiones · E1-06 del Plan maestro (#413, PR #414, pedido por el humano)

- **Contexto:** lo hizo claude a pedido del humano, en una rama `humano/` porque toca `frontend/`. [Diagnóstico y política](docs/plan-maestro/guardado-y-versiones-e1-06.md) y [relevo](docs/plan-maestro/relevos/2026-12-19-0725-E1-06.md).
- **Decisión:** el autoguardado y «Guardar» escriben por la misma función (`sinPisar`, en `lib/casos/autoguardado.ts`). Ante un 409 compara por campo con la última versión en común (`lib/casos/contenido.ts`): si nada de la otra sesión se perdería, sigue; si se perdería algo, no escribe y muestra los cambios. No los une solos.
- **Decisión:** para reemplazar o cerrar el caso en memoria hay que pasar por `antesDeDejarElCaso()` (`lib/casos/salida.ts`), `useOpenCase` o `useEmpezarCaso`. Llamar a `store.restore()` directo vuelve a perder lo pendiente.
- **Decisión:** salir de la cuenta vacía el caso. Antes quedaba en memoria para la cuenta siguiente.
- **Decisión:** `CaseStore.snapshot()` no incluye las pantallas que solo tienen sus valores iniciales, y `getIniciales()` dice qué campos nadie tocó. Mirar un caso ya no crea versiones.
- **Contratos:** sin cambios.
- **Pendiente para la otra parte:** el borrador no tiene historial en el servidor: lo reemplazado se pierde, salvo las constancias. Se decide con el piloto (E1-09).

### 2026-12-16 · humano/t141-frontend-varias-actividades · pantalla de aeronavegantes, Antártida y varias actividades (T-141, #393, etapa 6)

- **Contexto:** lo hizo claude a pedido del humano, en una rama `humano/` porque toca `frontend/`. Lleva T-139 (#391) y T-140 (#392), y también las etapas 5 (#384) y 7 (#390), de las que sale: es la que se mergea, con «Create a merge commit».
- **Decisión:** debajo de los servicios va un bloque por régimen diferencial, y los dos regímenes se pueden mezclar (DESIGN.md §21.1ah). Las reglas de qué viaja están en `features/caso/differentialDraft.ts`. Con un régimen y una actividad, la solicitud viaja igual que antes.
- **Decisión:** en tareas penosas, la casilla «Los servicios son de actividades distintas» pasa de un selector único a uno por servicio. Solo aparece con dos servicios o más.
- **Decisión:** las horas de vuelo se cargan por función y por servicio. Cada cuántas suma un año lo dice el catálogo, no la pantalla.
- **Decisión:** el resultado y el Excel suman la tabla «Tiempo computado en cada actividad».
- **Arreglo en el contrato:** el control de Prism de T-139 seguía esperando 57 criterios y son 60. Se corrigió en `claude/t139-contrato-varias-actividades`, y T-140 y esta rama lo traen.
- **Verificación:**
  - Tipos, lint, build de la app y del sitio, y `sitio:revisar`. 11 tests nuevos en `regimenesDiferenciales.test.tsx`. La suite completa da 537 de 548: los 11 que fallan son de casos, cuentas, ingreso con Google, inicio, recorrido y transiciones. Sin paralelismo quedan 3, dos de casos y uno de inicio, que fallan igual en una copia sin estos cambios.
  - Seis e2e nuevos, tres con Prism y tres contra FastAPI: desde la pantalla salen exactos los tres ejemplos de T-139.
  - La suite e2e, en Chrome: con Prism pasan 54 de 59 y con FastAPI, 41 de 46. Siete de los diez que fallan son los de siempre: buscan «Probar con un caso de ejemplo» y «120 remuneraciones» (#355 y #343). `calculadoras`, `case` y el `comparativo` de FastAPI fallaron por tiempo y pasan solos.
  - En Chrome, contra el backend de la rama, a 1440, 820 y 390 px, en claro y oscuro: sin desborde ni errores en la consola. En la vista de impresión, la tabla nueva entra en A4.
- **No verificado:** contra un expediente resuelto por ANSES.
- **Pendiente:** falta la etapa 8 y comparar con los cálculos que va a pasar el humano. Los hallazgos de T-140 están en la sección 7 de `docs/etapas-5-a-8-regimenes-especiales.md`.
- **Pendiente para la otra parte:** revisar el PR. Una actividad nueva del catálogo necesita su nombre corto y su rubro, como en T-123.

### 2026-12-18 · claude/combinacion-de-regimenes · cómo se combinan los regímenes (pedido por el humano)

- **Contexto:** el humano pidió investigar cómo se afectan entre sí todos los regímenes, para que el primer haber encuadre el caso según los servicios y muestre el cálculo de cada vía.
- **Documento:** `docs/combinacion-de-regimenes.md`. Tiene la matriz de cada combinación, con la norma, lo que hace hoy Iusia y lo que tendría que hacer. También trae el diseño del encuadre por servicios, el contrato propuesto y un plan en 6 etapas.
- **Hallazgo:** cuatro errores, probados contra `main` (`b28717d`):
  - un docente o un universitario que no cumple su régimen recibe «no cumple» y solo la PUAM, aunque cumpla el régimen general (Decreto 473/92 art. 2 inc. 3; Res. SSS 33/2009);
  - un docente con servicios diferenciales recibe 422, y la Res. SSS 98/2006 los prorratea;
  - un magistrado, un diplomático o un investigador con servicios diferenciales recibe 422, y sus leyes piden 30 años en cualquier régimen de la reciprocidad;
  - la Ley 27.675 y la edad avanzada rechazan los regímenes especiales y los servicios diferenciales.
- **Decisión propuesta:** `POST /v1/encuadre`, aparte de `/v1/haber-inicial`, para que los dorados no cambien y cada vía traiga su solicitud lista. Antes, la etapa 1 suma la vía general a `alternativas`.
- **No verificado:** si ANSES tiene que otorgar la vía que más paga, la edad prorrateada con tres clases y la reglamentación vigente de la reciprocidad.
- **Actualización (2026-12-21):** el documento dice qué se hizo en cada etapa, con sus tareas y PR, y repite las pruebas contra `main` (`8d4f84a`). Las seis etapas están hechas salvo una combinación: la simultaneidad universitaria con otro régimen especial (Res. SSS 33/2009, art. 1 inc. b párr. 3). El encuadre calcula una vía por régimen y no suma el adicional.
- **Pendiente para la otra parte:** leer el documento.

### 2026-12-16 · claude/t140-backend-varias-actividades · backend de aeronavegantes, Antártida y varias actividades (T-140, #392)

- **Decisión:** las cuentas (bonificación, tope y prorrateo entre actividades) van en `motor/computo_diferencial.py`, con fracciones exactas. `motor/varias_actividades.py` agrupa los servicios por actividad. Con una sola sigue `motor/regimenes_diferenciales.py`.
- **Decisión:** un día en dos actividades cuenta una vez, en la que más vale: la Antártida, después la que exige menos años y, a igual cantidad, menos edad.
- **Decisión:** construcción con otra actividad: con 144 de los últimos 180 meses rigen los requisitos de la Ley 26.494 y lo demás cuenta como cualquier servicio. Sin ellos, entra en el prorrateo.
- **Decisión:** discapacidad y ceguera miran todos los servicios: con otra actividad, 422. En la mezcla, el exceso de edad no compensa servicios, tampoco en rural.
- **Decisión:** el reclamo por los años equivalentes (T-127) viene en la mezcla solo si las tareas penosas que exigen menos de 30 años exigen todas los mismos: con años distintos no hay un solo 30 / N.
- **Decisión:** en las fechas de cese, las horas de un servicio cortado van en proporción a los días que quedan, con un aviso.
- **Decisión:** `VERSION_MOTOR` no cambia. 20.000 casos ficticios con ninguno o un régimen dan lo mismo que el motor anterior, también los errores.
- **Verificación:** 1976 tests, 79 en `tests/test_varias_actividades.py` y `tests/test_computo_diferencial.py`, y ruff. Los tres dorados salen exactos, y 9.764 casos mixtos al azar coinciden con una cuenta hecha por separado.
- **No verificado:** contra un expediente resuelto por ANSES.
- **Hallazgos, sin tocar porque cambiarían resultados que ya existen:**
  - el Decreto 8525/68 art. 16 inc. d) compensa servicios con el exceso sobre la edad prorrateada; hoy Iusia lo hace solo en rural y en docentes;
  - el inc. e) descarta las fracciones menores de un mes de la edad prorrateada; con una sola actividad Iusia las exige;
  - un comentario de la UNLP (*Barone*) sostiene que los aeronavegantes necesitan 55 años por la Ley 24.241 art. 157. Se dejaron los 50 del decreto.
- **Pendiente para la otra parte:** la pantalla de T-141 (#393) puede llamar al backend real.

### 2026-12-16 · claude/t139-contrato-varias-actividades · aeronavegantes, Antártida y más de una actividad diferencial (T-139, #391, etapa 6 de #342)

- **Contexto:** etapa 6 de `docs/etapas-5-a-8-regimenes-especiales.md`, que pidió el humano. Iusia no ofrecía los arts. 3 y 4 del Decreto 4257/68 y respondía 422 a un caso con dos regímenes diferenciales.
- **Contratos:** cambio aditivo en v1 sobre `/v1/haber-inicial`. Las solicitudes que ya valían responden igual.
  - `ActividadDiferencial` suma `decreto_4257_art3` (aeronavegantes, 50 años y 30 de servicios) y `decreto_4257_art4` (Antártida e Islas del Atlántico Sur, 55 y 30). El catálogo pasa a 34 actividades, y la primera trae `bonificacion_horas_vuelo`.
  - `Servicio.horas_vuelo`: horas por función, solo con aeronavegantes.
  - `Servicio.actividad_diferencial`: la actividad de cada servicio, para un caso con más de una.
  - `RegimenDiferencialResultado.actividades`: el detalle de cada actividad. Con dos o más prorrateadas faltan `regimen`, `edad_regimen` y `anios_regimen`, que dejan de ser obligatorios en el esquema.
  - Ejemplos dorados nuevos: `haber-inicial-aeronavegante`, `haber-inicial-antartida` y `haber-inicial-dos-diferenciales`, con su control en Prism. `criterios.json` pasa a 60 criterios.
- **Decisión:** la cuenta con varias actividades es la del Decreto 8525/68 art. 16 (t.o. 1975) y el Decreto 55.211/35 art. 65: cada tiempo se lleva a 30 años y la edad baja en proporción a los años de cada una. Lo que pasa de 30 sale del régimen que exige más años.
- **Decisión:** las horas de vuelo y el tiempo doble cuentan para la edad y los servicios, no para la PC ni la PAP: el haber es el del régimen común (Decreto 4257/68 art. 6).
- **Decisión:** no hay un campo `antartida`, que proponía el plan: elegir la actividad del art. 4 ya dice que el tiempo vale doble.
- **Criterios pendientes (#94):** `BONIFICACION_HORAS_DE_VUELO`, `ANTARTIDA_CON_SERVICIOS_COMUNES` y `DOS_REGIMENES_DIFERENCIALES`.
- **No verificado:** el tope del 50 % de la bonificación sigue el ejemplo de la Circular ANSeS (GP) 62/93, que se leyó en un trabajo de Guillermo Jáuregui y no en el texto oficial. Con la letra del decreto, el tope es menor.
- **Contexto:** hasta T-140 (#392), el backend responde 422 a los campos nuevos y el catálogo de 32 actividades (`catalogo_hasta_t140`). Los tres dorados solo se validan contra el esquema.
- **Pendiente para la otra parte:** revisar el contrato. La pantalla va en T-141 (#393).

### 2026-12-16 · humano/t138-frontend-invalidez-pension-especial · pantalla de la invalidez y la pensión en los regímenes especiales (T-138, #387, etapa 7)

- **Contexto:** lo hizo claude a pedido del humano, en una rama `humano/` porque toca `frontend/`. Lleva T-136 (#385) y T-137 (#386), y también la etapa 5 (T-133 a T-135, #384), de la que sale: es la que se mergea, con «Create a merge commit».
- **Decisión:** el retiro y la pensión suman un selector de régimen y sus datos (DESIGN.md §21.1ag). Lo primero es si la persona estaba en funciones; con «No», el cálculo es el general y no se pide nada más. En el régimen general, las solicitudes viajan igual que antes.
- **Decisión:** el bloque «Régimen especial» del resultado pasa a `RegimeSection`, que comparten el haber inicial, el retiro y la pensión.
- **Decisión:** el retiro pasa a Movilidad con su régimen. La pensión especial no ofrece proyectarla y dice por qué: la API no mueve una parte del cargo.
- **Decisión:** la ayuda de «Condición del aportante» suma la regla de la Ley 27.675 (Res. SSS 42/2022 art. 4), que faltaba de la etapa 5. La condición la sigue declarando el usuario.
- **Arreglos de impresión, en todos los resultados:** los criterios tapaban el último paso cuando la trazabilidad pasaba de hoja; ahora los pasos y los criterios van en bloque. La tabla de beneficiarios entra en A4.
- **Verificación:**
  - Tipos, lint, build de la app y del sitio, y `sitio:revisar`. 15 tests nuevos en `invalidezPensionEspecial.test.tsx`. La suite completa da 536 de 537 en dos corridas, con una falla distinta en cada una (casos guardados e importación de la Historia Laboral), que pasan solas.
  - Nueve e2e nuevos, cuatro con Prism y cinco contra FastAPI: desde la pantalla salen exactos los cuatro ejemplos de T-136.
  - La suite e2e, en Chrome: con Prism pasan 53 de 56 (dos de liquidación fallaron por tiempo y pasan solos) y con FastAPI, 39 de 43. Los siete que fallan son los de siempre: cuatro buscan «Probar con un caso de ejemplo» y tres, «120 remuneraciones» (#355 y #343).
  - En Chrome, contra el backend de la rama, a 1440, 820 y 390 px, en claro y oscuro: sin desborde ni errores en la consola. Se revisó el PDF de impresión de una pensión.
- **No verificado:** contra un expediente resuelto por ANSES.
- **Arreglo:** los dos e2e viejos de retiro y pensión entran directo a su pantalla; buscaban enlaces que sacó #355.
- **Hallazgo (anterior a este cambio):** las seis tarjetas de «Empezar un trámite», en Inicio, son enlaces sin nombre accesible en Chrome. El `<article>` de adentro del enlace corta el nombre.
- **Pendiente:** lo que no cubre está en la sección 5 de `docs/etapas-5-a-8-regimenes-especiales.md`. Siguen las etapas 6 y 8. Falta comparar con los cálculos que va a pasar el humano.
- **Pendiente para la otra parte:** revisar el PR, y cambiar ese `<article>` de `InicioPage.tsx` por un `<div>`.

### 2026-12-16 · claude/t137-backend-invalidez-pension-especial · backend de la invalidez y la pensión en los regímenes especiales (T-137, #386)

- **Decisión:** `motor/especial_en_contingencia.py` tiene las reglas de los cinco regímenes. `retiro_invalidez.py` y `pension.py` lo llaman solo si llega un régimen. El reparto al centavo, las garantías y la zona austral siguen igual y toman el haber que resulta.
- **Decisión:** las bases y la deducción de `motor/regimenes_especiales.py` pasan a funciones públicas (`base_docente`, `base_investigador`, `base_120`, `deducir`), porque las usan la ordinaria y esta etapa.
- **Decisión:** sin suplemento rige el cálculo general, con su haber máximo. Con suplemento, en la pensión, el grupo cobra la general más el suplemento, menos la deducción del art. 9 si el régimen la tiene.
- **Decisión:** la pensión de un jubilado no baja del haber mínimo. La deducción se calcula de nuevo sobre la pensión, así que el haber del causante va sin ella: el aviso lo dice.
- **Decisión:** `VERSION_MOTOR` no cambia. 16.000 casos ficticios de retiro y pensión sin régimen, y 6.000 ordinarias de los cinco regímenes, dan lo mismo que el motor de `main`.
- **Verificación:** 1894 tests, 97 en `tests/test_especial_en_contingencia.py`, y ruff. Los cuatro dorados salen exactos.
- **No verificado:** contra un expediente resuelto por ANSES.
- **Pendiente:** la movilidad de una pensión especial, la pensión de un docente jubilado sin el suplemento y la simultaneidad universitaria en invalidez y pensión. Los 12 meses en el cargo que pide la circular no se controlan, tampoco en la jubilación ordinaria docente.
- **Pendiente para la otra parte:** la pantalla de T-138 (#387) puede llamar al backend real.

### 2026-12-16 · claude/t136-contrato-invalidez-pension-especial · invalidez y pensión en los regímenes especiales (T-136, #385, etapa 7 de #342)

- **Contexto:** etapa 7 de `docs/etapas-5-a-8-regimenes-especiales.md`, que pidió el humano. Iusia calculaba el retiro y la pensión de un docente, un investigador, un magistrado o un diplomático como si fueran del régimen general.
- **Contratos:** cambio aditivo en v1. Sin los campos nuevos, ninguna respuesta cambia.
  - `regimen` y `regimen_especial` en `RetiroInvalidezSolicitud` y en `CausantePension`: el régimen es del causante.
  - `RegimenEspecialContingencia`, más chico que el de la ordinaria: `en_funciones`, la base en una sola forma, `fecha_cese` (solo retiro), `suplemento` (solo causante jubilado) y `titulo_ejecucion`. No pide años ni edad.
  - El retiro responde `regimen_especial` con el esquema que ya existía. La pensión, con `RegimenEspecialPensionResultado`, que es del grupo.
  - Ejemplos dorados nuevos: `retiro-invalidez-docente`, `retiro-invalidez-magistrado`, `pension-docente` y `pension-magistrado`, con su control en Prism. `criterios.json` pasa a 57 criterios.
- **Decisión:** la cuenta es la de la circular PREV-11-51 de ANSES: la prestación de la Ley 24.241 más la diferencia hasta el 82 % u 85 %. Vale solo si la persona estaba en funciones, y eso lo declara el usuario.
- **Decisión:** el docente y el investigador en funciones cuentan como aportantes regulares (Res. SSS 33/2005 art. 6 y 41/2005 art. 4), aunque la solicitud diga otra cosa.
- **Decisión:** la pensión de un jubilado va sobre el haber más el suplemento que cobraba. Un docente jubilado sin suplemento responde 422: esa cuenta no se modela.
- **Criterios pendientes (#88):** `SUPLEMENTO_EN_INVALIDEZ_Y_PENSION`, `DEDUCCION_EN_LA_PENSION_DEL_GRUPO`, `PENSION_ESPECIAL_SIN_MAXIMO`, `LIMITE_DEL_CARGO_SOLO_EN_LA_ORDINARIA` e `INVESTIGADOR_SIN_24_MESES`.
- **No verificado:** la circular se leyó en el instructivo de UNTER, que la reproduce. El sitio de ANSES que la publicaba ya no responde.
- **Contexto:** hasta T-137 (#386), el backend responde 422 a los campos nuevos y los cuatro dorados solo se validan contra el esquema.
- **Pendiente para la otra parte:** revisar el contrato. La pantalla va en T-138 (#387).

### 2026-12-16 · claude/informe-regimenes-y-fallos · regímenes más usados, Mendoza y fallos de movilidad

- **Contexto:** el humano pidió reafirmar por internet cómo se calculan los regímenes especiales, con Mendoza, *Galletta*, *Cortés* y los demás fallos, y decir dónde está implementado cada uno. Va a pasar un PDF con los cálculos para compararlos.
- **Documento:** `docs/informe-regimenes-y-fallos.md`. La sección 7 tiene lo que conviene agregar. Nada está decidido.
- **Hallazgos:**
  - Las fórmulas de los cinco regímenes especiales se mantienen.
  - Luz y Fuerza (31.020 beneficios) y Río Turbio suman un suplemento al haber general: hasta el 70 % del promedio de 12 meses y hasta el 82 % del cargo. El plan decía que cobraban el haber general. Iusia no los calcula.
  - *Cortés* (Cámara Federal de Mendoza) toma cada trimestre el mayor entre la Ley 27.609 y el IPC: 64,47 % más que la ley en 03/2024. No está como fórmula, pero se puede cargar como regla del título.
  - *Galletta*, con la fórmula literal desde 2021, queda 6,77 % debajo de la ley en 06/2024, y rige el piso. La Sala hizo lugar a una aclaratoria en diciembre, que no se encontró.
  - *Guzmán* (CSJN, 2016) saca la deducción del art. 9 inc. 2 a los docentes. Iusia la saca solo con una sentencia cargada: no la muestra como reclamo.
- **Verificación:** con las series del repositorio se reproducen exactos el 553,55 % y el 1.129,07 % de *Galletta*. El segundo es el IPC de 03/2021 a 03/2024, no la Ley 27.426.
- **No verificado:** la Res. MTEySS 268/2009, el Decreto-Ley 4176/77 de Mendoza y la aclaratoria. Seis de los fallos de cámara salen de un comparativo.
- **Pendiente para la otra parte:** nada todavía.

### 2026-12-16 · claude/etapas-5-a-8-regimenes-especiales · qué falta de los regímenes especiales (etapas 5 a 8 de #342)

- **Contexto:** el humano pidió dejar mergeada la etapa 4 y un documento con lo que sigue, para pasárselo a antigravity. La etapa 4 entró en `main` con #375, que lleva #373 y #374.
- **Documento:** `docs/etapas-5-a-8-regimenes-especiales.md`. Cada etapa dice qué hace hoy Iusia, qué dice la norma, las tareas de contrato, backend y pantalla, los casos de prueba y lo que falta resolver. La sección 7 junta los pendientes sueltos.
- **Decisión:** el orden recomendado es 5, 7, 6 y 8. La 7 va antes porque hoy el retiro y la pensión de un docente o de un magistrado se calculan como si fueran del régimen general.
- **Correcciones al plan** (`docs/regimenes-especiales.md`), al releer las normas:
  - Ley 27.675: el exceso de edad sí compensa servicios, pero solo desde la edad de la jubilación ordinaria (Res. SSS 42/2022 art. 1 inc. a).
  - Ley 27.546: conserva el texto anterior quien ya reunía los requisitos al 07/04/2020, aunque haya cesado después (Res. SSS 10/2020 anexo I pt. 11). El diseño lo limitaba a los ceses anteriores.
- **Verificación:** en `main` con la etapa 4 ya unida, 1753 tests del backend, ruff, los tipos del frontend y los 77 tests de pantalla de estos regímenes. No se corrieron los e2e ni la suite completa del frontend.
- **Pendiente para la otra parte:**
  - Leer el documento. El contrato de T-130 (#373) se mergeó sin la revisión de antigravity, a pedido del humano: si algo no cierra, abrir un pedido.
  - #366 quedó sin tocar. Tiene conflictos solo en `MEMORY.md`, y la sección 7 del documento dice cómo destrabarlo.

### 2026-12-16 · humano/t135-frontend-ley-27675 · pantalla de la jubilación de la Ley 27.675 (T-135, #381, etapa 5)

- **Contexto:** lo hizo claude a pedido del humano, en una rama `humano/` porque toca `frontend/`. Lleva T-133 (#379) y T-134 (#380): es la que se mergea, con «Create a merge commit».
- **Decisión:** «Jubilación especial (Ley 27.675)» es una prestación más de la carga (DESIGN.md §21.1af). Con ella aparecen la fecha de la solicitud y la del diagnóstico, y no aparecen el régimen especial ni el régimen de cada servicio, que la API rechaza. El resultado se muestra como viene.
- **Decisión:** el diagnóstico es un dato de salud. La carga no pregunta ni nombra la enfermedad, y al cambiar de prestación la fecha sale del borrador y de la solicitud ya armada. La lista de casos sigue diciendo «Jubilación ordinaria».
- **Hallazgo:** el PDF sellado lleva adjunta la solicitud entera (`constancia.json`), también con la fecha del diagnóstico. La ayuda del campo y la guía de usuario lo avisan. La verificación pública no la muestra.
- **Verificación:**
  - Tipos, lint, build de la app y del sitio, y `sitio:revisar`. 9 tests nuevos en `ley27675.test.tsx`. La suite completa da 515 de 522: los 7 que fallan son de casos, cuentas, inicio y recorrido, por tiempo, y pasan al correr cada archivo solo.
  - Cuatro e2e nuevos, dos con Prism y dos contra FastAPI: desde la pantalla salen exactos los dos ejemplos de T-133.
  - Los e2e de la carga y de los regímenes, en Chrome: con Prism pasan 21 de 21 y con FastAPI, 16 de 19. Los tres que fallan buscan «120 remuneraciones», que desde #343 aparece dos veces.
  - En Chrome, contra el backend de la rama, a 1440, 820 y 390 px, en claro y oscuro: sin desborde ni errores en la consola.
- **No verificado:** contra un expediente resuelto por ANSES, la vista de impresión y el resto de los e2e.
- **Pendiente para la otra parte:** revisar el PR.

### 2026-12-16 · claude/t134-backend-ley-27675 · backend de la jubilación de la Ley 27.675 (T-134, #380)

- **Decisión:** `motor/ley_27675.py` evalúa los requisitos a `fecha_solicitud`, y el haber lo calcula `calcular_haber_inicial`, como en la ordinaria. Movilidad, liquidación y comparativo no cambian: rige la movilidad general (art. 26).
- **Decisión:** la cuenta de los años que faltan (hijos y exceso de edad) sale de `_requisitos` a `acreditar_servicios`, en `motor/servicios.py`. La usan la jubilación ordinaria y esta.
- **Decisión:** si la solicitud es anterior al 18/07/2022, el día en que se publicó la ley, se suma el requisito «Vigencia», que no se cumple.
- **Decisión:** `VERSION_MOTOR` no cambia: 12.000 casos ficticios con la ordinaria y la edad avanzada dan lo mismo que el motor de `main`.
- **Verificación:** 1792 tests, 37 nuevos en `tests/test_ley_27675.py`, y ruff. Los dos dorados salen exactos.
- **No verificado:** contra un expediente resuelto por ANSES.
- **Pendiente:** el retiro y la pensión de estas personas (Res. SSS 42/2022 art. 4), para la etapa 7. Las etapas 6, 7 y 8 esperan los cálculos que va a pasar el humano.
- **Pendiente para la otra parte:** la pantalla de T-135 (#381) puede llamar al backend real.

### 2026-12-16 · claude/t133-contrato-ley-27675 · jubilación especial de la Ley 27.675 (T-133, #379, etapa 5)

- **Contexto:** etapa 5 de `docs/etapas-5-a-8-regimenes-especiales.md`, que pidió el humano. Iusia no ofrecía la jubilación para personas con VIH o hepatitis B o C.
- **Contratos:** cambio aditivo en v1 sobre `/v1/haber-inicial`.
  - `prestacion` suma `jubilacion_ley_27675`. Con ella son obligatorias `fecha_solicitud` y la nueva `fecha_diagnostico`, que con otra prestación responde 422.
  - `requisitos` trae «Edad» (50), «Servicios con aportes» (20) y «Antigüedad del diagnóstico» (10 años), medidos a la solicitud y no al cese.
  - Si no se cumple, `alternativas` trae la ordinaria, la edad avanzada y la PUAM.
  - Ejemplos dorados nuevos `haber-inicial-ley-27675` y `haber-inicial-ley-27675-hijos`, con su control en Prism. `criterios.json` pasa a 52 criterios.
- **Decisión:** el exceso de edad compensa servicios solo desde los 65 o 60 años, no desde los 50 (Res. SSS 42/2022 art. 1 inc. a).
- **Decisión:** el diagnóstico es un dato de salud. La API no pide cuál es la enfermedad y la respuesta informa los años, no la fecha. La jubilación ordinaria no sugiere esta vía.
- **Decisión:** con un régimen especial o servicios diferenciales, 422. La Res. SSS 42/2022 art. 3 la hace compatible con los suplementos, pero no dice cómo se calculan juntos.
- **Criterio pendiente (#15):** `HIJOS_EN_LA_LEY_27675`. Los años por hijos cuentan para los 20: el art. 22 bis los admite para llegar a la PBU, que integra esta jubilación. Ninguna norma leída lo dice en forma expresa.
- **Hallazgo:** la Res. SSS 42/2022 art. 4 también cambia el retiro y la pensión de estas personas: con 20 años son aportantes regulares. No está en el contrato.
- **Contexto:** hasta T-134 (#380), el backend responde 422 a la prestación nueva y los dos dorados solo se validan contra el esquema.
- **Pendiente para la otra parte:** revisar el contrato. La pantalla va en T-135 (#381).

### 2026-12-16 · humano/t132-frontend-prorrateo-docente · pantalla del prorrateo docente (T-132, #372, etapa 4 de #342)

- **Contexto:** lo hizo claude a pedido del humano, en una rama `humano/` porque toca `frontend/`. Lleva T-130 (#370) y T-131 (#371): es la que se mergea, con «Create a merge commit».
- **Decisión:** la carga suma un solo campo, «Años en escuelas muy desfavorables o de educación especial (opcional)», y solo en el docente (DESIGN.md §21.1ae). Va sin bonificar: la cuenta de 4 por 3 la hace la API.
- **Decisión:** el prorrateo no se pide ni se elige. La ayuda de «Años de servicios en el régimen» dice que, si no alcanzan, se prorratean con los demás servicios. Los requisitos, los pasos, los avisos y los criterios se muestran como vienen.
- **Decisión:** con la demostración, un docente con menos años de los que pide la ley pide el ejemplo del prorrateo, y uno con años en esas escuelas, el de la bonificación.
- **Arreglo:** un texto en un campo opcional de años mostraba «Invalid input», en inglés. Ahora dice qué cargar, en todos los regímenes.
- **Verificación:**
  - Tipos, lint, build de la app y del sitio, y `sitio:revisar`. 8 tests nuevos en `regimenesEspeciales.test.tsx`. La suite completa da 512 de 513: uno de `casos.test.tsx` falla con toda la suite junta y pasa solo.
  - Cuatro e2e nuevos, dos con Prism y dos contra FastAPI: desde la pantalla salen exactos los dos ejemplos de T-130.
  - Los demás e2e, en Chrome: con Prism pasan 47 de 50 y con FastAPI, 28 de 36. Los once que fallan son los de la entrada de T-129: nueve vienen de #355 y #343, y dos tienen fijo el puerto 8000.
  - En el navegador, contra el backend de la rama, a 1440, 820 y 390 px, en claro y oscuro: sin desborde ni errores en la consola. En la vista de impresión salen los requisitos y todos los pasos abiertos.
- **No verificado:** contra un expediente resuelto por ANSES, como en T-131.
- **Pendiente para la otra parte:** revisar el PR.

### 2026-12-16 · claude/t131-backend-prorrateo-docente · backend del prorrateo docente (T-131, #371)

- **Decisión:** `motor/prorrateo_docente.py` evalúa los requisitos del docente. Los años comunes son los meses con aportes de `servicios`, sin contar dos veces un período simultáneo, menos los docentes sin bonificar.
- **Decisión:** solo prorratea si los años docentes no alcanzan. En 16.720 casos ficticios comparados con el motor de `main`, los 2.880 que cumplían salen idénticos y el haber no cambia en ninguno. Otros 3.248 pasan a cumplir.
- **Decisión:** hacen falta 12 meses de servicios comunes. Los años docentes llegan enteros, así que una diferencia menor puede ser su propia fracción.
- **Decisión:** el exceso de edad compensa servicios, 2 años por 1, desde la edad prorrateada. El texto original de la Res. SSS 33/2005 lo negaba; la Res. SSS 98/2006 sacó esa frase. El aviso lo cuenta.
- **Decisión:** lo que ninguna norma leída aclara se avisa en el resultado: los meses de moratoria cuentan como comunes, y la bonificación vale para el mínimo de 10 años docentes.
- **Decisión:** `VERSION_MOTOR` pasa a 1.4.0, porque cambia la respuesta de los docentes que no cumplían. Se regeneraron los ejemplos de constancias, de salud y del manifiesto.
- **Corrección:** las secciones 3.2, 6.1 y 8.2 D de `docs/regimenes-especiales.md`. Los 10 años docentes son el mínimo para prorratear; el documento lo tenía al revés.
- **Verificación:** 1753 tests, 44 nuevos en `tests/test_prorrateo_docente.py`, y ruff. Los dos dorados salen exactos.
- **No verificado:** contra un expediente resuelto por ANSES.
- **Pendiente:** un docente sin servicios comunes al que le faltan años también podría compensar con el exceso de edad (Res. SSS 98/2006). Iusia todavía dice que no. Siguen las etapas 5 a 8.
- **Pendiente para la otra parte:** la pantalla de T-132 (#372) puede llamar al backend real.

### 2026-12-16 · claude/t130-contrato-prorrateo-docente · prorrateo docente con servicios comunes (T-130, #370, etapa 4 de #342)

- **Contexto:** etapa 4 del plan de `docs/regimenes-especiales.md` (#342), que pidió el humano. Un docente con 10 años o más, pero menos de 25 o 30, y otros servicios se jubila por la Ley 24.016 art. 3 con un prorrateo. Iusia decía que no cumplía.
- **Contratos:** cambio aditivo en v1 sobre el régimen `docente` de `/v1/haber-inicial`.
  - `RegimenEspecialSolicitud.anios_escuelas_desfavorables`, opcional: años efectivos en escuelas muy desfavorables o de educación especial, que cuentan 4 por cada 3.
  - Con prorrateo, `requisitos` trae «Edad», «Servicios docentes» y «Prorrateo con servicios comunes», y `trazabilidad`, los pasos «Años equivalentes (prorrateo docente)» y «Edad exigida (prorrateo docente)».
  - Ejemplos dorados nuevos `haber-inicial-docente-prorrateo` y `haber-inicial-docente-bonificacion`, con su control en Prism. `criterios.json` pasa a 51 criterios.
- **Decisión:** la fórmula es la de los regímenes diferenciales, con 25 o 30 años docentes y las edades 60 o 57. No va por analogía: el Decreto 473/92 art. 2 inc. 4 y la Res. SSS 98/2006 remiten al art. 16 del Decreto 8525/68. La edad y los años quedan en meses enteros (inc. e).
- **Decisión:** el 82 % no se reduce, porque el art. 3 prorratea «a los fines del otorgamiento del beneficio». La respuesta lo avisa.
- **Criterios pendientes (#88):** `PRORRATEO_DOCENTE_MIXTO` y `BONIFICACION_DOCENTE_4_POR_3`. Los tiene que validar un previsionalista.
- **No verificado:** el texto ordenado en 1975 del Decreto 8525/68 (se leyó el original, en el Boletín Oficial de 1969) y la circular PREV-11-32 de ANSES. Ningún fallo leído resuelve si el 82 % se reduce.
- **Contexto:** hasta T-131 (#371), el backend responde 422 al campo nuevo y los dos dorados solo se validan contra el esquema.
- **Pendiente para la otra parte:** revisar el contrato. La pantalla (T-132, #372) suma un campo opcional, solo en el docente.

### 2026-12-15 · humano/detector-de-movimiento · las animaciones se apagaban en una computadora normal (pedido por el humano)

- **Contexto:** el humano vio en otra computadora, con un clon nuevo de `main`, que faltaban las transiciones y los SVG animados. Era el detector del modo liviano (#340): contaba ocho cuadros lentos y la carga de `npm run dev` ya los juntaba. Pasaba a liviano y lo recordaba 30 días. En el build no pasaba.
  - Comparé las animaciones de `main` con las de `3efe383` en 12 pantallas: las del rediseño (#355) y la landing (#354) están. `hilo-traza` (momento C del hilo) y el brillo del pórtico de Inicio salieron con el rediseño.
- **Decisión:** el detector mide con la página ya cargada y decide por tramos de medio segundo: pasa a liviano si el 40 % es lento (DESIGN.md §15.5). Lo medido vale una semana, en `iusia-movimiento-2`; al arrancar se borra la clave vieja, así quien quedó en liviano por error vuelve a las animaciones.
- **Decisión:** Cuenta → Preferencias → Animaciones: Automáticas, Completas o Livianas (`iusia-animaciones`). La elección de la persona manda sobre el detector.
- **Verificación:**
  - Con Chrome sin ventana, el servidor de desarrollo y el build: a velocidad normal y dos veces más lenta no se activa, tampoco con el servidor recién arrancado y su caché borrada. Cuatro veces más lenta, se activa en la segunda visita al acceso; seis veces, en la primera.
  - Pruebas: tipos, lint y unitarios, con 9 tests del detector y uno de la preferencia. Falla `inicio` por tiempo, como antes.
  - e2e con Prism: 43 de 48. `comparativo`, `cuenta` y `recorrido` buscan «Probar con un caso de ejemplo», que el rediseño (#355) sacó de Inicio: fallan igual en `main`. `calculadoras` y `liquidacionJudicial`, por tiempo, pasan solas.
- **Pendiente para la otra parte:** los e2e de Inicio esperan el botón del caso de ejemplo. Decidir si vuelve o si se actualizan las pruebas.

### 2026-12-15 · humano/landing-escenas · la landing con escenas que se mueven (pedido por el humano)

- **Contexto:** los cambios los hizo el humano en su copia local. claude los pasó a una rama desde `main`, los verificó y abrió el PR. `Heroe.tsx` se fusionó con el modo liviano de #340.
- **Cambios:**
  - **Héroe:** el laurel sube en doble hélice alrededor de la columna, en verde y con brillo. Sale la nota «30 días de prueba».
  - **La cifra se dicta:** la balanza es una obra por fases (`balanza-pliego.ts`). El travesaño y los platillos oscilan al entrar en vista y se inclinan según el término elegido; el pedestal queda quieto.
  - **Oficial y judicial:** el compás pasa a dos pliegos, «oficial» y «judicial», con un reloj de arena en el medio. El archivo sigue siendo `compas-escalas.svg`.
  - **Confidencialidad:** cada promesa lleva una escena animada en lugar del ícono. Salen el título visible y el diagrama del PDF local; queda un `h2` para el lector de pantalla.
  - **Los datos:** la pluma recorre un gráfico escalonado de movilidad.
  - **Cierre:** un sol semicircular completo, con 37 rayos, arcos y una órbita. Sale la nota de los 30 días.
  - **Banda de emisión:** un destello la recorre cada 9 s.
- **Decisión:** cada bucle se detiene fuera de la vista (`usePausado`) y no corre con movimiento reducido.
- **Verificación:**
  - tipos, lint, los 11 tests de la landing, el build de la app y el del sitio, y `sitio:revisar`;
  - e2e en Chrome: 26 de 26 del sitio. De la app, el de la landing falló una vez por tiempo junto con `smoke` y solo pasó 9 de 9;
  - `generar-landing.mjs` reproduce los grabados sin diferencias;
  - capturas a 1440 px en claro y oscuro y a 390 px, sin desborde ni errores en la consola.
- **No verificado:** la suite unitaria completa y los cuadros por segundo en un equipo lento.
- **Pendiente:**
  - los bucles nuevos no siguen el modo liviano (la regla de `index.css` no nombra la landing);
  - quedan sin uso los estilos `.s-pdf-local*` y `.landing-heroe-nota`, y el grabado `pluma-expediente.svg`;
  - `frontend/sitio/DESIGN.md` §7 y §8 describe la versión anterior;
  - «30 días de prueba» sigue en las preguntas frecuentes y en el llamado de las páginas internas del sitio.
- **Pendiente para la otra parte:** revisar el PR.

### 2026-12-15 · humano/t129-frontend-equivalencia-diferencial · pantalla de los años diferenciales equivalentes (T-129, #361, etapa 3 de #342)

- **Contexto:** lo hizo claude a pedido del humano, en una rama `humano/` porque toca `frontend/`. Sale de `humano/t126-frontend-movilidad-especial` (#358) y lleva T-127 y T-128: va después de #356 y de #358.
- **Decisión:** en «Reclamos posibles», los años equivalentes van en un grupo aparte de los topes, con una tarjeta por lectura (DESIGN.md §21.1ad). El respaldo va siempre escrito («Fallos de cámara» o «Voto en disidencia»), y «En contra» pesa lo mismo que «A favor».
- **Decisión:** la cuenta de cada lectura va en su tarjeta, con `StepTraceList` y su `label`, y no entre los pasos del haber. El Excel suma respaldo, en contra y años en «Reclamos», y una hoja de pasos por lectura.
- **Decisión:** con la demostración, un petrolero sin servicios comunes pide el ejemplo nuevo.
- **Arreglo:** las tarjetas de reclamo se veían con la opacidad de una opción no disponible.
- **Verificación:**
  - Tipos, lint, build de la app y del sitio. 8 tests nuevos (`equivalenciaDiferencial.test.tsx`). La suite completa da 500 de 502: inicio y recorrido fallan por tiempo y pasan solos.
  - Dos e2e nuevos, uno con Prism y otro contra FastAPI: desde la pantalla sale exacto el ejemplo de T-127, con $ 743.182,22 y $ 668.182,22.
  - Los demás e2e, en Chrome: con Prism pasan 45 de 48 y con FastAPI, 26 de 34. Los once que fallan son los de la entrada de T-126: nueve vienen de #355 y #343, y dos tienen fijo el puerto 8000.
  - En el navegador, contra el backend de la rama, a 1440, 820 y 390 px, en claro y oscuro: sin desborde ni errores en la consola. La vista de impresión muestra las dos lecturas con sus pasos abiertos.
- **No verificado:** contra una sentencia con su liquidación, como en T-128.
- **Pendiente para la otra parte:** revisar el PR.

### 2026-12-15 · claude/t128-backend-equivalencia-diferencial · backend de los años diferenciales equivalentes (T-128, #360)

- **Decisión:** `motor/equivalencia_diferencial.py` cuenta los años de cada lectura con los días de cada servicio, por tramo (PC y PAP) y tipo, y redondea al final con la regla del art. 24: una fracción mayor de seis meses es un año. Un período simultáneo cuenta una vez, y en el régimen. Los años de más son los últimos trabajados.
- **Decisión:** el haber de cada lectura usa los mismos topes: 35 años y art. 26 en la PC, mínimo y máximo en el haber. Si el haber no cambia, el reclamo no viene. No se combina con *Barrios* ni con los otros reclamos.
- **Decisión:** si los servicios diferenciales alcanzan solos los años del régimen, `en_contra` avisa que el caso es el de *Von Diezelski*.
- **Decisión:** el comparativo y las fechas de cese no muestran el reclamo, así que no lo calculan ni marcan su criterio.
- **Decisión:** `VERSION_MOTOR` pasa a 1.3.0, porque cambia la respuesta de los casos de tareas penosas. Se regeneraron los ejemplos de constancias, de salud y del manifiesto.
- **Verificación:** 1707 tests, 34 nuevos en `tests/test_equivalencia_diferencial.py`, y ruff. Los tres dorados salen exactos.
- **No verificado:** contra una sentencia con su liquidación. Las cuentas salen de lo que dicen los fallos.
- **Pendiente:** las etapas 4 a 8 de `docs/regimenes-especiales.md`.
- **Pendiente para la otra parte:** la pantalla de T-129 (#361) puede llamar al backend real.

### 2026-12-15 · claude/t127-contrato-equivalencia-diferencial · años diferenciales equivalentes en la PC y la PAP (T-127, #359, etapa 3 de #342)

- **Contexto:** etapa 3 del plan de `docs/regimenes-especiales.md` (#342), que pidió el humano. ANSES cuenta cada año en tareas penosas como uno en la PC y la PAP; hay fallos de cámara que lo cuentan como 30 / N.
- **Contratos:** cambio aditivo en v1 sobre `CriterioJudicialHaber`, en `criterios_judiciales` de `/v1/haber-inicial`.
  - `criterio` suma `equivalencia_diferencial` (todos los años diferenciales) y `equivalencia_diferencial_excedente` (solo los que pasan de los años del régimen).
  - Campos opcionales nuevos, solo en esos dos: `respaldo` (`camara_federal` o `voto_en_disidencia`), `en_contra` y `trazabilidad`.
  - Ejemplo dorado nuevo `haber-inicial-equivalencia-diferencial`, con su control en Prism: 30 años en boca de pozo, $ 653.182,22 de ANSES, $ 743.182,22 con todos los años y $ 668.182,22 solo con el excedente. `haber-inicial-petrolero` y `haber-inicial-tareas-penosas` suman la primera lectura. `criterios.json` pasa a 49 criterios.
- **Decisión:** las dos lecturas van como reclamos separados, cada uno con su importe y quién lo sostiene. Al releer los fallos, *López* (CFSS, Sala I, 2022) y *Nieva* (Sala II, 2019) respaldan la primera. La segunda solo está en la disidencia de *Von Diezelski* (Sala I, 2011), cuya mayoría rechazó la equivalencia. Por eso `en_contra` viene siempre.
- **Decisión:** solo en tareas penosas. En construcción, rural, discapacidad y ceguera no se encontraron fallos.
- **Criterio pendiente (#94):** `EQUIVALENCIA_DIFERENCIAL_PC_PAP`. Lo tiene que validar un previsionalista.
- **No verificado:** el texto oficial de la Ley 18.037 art. 32 y del Decreto 8525/68 art. 16 inc. c); se toman de las citas de los fallos. Los fallos se leyeron en copias no oficiales.
- **Contexto:** hasta T-128 (#360), el backend no manda los reclamos nuevos y los tests comparan los dorados sin ellos (`sin_equivalencia`).
- **Pendiente para la otra parte:** revisar el contrato. La pantalla (T-129, #361) tiene que mostrar el respaldo y los fallos en contra de cada lectura.

### 2026-12-15 · humano/t126-frontend-movilidad-especial · pantalla de la movilidad propia de los regímenes especiales (T-126, #349, etapa 2 de #342)

- **Contexto:** lo hizo claude a pedido del humano, en una rama `humano/` porque toca `frontend/`. Sale de `humano/t123-frontend-diferenciales` (#356), que lleva T-121 a T-125: va después de ese PR.
- **Decisión:** la serie del cargo es una sola por caso (`cargo.serie`), no de cada pantalla: se carga en Movilidad, Liquidación o Comparativo y vale en las tres (`useSerieDelCargo`). Cambiarla saca los resultados que salieron de ella. Las reglas están en `features/movilidad/regimenMovil.ts` y los campos en `RegimenMovilFields.tsx` (DESIGN.md §21.1ac).
- **Decisión:** la pantalla valida antes de enviar lo que la API rechaza con 422: meses repetidos, sin la remuneración vigente en el mes base, un mes base anterior al régimen y los tramos de sentencia. Los meses posteriores al cálculo no viajan, y lo dice.
- **Decisión:** en la movilidad, el régimen es el segundo escenario, en el lugar de la sentencia: no van juntos. Los nombres salen de la respuesta (`nombresDeEscenarios`), así también valen en un caso guardado. Al sellar, el escenario general va sin `regimen_especial`.
- **Decisión:** del haber inicial se toman el haber general otorgado, el haber del régimen (magistrados y Servicio Exterior) y el título que excluye la deducción. La remuneración del cese se ofrece como primer mes de la serie. Con la simultaneidad de la Ley 26.508 no hay régimen que mover y el comparativo lo dice.
- **Decisión:** en un docente, el comparativo avisa que lo cobrado no se puede estimar (RIPDOC) y deja pegar los recibos ahí mismo: quedan en Liquidación, que es donde viven.
- **Arreglo:** la flecha de un plegado dentro de otro quedaba girada (`.campo-opcional-chevron`). `PlanillaInput` acepta `title`, para cuando hay dos en la misma pantalla.
- **Verificación:**
  - Tipos, lint, build de la app y del sitio. 25 tests nuevos (`movilidadEspecial.test.tsx`). La suite completa da 492 de 494: inicio y navegación fallan por tiempo y pasan solos.
  - e2e nuevos: 4 con Prism y 5 contra FastAPI. Desde las pantallas salen exactos los cuatro dorados de T-124, y la liquidación que nace del comparativo reproduce sus $ 532.740,36.
  - Los demás e2e, en Chrome: con Prism fallan 3 y con FastAPI 6, los nueve viejos que ya fallaban en `main` desde #355 y #343 (entrada de T-123).
  - En el navegador, contra el backend de la rama, a 1440, 820 y 390 px, en claro y oscuro: sin desborde ni errores en la consola. En la vista de impresión, la tabla nueva entra en A4.
- **No verificado:** contra una liquidación real con recibos, como en T-125.
- **Pendiente para la otra parte:** revisar el PR. Una pantalla nueva que mueva un haber especial usa `RegimenMovilFields` y `useSerieDelCargo`, y nunca calcula el 82 %.

### 2026-12-15 · humano/t123-frontend-diferenciales · pantalla del catálogo ampliado de tareas penosas (T-123, #346, etapa 1 de #342)

- **Contexto:** lo hizo claude a pedido del humano, en una rama `humano/` porque toca `frontend/`. Sale de `main` con el rediseño de #355 y lleva las dos etapas ya juntas: T-121 (#350), T-122 (#351), T-124 (#352) y T-125 (#353). Es la que se mergea, con «Create a merge commit».
- **Decisión:** las 27 actividades de tareas penosas se eligen en un combobox propio, `ActivityPicker`, agrupadas por rubro y con buscador (DESIGN.md §21.1ab). Discapacidad y ceguera siguen con el desplegable nativo. El rubro y las palabras de búsqueda viven en `activitySectors.ts`; un test exige que cada actividad del catálogo tenga su rubro.
- **Decisión:** la declaración de insalubridad se carga debajo de la tarjeta de la actividad, una por servicio del régimen, y no dentro de cada servicio: la actividad se elige después de los servicios, y ahí arriba no se vería aparecer. Viaja solo con `decreto_4257_art1_b`, `decreto_4257_art1_f` u «Otra actividad» y con algún dato cargado (`withInsalubrityDeclaration`). El borrador la conserva.
- **Decisión:** el mock pide los ejemplos del petrolero, del camionero autónomo y del lugar insalubre según la solicitud.
- **Arreglo:** en el indicador de pasos de #355, «Remuneraciones» se partía en dos renglones. Ahora cada paso mide lo que su nombre. Los `select` de la carga usan la flecha de la casa.
- **Verificación:**
  - Tipos, lint y build. Los cinco tests de `regimenesDiferenciales.test.tsx` que esperaban 10 opciones ahora recorren el selector nuevo, y hay 7 tests nuevos. En la suite completa fallan por tiempo entre 2 y 7 tests de 469, distintos en cada corrida, y pasan solos. En una copia limpia de `main`, en la misma PC, fallan entre 3 y 7 de las mismas familias.
  - Las dos etapas juntas: 1670 tests del backend, ruff y Redocly.
  - e2e en Chrome con Prism: 40 de 43. Contra FastAPI: 22 de 28. El petrolero, el camionero autónomo y el lugar insalubre dan los dorados de T-121 exactos.
  - Los 9 e2e que fallan no son de este cambio: buscan «Probar con un caso de ejemplo» y los enlaces de la carga a retiro y pensión, que sacó #355, y «120 remuneraciones», que desde #343 aparece varias veces. Los seis de FastAPI se corrieron en una copia limpia de `main` y fallan igual.
  - En el navegador, contra el backend de la rama, a 1440 px y en un teléfono, en claro y oscuro, sin desborde ni errores en la consola.
- **Pendiente para la otra parte:** revisar el PR. Una actividad nueva en el catálogo necesita su nombre corto en `activityLabels` (lo exige `tsc`) y su rubro en `activitySectors.ts` (lo exige el test).

### 2026-12-15 · claude/t125-backend-movilidad-especial · backend de la movilidad propia de los regímenes especiales (T-125, #348)

- **Decisión:** `motor/movilidad_especial.py` calcula el haber de cada mes desde la serie del cargo: haber general + suplemento − deducción. La movilidad y la liquidación usan la misma clase (`RegimenMovil`), y el comparativo compone la liquidación, como los demás escenarios.
- **Decisión:** en la liquidación, el haber del régimen no lleva el tope del haber máximo, igual que en el haber inicial. `tope_declarado_inconstitucional` responde 422, porque ahí no hay tope que invalidar. El título que excluye la deducción va en `regimen_especial.deduccion`.
- **Decisión:** el mínimo garantizado se compara con el haber del régimen y no con el haber general.
- **Decisión:** en el comparativo, «Sin tope del haber máximo» sale solo de los escenarios que tienen tope. Con la simultaneidad de la Ley 26.508, el escenario del régimen no aplica: no hay una regla leída para mover el adicional con el cargo.
- **Decisión:** `VERSION_MOTOR` no cambia: sin los campos nuevos, ninguna respuesta cambia.
- **Verificación:** 1625 tests, 48 nuevos en `tests/test_movilidad_especial.py`, y ruff. Los cuatro dorados de T-124 salen exactos, y el retroactivo del comparativo docente es el de `liquidacion-docente`.
- **No verificado:** contra una liquidación real. Las cuentas salen de las normas; falta un caso con recibos para contrastarlas.
- **Pendiente:** el índice RIPDOC como serie, para estimar lo que pagó ANSES a un docente. Las etapas 3 a 8 de `docs/regimenes-especiales.md`.
- **Pendiente para la otra parte:** la pantalla de T-126 (#349) puede llamar al backend real.

### 2026-12-15 · claude/t124-contrato-movilidad-especial · movilidad propia de los regímenes especiales (T-124, #347, etapa 2 de #342)

- **Contexto:** etapa 2 del plan de `docs/regimenes-especiales.md` (#342), que pidió el humano. Iusia calculaba el haber inicial de un docente o de un magistrado y después lo movía con la movilidad general, que no es la de su ley.
- **Contratos:** cambio aditivo en v1. Sin los campos nuevos, ninguna respuesta cambia.
  - `MovilidadRegimenEspecial`: régimen, haber general del mes base, `remuneraciones_cargo` (la remuneración del cargo en cada mes en que cambia) y, en magistrados y Servicio Exterior, `haber_regimen_inicial`. `deduccion: false` es para el título que la excluye.
  - `regimen_especial` en `MovilidadSolicitud` y `LiquidacionSolicitud`. Cada mes de la respuesta trae `regimen_especial` (`MesRegimenEspecial`): cargo, haber del régimen, haber general, suplemento y, si el régimen la tiene, deducción con el haber máximo usado.
  - `ComparativoSolicitud.remuneraciones_cargo` suma a la propuesta «Movilidad del régimen especial». En un escenario propio va `movilidad_regimen_especial: true`.
  - Ejemplos dorados: `movilidad-docente`, `movilidad-magistrado`, `liquidacion-docente` y `comparativo-docente`, con sus controles en Prism. `criterios.json` pasa a 47 criterios.
- **Decisión:** el haber del régimen es 82 % del cargo en docentes (Ley 24.016 art. 4; CSJN, *Gemelli*) y docentes universitarios (Ley 26.508 art. 1 inc. c), y 85 % en investigadores (Ley 22.929 art. 7). En magistrados y Servicio Exterior, el haber sigue la variación porcentual del cargo (Res. SSS 10/2020).
- **Decisión:** la serie del cargo la carga el usuario, porque no hay una tabla oficial por cargo.
- **Hallazgo:** ANSES no mueve el haber docente con el cargo. Usa índices promedio del sector: el RIPDOC en la Ley 24.016 (Res. SSS 30/2011 art. 5) y el aumento salarial acordado en la Ley 26.508 (Res. SSS 33/2009 art. 2). Por eso, sin lo cobrado, el comparativo avisa que el retroactivo no es el que se reclamaría.
- **Criterios pendientes (#88):** `MOVILIDAD_ESPECIAL_SERIE_DEL_USUARIO`, `MOVILIDAD_DOCENTE_POR_EL_CARGO`, `SUPLEMENTO_MENSUAL_CONTRA_HABER_GENERAL_MOVIL` y `APORTES_DIFERENCIALES_NO_VERIFICADOS`.
- **Contexto:** hasta T-125 (#348), el backend responde 422 a los campos nuevos, y los cuatro dorados solo se validan contra el esquema.
- **Pendiente para la otra parte:** revisar el contrato. La pantalla (T-126, #349) tiene que:
  - pedir la serie del cargo en Movilidad, Liquidación y Comparativo cuando el caso es de un régimen especial;
  - mostrar el detalle de cada mes;
  - decir en un docente que lo cobrado no se puede estimar.

### 2026-12-14 · claude/t122-backend-catalogo-diferenciales · backend del catálogo ampliado de tareas penosas (T-122, #345)

- **Decisión:** las 19 actividades por decreto van en `data/actividades_diferenciales.csv`, con regla de frescura `por_norma`. Cada fila trae la edad, los años, los sexos, la modalidad, la norma del prorrateo y la contribución.
  - `tablas/actividades_diferenciales.py` la valida y `_de_tabla` arma cada `Actividad`. Un código de la tabla tiene que estar en `ActividadDiferencial`.
  - Las actividades con reglas propias siguen en Python: el Decreto 4257/68, construcción, rural, la Ley 20.475 y ceguera.
- **Decisión:** el prorrateo cita la norma de cada actividad (`norma_prorrateo`).
  - El Decreto 4257/68 sigue con «… y art. 7» y las de la tabla citan «Decreto N art. 2».
  - Los dorados anteriores salen iguales y `VERSION_MOTOR` no cambia.
- **Arreglo:** la sugerencia de modalidad de `_validar_modalidad` busca solo en la misma familia de códigos: `ley_20740_dependencia` sugiere `ley_20740_autonomo` y al revés. Antes buscaba en todo el régimen, y con el camionero autónomo en el catálogo, una actividad de tareas penosas con servicios como autónomo sugería al camionero.
- **Decisión:** `declaracion_insalubridad` se valida en dos lugares:
  - en la API (`ServicioEntrada`): solo con `regimen_diferencial: tareas_penosas`;
  - en el motor (`_limites`): solo con `decreto_4257_art1_b`, `decreto_4257_art1_f` o `requisitos_diferenciales`.
  - Los meses anteriores a la fecha se unen entre servicios y se informan en el paso «Servicios anteriores a la declaración de insalubridad», con el aviso y el criterio.
- **Verificación:** 1609 tests, 39 nuevos (36 en `tests/test_actividades_diferenciales.py`), y ruff. Los tres dorados nuevos de T-121 salen exactos.
- **Pendiente:** las etapas 2 a 8 de `docs/regimenes-especiales.md`. Para la etapa 3 (equivalencia del servicio diferencial en la PC y la PAP) falta que el humano elija la lectura.
- **Pendiente para la otra parte:** la pantalla de T-123 (#346) puede llamar al backend real.

### 2026-12-14 · claude/t121-contrato-catalogo-diferenciales · catálogo ampliado de tareas penosas y declaración de insalubridad (T-121, #344, etapa 1 de #342)

- **Contexto:** etapa 1 del plan de `docs/regimenes-especiales.md` (#342), que aprobó el humano. El catálogo tenía las actividades del Decreto 4257/68, y las demás actividades por decreto iban con `requisitos_diferenciales`.
- **Contratos:** cambio aditivo en v1.
  - `ActividadDiferencial` suma 19 códigos, después de `decreto_4257_art2_b`. Son 16 decretos del anexo del Decreto 633/2018 y afines, `ley_20740_dependencia` y `ley_20740_autonomo` (camioneros) y `decreto_14_87` (CENARESO).
  - `ActividadDiferencialDetalle` suma cuatro campos opcionales:
    - `anios_servicios_mujer`, para carne, chacinado y telegrafistas;
    - `sexos`: las telefonistas son solo mujeres, y con un varón la solicitud responde 422;
    - `contribucion_adicional` y `prueba`, informativos.
  - `Servicio.declaracion_insalubridad` (`DeclaracionInsalubridad`: `fecha` y `norma`) va solo en tareas penosas, con `decreto_4257_art1_b`, `decreto_4257_art1_f` o `requisitos_diferenciales`.
    - Los meses anteriores a la declaración se computan igual.
    - La respuesta suma un aviso, un paso y el criterio nuevo `INSALUBRIDAD_ANTERIOR_A_LA_DECLARACION` (pendiente, #94).
  - Ejemplos dorados nuevos: `haber-inicial-petrolero`, `haber-inicial-camionero-autonomo` y `haber-inicial-insalubre`, con sus controles en Prism. Se regeneran `regimenes-diferenciales.json` (32 actividades) y `criterios.json` (44 criterios).
- **Decisión:** las 19 actividades usan prorrateo con el haber general, como las del Decreto 4257/68: cambian la edad y los años. Quedan afuera el Decreto 5912/72, porque remite a la Ley 18.037, y las normas que no se leyeron; siguen con `requisitos_diferenciales`.
- **Decisión:** la contribución adicional y la prueba son informativas: el motor no las calcula ni las exige. Le dicen al abogado qué buscar en las declaraciones juradas y en la certificación de servicios.
  - El diseño proponía un campo `equivalencias`. Las dos que hay (aves, Res. MTEySS 759/2010; nomenclador de Luz y Fuerza, Res. MTEySS 1416/2023) van como reglas de su actividad.
- **Decisión:** la declaración posterior sigue el criterio judicial: la CSJN en *Moyano* y la CFSS, Sala I, en *Cabral*. En sede administrativa los meses anteriores pueden no computarse; por eso el aviso y el criterio pendiente.
- **Contexto:** hasta T-122 (#345), el backend responde el catálogo de 13 actividades y 422 a los códigos nuevos.
  - Los tests comparan el catálogo sin las actividades ni los campos nuevos (`catalogo_hasta_t122`).
  - Los tres dorados nuevos solo se validan contra el esquema.
  - El criterio nuevo ya está en el registro (`data/criterios.csv`).
- **Pendiente para la otra parte:** revisar el contrato. La pantalla de diferenciales tiene que ofrecer 32 actividades (T-123, #346):
  - agrupar el selector (por norma o por rubro) queda a criterio del frontend;
  - «Cómo se prueba» muestra `prueba`;
  - con `decreto_4257_art1_b` o `decreto_4257_art1_f`, el servicio puede pedir la fecha y la norma de la declaración.

### 2026-12-14 · humano/qr-en-el-resultado · el QR de la constancia al imprimir un resultado suelto (pedido por el humano)

- **Contexto:** el humano guardó un resultado en PDF y no encontró el QR: solo lo llevaba el expediente completo (`/entrega`). Lo hizo claude a pedido del humano, en una rama `humano/` porque toca `frontend/`.
- **Decisión:** `ConstanciaImpresa` pone arriba de cada resultado (haber inicial, retiro, pensión, movilidad y liquidación) el mismo bloque del expediente: código, QR y dirección. Se ve solo al imprimir (`.solo-impresion`).
  - Las reglas son las del expediente: solo con el caso abierto y si el resultado en memoria es el que se selló (`useConstanciasVigentes`, en `constanciasVigentes.ts`).
  - Dentro de `/entrega` no se repite (`EnElExpediente`). `ConstanciasCitadas` es ahora el bloque compartido.
- **Decisión:** con `IUSIA_CASOS=api`, «Imprimir / Guardar PDF» dice si el papel lleva el QR o si falta guardar el caso (prop `etapas` de `ExportToolbar`). Con la demostración, el texto no cambia.
- **Verificación:**
  - Contra el backend local con una cuenta de prueba, en Chrome sin ventana, con el PDF de impresión (`page.pdf`). Sin guardar: el menú pide guardar y el PDF no tiene constancia. Guardado: el menú lo confirma y la hoja 1 lleva «Constancia de cálculo», el código, el QR y la dirección. En pantalla, el bloque tiene `display: none`.
  - Pruebas: tipos, lint y unitarios, con un test nuevo en `entrega.test.tsx`. Falla `inicio` por tiempo, como antes. e2e con Prism: 38 de 39; falla `calculadoras` por tiempo.
- **Hallazgo (anterior a este cambio):** con «Gráficos de fondo» activado al imprimir, el veredicto sale con el fondo morado y el texto oscuro, casi ilegible. Con la opción apagada, que es como viene, se lee bien.
- **Pendiente para la otra parte:** revisar el PR.

### 2026-12-14 · claude/regimenes-especiales · investigación y plan de los regímenes especiales y diferenciales (#342)

- **Contexto:** el humano pidió investigar en fuentes oficiales los regímenes especiales y diferenciales, también las tareas insalubres, y diseñar cómo aplicarlos en Iusia.
- **Decisión:** `docs/regimenes-especiales.md` reúne la investigación, la tabla comparativa, qué cubre hoy Iusia, el diseño y un plan en 8 etapas.
  - El humano aprobó la etapa 1, el catálogo ampliado de tareas penosas: T-121 (contrato, #350) y T-122 (backend, #351).
  - También aprobó la etapa 2, la movilidad propia de los regímenes especiales: T-124 (contrato, #352) y T-125 (backend, #353).
  - Lo que no se pudo verificar está en la sección 10.
  - La etapa 3, los años diferenciales equivalentes en la PC y la PAP: T-127 (contrato, #362), T-128 (backend, #363) y T-129 (pantalla, #364).
- **Corrección (2026-12-15):** al releer los fallos para la etapa 3, *Nieva* equipara todos los años diferenciales, no solo los excedentes, y la mayoría de *Von Diezelski* rechazó la equivalencia. La sección 5.5 cita qué dice cada uno. Por eso Iusia informa las dos lecturas como reclamos separados, con su respaldo y lo que hay en contra.
- **Pendiente:** que un previsionalista valide el criterio (#94), y las etapas 4 a 8.

### 2026-12-14 · humano/animaciones-livianas · animaciones más livianas y modo liviano para equipos lentos (pedido por el humano)

- **Contexto:** el humano notó animaciones que «colapsaban». Lo hizo claude a pedido del humano, en una rama `humano/` porque toca `frontend/`. Medido en el build de producción con Chrome sin ventana y el procesador frenado por CDP: el acceso tenía más de 2.200 animaciones a la vez; cada cambio de pantalla, unas 70.
- **Decisión:** el cambio de pantalla solo se desliza y se funde: sin `filter: blur()` ni `clip-path` sobre la captura entera de la View Transition. El filete se abre con un solo recorte; antes eran 43 trazos. La viñeta arranca cuando la hoja ya entró. El fondo de seguridad entra enseguida, en 600 ms (antes, 1,4 s; el humano notó que tardaba). Plegado, los íconos del menú se achican con `scale`, no animando el ancho y el alto que sumé en #339.
- **Decisión:** el palacio del acceso pone cometa solo en los contornos de 120 unidades o más (206 de 417 piezas, antes 312 de 625), y el rayado va de a 24 líneas. Su chunk se pide al montar el acceso.
- **Decisión:** el modo liviano (`src/lib/movimiento.ts`, `:root[data-movimiento="liviano"]`, DESIGN.md §15.5):
  - Deja los adornos como con movimiento reducido y las pantallas cambian con un fundido. `adornosPermitidos()` y `useAdornos()` reemplazan a `movimientoPermitido()` en el palacio y en los grabados de la landing.
  - Se activa con dos núcleos o menos, 2 GB de memoria o menos, o el ahorro de datos pedido. También si se juntan 8 cuadros lentos midiendo los primeros 8 s y las primeras 6 navegaciones: de más de 50 ms al arrancar y de más de 100 ms al navegar.
  - Los huecos de 900 ms o más no cuentan. Con la ventana tapada, Windows baja el dibujo a un cuadro por segundo y la pestaña sigue «visible»; sin esa regla, un equipo rápido pasaba a liviano.
  - Se recuerda 30 días en `iusia-movimiento`; `{"modo":"completo"}` lo deja fijo con todo animado, sin medir.
- **Verificación:**
  - **Con el procesador 4 veces más lento**, el acceso pasó de 39 tirones a 21 con todo animado. En automático pasa a liviano a los 2,6 s y queda en 9 tirones.
  - **Al cambiar de pantalla:** las animaciones a la vez bajaron de 72 a 30, y a velocidad normal, de 9 tirones a 0.
  - **Detector:** a velocidad normal y con el procesador 2 veces más lento no se activa; con 4 y 6 veces, sí.
  - **Capturas:** completas y livianas son iguales píxel a píxel en Inicio, Casos, Movilidad y Calculadoras. En el acceso solo difieren los aros, que en liviano no giran.
  - **Pruebas:** tipos, lint, build y build del sitio. Unitarios, con 8 tests nuevos del detector. e2e con Prism: falla solo la de Calculadoras, que ya fallaba por tiempo y pasa sola.
- **No resuelto:** con el procesador 4 veces más lento, el cambio de pantalla todavía tiene cuadros de unos 0,2 s: es el armado de la pantalla nueva, no las animaciones. No hay un interruptor visible para elegir el modo.
- **Pendiente para la otra parte:** revisar el PR. Para un adorno nuevo, usar `adornosPermitidos()` y sumarlo a la regla del modo liviano en `index.css`.

### 2026-12-13 · humano/riel-plegado · manija, íconos y columna del riel (pedido por el humano)

- **Contexto:** lo hizo claude a pedido del humano, en una rama `humano/` porque toca `frontend/`. Con el riel plegado, la manija a media altura tapaba el ítem que caía ahí, y al pie se veía un garabato que desaparecía de golpe al abrir.
- **Decisión:** la manija pasa a ser un círculo de 1,5rem sobre el borde, a la altura de la marca; ahí no hay ningún ítem. Crece con `scale` y no hacia el menú.
- **Decisión:** plegado, los íconos bajan de 18 a 16 px, en pastillas centradas de 40 px.
- **Decisión:** la columna grabada iba en el hueco que dejaba el menú y se encogía hasta volverse un garabato. Ahora va absoluta al pie, con un alto fijo (`--grabado-h`) que mide `useGrabadoDelRiel` en `AppShell`, y se muestra solo si entra con 144 px o más (hasta 272). Aparece con fundido y subida y se va rápido; al ocultarse conserva su alto, así no se encoge mientras se desvanece.
- **Verificación:**
  - Con Playwright, a 1366×768 y 1440×900, plegado y abierto: ningún ítem queda debajo de la manija.
  - Plegado a 900 px, la columna entra entera (239 px). Al plegar aparece con su fundido; al abrir, sin lugar, se va en menos de 150 ms.
  - Tipos, lint y build. Unitarios y e2e con las fallas por tiempo de siempre (inicio, navegación, Calculadoras), que pasan solas.

### 2026-12-13 · humano/t120-frontend-documentos · descargar los documentos sellados y comprobar un archivo (T-120, #335, B-15 y B-13)

- **Contexto:** lo hizo claude a pedido del humano («el PDF con QR»), en una rama `humano/` porque toca `frontend/`. Está apilada sobre T-119 (#334) y T-118 (#333): es la que se mergea.
- **Decisión:**
  - el repositorio de casos suma `constancias.documento(caso, constancia, formato)`. La API hace un `fetch` con la cookie y lee `Content-Disposition` y `X-Iusia-Huella`, que el backend expone por CORS. El mock lo rechaza, como el resto de las constancias.
  - La cuenta corriente ofrece «PDF» y «Excel» en cada constancia (DESIGN.md §21.1aa).
- **Decisión:** la verificación pública suma «¿Es este el archivo?». El archivo se manda como `ArrayBuffer`, con `FileReader` donde no hay `Blob.arrayBuffer`: con un `File` como cuerpo, Playwright no ve los bytes, y se compara lo mismo.
- **Verificación:**
  - Tests nuevos: 2 del repositorio, 1 de la cuenta corriente y 3 de la verificación. Tipos, lint y build.
  - En la suite completa fallan por tiempo casos, navegación y recorrido; pasan solos.
  - e2e con Prism: el nuevo sube un PDF y ve «es el PDF que entregó Iusia». La suite dio 38 de 40 en dos corridas, con fallas distintas en cada una (smoke, liquidación judicial y Calculadoras); solos pasan.
- **No verificado:** la descarga contra el backend real en el navegador (hace falta una cuenta con un caso sellado). La cubren los tests del backend y del repositorio.

- **Pendiente para la otra parte:** revisar el PR.

### 2026-12-13 · claude/t119-backend-documentos · documentos de la constancia y verificación del archivo (T-119, #334, B-15 y B-13)

- **Decisión:** `backend/documentos/` arma el PDF y el Excel desde `ConstanciaDetalle`, sin recalcular. Usa fpdf2 (PDF/A-3B), segno (QR) y XlsxWriter, dependencias nuevas con versión fija (también Pillow, que usa fpdf2): la huella del archivo depende de cómo lo escriben.
- **Decisión:** la fuente es IBM Plex Sans, la del frontend, incrustada. `documentos/fuentes/` tiene los subconjuntos latino, latino extendido y griego (por la Σ de las fórmulas de ARCA) fusionados con fontTools desde los archivos de Fontsource, con su licencia OFL.
- **Decisión:** el mismo archivo en cualquier proceso.
  - fpdf2 escribe en el XMP la hora de generación: se reemplaza por la de la constancia, del mismo largo.
  - Little CMS pone la hora en la cabecera del perfil sRGB: se fija.
  - El /ID sale de la huella del registro.
  - El Excel lleva como fecha de creación la de la constancia.
- **Decisión:** el servidor no guarda los archivos, solo sus huellas: migración 5, tabla `documentos_emitidos` (huella, constancia, formato y primera entrega). `verificarDocumento` lee el cuerpo crudo, hasta 10 MB.
- **Decisión:** en el Excel, una celda lleva fórmula solo si la misma cuenta, con el redondeo de Excel (15 cifras y lejos del cero), da el valor sellado. Si no, lleva el valor y una nota; por ejemplo, el enero de Badaro o un mes con tasa de ARCA.
- **Verificación:** 1554 tests, 15 nuevos.
  - Un PDF original verifica y uno con un byte cambiado no; el Excel también se verifica.
  - El ejemplo `verificacion-documento.json` es la huella del PDF de la constancia de ejemplo.
  - Una liquidación de 360 meses pesa unos 170 KB.
- **No verificado:** que el PDF valide como PDF/A con veraPDF (no está en esta PC). Partir los archivos de más de 5 MB queda para cuando haga falta.
- **Pendiente para la otra parte:** la pantalla de T-120 (#335) ofrece las descargas y la verificación de un archivo.
- **Arreglo (2026-12-14):** el CI daba otra huella para el PDF de ejemplo. Little CMS escribe en el perfil sRGB la plataforma del sistema: «MSFT» en Windows y «APPL» en Linux. `_perfil_srgb` la fija en «MSFT» (`PLATAFORMA_DEL_PERFIL`), así el PDF es el mismo en cualquier máquina. Se comprobó simulando el perfil de Linux: da la huella del ejemplo del contrato.

### 2026-12-13 · claude/t118-contrato-documentos · documentos de la constancia y verificación del archivo (T-118, #333, B-15 y B-13)

- **Contexto:** el humano pidió el PDF con QR y su verificación (B-15 y la parte que faltaba de B-13).
- **Contratos:** cambio aditivo en v1.
  - `GET /v1/casos/{caso_id}/constancias/{constancia_id}/documento?formato=pdf|xlsx` (`descargarDocumentoConstancia`), con sesión, también con la suscripción vencida:
    - el PDF/A-3B lleva el QR, los sellos, la trazabilidad con sus valores de tabla, los criterios, las advertencias y el detalle mensual, y adjunta `constancia.json` en JSON canónico;
    - el Excel lleva fórmulas donde rehacen la cuenta al centavo;
    - la huella del archivo viaja en `X-Iusia-Huella`.
  - `POST /v1/verificacion/{codigo}/documento` (`verificarDocumento`), público, con el archivo en el cuerpo (hasta 10 MB): `VerificacionDocumento` dice si es, byte a byte, uno que el servidor entregó para la constancia. Comparte el límite por IP con `verificarConstancia`.
- **Decisión:** la ruta va dentro del caso y no en `/v1/constancias/{id}`, como decía la guía: el documento tiene importes y datos del caso, y necesita la sesión del estudio.
- **Decisión:** la misma constancia da siempre el mismo archivo, y el servidor guarda la huella de cada documento que entrega. Así un archivo se verifica sin guardar el archivo.
- **Contexto:** hasta T-119 (#334), las dos operaciones responden 404 `SIN_DATOS` (`backend/api/pendientes.py`).
- **Pendiente para la otra parte:** revisar el contrato. La cuenta corriente del caso puede ofrecer las dos descargas, y la verificación pública, subir el archivo (T-120, #335).


### 2026-12-13 · humano/t114-frontend-criterios · criterios de interpretación en cada resultado (T-114, #323, B-12)

- **Contexto:** lo hizo claude a pedido del humano, en una rama `humano/` porque toca `frontend/`. Está apilada sobre T-113 (#325), que está sobre T-112 (#324): es la que se mergea.
- **Decisión:** `components/ui/CriteriosAplicados.tsx` va al pie de la trazabilidad de cada resultado (DESIGN.md §21.1y). Cada criterio va plegado como un paso, con «Sin validar» o «Validado» siempre escrito. La movilidad y el comparativo lo llevan en su propia tarjeta, y la movilidad junta los de los dos escenarios (`lib/criterios.ts`).
- **Decisión:** las planillas suman la hoja «Criterios». La lista de pasos de `StepTraceList` se llama «Pasos del cálculo», y los e2e cuentan los pasos ahí, aparte de los criterios.
- **Decisión:** `src/lib/casos/haberEjemplo.json`, la copia del dorado del mock, se regeneró con los criterios.
- **Verificación:**
  - 5 tests unitarios nuevos, tipos y lint. La suite completa da 3 fallas por tiempo (inicio, navegación y recorrido) que pasan solas.
  - e2e con Prism: 39 de 39 (una corrida anterior tuvo una falla por tiempo al cargar Calculadoras, que pasa sola).
  - En el navegador, contra el backend de la rama: el caso dorado muestra «Julio de 1994 entero va a la PAP» y el aviso; la calculadora de intereses con el adicional muestra dos criterios. Probado en claro, en oscuro y a 390 px sin desborde, y sin errores en la consola.
- **Pendiente para la otra parte:** revisar el PR. Una pantalla nueva con un resultado de cálculo suma `<CriteriosAplicados criterios={resultado.criterios} />` debajo de sus pasos.

### 2026-12-13 · claude/t113-backend-criterios · registro de criterios y criterios aplicados (T-113, #322, B-12)

- **Decisión:** el registro es `data/criterios.csv`: identificador, estado, nombre, descripción, norma, enlace, issue, y la fecha y el PR de la validación. Así su huella entra en la de los datos y una constancia dice con qué estado de los criterios salió. `tablas/criterios.py` exige issue en un pendiente, y fecha y PR en un validado.
- **Decisión:** el motor marca cada criterio con `criterios.aplicar(ID)` en el punto donde aplica la regla. La API abre `criterios.registrar()` (un `ContextVar`) alrededor del cálculo. Así el motor no conoce el registro, y un cálculo compuesto suma los criterios de todos: comparativo, fechas de cese y vías de acceso.
- **Decisión:** `VERSION_MOTOR` pasa a 1.2.0, porque todas las respuestas de cálculo suman `criterios`. Se regeneraron los ejemplos de constancias (huellas y firma con la clave de ejemplo), del caso guardado, de salud y del manifiesto.
- **Verificación:** 1539 tests, 74 nuevos.
  - El motor y el registro tienen los mismos 43 identificadores.
  - Cada ejemplo dorado cita criterios del registro, y cada paso tiene norma.
  - Cada criterio tiene un caso que lo dispara.
- **Cómo validar un criterio:** su fila pasa a `validado`, con la fecha y el PR. El aviso deja de nombrarlo.
- **Pendiente:** `Paso.insumos`, los valores de tabla de cada paso: la otra mitad de B-12.
- **Pendiente para la otra parte:** la pantalla de T-114 (#323) muestra `criterios` en cada resultado.

### 2026-12-13 · claude/t112-contrato-criterios · criterios aplicados en cada resultado (T-112, #321, B-12)

- **Contexto:** el humano pidió seguir con B-12 de `docs/guia-backend-lanzamiento.md`. Es la primera parte: los valores de tabla de cada paso (`Paso.insumos`) quedan para otra tarea.
- **Contratos:** cambio aditivo en v1.
  - `criterios` (`CriteriosAplicados`) en los diez resultados de cálculo: los criterios de interpretación que usó el cálculo, en el orden del registro, cada uno con `id`, `nombre`, `descripcion`, `norma`, `estado` (`validado` o `pendiente`) e `issue`, más `validado` y `pr` cuando se valida.
  - Si alguno está pendiente y el resultado tiene `advertencias`, la última los nombra. La movilidad no tiene `advertencias`: ahí el estado va solo en `criterios`.
  - `GET /v1/criterios` (`listarCriterios`) devuelve el registro completo. Ejemplo dorado `criterios.json`: 43 criterios.
- **Decisión:** un criterio es una decisión que la norma deja abierta, que sale de un fallo o que toma un instructivo de ANSES. Aparece cuando el cálculo pasa por la regla, aunque no mueva el monto. Un solo aviso con los nombres, no uno por criterio, para no llenar la pantalla.
- **Decisión:** todos empiezan `pendiente`, también los de los issues `criterio` ya cerrados (#83, #88, #94, #105, #110 y #290): los decidió claude investigando, y ningún previsionalista los validó. Cada uno cita el issue donde se discutió o, si no tuvo, #15.
- **Contexto:** hasta T-113 (#322), `/v1/criterios` responde 404 `SIN_DATOS` (`backend/api/pendientes.py`) y `ejemplo()` de `tests/contrato.py` devuelve los ejemplos sin `criterios` ni el aviso.
- **Pendiente para la otra parte:** revisar el contrato. La pantalla puede mostrar los criterios de cada resultado con su estado (T-114, #323).

### 2026-12-13 · claude/t110-backend-adicional-titulo · adicional de la sentencia sobre la tasa pasiva (T-109 #313, T-110 #314; criterio #290)

- **Contexto:** el humano pidió resolver los criterios pendientes investigando por cuenta propia. Queda para su revisión.
- **Decisión:** «la tasa pasiva más el 1 % mensual» no se ofrece como criterio de Iusia: no tiene fuente legal y la Cámara Federal de Córdoba, Sala B, la revocó por arbitraria (*Wortley*, 11/12/2018, leído en vLex). Se ofrece `adicional_titulo`, un parámetro que exige citar la sentencia que lo ordena.
  - Cuenta: interés simple, sin capitalizar, sumado al coeficiente de la tasa pasiva: porcentaje × (meses + días / 30) / 100. Los meses y días se cuentan como en las tasas de ARCA (`meses_y_dias`).
  - Corre desde la fecha de cada importe (en la liquidación, el último día de cada mes) o desde `desde`, la posterior. Así se cubren el fallo de Córdoba («a partir de enero de 2008») y el vencimiento de cada diferencia.
  - Solo con la tasa pasiva; con una de ARCA, 422.
  - La trazabilidad suma «Adicional que ordena la sentencia», con la sentencia como norma, y las advertencias citan *Spitale* y *Wortley*.
- **Contratos:** cambio aditivo en v1. Ejemplo dorado `intereses-adicional-titulo`: los tres importes de siempre con el 1 % desde el 01/01/2025 dan $ 330.055,63.
- **Pendiente para la otra parte:** la pantalla va en T-111 (#315).

### 2026-12-13 · claude/t107-backend-minimo-garantizado · haber mínimo garantizado (T-106 #307, T-107 #308; criterio #105 punto 4)

- **Contexto:** el humano pidió resolver los criterios pendientes investigando por cuenta propia. Queda para su revisión.
- **Decisión:** con `minimo_garantizado` (apagado por defecto), cada mes de la movilidad compara el haber con el mínimo del mes (Ley 24.241 art. 125, de las tablas de montos desde abril 1995) e informa `haber_minimo` y `haber_garantizado`, el mayor. Es una comprobación del mes, fuera de la cadena, como propuso antigravity en #105: la movilidad sigue sobre el haber. El suplemento del 125 bis, el bono y la zona austral se calculan sobre el garantizado, que es el que se paga.
- **Decisión:** en la liquidación, el haber de la sentencia no baja del mínimo del mes, antes del tope del máximo, y la traza suma «Haber mínimo garantizado» con los meses en que rigió. Si ANSES ya pagó el mínimo, lo cobrado lo incluye.
- **Decisión:** el usuario declara el derecho al mínimo; la API no lo deduce (por ejemplo, no corresponde a la PUAM).
- **Contratos:** cambio aditivo en v1; ejemplo dorado `movilidad-minimo-garantizado` ($ 300 de enero 2004 a diciembre 2008: la cadena llega a $ 538,12 y el mes paga el mínimo en 42 meses).
- **Pendiente para la otra parte:** la pantalla va en T-108 (#309).

### 2026-12-13 · claude/t104-backend-simultaneidad · simultaneidad universitaria al 2,7333 % del 82 % (T-103 #301, T-104 #302; criterio #88)

- **Contexto:** el humano pidió resolver los criterios pendientes investigando por cuenta propia («en caso de criterio humano, vas a investigar por tus medios qué creés más conveniente»). Queda para su revisión.
- **Decisión:** el adicional por simultaneidad es mín(años × 2,7333 % × 82 %; 82 %) del mejor cargo, como dice la Ley 26.508 art. 1 inc. b («el 2.7333% del 82% del mejor cargo», leído en su texto oficial) y repite la Res. SSS 33/2009. Los ejemplos publicados por gremios y estudios hacen la misma cuenta (2,7333 % de $ 1.640, el 82 % de $ 2.000). Se deja la lectura de 2,7333 puntos del cargo por año (82 / 30), que solo apoyaba la coincidencia numérica, y su aviso.
  - Cada año suma 2,241306 % del cargo y el tope del 82 % llega a los 37 años. El porcentaje viaja sin ceros de más.
- **Contratos:** cambian las descripciones y el ejemplo dorado `haber-inicial-universitaria-simultanea` (adicional de $ 423.606,83, haber de $ 1.436.789,05).
- **Pendiente para la otra parte:** los tests del frontend y `schema.d.ts` van en T-105 (#303).

### 2026-12-12 · humano/t102-frontend-tasas-arca · elegir la tasa de interés en Calculadoras y Liquidación (T-102, #289, pedido por el humano)

- **Contexto:** lo hizo claude a pedido del humano, en una rama `humano/` porque toca `frontend/`. Está apilada sobre T-101 (#288) y T-100 (#287): es la que se mergea.
- **Decisión:** `features/intereses/` tiene las etiquetas (`tasasInteres.ts`: nombre, sello corto, norma y ayuda) y `TasaInteresSelector`, un grupo de opciones con la norma de cada tasa a la vista. Lo usan Calculadoras › Intereses (debajo de la fecha de liquidación) y el paso «Ajustes» de Liquidación (después del aporte al INSSJP). La tasa vigente y las resoluciones aplicadas llegan en la trazabilidad de la API.
- **Decisión:** la pasiva del BCRA viene elegida. En la calculadora siempre viaja (`tasa` ya existía); en la liquidación viaja solo otra tasa, así las solicitudes de siempre no cambian. Un borrador guardado antes no trae `tasa` y sigue con la pasiva.
- **Decisión:** el sello del veredicto usa una etiqueta corta («Resarcitoria ARCA al 30/11/2026»): con el nombre completo, el texto medía 430 px para un anillo de 272. «Tasa pasiva» queda como estaba.
- **Decisión:** `schema.d.ts` queda como en `main` más T-100: regenerado, sin la serie `remuneraciones` (T-91), que `updateSeries` todavía no nombra.
- **Verificación:**
  - 7 tests nuevos (`tasasInteres.test.tsx`), tipos, lint y build. La suite completa dio 2 fallas por tiempo (inicio y recorrido) que pasan solas, como en T-87.
  - En el navegador, contra el backend de T-101: la calculadora con la tasa resarcitoria da $ 7.218,75 para $ 25.000,00 del 15/01/2026 y $ 147.581,67 para $ 100.000,00 del 31/03/2024; la liquidación del ejemplo dorado, $ 659.623,93 de intereses y $ 1.910.808,01 de total. Sin errores en la consola.
- **Pendiente para la otra parte:** revisar el PR. Una pantalla nueva con intereses usa `TasaInteresSelector` y nunca calcula el interés.

### 2026-12-12 · claude/t101-backend-tasas-arca · backend de las tasas de interés de ARCA (T-101, #288)

- **Decisión:** `data/tasas_arca.csv` tiene las 38 filas de la tabla oficial de ARCA desde el 02/04/1991, con la norma de cada período; un test las comparó con la página de ARCA el 12/12/2026. La última fila (Res. ME 823/2025) rige sin fin: regla de frescura `por_norma`. Antes del 01/04/1991 la tabla de ARCA corresponde al régimen anterior: no se carga y la API responde 404.
- **Decisión:** `motor/criterios_interes.py` da un objeto por tasa con `verificar`, `coeficiente` e `interes(monto, desde, hasta)`. La pasiva sigue igual (índice / índice, seis decimales). Las de ARCA siguen la función `calc` de la calculadora oficial: tramos por período de tasa, meses calendario y días (con el día recortado a fin de mes), (meses + días / 30) × tasa × monto / 100 al centavo por tramo.
- **Decisión:** la calculadora, la liquidación y la imputación de los pagos a cuenta usan la misma función. `imputar_pagos` recibe ahora `interes` en lugar de `indice`; con la pasiva da lo mismo que antes. Sin `tasa`, ninguna respuesta cambia: `VERSION_MOTOR` no sube.
- **Verificación:** en 12.024 casos al azar de 1991 a 2026, resarcitorios y punitorios, la API dio lo mismo que el JavaScript de ARCA salvo en tramos que terminan justo en medio centavo (ARCA redondea en coma flotante): 24 casos, de 1 a 4 centavos en importes de millones. Con la misma coma flotante que ARCA, 0 diferencias: los tramos y los días coinciden siempre. `tests/test_tasas_arca.py` (35 tests) fija nueve casos de esa calculadora, las tasas de las resoluciones leídas y los dos dorados; suite completa y ruff.
- **Pendiente:** la tasa del art. 3 (obligaciones en dólares o por categoría, como los aportes de autónomos: 0,83 % y 1 %) no se ofrece: se avisa. La tasa pasiva más 1 %, en el issue #290. El comparativo sigue con la tasa pasiva.
- **Pendiente para la otra parte:** la pantalla puede elegir la tasa y mostrar la traza con las normas de cada período (T-102, #289).

### 2026-12-12 · claude/t100-contrato-tasas-arca · tasas de interés de ARCA (T-100, #287, pedido por el humano)

- **Contexto:** BlueCorp ofrece, además de la tasa pasiva, «la tasa pasiva más 1 % mensual» y «las tasas de la AFIP (Res. 589/2019)». La norma es la Res. MH 598/2019: no hay una Res. 589/2019 de intereses.
- **Contratos:** cambio aditivo en v1.
  - Esquema `TasaInteres`: `pasiva_bcra`, `arca_resarcitorio` (Ley 11.683 art. 37) y `arca_punitorio` (art. 52).
  - `InteresesSolicitud.tasa` e `InteresesResultado.tasa` pasan a ese esquema. El campo ya existía y su descripción prometía sumar tasas: no se agregó un segundo campo.
  - `LiquidacionSolicitud.tasa`, con el mismo esquema y `pasiva_bcra` por defecto. Sin el campo, la respuesta no cambia (la liquidación no repite la tasa en la respuesta: la nombra el paso de los intereses).
  - Ejemplos dorados `intereses-arca` y `liquidacion-arca`, con sus controles en Prism (`Prefer: example=arca_resarcitorio`).
- **Normas leídas en el Boletín Oficial:** Res. MH 598/2019 (tasa del trimestre, art. 7: diaria = mensual / 30; art. 8: cada régimen en su período), Res. ME 559/2022, Res. ME 3/2024, Res. ME 199/2025 y Res. ME 823/2025 (2,75 % y 3,50 % desde el 01/07/2025, vigente). Las demás tasas, y las variables de cada trimestre o bimestre, salen de la tabla oficial de ARCA «Evolución de tasas de intereses», que cita la norma de cada período.
- **Decisión:** la cuenta es la de la calculadora oficial de ARCA (su JavaScript público, función `calc`): interés simple, cada tramo de tasa en meses calendario y días, (meses + días / 30) × tasa × monto / 100 al centavo por tramo. Los once importes de los dos ejemplos coinciden al centavo con esa calculadora.
- **Decisión:** ARCA redondea en coma flotante: en un tramo que termina justo en medio centavo puede dar un centavo menos. La API redondea mitad hacia arriba, como el resto del motor, y lo dice en la descripción y en el aviso.
- **Criterio pendiente:** la tasa pasiva más 1 % mensual no se ofrece (issue #290). Solo la vimos en copias de vLex: la ordenó el Juzgado Federal N° 1 de Córdoba y la Cámara Federal de Córdoba, Sala B, la revocó por falta de fundamento y fuente legal (*Wortley*, 11/12/2018).
- **Contexto:** hasta T-101 (#288), el backend responde 422 a una tasa de ARCA en las dos operaciones.
- **Pendiente para la otra parte:** revisar el contrato. La calculadora y la liquidación pueden ofrecer la tasa con su norma; T-102 (#289) lo hace en una rama `humano/`.

### 2026-12-12 · humano/t99-fechas-cese · «¿Conviene cesar otro mes?» en el resultado del haber (T-99, #285)

- **Contexto:** lo hizo claude, en una rama `humano/` porque toca `frontend/`. Está apilada sobre T-98 (#284), que está sobre T-97 (#283): es la que se mergea.
- **Decisión:** `FechasDeCeseSection` va en el resultado del haber, después de los reclamos, con su ancla «Fecha de cese» (DESIGN.md §21.1v). Pide `POST /v1/haber-inicial/fechas-de-cese` con la solicitud del cálculo (`calculation.request`) al tocar «Comparar fechas de cese», sin rango: la API toma los 12 meses que terminan en el del cese.
  - Solo aparece con remuneraciones en relación de dependencia mes a mes y en el régimen general (`admiteFechasDeCese`): en los demás casos la API responde 422.
  - El veredicto muestra la `explicacion` de la API tal cual; la tabla, el índice que toma cada fecha, los dos haberes, la diferencia con la cargada y los requisitos. La barra divergente solo ubica la diferencia de la API.
  - El resultado vive en el estado del componente: no entra al borrador del caso. Otro cálculo vuelve al botón.
- **Decisión:** `schema.d.ts` se regenera entero. Trae también la serie `remuneraciones` de T-91 en el actualizador, y `updateSeries` de las calculadoras la suma («Índice de remuneraciones (SSSS)»), porque el backend la sirve desde T-92. Sin eso, `tsc` falla.
- **Verificación:** 5 tests unitarios nuevos (`tests/unit/fechasDeCese.test.tsx`) y un e2e con Prism (`tests/e2e/fechasDeCese.spec.ts`), tipos, lint y build. La suite completa dio 407 de 408: el de Inicio que abre una solicitud guardada falla por tiempo con la suite y pasa solo, como en T-87.
  - Recorrido contra el backend de esta pila (8073) y Vite (5193): la solicitud ficticia de 36 remuneraciones desde «Abrir una solicitud guardada», «Comparar fechas de cese», 13 fechas con el 31/08/2026 como la mejor, en 1440 px claro y oscuro, en el panel angosto (fichas) y a 390 px sin desborde. Sin errores en la consola.
- **Pendiente para la otra parte:** revisar el PR. Elegir otro rango de meses en la pantalla queda para después: la API ya acepta `desde` y `hasta`.

### 2026-12-12 · claude/t98-backend-fechas-cese · backend de la fecha óptima de cese (T-98, #284)

- **Decisión:** `motor/fechas_de_cese.py` compone cálculos que ya existen, con una `Calculadora` inyectada como el comparativo: `calcular_haber_inicial` por fecha y `calcular_movilidad` legal hasta `periodo_comparacion`. El motor sigue puro y el ejemplo dorado de T-97 sale exacto.
- **Decisión:** `FuenteOficial` suma `indice_del_cese` (mes, valor y variación del mes) y `ultimo_cese`. Con ellos y el último mes de montos, el rango por defecto deja afuera los meses sin datos y lo advierte; un rango pedido con esos meses da 404.
- **Decisión:** un error de una fecha (por ejemplo, ninguna remuneración en su ventana de 120 meses) responde como `/v1/haber-inicial`, con «Con el cese el DD/MM/AAAA:» al principio del mensaje y el mismo `campo`.
- **Contratos:** sin cambios respecto de T-97. Se quita la ruta provisoria. `VERSION_MOTOR` no cambia: ninguna respuesta que ya existía cambia.
- **Verificación:** 22 tests nuevos (`tests/test_fechas_de_cese.py`), la suite completa y ruff.
- **Pendiente para la otra parte:** T-99 (#285) puede llamar al backend real.

### 2026-12-12 · claude/t97-contrato-fechas-cese · fecha óptima de cese (T-97, #283)

- **Contexto:** BlueCorp ofrece la «fecha de cese según el coeficiente» (P1 de `docs/analisis-competitivo-bluecorp.md`). El coeficiente toma el índice del mes que sigue al cese, y desde 2018 el índice sube por escalones trimestrales: un cese el 31/08 toma el escalón de septiembre y uno el 30/08, no.
- **Contratos:** cambio aditivo en v1, `POST /v1/haber-inicial/fechas-de-cese` (`compararFechasDeCese`).
  - Solicitud: `haber_inicial` y un rango opcional (`desde`, `hasta`). Sin rango, los 12 meses que terminan en el del cese, sin los que el índice o los montos no cubren.
  - Cada mes se calcula con el cese el último día. La fecha cargada entra siempre (`cargada`), aunque no sea fin de mes.
  - Por fecha: el índice que toma (con su variación del mes), el promedio, los años, el haber, los requisitos, la trazabilidad y `haber_comparable`: el haber llevado con la movilidad legal al alta de la fecha más tardía (`periodo_comparacion`). `diferencia` es contra la fecha cargada.
  - `mejor`: la de mayor `haber_comparable` entre las que cumplen los requisitos; a igual haber, la más temprana. `primera_con_derecho` y `explicacion`, para mostrar tal cual.
- **Decisión:** sin criterios nuevos. Cada fecha es el cálculo de `/v1/haber-inicial` con ese cese: los servicios se cortan ahí y las remuneraciones son las cargadas. No se proyectan meses, así que el rango termina en el mes del cese cargado (si no, 422).
- **Decisión:** el alta de cada fecha conserva la distancia entre el mes que sigue al cese y el alta de la solicitud. Con el alta en el mes de adquisición, la fecha cargada da el mismo haber que `/v1/haber-inicial`.
- **Decisión:** se compara el haber ordinario, sin suplemento, bono ni zona austral, como el comparativo. Comparar haberes de meses distintos sin llevarlos a un mismo mes favorecería siempre a la fecha más tardía, porque la PBU y los topes suben con la movilidad.
- **Decisión:** 422 con `promedio_actualizado` (vale para una sola fecha), con rentas de autónomos (valen a la fecha del cese cargado) y en un régimen especial (la base es la del cargo al cese). Una fecha que el índice o los montos no cubren, en un rango pedido, da 404 `SIN_DATOS`.
- **Ejemplo dorado:** `fechas-de-cese.*`, varón nacido el 10/06/1961 con 36 remuneraciones ficticias y el cese cargado el 27/11/2026. Mayo no cumple la edad. El 31/08/2026 es la mejor: $ 29.975,15 más por mes que la cargada, que toma el índice de noviembre sin ajuste. El 30/11/2026, con el escalón de diciembre, queda segundo.
- **Contexto:** hasta T-98 (#284), la operación responde 404 `SIN_DATOS` (`backend/api/pendientes.py`).
- **Pendiente para la otra parte:** revisar el contrato. El resultado del haber puede ofrecer «¿Conviene cesar otro mes?» con la solicitud del cálculo (T-99, #285).

### 2026-12-12 · humano/t96-montos-periodo · montos de un período en las calculadoras (T-96, #282, pedido por el humano)

- **Contexto:** lo hizo claude, en una rama `humano/` porque toca `frontend/`. Está apilada sobre T-95 (#281), que está sobre T-94 (#280).
- **Decisión:** `/calculadoras` suma la pestaña «Montos de un período» (`features/calculadoras/MontosDelPeriodo.tsx`, DESIGN.md §11.16): un mes y la tabla de montos con la norma, el enlace y «Rige desde» de cada uno. La PUAM, la movilidad, el bono y el SMVM aparecen solo si la API los manda. En el teléfono, la norma y el mes van debajo del concepto.
  - No valida la cobertura: el 404 `SIN_DATOS` trae el rango cargado y se muestra con el aviso de datos faltantes.
  - El mes y el resultado viven en el caso (`calculadoras.montos` y `calculadoras.montos.resultado`). En el modo demostración, 2020-04 y 2005-09 piden su ejemplo a Prism.
  - Va en un archivo propio para tocar poco `CalculadorasPage.tsx`, que también edita la sesión de las tasas de interés.
- **Decisión:** `schema.d.ts` se regenera entero y trae la serie `remuneraciones` de T-91. `updateSeries` la nombra (con su rótulo y su ayuda) y `offeredUpdateSeries` deja el formulario con IPC, RIPTE e ISBIC: ofrecerla es la pantalla de T-91.
- **Decisión:** `PublishedAmounts` muestra la movilidad, el IPC de referencia y la PUAM solo si vienen, porque el contrato los volvió opcionales. El último mes publicado siempre los trae: a la vista no cambia nada.
- **Verificación:**
  - 407 tests unitarios (4 nuevos en `montosDelPeriodo.test.tsx`), tipos, lint y build; paquete principal de 429,79 kB.
  - Backend: 1383 tests y ruff.
  - En el panel del navegador de la app, contra el backend de la rama: 09/2005 (cada monto con su mes y la nota del Decreto 1273/2005), 11/2026 a 390 px sin desborde, y 12/1994 con el aviso «Los montos oficiales están cargados de 1995-04 a 2026-12; falta 1994-12.» Sin errores en la consola, salvo el 404 esperado.
- **Pendiente para la otra parte:** revisar el PR.

### 2026-12-12 · claude/t95-backend-montos-periodo · montos oficiales de cualquier mes (T-95, #281)

- **Decisión:** `api/montos.py` arma `Montos` desde `montos_del_mes`, la misma función que da los montos del alta al haber inicial. Así la herramienta suelta y el cálculo no pueden separarse.
- **Decisión:** `MontosHistoricos` suma `cita_bases_texto` y `origen` (por monto: primer mes y enlace), que solo llena `TablaMontosAnteriores` (antes de 2009). Desde 2009, cada monto cita la resolución vigente, con los artículos que ya usaba la trazabilidad (`cita_haberes` y `cita_pbu`).
- **Decisión:** fuera de la cobertura, el 404 `SIN_DATOS` dice el rango cargado: «Los montos oficiales están cargados de 1995-04 a 2026-12; falta 1995-03.»
- **Arreglo:** `tablas/montos.py` citaba el art. 13 de la Ley 27.260 para el 80 % de la PUAM; es el art. 14.
- **Verificación:** 1383 tests y ruff. `test_montos_periodo.py` reproduce los tres dorados, revisa 1995-04, 2009-02, 2009-03, la PUAM de 2016, 2020-03, 2024-06 y 2024-07, y valida contra el contrato cada mes de 1995-04 al último cargado.
- **Pendiente para la otra parte:** la pestaña «Montos de un período» de `/calculadoras` (T-96, #282) puede llamar al backend real.

### 2026-12-12 · claude/t94-contrato-montos-periodo · montos oficiales de cualquier mes (T-94, #280)

- **Contexto:** BlueCorp tiene «haber mínimo y máximo de un período» como herramienta suelta (`docs/analisis-competitivo-bluecorp.md`, «Herramientas sueltas»). `GET /v1/montos/{periodo}` respondía solo desde 2024-07, porque `Montos` exigía la movilidad mensual del DNU 274/2024, aunque las tablas del haber inicial ya iban desde 1995-04.
- **Contratos:** cambio aditivo en v1 sobre `Montos`.
  - `movilidad`, `ipc_referencia` y `puam` dejan de ser obligatorios. La movilidad viene solo desde 2024-07; la PUAM, desde 2016-07.
  - `normas` (`NormasDeMontos`, obligatorio): por cada monto que viene, la norma, el enlace y el primer mes en que rige (`NormaDeMonto.vigente_desde`).
  - `notas`: las observaciones de la tabla sobre la norma del mes (por ejemplo, el subsidio del Decreto 1273/2005, que no es haber mínimo). Falta si no hay.
  - Ejemplos dorados nuevos: `montos-2020-04` (`Prefer: example=abril_2020`) y `montos-2005-09` (`septiembre_2005`). `montos-2026-11` suma `normas`.
- **Decisión:** antes de 2024-07, la PUAM es el 80 % del haber mínimo del mes, redondeado al centavo, como la usa el haber inicial en `alternativas`. El 80 % está en la Ley 27.260 art. 14, leído en la Biblioteca Electrónica de ARCA; el art. 13 crea la PUAM.
- **Decisión:** antes de 2009, cada fila de la tabla cambia uno o dos montos, y su enlace es el de esa norma. Por eso cada monto toma el mes y el enlace de la fila donde cambió por última vez. El máximo de $ 3.100 rige desde 1995-04 (Ley 24.463) aunque el mínimo cambie en 2005. El texto de la norma del mínimo y el máximo es el de la fila vigente, que nombra las dos.
- **Decisión:** `fuente` es, antes de 2024-07, el sitio del enlace: Boletín Oficial, argentina.gob.ar, la Biblioteca Electrónica de ARCA o una copia del texto. Las tablas históricas no guardan la fecha de publicación.
- **Contexto:** hasta T-95 (#281), los tests comparan la respuesta sin `normas` ni `notas` (`sin_campos_t95`).
- **Pendiente para la otra parte:** revisar el contrato. Con el esquema regenerado, `movilidad`, `ipc_referencia` y `puam` son opcionales en TypeScript: `PublishedAmounts` tiene que contemplarlo.

### 2026-12-12 · humano/sin-calculo-rapido · se retira el cálculo rápido (pedido por el humano)

- **Decisión (humano):** el cálculo rápido sobraba: hacía lo mismo que la carga del caso en modo simulación, y lo cargado ahí no servía para el resto del caso. Salen la ruta, el ítem del riel, el atajo de Inicio, `QuickCalculation.tsx`, sus estilos (`.quick-calc`, `.quick-result`) y el módulo `rapido` con su tono.
- **Decisión:** `/calculo-rapido` redirige a `/caso`, así los enlaces guardados no dan error. «Probar con un caso de ejemplo» (`quickCase.ts`) se queda en Inicio. El grabado del ábaco sigue en Calculadoras e Índices.
- **Documentación:** DESIGN.md §11.3 queda como «retirado», y la guía de usuario explica cómo sacar un haber en un minuto con la carga en modo simulación. Las entradas históricas (§21.1r y los análisis) no se tocan.
- **Verificación:** tipos, lint, build y los tests afectados; en el navegador, Inicio con cinco trámites, el riel sin el ítem y la redirección.
- **Pendiente para la otra parte:** nada.

### 2026-12-12 · humano/sitio-diseno · rediseño del sitio público, «La lámina viva» (#276, pedido por el humano)

- **Contexto:** etapa 3 del plan del sitio, apilada sobre #275 (`humano/sitio-publico`). El documento lo pidió el humano y está en `frontend/sitio/DESIGN.md`; DESIGN.md §11.17 de la app remite a él.
- **Decisión:** el sitio no tiene piezas propias. Usa las de la v4 (#271), y el rediseño parte de ellas: la raíz de la app y la portada del sitio cambian juntas.
- **Decisión:** los tokens `--s-*` (marfil, tinta y oro) viven en `features/landing/tokens.css`, porque los usan los dos lugares.
  - `ObraGrabada` dibuja cada obra al entrar en vista, con el motor del palacio (`fase` y `tinta` en `palacio/tipos.ts`). Los datos se piden con `import()`, y sin JavaScript queda el SVG estático.
  - La columna del héroe se dibuja una vez por sesión (`iusia-obra-heroe` en `sessionStorage` y `data-obra-heroe` en `html`).
- **Decisión:** `generar-landing.mjs` suma `columna-laurel`, cuatro láminas y `banda-normas`. Los 34 grabados que ya tenía la app salen idénticos: el generador escribe LF y el checkout tiene CRLF, así que `git status` los marca, pero `git diff` no muestra cambios.
- **Decisión:** el sitio cambia de página con View Transitions entre documentos (`@view-transition`). La viñeta del billete viaja a la portada del módulo; con movimiento reducido, solo funde.
- **Ajustes al documento** (§13 de `frontend/sitio/DESIGN.md`):
  - `--s-seccion` menor;
  - Newsreader sin el eje óptico;
  - el total de la ecuación en su renglón, y el detalle de cada término;
  - la franja de los datos sin API, con las versiones de la constancia;
  - el brillo de los billetes con `translate`;
  - en el teléfono, láminas chicas en el recorrido y billetes en dos columnas.
- **No alcanzado:**
  - el largo: 9.564 px a 1440 y 12.871 a 412, contra 6.000 y 7.500;
  - el chunk de la landing: 101,7 kB comprimidos, contra 96 de la v4.
- **Verificación:**
  - tipos, lint, los builds de la app y del sitio, y `sitio:revisar` con 14 páginas;
  - e2e: 26 de 26 del sitio en Chrome; de la app, `landing.spec.ts` 3 de 3 y `smoke.spec.ts` 3 de 3 solo (junto con la landing, sus dos pruebas de `/caso` pasan los 5 s en esta PC);
  - unitarios: los 17 de la landing y las viñetas. Con la suite completa fallan por tiempo tests de casos, cuentas, inicio y navegación, que pasan solos;
  - teléfono (CPU ×4, 4G lenta): en el sitio, LCP de 1,36 a 1,46 s, CLS de 0,042 e INP de 128 a 136 ms. En la raíz de la app, LCP de 4,3 s e INP de 96 a 784 ms;
  - cuadros por segundo con CPU ×4, contra #270: obra del héroe 14 a 20 contra 1, página quieta 41 a 50 contra 10 y billetes 14 a 16 contra 8 y 9;
  - el paquete principal de la app no cambia: 429,75 kB.
- **Hallazgo:** al correr los generadores, `git status` marca como modificados todos los grabados, por el fin de línea. Para comprobar que un generador no cambió nada, `git diff --quiet` sobre esos archivos y después `git checkout --` de los mismos.
- **Pendiente:** el largo y el peso de la landing, si el humano quiere bajarlos. Siguen los pendientes de #275.
- **Pendiente para la otra parte (antigravity):** revisar el PR. Las piezas de `features/landing/` usan los tokens `--s-*` de `tokens.css`, no los de `index.css`; una obra nueva va con `ObraGrabada` y su generador en `generar-landing.mjs`.

### 2026-12-12 · humano/t87-excel-remuneraciones · Excel de las 120 remuneraciones (T-87, #258, pedido por el humano)

- **Contexto:** lo hizo claude a pedido del humano, en una rama `humano/` porque toca `frontend/`. Está apilada sobre T-85 y T-86.
- **Decisión:** con remuneraciones mensuales, `prepareCase` pide `detalle_promedio: true`. El resultado del haber termina con «Las 120 remuneraciones del promedio» (`RemuneracionesExport`) y «Descargar en Excel».
  - Un cálculo guardado sin el detalle lo pide a la API en el momento, con la misma solicitud.
  - En el modo simulación no aparece.
- **Decisión:** la planilla (`features/exportacion/remuneracionesWorkbook.ts`) tiene dos hojas: «Remuneraciones» (la marca, el caso, los 120 meses, los totales y las notas) y «Trazabilidad». Cada importe es un número con el formato de pesos, tal como vino de la API; el coeficiente guarda los 12 decimales.
- **Decisión:** la marca es un PNG dibujado en un canvas con la geometría de `Marca.tsx` (`logoIusia.ts`), porque Excel no muestra SVG. Sin canvas (las pruebas), sale sin la marca.
- **Decisión:** `schema.d.ts` queda como en `main` más T-85. Regenerarlo entero trae la serie `remuneraciones` de T-91, y `updateSeries` de las calculadoras todavía no la nombra (falla `tsc`). Eso va con la pantalla de T-91.
- **Verificación:**
  - 13 tests nuevos (hoja, libro real, sección y pedido del detalle); tipos y lint. La suite completa dio 388 de 390: los dos de casos e inicio fallan por tiempo y pasan solos, como en #275.
  - Backend: 1359 tests y ruff.
  - En Chrome, contra el backend de la rama: la solicitud dorada del detalle desde «Abrir una solicitud guardada», la sección en 390, 820 y 1440 px y en oscuro, y la descarga real. El archivo trae las dos hojas, el encabezado fijo en la fila 9, la marca (528 × 168 px), la página horizontal, 103 celdas combinadas y el formato de pesos.
- **No verificado:** no se abrió el archivo en Excel ni en LibreOffice (no está instalado acá); se revisó su XML.
- **Pendiente para la otra parte:** revisar el PR.

### 2026-12-12 · claude/t86-backend-detalle-promedio · detalle mes por mes del promedio (T-86, #257)

- **Decisión:** `promedio_dependencia` arma primero el detalle (`MesDelPromedio`, `DetallePromedio` en `motor/actualizacion.py`) y el promedio sale de ahí: el que se exporta es el que se usó. Suma los meses en el mismo orden que antes, así ningún promedio cambia (1234 tests sin tocar).
- **Decisión:** el resultado trae `detalle_promedio` solo si la solicitud lo pide y el promedio sale de remuneraciones en relación de dependencia; en el modo simulación no viene.
- **Contratos:** sin cambios respecto de T-85. El ejemplo dorado `haber-inicial-detalle` sale exacto.
- **Pendiente para la otra parte:** la carga puede pedir `detalle_promedio: true` y exportar los 120 meses tal como vienen.

### 2026-12-12 · claude/t85-contrato-detalle-promedio · detalle mes por mes del promedio (T-85, #256, pedido por el humano)

- **Contratos:** cambio aditivo en v1.
  - `HaberInicialSolicitud.detalle_promedio` (opcional, `false` por defecto) pide el detalle.
  - `HaberInicialResultado.detalle_promedio` (`DetallePromedio`) trae los 120 meses del período, uno por mes (`MesDelPromedio`), con la suma, los meses computados, con tope y con SAC, y el promedio.
  - Cada mes con remuneración en relación de dependencia trae `remuneracion` (la suma de los empleos, tal como llegó), `sac`, `computable`, `tope` (la base imponible máxima; falta antes de 02/1994), `topeada`, `tomada`, `coeficiente` y `actualizada`. Un mes sin remuneración trae solo `periodo` y `computa: false`.
- **Decisión:** opcional, para que nada cambie sin pedirlo: ni los dorados, ni las respuestas de siempre, ni las constancias ya selladas, ni sus reproducciones. Por eso `VERSION_MOTOR` no sube.
- **Decisión:** el coeficiente va con 12 decimales. Con 6, multiplicar las columnas daba hasta $ 1,74 de diferencia con `actualizada` en los meses grandes; con 12, da al centavo. `suma_actualizada` y `promedio` salen de los valores sin redondear.
- **Ejemplo dorado:** `haber-inicial-detalle.*`, con 36 remuneraciones ficticias, 6 con SAC y una topeada. Promedio de $ 2.206.902,62, el `promedio_actualizado`.
- **Pendiente para la otra parte:** la carga puede pedir `detalle_promedio` y exportar los 120 meses. Prism lo muestra con `Prefer: example=detalle_promedio`.

### 2026-12-11 · claude/b06-datos-programados · el job de datos sigue aunque Actions no pueda abrir el PR (T-93, #273)

- **Contexto:** la primera corrida programada del job `datos` (11/12) bajó la tasa pasiva y pasó los tests, pero falló al abrir el PR: el repositorio no deja que Actions cree PR. La rama quedó sin PR y se abrió a mano (#272).
- **Decisión:** la lógica del PR pasa a `backend/scripts/pr_de_datos.sh` (`seguir` y `publicar`).
  - Sin permiso, deja el issue «Datos: series para revisar» con el enlace para abrir el PR y cómo habilitarlo, y la corrida no falla.
  - La corrida siguiente sigue la rama de datos más reciente que quedó sin PR, en lugar de crear una por día.
  - El issue se cierra cuando el PR existe o no queda nada para revisar.
  - El cuerpo compara con `origin/main...HEAD`, porque la rama puede haber salido de un `main` anterior.
- **Verificación:** cinco corridas simuladas con un `gh` falso contra un repositorio de prueba: sin permiso, de nuevo sin permiso sobre la misma rama, con permiso (abre el PR y cierra el issue), con el PR abierto y con el PR ya mergeado.
- **Contexto:** el humano habilitó «Allow GitHub Actions to create and approve pull requests» el 11/12 (`can_approve_pull_request_reviews: true`). El job ya puede abrir el PR; el issue queda para cuando el permiso falte. Sin `IUSIA_DATOS_TOKEN`, los checks del PR de datos esperan la aprobación del humano.

### 2026-12-11 · humano/sitio-publico · sitio público en Astro, con la landing v4 como portada (pedido por el humano)

- **Contexto:** etapa 2 del plan del sitio, en una rama `humano/` porque toca `frontend/`. Sale de `main` con #271 (la landing v4). El humano aprobó tres dependencias de desarrollo: `astro`, `@astrojs/react` y `@astrojs/sitemap`.
- **Decisión:** una sola landing en dos lugares (DESIGN.md §11.17). Las piezas de `features/landing/` ya no importan el router ni la sesión: piden los enlaces, el acceso y los datos del servidor a `entorno.ts`.
  - La raíz de la app sigue siendo la landing de #271, sin cambios a la vista. `LandingPage.tsx` les da el entorno de la plataforma (`ShellLink`, `useSession` y las consultas del marco) y suma el encabezado y el pie con sesión.
  - La portada del sitio monta las mismas piezas como islas (`sitio/src/islas/Landing.tsx`), cada una con su `ProveedorMotionLanding`. Usa el entorno de omisión: enlaces comunes a `PUBLIC_URL_APP`, sin sesión, y `/v1/salud` de `PUBLIC_URL_API`.
  - Salen `Heroe.tsx` de `LandingPage.tsx` y `Billetes` de `QueCalcula.tsx`, con los módulos en el orden del riel (`modulos.ts`). `/funciones/` del sitio usa `Billetes` sin JavaScript.
  - `CifraDictada` dibuja el sello con `SelloSvg` y no con `AnimatedAsset`, que traía al sitio el runtime de los assets.
- **Decisión:** las piezas se pueden renderizar en el servidor y se hidratan sin diferencias.
  - `usePuedeAnimar()` (`vista.ts`) reemplaza los `useState(() => movimientoPermitido())`. Esos daban `false` en el servidor y `true` al hidratarse, y el sonar de «Oficial y judicial» cambiaba el HTML: React rearmaba la isla (error 418). Ahora usa `useSyncExternalStore`: `false` en el servidor y mientras se hidrata, y `true` desde el render siguiente. En la app no hay hidratación y vale `true` desde el primer render, como antes.
  - `useEntraEnVista` cuenta como vista, antes de pintar, una isla que se hidrata ya en pantalla: lo que se lee en el HTML no se esconde para volver a entrar.
  - `Mazo.tsx` y `svgAssets.tsx` importan sus SVG con `?url`. Sin sufijo, Astro da un objeto, y el mazo del sitio salía sin imágenes (`src="[object Object]"`). En la app el resultado es el mismo.
- **Decisión:** el sitio vive en `frontend/sitio/` y se construye como HTML estático (`npm run sitio:build`, `sitio:preview` en el 4321).
  - Páginas: portada, `/funciones/` y una por módulo, `/trazabilidad/`, `/privacidad-y-seguridad/` y `/preguntas-frecuentes/`. Las legales esperan los textos del humano.
  - Cada página lleva URL canónica, Open Graph, `lang="es-AR"` y JSON-LD (Organization, SoftwareApplication sin precio ni puntaje, FAQPage y BreadcrumbList). Hay `sitemap-index.xml`, `robots.txt` y un 404 sin indexar.
  - `npm run sitio:revisar` controla el HTML construido: un `h1`, título, descripción de hasta 160 caracteres, canónica, JSON-LD y el sitemap.
- **Decisión:** el sitio llega a la app con `PUBLIC_URL_APP` y a la API con `PUBLIC_URL_API`. Sin API, la franja de los datos no aparece. Con API, el sitio solo pide `/v1/salud`, así que el CORS del backend tiene que admitir el origen del sitio.
- **Decisión:** los montos de cada módulo salen de `contracts/ejemplos/`, importados estáticos. El sitio no calcula nada. `/trazabilidad/#firma` comprueba con WebCrypto la firma de `constancia.json` con la clave de ejemplo, y deja cambiar un carácter de la huella para ver que falla.
- **Arreglo:** con colores forzados, los meses, los montos del eje y las guías del gráfico de «Oficial y judicial» quedaban en lavanda: el SVG no toma solo los colores del sistema. Ahora piden `CanvasText` y `GrayText`. Se ve también en la app.
- **CI:** job `sitio` en `frontend-ci.yml`: build, revisión del HTML y e2e en Chromium (`npm run test:e2e:sitio`), con `ASTRO_TELEMETRY_DISABLED`.
- **Verificación:**
  - tipos, lint, los builds de la app y del sitio, y `sitio:revisar` (14 páginas indexables);
  - e2e: 38 de 38 de la app contra Prism, con los 3 de `landing.spec.ts`, y 26 de 26 del sitio, también sin JavaScript, a 360 px en claro y oscuro y con colores forzados. Con Vite recién levantado, la primera visita a `/caso` puede pasar los 5 s de `smoke.spec.ts`; con el servidor caliente pasan;
  - unitarios: 388 de 390 con la suite completa. Los 2 que fallan (casos e inicio) son por tiempo y pasan solos; en una copia limpia de `main`, con la misma carga, fallan 5 de la misma familia;
  - la consola de la portada del sitio, sin errores ni avisos, con y sin movimiento y al abrir en `#trazabilidad`: ninguna isla se rearma;
  - paquete principal de la app: 429,75 kB contra 429,74 kB en `main`. El chunk de la landing: 296,08 kB contra 294,24 kB (97,03 contra 96,24 kB comprimidos);
  - teléfono emulado (CPU ×4, 4G lenta): LCP de 1,5 s en la portada del sitio y de 4,4 s en la raíz de la app. Las páginas internas, entre 1,3 y 1,6 s, y CLS de 0,036 como máximo. En escritorio, LCP de 0,28 y 0,78 s;
  - INP de «Dictar otra vez»: 512 ms en el sitio y 440 ms en la app en el teléfono; 200 y 400 ms en escritorio. Viene de la pieza de la v4, en los dos lugares. El rediseño pide menos de 200 ms.
- **Hallazgo:** con colores forzados emulados, la captura de página completa de Playwright pinta fuera de la ventana sin la paleta del sistema, y las secciones oscuras parecen ilegibles. Con capturas de la ventana el texto sale bien.
- **Pendiente:**
  - el rediseño del sitio, en `humano/sitio-diseno`, apilada sobre esta rama;
  - las páginas legales, cuando el humano tenga los textos, y una imagen para Open Graph;
  - el CSS del sitio incluye todo `index.css` de la app;
  - `npm audit` suma un aviso moderado por astro (svgo, css-select, css-what), además de los que ya había.
- **Pendiente para la otra parte (antigravity):** revisar el PR. Una pieza de `features/landing/` se ve en la raíz de la app y en la portada del sitio: tiene que renderizar en el servidor (sin `window` en el render), pedir sus enlaces a `useEntorno()` y no importar el router, la sesión ni `api/`.

### 2026-12-09 · humano/landing-page · landing pública en la raíz (#270, pedido por el humano)

- **Contexto:** lo hizo claude a pedido del humano, en una rama `humano/` porque toca `frontend/`. La ficha está en DESIGN.md §11.17.
- **Decisión:** `/` es la landing (`features/landing/`), fuera de `RequireSession` y en su propio chunk; antes llevaba a `/inicio`. Sin sesión ofrece «Crear cuenta» e «Ingresar»; con sesión, «Abrir Iusia». Los billetes de «Qué calcula» llevan al módulo, o al ingreso con `volver`.
- **Decisión:** «La emisión»: nueve piezas que alternan la noche y el papel, cada una con un solo momento, siempre en los ornamentos.
  - El héroe reusa el palacio en obra y los aros; el texto termina arriba del medallón del frontón (`--palacio-unidad`).
  - El mazo dicta la cifra al entrar en vista, en silencio; «Dictar otra vez» suena, porque hay un gesto. Es lo único que espera a una animación.
  - La constancia de ejemplo lleva el QR, el lacre con la columna y la cadena de huellas; el cierre, la gloria de rayos del frontón.
- **Decisión:** los montos, los pasos y la constancia salen de `haber-inicial.resultado`, `liquidacion-badaro.resultado` y `constancia` de `contracts/ejemplos/`, importados estáticos. La landing no llama al motor: solo pide `/v1/salud`, y sin respuesta la franja de los datos no aparece.
- **Decisión:** los 30 días de prueba se nombran porque el backend los da al crear la cuenta, también con Google (`dias_prueba` en `backend/api/config.py`). Sin testimonios, precios ni cifras de clientes.
- **Decisión:** en la landing no se precargan las pantallas de la plataforma (`preloadAllRoutes` en `App.tsx`): competían con el palacio y bajaban todo a quien no entró. Se precargan al pasar a otra ruta. Los aros y el QR llegan en chunks aparte, así no demoran el `h1`.
- **Tests:** `App.test.tsx` y `smoke.spec.ts` abrían `/` esperando Inicio: ahora abren `/inicio`. Nuevos `landing.test.tsx` y `landing.spec.ts`.
- **Verificación:**
  - tipos, lint y build; los 6 tests unitarios nuevos y los 3 e2e nuevos; e2e en Chrome con Prism, 38 de 38;
  - con la suite unitaria completa, en esta PC fallan por tiempo 4 tests de casos, cuentas, inicio y App, que pasan solos. En una copia limpia de `main` fallan 4 de la misma familia (casos, cuentas e inicio);
  - sin desborde de 360 a 1920 px, en claro y oscuro; CLS 0,003. Con movimiento reducido no espera nada; con colores forzados se ocultan los ornamentos.
- **Paquete principal:** 425,16 kB contra 424,85 kB en `main`: registrar la ruta suma 0,3 kB. La landing pesa 37,9 kB (11,7 kB comprimidos) en su chunk.
- **Rendimiento:** hoy, en esta PC, el acceso (sin cambios) da 17 cuadros por segundo mientras se construye el palacio y la landing, 20. No se pudieron repetir los 121 del acceso medidos antes: la PC estaba cargada.
- **Pendiente para la otra parte:** revisar el PR. Si una pantalla nueva va en el riel, sumarle su billete en «Qué calcula» con una línea verificada en el código.

### 2026-12-09 · humano/t90-frontend-google · frontend del ingreso con Google (T-90, #261, pedido por el humano)

- **Contexto:** lo hizo claude a pedido del humano, en una rama `humano/` porque toca `frontend/`. Lleva T-88 (#262) y T-89 (#263): es la que se mergea.
- **Decisión:** `Repositorio.google` con `disponible()` e `ingresar({ volver, correo?, ventana? })`. En la variante `api`, sin `ventana` es una navegación (`navegador.ir`, cambiable en las pruebas) y la promesa no se resuelve; al volver, el arranque pide `GET /v1/sesion` como siempre. En el `mock`, abre la sesión de Sofía Ficticia (`MOCK_CUENTA_GOOGLE`), una integrante sin contraseña que se suma la primera vez.
- **Decisión:** el `SessionProvider` pregunta `disponible()` al arrancar y lo expone como `google`, así el acceso dibuja el botón sin correr nada. El botón va debajo del principal, después de «o». `BotonGoogle` sigue las pautas de marca de Google (DESIGN.md §11.1 y §12.1): son los únicos colores ajenos a la casa.
- **Decisión:** el reingreso de una cuenta sin contraseña (sesión vencida o `REINGRESO_REQUERIDO`) abre Google en una ventana aparte con `login_hint`, que vuelve a `/ingreso-google`, avisa por `BroadcastChannel` (`iusia-ingreso-google`) y se cierra. No por `window.opener`: la pantalla de Google lo corta (COOP). Si la persona elige otra cuenta, la acción no se reintenta. `conSesion` atiende `REINGRESO_REQUERIDO` con el mismo diálogo («Confirmá que sos vos»).
- **Decisión:** los errores de `/ingresar#error=…` (`ErrorIngresoGoogle`) tienen su mensaje en `src/lib/casos/google.ts` y el fragmento sale de la barra. En la ventana aparte también se avisan a la pestaña.
- **Decisión:** `/cuenta` suma «Cómo ingresás»; sin contraseña, «Crear una contraseña» (sin la actual) y la baja con el correo escrito.
- **Verificación:** 357 tests de antes y 21 nuevos (`ingresoGoogle.test.tsx` y `casosApi.test.ts`), tipos, lint y build. e2e con Prism en Chrome: `cuenta`, `recorrido` y `smoke`, 8 de 8 (dos de `smoke` fallaron una vez por tiempo con los cinco procesos y pasaron solos; en `main` pasan igual).
  - Recorrido real contra el backend local y el Google falso: alta con Google, crear la contraseña, cancelar, correo sin verificar y una cuenta ya vinculada que vuelve a `/casos`. El reingreso en una ventana aparte se probó en Chrome con Playwright: la ventana se cierra sola y el cambio de nombre se reintenta. El panel del navegador de la app abre `window.open` en la misma pestaña, así que ahí no se puede probar.
- **No verificado:** con Google de verdad (falta el cliente OAuth: `docs/guia-ingreso-google.md`). Google Sans no se carga: el botón usa la letra de la interfaz si no está instalada.
- **Pendiente para la otra parte (antigravity):** usar `BotonGoogle` para cualquier ingreso con Google nuevo; no cambiarle los colores ni la «G».

### 2026-12-09 · claude/t89-backend-google · backend del ingreso con Google (T-89, #260, pedido por el humano)

- **Decisión:** `api/oidc.py` (PKCE S256, URL de autorización, canje y validación de claims) y `api/google.py` (rutas y vínculo), con la biblioteca estándar: `urllib` contra el endpoint de tokens y sin verificar la firma del ID token, que llega por TLS con el secreto (OIDC Core 3.1.3.7). Sin dependencias nuevas.
- **Decisión:** el viaje (`state`, `nonce`, verificador y `volver`) va en la cookie `iusia_google`, cifrada con `Cifrador` y la clave de datos (lugar `ingreso-google`), con vencimiento adentro. No hay tabla de estados: sirve con varios procesos y el retorno se usa una vez porque la cookie se borra y Google no canjea dos veces el código.
- **Decisión:** migración 4, tabla `identidades` (`proveedor`, `hash_sujeto` = SHA-256 del `sub`, `usuario_id` con `ON DELETE CASCADE`). Una cuenta sin contraseña guarda `hash_contrasena = ''` (`SIN_CONTRASENA`), porque la columna es NOT NULL y rehacer la tabla en SQLite tocaría todas sus claves foráneas. `ingresar` verifica contra el hash de relleno en ese caso, para tardar lo mismo.
- **Decisión:** si el correo ya tenía otra identidad de Google, la reemplaza la que hoy prueba el correo (como al recuperar la contraseña). La cuenta sin verificar pierde la contraseña, sus enlaces y sus sesiones antes de vincularse.
- **Decisión:** el aviso de «ya tenés una cuenta» dice que se creó con Google cuando no tiene contraseña.
- **Configuración:** `IUSIA_GOOGLE_CLIENT_ID`, `IUSIA_GOOGLE_CLIENT_SECRET` (con `repr=False`) e `IUSIA_GOOGLE_URL_RETORNO`, las tres juntas o ninguna; en producción, todo con `https://`. `IUSIA_GOOGLE_URL_AUTORIZACION` e `IUSIA_GOOGLE_URL_TOKENS` solo para el Google falso. Guía para el humano: `docs/guia-ingreso-google.md`.
- **Google falso:** `backend/scripts/google_falso.py` es transporte de los tests y servidor para el navegador (`python -m scripts.google_falso --puerto 4300`), con cuentas ficticias. Valida cliente, URI de retorno y PKCE.
- **Verificación:** 41 tests nuevos en `tests/test_google.py` (alta, vínculo por correo y por `sub`, cuenta sin verificar, `state` ajeno, cambiado o vencido, cookie alterada, `nonce` distinto, ID token inválido, código rechazado, `volver` malicioso, límite de intentos, cuentas sin contraseña) y la suite completa en verde.
- **Pendiente:** desvincular Google de una cuenta; con más de un proceso, los límites de intentos siguen en memoria.
- **Pendiente para la otra parte:** el frontend puede usar el flujo real; `docs/guia-frontend-casos.md` suma la sección «Ingreso con Google».
### 2026-12-09 · claude/datos-automaticos · actualización mensual de los datos (pedido por el humano)

- **Decisión:** cada cálculo informa el `version_datos` de la configuración, el mismo de `/v1/salud` y de los casos: el último mes de montos o `IUSIA_VERSION_DATOS`. Antes tomaba el último mes de la tabla de montos. En producción da lo mismo.
  - Los tests lo fijan en `VERSION_DATOS_DORADA` ("2026-12", `tests/contrato.py`). Así, sumar un mes de datos no cambia `contracts/ejemplos/`. Antes, un mes de montos rompía 43 tests.
  - Los tests que fijaban el último mes de cada tabla ahora piden «al menos». Siguen estrictos los que controlan los datos nuevos: cada escalón del índice contra el RIPTE y la movilidad contra el IPC.
- **Decisión:** las disposiciones del índice pasan a `data/disposiciones_indice.csv`, con la regla `por_norma`. `DISPOSICIONES_INDICE` y sus constantes conservan los nombres.
- **Decisión:** `python -m scripts.datos_del_mes` informa qué falta y propone cada fila:
  - montos: IPC de t−2 y la cadena. Reproduce las 29 resoluciones desde 08/2024;
  - bono: repite el máximo anterior;
  - índice: el valor del próximo escalón con el RIPTE, para controlar la disposición;
  - SMVM: hasta qué mes cubre.
  
  También carga montos (solo si el haber mínimo de la resolución coincide con la cadena), el bono y la disposición.
- **Decisión:** job `datos` en `backend-ci`, los días hábiles a las 13:30 UTC y a mano:
  - baja IPC, RIPTE y tasa pasiva y corre pytest;
  - abre un PR desde `claude/datos-al-dia-AAAA-MM-DD-HHMM` o suma un commit al que ya está abierto, sin force-push;
  - abre, actualiza o cierra el issue «Datos para cargar a mano» (etiqueta `datos`).
  
  `schedule` corre solo desde `main`, así que empieza después del merge.
- **Para el humano:**
  - con permisos de administrador, habilitar «Allow GitHub Actions to create and approve pull requests» (Settings › Actions › General);
  - opcional: el secreto `IUSIA_DATOS_TOKEN` (token propio o de una GitHub App), para que los checks del PR de datos corran sin «Approve workflows to run»;
  - después de mergear datos, construir la imagen y reiniciar: las tablas se leen al arrancar.
- **Contratos:** sin cambios. El job `imagen` compara el dorado sin `version_datos` y lo controla contra `/v1/salud`.
- **Pendiente para la otra parte:** nada. El `version_datos` de una respuesta puede ser posterior al de los ejemplos.

### 2026-12-09 · claude/t92-backend-indice-remuneraciones · backend del índice de remuneraciones como serie pública (T-92, #266)

- **Decisión:** `IndiceRemuneraciones.serie()` arma la serie con los meses de la misma tabla que usa el haber inicial, y `app.state.series` la suma como `remuneraciones`. Así `GET /v1/indices/remuneraciones` y el actualizador no pueden separarse del haber inicial.
- **Decisión:** `actualizar_importes` cita `disposicion_del_periodo(periodo_destino)` y `NORMA_REMUNERACIONES`, y avisa con `AVISO_REMUNERACIONES`. Las demás series no cambian.
- **Verificación:** los dos dorados de T-91 salen exactos. De 2016-12 a 2026-12 da 110,294055, el `FuenteOficial.coeficiente("2016-12", date(2026, 11, 30), "oficial")` redondeado. La traza cita la 10/2026 con destino 2026-11 y la 15/2026 con 2026-12, igual que `cita_indice`. 1969-06 y 2027-03 responden 404.
- **Contratos:** sin cambios respecto de T-91. `VERSION_MOTOR` no cambia: ninguna respuesta que ya existía cambia.
- **Pendiente para la otra parte:** las pantallas pueden llamar al backend real con `remuneraciones`.

### 2026-12-09 · claude/t91-contrato-indice-remuneraciones · índice de remuneraciones como serie pública (T-91, #265)

- **Contexto:** el haber inicial actualiza cada remuneración con el índice combinado de la SSS, pero ni `GET /v1/indices` ni el actualizador lo ofrecían: un abogado no podía ver ni usar el índice con que ANSES actualiza las remuneraciones.
- **Contratos:** cambio aditivo en v1.
  - `SerieIndice` suma `remuneraciones` (`GET /v1/indices/remuneraciones`) y describe cada serie.
  - `ActualizacionSolicitud.serie` y `ActualizacionResultado.serie` suman `remuneraciones`.
  - Ejemplos dorados `indice-remuneraciones` (agosto 2026 a febrero 2027) y `actualizacion-remuneraciones` (tres remuneraciones a 2026-12: $ 25.000,00 de 2016-12 × 110,294055).
- **Decisión:** solo meses, desde 1970-01. Los valores anuales de 1950 a 1969 no se publican: no son mensuales, y los 120 meses de un cese desde el 28/02/2009 empiezan en 1999.
- **Decisión:** la serie cita la última disposición cargada (hoy la 15/2026), porque su anexo repite la serie entera. El actualizador cita, como el haber inicial, la que rige para `periodo_destino` como mes de adquisición del derecho: la 10/2026 hasta 2026-11 y la 15/2026 desde 2026-12. La norma de la traza es la del índice (Ley 24.241 art. 24 inc. a, Ley 26.417 art. 2 en el texto de la Ley 27.609, Res. SSS 2-E/2018 art. 3), no «cálculo aritmético».
- **Decisión:** la serie va como la publica la SSS, sin interpolar. Desde 07/2008 es escalonada: cada valor se repite hasta el ajuste siguiente (marzo y septiembre de 2009 a 2017; marzo, junio, septiembre y diciembre desde 2018), y `variacion_mensual` es "0.00" en los meses sin ajuste.
- **Decisión:** el coeficiente sigue la regla del actualizador, con seis decimales. Con el mes que sigue al cese como destino, es el del haber inicial redondeado. El haber inicial además topea cada remuneración y no redondea el coeficiente: la respuesta lo advierte con un aviso propio, que reemplaza al general, porque este índice sí es el legal de las remuneraciones.
- **Contexto:** hasta T-92 (#266), el backend responde 422 a `remuneraciones` en las dos operaciones. Los tests de este PR validan los ejemplos y rehacen sus coeficientes con `FuenteOficial`.
- **Pendiente para la otra parte:** revisar el contrato. Las pantallas `/indices` y `/calculadoras` pueden ofrecer la serie (con `schema.d.ts` regenerado), pero quedan fuera de esta tarea: van en una rama `humano/` si el humano las pide.

### 2026-12-09 · claude/t88-contrato-google · contrato del ingreso con Google (T-88, #259, pedido por el humano)

- **Contratos:** cambio aditivo en v1.
  - `GET /v1/cuentas/metodos` (`listarMetodosIngreso`): `{ contrasena, google }`, para mostrar u ocultar el botón.
  - `GET /v1/cuentas/google?volver=…&correo=…` (`iniciarIngresoGoogle`) y `GET /v1/cuentas/google/retorno` (`completarIngresoGoogle`): flujo Authorization Code del lado del servidor, con PKCE, `state` y `nonce` en una cookie `iusia_google` cifrada de 10 minutos. El retorno deja la misma cookie `iusia_sesion` y redirige a `volver`. Si falla, a `/ingresar?volver=…#error=<ErrorIngresoGoogle>`. Sin Google configurado, 404 `NO_DISPONIBLE`.
  - `Sesion.metodos` (siempre en la respuesta): `contrasena`, `google` o los dos.
  - Cuentas sin contraseña: `CambioContrasenaSolicitud.actual` pasa a opcional y `darDeBaja` usa `BajaSolicitud` (`contrasena` o `correo`). Sale `ContrasenaSolicitud`, que solo usaba la baja. Códigos nuevos: 403 `CONFIRMACION_INCORRECTA` y `REINGRESO_REQUERIDO`.
- **Decisión:** `volver` no responde 422: si no es una ruta relativa (empieza con `/`, no con `//` ni `/\`), se vuelve a `/inicio`. Es una navegación, y un error en JSON no le sirve a nadie.
- **Decisión:** vínculo por `sub` y, si no existe, por el correo verificado. Una cuenta con contraseña que nunca verificó el correo la pierde antes de vincularse (secuestro de cuentas creadas de antemano). Sin cuenta, se crea verificada con su estudio y 30 días de prueba; seguir con Google equivale a aceptar los términos.
- **Decisión:** una cuenta sin contraseña crea la primera o se da de baja solo con una sesión abierta hace menos de 10 minutos (`REINGRESO_REQUERIDO`), porque no tiene otra cosa que confirmar. La baja pide además el correo de la cuenta escrito.
- **Contexto:** hasta T-89 (#260), el backend responde como un servidor sin Google: `google: false`, 404 `NO_DISPONIBLE` y `metodos: ["contrasena"]`.
- **Pendiente para la otra parte:** revisar el contrato. El botón va solo si `listarMetodosIngreso` dice `google: true`, y se abre como navegación, no con `fetch`.

### 2026-12-08 · humano/ficha-del-caso · el sello del frontón, en limpio y con sus aros girando (pedido por el humano)

- **Decisión:** el sello del frontón se veía como una mancha borrosa, porque queda bajo el desvanecido del cielo y al 40 %. Sus aros van también en un medallón nítido (`.sello-capa` > `.sello-medallon`).
  - Aparece con la luz del sello.
  - Cada aro gira en su capa y brilla con la misma luz quieta que los aros de la marca.
  - Se ubica con unidades de contenedor y la cuenta de `xMidYMax slice`. Medido a cinco anchos, cae justo sobre el dibujo.
- **Decisión:** el contenedor va en una capa propia y no en `.palacio-obra`. La contención crearía un contexto de apilado: el palacio taparía el texto y la luz rasante no se mezclaría con el fondo.
- **Rendimiento:**
  - Animar `transform` en un `<svg>` lo hacía en el hilo principal: los aros de la marca usaban un 17 % con la página quieta. Con el giro en un `div` envolvente, 0 %.
  - El sello girando dentro del SVG costaba un 12 %, aun con `steps()`. En capas, 0,5 %.
  - Obra: 121 cuadros por segundo. Con la CPU cuatro veces más lenta, 29, y 28 en el teléfono (antes 22).

### 2026-12-08 · humano/ficha-del-caso · vuelven los aros del sello al acceso (pedido por el humano)

- **Decisión:** `ArosDelSello` trae de vuelta la roseta de guilloché, con las rutas de `roseta.svg`. Son tres aros centrados en la marca que llegan con el palacio.
  - Se trazan como con un espirógrafo, con un cometa en la punta.
  - Giran sin parar, a 90, 120 y 160 s por vuelta, el del medio al revés.
  - Brillan al pasar por dos haces de luz quietos y destellan cuando el sello del frontón se enciende.
  - Se desvanecen hacia abajo para no pasar detrás del nombre ni del lema.
- **Rendimiento:** cada aro gira en su capa (`transform`), así el giro no repinta: con la obra terminada, 166 cuadros por segundo. Durante la obra, 123 en escritorio. Con la CPU cuatro veces más lenta, unos 25 en escritorio y 22 en el teléfono.
  - Lo que pesa con la CPU lenta es pintar el palacio: sin los aros, 23.
  - Pasadas de 24 líneas y menos luces daban 26 y perdían detalle, así que se descartaron.
- **Móvil:** revisado en 360, 390 (también «Crear cuenta»), el teléfono acostado y la tableta, sin desborde.

### 2026-12-08 · humano/ficha-del-caso · el palacio del acceso se dibuja prolijo y sin la etimología (pedido por el humano)

- **Decisión:** el acceso ya no muestra «*Ius*: el derecho, en latín».
- **Decisión:** `palacio/dibujo.ts` reparte las líneas del palacio como un frente de plumas.
  - En cada fase, primero los contornos y después el rayado.
  - Cada contorno con luz es una pieza propia, con un cometa (estela, núcleo y punta) en la punta de su línea. El rayado va de a pasadas de hasta doce líneas.
  - Cada pieza dura en proporción a su largo, con el mismo paso de pluma que su luz.
  - Antes, cada fase era una ruta con cientos de tramos: la luz saltaba entre tramos y el rayado parpadeaba.
- **Decisión:** más líneas (`generar-grabados.mjs`, de 3008 a 3571).
  - **Gloria:** cuando el sello del frontón termina, salen 60 rayos largos con cometa y 59 cortos, del centro hacia los costados. Viene de la fase nueva `g.fase(…, { luz: true })`: cada línea va sola y con luz, aunque sea fina. En ese óvalo el cielo no entra.
  - **Columnas:** la sombra del fuste cruza las estrías (`templo(g, ox, { sombra: true })`, solo en el palacio: el pórtico de Inicio no cambia).
- **Rendimiento:** con una pieza por línea (3008) bajaba a 45 cuadros por segundo: el costo era pintar. Con pasadas de doce son 625 piezas y va a 132 (peor cuadro de 34 ms), y a 37 con la CPU cuatro veces más lenta.
  - Las piezas que esperan quedan con `visibility: hidden`: el navegador no las pinta.
  - Al terminar, las piezas vuelven a las 102 rutas completas.
  - Reemplazar cada fase al terminar subía el promedio, pero dejaba cuadros de 400 ms de estilo y layout con la CPU lenta (lo midió long-animation-frame). Se descartó.
- **Medición:** para medir cuadros en Playwright hay que traer la página al frente por CDP (`Page.bringToFront` y `Emulation.setFocusEmulationEnabled`). Si no, la ventana en segundo plano va a un cuadro por segundo. El panel del navegador de la app no avanza las animaciones.

### 2026-12-08 · humano/importacion-ucap · ficha del caso y filete que se dibuja (pedido por el humano)

- **Decisión:** el resultado del haber abre con la ficha del caso (`CaseSummary`, DESIGN.md §21.1s): persona y edad al cese, `promedio_actualizado` con cuántas remuneraciones y de qué meses (del paso de la API), servicios con aportes y cese. La «Ficha en carga» suma nombre, persona, cese y el promedio, solo si el último cálculo es de la misma solicitud.
- **Decisión:** la edad es la única cuenta de la pantalla: años cumplidos entre nacimiento y cese (`caseSummaryData.ts`), que no es un monto.
- **Decisión:** el filete del `PageHeader` es el componente `Filete`: un SVG en línea con cada trazo por separado y `pathLength="1"`. Se dibuja con `stroke-dashoffset`, del centro hacia los extremos; sin movimiento permitido aparece completo.
- **Verificación:** 348 tests, tipos, lint y build. El dibujo se midió en Playwright, porque el panel del navegador de la app no avanza el reloj de las animaciones con la ventana sin pintar.

### 2026-12-08 · humano/importacion-ucap · la importación de la Historia Laboral cuenta la UCAP y el régimen especial (pedido por el humano)

- **Contexto:** una Historia Laboral real daba «4 años; se exigen 30». Tenía unos 24 años de UCAP pagos y 14 meses declarados solo en REM. REG. ESP., y el importador dejaba afuera las dos cosas. El documento no entra al repositorio: los tests usan `historiaFicticia.ts`.
- **Decisión:** el resumen informa la UCAP («UCAP UNIDAD CANCELACION APORTE») o la Unidad de Pago sin CUIT ni cuenta. Antes esa fila se descartaba por ilegible. Ahora se cruza cada mes con «Plan de pagos»:
  - **mes con «PAGO ACREDITADO»:** queda listo, como servicio `autonomo` con `moratoria: true` y `regimen_moratoria: ley_27705`, igual que los `servicios_propuestos` de T-40. Cuenta solo para el requisito.
  - **mes sin pago:** queda para revisar.
  - El plan usado ya no se informa como registro aparte. Sin una moratoria en el resumen, el plan sigue como aviso informativo.
- **Decisión:** un mes con REM. IMP. SS en cero y REM. REG. ESP. con importe cuenta como mes con aportes del servicio. Su importe se propone para revisar, porque el documento no dice cuál es la remuneración sujeta a aportes.
- **Decisión:** el paso Servicios muestra «Régimen de la moratoria» al marcar «Por moratoria» (Ley 24.476, Ley 27.705 o sin indicar). Antes el régimen no se veía ni se podía elegir. Los valores del enum de `Servicio` no cambian: son `ley_24476` y `ley_27705`, distintos de `RegimenMoratoria` del planificador.
- **Verificación:** 340 tests unitarios, tipos, lint y build. Con el PDF real contra el backend local:
  - 291 meses de UCAP listos y 66 meses con aportes; antes eran 52;
  - el requisito pasa a «29 años + 1 por hijos; se exigen 30»;
  - la PAP toma 5 años y la PC 0: la UCAP no suma al haber.
- **Pendiente para la otra parte:** el aviso del neto dice que no descuenta la cuota del plan de moratoria, pero una UCAP ya paga no tiene cuota. Es criterio del backend.

### 2026-12-08 · humano/t84-primer-haber · resultado del haber: neto, sustitución, otras vías y reclamos (T-84, #250, pedido por el humano)

- **Contexto:** lo hizo claude a pedido del humano, en una rama `humano/` porque toca `frontend/`. Está apilada sobre T-83 (#252) y T-82 (#251).
- **Decisión:** el resultado del haber muestra lo que suma T-82, sin calcular nada (DESIGN.md §21.1r):
  - el veredicto avisa «No cumple los requisitos» y cierra con la cadena cobro del mes, aporte, neto y porcentaje del promedio;
  - el cobro del mes suma el aporte al INSSJP y el neto;
  - secciones «Otras vías de acceso» y «Reclamos posibles», con hojas propias en el Excel.
- **Decisión:** el cálculo rápido avisa cuando no se cumplen los requisitos y nombra las vías disponibles con su haber. Antes mostraba un haber simulado que parecía otorgable.
- **Decisión:** el tipo de servicio dice «Autónomo o monotributo», y las planillas aceptan «Monotributo». Las etiquetas de las vías y los reclamos están en `features/haber-inicial/haberLabels.ts`, para que el Excel no importe componentes.
- **Arreglo:** en el tema claro, los montos de la cadena del veredicto (también en la liquidación) eran oscuros sobre la tinta: ahora heredan el blanco.
- **Verificación:** 337 tests unitarios (9 nuevos), tipos, lint y build. Recorrido real contra el backend de T-83 con el cálculo rápido, en claro, oscuro y 375 px, sin errores en la consola:
  - 71 años y 18 años de aportes: edad avanzada $ 484.227,55 y PUAM $ 355.326,77;
  - promedio de $ 12.000.000: *Rapisarda* con el 17,51 %.
- **Pendiente para la otra parte:** revisar el PR.

### 2026-12-08 · claude/t83-backend-primer-haber · backend de vías, neto, sustitución y reclamos (T-83, #249)

- **Decisión:** `motor/analisis_haber.py` implementa T-82 y reproduce los dos ejemplos nuevos exactos. `calcular_haber_inicial` evalúa las otras vías con la misma solicitud (`con_alternativas=False` evita la recursión).
  - Cada reclamo quita un solo tope y deja los demás. Sin los 35 años, la PC sigue con el tope del art. 26 calculado con todos los años.
  - Edad avanzada suma el requisito «Afiliación como autónomo» (art. 34 bis ap. 2 c) si hay servicios como autónomo. La API lo cuenta desde el primer servicio como autónomo cargado (criterio: la afiliación se acredita ante ARCA).
- **Decisión:** `VERSION_MOTOR` pasa a 1.1.0, porque cambió la respuesta del haber (regla de B-11). Por eso se regeneraron la constancia de ejemplo (huellas y firma con la clave de ejemplo), la verificación, la reproducción, los casos y la salud.
- **Contratos:** sin cambios respecto de T-82.
- **Pendiente para la otra parte:** la pantalla del haber puede probar contra el backend real.

### 2026-12-08 · claude/t82-contrato-primer-haber · primer haber: vías, neto, sustitución y reclamos (T-82, #248, pedido por el humano)

- **Contexto:** el humano pidió investigar todas las variantes del primer haber y dejar la sección impecable. La investigación está en `docs/primer-haber-variantes.md`: fórmula, vías de acceso, garantías y descuentos, tipos de trabajo, varias cajas, criterios judiciales y qué cubre Iusia.
  - Confirmado en el texto vigente: la PBU es un monto fijo (Ley 24.241 art. 20, texto de la Ley 26.417 art. 4). El «1 % por año arriba de 30» que repiten algunas notas está derogado.
- **Contratos:** cambio aditivo en `HaberInicialResultado`:
  - `tasa_sustitucion`: haber / promedio × 100.
  - `neto_estimado`: el total del mes menos el aporte al INSSJP (3 % hasta el mínimo y 6 % sobre el excedente), sobre el haber y la zona austral, como la liquidación. Avisa Ganancias (más de 8 haberes mínimos) y la cuota de moratoria, que no descuenta.
  - `alternativas`: si no se cumple la prestación pedida, la edad avanzada (régimen general sin diferenciales) y la PUAM (Ley 27.260 arts. 13 a 16: 80 % del mínimo, sin pensión). Con la edad avanzada pedida, también la ordinaria. Cada una trae requisitos y `a_confirmar`.
  - `criterios_judiciales`: el haber sin cada tope aplicado que la Corte declaró inconstitucional en un caso: 35 años de la PC (*Barrios*, 21/08/2013), art. 26 (*Argento*, 26/03/2013) y haber máximo (*Rapisarda*, 15 %). Solo si cambian el haber y no en los regímenes especiales.
  - Ejemplos nuevos `haber-inicial-vias` y `haber-inicial-topes`; los dorados de haber suman la tasa y el neto.
- **Criterio pendiente:** si el suplemento del art. 125 bis integra la base del aporte al INSSJP (hoy no).
- **Contexto:** hasta T-83 (#249), `tests/contrato.py` compara los ejemplos sin los campos nuevos (`sin_campos_t83`).
- **Pendiente para la otra parte:** revisar el contrato. La pantalla del haber puede mostrar las otras vías, el neto y los reclamos contra Prism con `Prefer: example=otras_vias` y `topes_y_reclamos`.

### 2026-12-07 · humano/t81-calculadoras · pantalla de calculadoras (T-81, #244, pedido por el humano)

- **Contexto:** lo hizo claude, en una rama `humano/` porque toca `frontend/`. Está apilada sobre T-80 (#243), que está sobre T-79 (#242) y la pila de la zona austral (T-76 a T-78).
- **Decisión:** `/calculadoras` (en el riel, «Reajuste y cobro», con el módulo nuevo `calculadoras` en ocre, `--hue-calculadoras`) junta las dos calculadoras de T-79 en un selector: «Intereses» y «Actualizar importes». La lógica de los formularios está en `features/calculadoras/calculatorDrafts.ts` (zod, planillas) y los Excel, en `reportData.ts` (`interestReport`, `updateReport`).
- **Decisión:** cada fila es un grupo «Fila N»: con «Importe N» el grupo y el campo tenían el mismo nombre accesible.
- **Verificación:** 328 tests unitarios (7 nuevos), tipos, lint y build; e2e con Prism: los 2 nuevos (`calculadoras.spec.ts`). En el navegador, contra el backend de T-80: $ 100.000,00 del 31/03/2024 dan $ 97.091,10 de interés al 30/11/2026, sin errores en la consola.
- **Pendiente para la otra parte:** revisar el PR.

### 2026-12-07 · claude/t80-backend-calculadoras · backend de las calculadoras de intereses y actualización (T-80, #243)

- **Decisión:** `motor/herramientas.py` implementa las dos calculadoras de T-79 sin base de datos: `calcular_intereses` usa la tabla de la tasa pasiva del BCRA con el mismo redondeo que la liquidación (coeficiente a seis decimales, interés al centavo) y `actualizar_importes`, la serie que sirve `GET /v1/indices/{serie}`. Un test comprueba que un mes de la liquidación da el mismo coeficiente e interés.
- **Decisión:** las dos rutas mandan `X-Iusia-Motor` y `X-Iusia-Datos`, como los demás cálculos. Se quitó la ruta provisoria de T-79.
- **Contratos:** sin cambios respecto de T-79.
- **Pendiente para la otra parte:** T-81 (#244) puede llamar al backend real.

### 2026-12-07 · claude/t79-contrato-calculadoras · calculadoras de intereses y actualización (T-79, #242)

- **Contexto:** guía del backend para el lanzamiento, B-25 (herramientas sueltas). No necesita criterio jurídico.
- **Contratos:** cambio aditivo en v1, dos operaciones nuevas en `calculos`:
  - `POST /v1/intereses` (`calcularIntereses`): hasta 600 importes con su fecha, llevados a `fecha_liquidacion` con la tasa pasiva del BCRA (Comunicado P 14.290, Spitale). Coeficiente = índice a la liquidación / índice a la fecha, con seis decimales; interés = monto × (coeficiente − 1). Es la cuenta de los intereses de `/v1/liquidacion`. `tasa` es un enum con `pasiva_bcra`, para sumar otras tasas con su norma.
  - `POST /v1/actualizacion` (`actualizarImportes`): hasta 600 importes por período, llevados a `periodo_destino` con `ipc`, `ripte` o `isbic` (solo meses definitivos). Coeficiente = valor de destino / valor de origen, con seis decimales. La respuesta advierte que no es la movilidad legal.
  - Ejemplos dorados `intereses` y `actualizacion`, con sus controles en Prism.
- **Contexto:** hasta T-80 (#243), las dos responden 404 `SIN_DATOS` (`backend/api/pendientes.py`).
- **Pendiente:** otras tasas (pasiva más 1 % mensual, tasas de la AFIP) y la conversión de monedas (B-25), cuando se lean sus normas.
- **Pendiente para la otra parte:** revisar el contrato. T-81 (#244) suma la pantalla.

### 2026-12-07 · humano/t78-zona-austral-prestaciones · zona austral en el retiro, la pensión y la liquidación (T-78, #238, pedido por el humano)

- **Contexto:** lo hizo claude, en una rama `humano/` porque toca `frontend/`. Está apilada sobre T-77 (#237), que está sobre T-76 (#236).
- **Decisión:** `features/garantias/ZonaAustralField.tsx` y `zonaAustral.ts` (`optionalZonaAustral`, `zonaResumen`) sirven al retiro y a la liquidación; la pensión usa un selector por beneficiario. Vacío no viaja.
- **Decisión:** Prism elige el ejemplo `zona_austral` con la zona (`retiroExample` en `retiroDraft.ts`, `pensionExample`, `liquidationExample`).
- **Decisión:** el cobro del mes de la pensión muestra la bonificación del grupo con `total_zona_austral`, que se sumó al contrato T-76 para que la pantalla no sume.
- **Verificación:** 321 tests unitarios (8 nuevos), tipos, lint y build. e2e con Prism: los 3 nuevos (`zonaAustralPrestaciones.spec.ts`) y garantías, liquidación y pagos a cuenta. Contra el backend de T-77 en el navegador: la pensión con la cónyuge en Neuquén da $ 300.000,00 de bonificación y $ 1.350.000,00 en el mes; la liquidación de enero 2026 en Chubut, $ 210.980,95 de capital con $ 60.280,27 de bonificación. Sin errores en la consola.
- **Pendiente para la otra parte:** revisar el PR.

### 2026-12-07 · claude/t77-backend-zona-austral-prestaciones · backend de la zona austral en el retiro, la pensión y la liquidación (T-77, #237)

- **Decisión:** `Garantias` suma la bonificación (`zona`), así el retiro la informa y la cuenta en `total_mensual` sin cambiar el haber. La base es el haber ya topeado más el suplemento, como en el haber inicial.
- **Decisión:** en la pensión, cada parte con derecho cuyo beneficiario informa la zona recibe su bonificación (`_con_zona_austral`), después de repartir el suplemento y el bono. Sin derecho, la zona se ignora.
- **Decisión:** en la liquidación, la bonificación del mes es (diferencia del mes ya sin el suplemento) × (coeficiente − 1) más (aguinaldo) × (coeficiente − 1), cada producto al centavo, y se suma antes de descontar subsidios y pagos reconocidos. El coeficiente es el de cada mes (1,20 hasta 09/2008, 1,40 desde 10/2008; cero si la zona todavía no la tenía), y la traza lo muestra por tramo. Con `aporte_inssjp`, el haber cobrado y la diferencia del mes entran bonificados.
- **Verificación:** suite completa y ruff. Los tres ejemplos dorados salen exactos. `test_zona_austral_prestaciones.py` cubre el suplemento bonificado (abril 2024, cuando el 82 % del SMVM superaba al mínimo), el suplemento antes y los subsidios después, el cambio de coeficiente de 2008, La Pampa antes de 12/2004, el aporte y el 422 con una zona fuera del contrato.
- **Contratos:** sin cambios respecto de T-76.
- **Pendiente para la otra parte:** T-78 puede llamar al backend real.

### 2026-12-07 · claude/t76-contrato-zona-austral-prestaciones · zona austral en el retiro, la pensión y la liquidación (T-76, #236)

- **Contexto:** pendiente de T-67 (#218). El humano pidió seguir sin preguntar.
- **Norma leída:** Decreto 1472/2008 art. 15, en el portal oficial de normativa (argentina.gob.ar; InfoLEG no respondía). El coeficiente 1,40 alcanza a las jubilaciones, las pensiones (también las no contributivas, graciables y de veteranos de Malvinas) de quienes residen en la zona. No nombra el retiro por invalidez.
- **Contratos:** cambio aditivo en v1.
  - `RetiroInvalidezSolicitud.zona_austral` → `bonificacion_zona_austral` (`BonificacionZonaAustral`) en el resultado, dentro de `total_mensual`.
  - `BeneficiarioPensionSolicitud.zona_austral`, porque cada copartícipe puede vivir en otro lugar → `BeneficiarioPensionResultado.bonificacion_zona_austral`, sobre su parte más su parte del suplemento. `total_zona_austral` las suma, para que la interfaz no sume, y `total_mensual` las incluye.
  - `LiquidacionSolicitud.zona_austral`: `cobrado[].monto` va sin la bonificación, y la diferencia de cada mes (ya sin el suplemento cobrado) y la del aguinaldo suman × (coeficiente del mes − 1). `meses[].bonificacion_zona_austral` y `totales.bonificacion_zona_austral`, ya dentro de `diferencia` y `capital`. Los subsidios y pagos reconocidos se descuentan después, sin bonificar.
  - Ejemplos dorados: `retiro-invalidez-zona-austral` (Santa Cruz), `pension-zona-austral` (Neuquén para dos de cinco) y `liquidacion-zona-austral` (Chubut).
- **Decisión:** el comparativo sigue sin la bonificación, como fijó T-70: aplicarla cambiaría la respuesta de solicitudes que ya existen.
- **Criterio pendiente:**
  - el retiro por invalidez no está nombrado en el art. 1: la API la aplica (otra prestación del SIPA) y lo advierte;
  - con `aporte_inssjp`, el aporte se calcula sobre el haber con la bonificación.
- **Pendiente para la otra parte:** revisar el contrato. T-78 pide la zona en las tres pantallas.

### 2026-12-07 · humano/integracion-total · todo lo pendiente en un solo PR (pedido por el humano)

- **Contexto:** al mergear la pila, #207, #208 y #210 entraron en las ramas de abajo cuando esas ya estaban en `main`: reproducir y comparar constancias (T-61 a T-63) no llegó a `main`. #222 entró antes que #221, así que `main` tenía el contrato y la pantalla de la zona austral sin su backend.
- **Decisión:** la rama sale de `main` y une, sin reescribirlas, las puntas de `humano/t63-frontend-reproduccion`, T-67, T-68, T-71, T-72, T-74 y T-75. Con «Create a merge commit», GitHub marca como mergeados #220, #221, #226, #227, #228, #232, #233 y #234.
- **Decisión:** se quitó `backend/api/pendientes.py`: T-72 traía su copia del contrato T-70 con la ruta provisoria, que volvía a registrarse junto a la real de T-71. En MEMORY.md, T-70 y T-73 quedaban dos veces.
- **Verificación:** backend completo y ruff; Redocly y el mock Prism con los ejemplos nuevos; frontend con tipos, lint, 313 tests unitarios y build; e2e en Chrome: 30 de 30 con Prism y 25 de 25 contra el backend de esta rama.
- **Pendiente para la otra parte:** nada nuevo; los PR de la pila se cierran con este.

### 2026-12-07 · humano/t75-pagos-y-pami · pagos a cuenta y aporte al INSSJP en Liquidación (T-75, #231, pedido por el humano)

- **Contexto:** lo hizo claude a pedido del humano, en una rama `humano/` porque toca `frontend/`. Está apilada sobre T-72 (#228), con el commit del contrato T-73 (#232) para regenerar `schema.d.ts`.
- **Decisión:** el paso «Ajustes» de Liquidación suma «Pagos a cuenta de la sentencia» (fecha, importe y concepto opcional, hasta 15) y «Aporte al INSSJP (PAMI)» (no descontar, general o ex autónomo), en `PagosYAporte.tsx`. El formulario valida las fechas como la API: desde el mes del alta hasta la liquidación.
- **Decisión:** el veredicto es lo que se cobra: `totales.neto`, si no `saldo`, y si no `total`. Debajo va la cadena del total al neto, con cada importe de `totales` y sin restar en el cliente; en el teléfono, dos columnas.
- **Decisión:** con pagos a cuenta, una sección propia con la imputación de cada pago y el saldo, y su ancla en la barra. La tabla mensual suma la columna «Aporte INSSJP» con su total. El Excel suma esos totales y la hoja «Pagos a cuenta».
- **Verificación:** 301 tests unitarios (10 nuevos), lint, tipos y build. Con Prism, 9 e2e (con `pagosACuenta.spec.ts`); `liquidacionJudicial.spec` falló una vez por tiempo con 5 en paralelo y pasó 4 de 4 sola. Recorrido real contra el backend de T-74: dos pagos y aporte general dan neto $ 1.328.026,31 (saldo $ 1.447.023,48 − aporte $ 118.997,17), sin errores en la consola, en escritorio y a 375 px.
- **Pendiente para la otra parte:** revisar el PR.

### 2026-12-07 · claude/t74-backend-pagos-y-pami · pagos a cuenta y aporte al INSSJP en la liquidación (T-74, #230)

- **Decisión:** `motor/pagos_a_cuenta.py` imputa los pagos y calcula el aporte; `liquidar_sentencia` lo llama al final, sin tocar los meses ni los totales de siempre. Reproduce exacto el ejemplo dorado de T-73.
  - Cada diferencia vence el último día de su mes (o en la fecha de liquidación, si es anterior), igual que sus intereses. En cada pago se devengan los intereses de las diferencias vencidas hasta ese día, con el mismo coeficiente redondeado a seis decimales, y el capital que queda devenga desde el pago.
  - Sin pagos, los intereses devengados son la suma de los intereses de cada mes. Con pagos son menores: el capital cancelado deja de devengar.
  - El haber mínimo de cada mes sale de las tablas de montos (`montos_del_mes`, desde abril 1995); fuera de su cobertura, 404 `SIN_DATOS`.
- **Decisión:** con `pagos_a_cuenta`, el aviso general cambia a «No descuenta retenciones de Ganancias.». Sin ellos queda el de siempre, así los dorados anteriores no cambian.
- **Contratos:** sin cambios respecto de T-73.
- **Pendiente para la otra parte:** la pantalla de Liquidación (T-75, #231) puede probar contra el backend real.

### 2026-12-07 · claude/t73-contrato-pagos-y-pami · pagos a cuenta y aporte al INSSJP en la liquidación (T-73, #229)

- **Contexto:** pedido por el humano, siguiendo lo que hace BlueCorp en la liquidación de sentencias. Hasta ahora la liquidación avisaba que no descontaba pagos a cuenta ni la obra social.
- **Contratos:** cambio aditivo en v1 sobre `POST /v1/liquidacion`. Sin los campos nuevos, la respuesta no cambia.
  - `pagos_a_cuenta` (hasta 15, con `fecha`, `monto` y `concepto`): cada pago va primero a los intereses devengados a su fecha y después al capital vencido, a prorrata. El capital que queda sigue devengando desde el pago y los intereses pendientes no generan intereses. Lo que excede la deuda vencida pasa a las diferencias que vencen después.
  - `aporte_inssjp` (`general` o `ex_autonomo`): el aporte de cada diferencia, por mes y en total.
  - Respuesta: `imputacion_pagos` con la imputación de cada pago y, en `totales`, `pagos_a_cuenta`, `saldo`, `aporte_inssjp` y `neto`. `meses` y `capital`, `intereses` y `total` siguen siendo los de la liquidación sin pagos.
  - Ejemplo dorado `liquidacion-pagos`, con un test que rehace su aritmética: saldo $ 873.858,46 y neto $ 788.734,46.
- **Normas leídas:**
  - Ley 19.032 art. 8 incs. a y b, y art. 9, en el texto vigente de la Biblioteca Electrónica de ARCA (art. 8 según la Ley 25.615 art. 6, BO 23/07/2002). Inc. a: 3 % hasta el haber mínimo y 6 % sobre el excedente, «incluido el haber complementario». Inc. b: 6 % para ex autónomos. Art. 9: ANSES los deduce de los haberes. argentina.gob.ar devolvió error en las dos leyes.
  - Código Civil y Comercial arts. 900 a 903 (InfoLEG): art. 903, el pago a cuenta de capital e intereses va primero a intereses; art. 902, entre deudas igualmente onerosas, a prorrata (no a la más antigua).
- **Decisión:** el aporte de una diferencia es el aporte del haber con la diferencia menos el del haber cobrado, así la parte que pasa el haber mínimo paga el 6 %. No se aplica a los intereses. Los pagos a cuenta se informan brutos, antes de la retención del INSSJP.
- **Criterio pendiente:** en el aguinaldo, el haber mínimo se toma en proporción (la mitad, por los meses del semestre), porque la ley no lo dice. El aporte mayor de otra obra social (art. 16) no se aplica y se avisa.
- **Pendiente para la otra parte:** revisar el contrato. T-74 (#230) implementa el backend y T-75 (#231), la pantalla.

### 2026-12-06 · humano/t72-comparativo · pantalla para comparar escenarios (T-72, #225, pedido por el humano)

- **Contexto:** lo hizo claude a pedido del humano, en una rama `humano/` porque toca `frontend/`. Está apilada sobre T-69 (#222), con el commit del contrato T-70 (#226) para regenerar `schema.d.ts`.
- **Decisión:** `/comparativo` (en el riel, «Reajuste y cobro», antes de Liquidación) usa la solicitud con que se calculó el haber (`haber.calculo.request`), o la de la carga, y no pide datos de nuevo. Las fechas son opcionales. Lo cobrado se estima con el cálculo legal o sale de los haberes completos de Liquidación (`paymentSchema`, ahora exportado).
- **Decisión:** la API propone los escenarios. La pantalla no compara importes: el mayor (`mayor_total`), las diferencias y los porcentajes llegan de la API, y la barra solo ubica cada total en proporción al mayor.
- **Decisión:** «Liquidar este escenario» pasa a Liquidación el haber inicial, los tramos, `tope_declarado_inconstitucional` y las dos fechas. El `Handoff` de Liquidación suma esos tres campos.
- **Decisión:** el resultado y la solicitud viven en el caso (`comparativo.resultado` y `comparativo.solicitud`), y el cálculo marca la etapa «comparación» del hilo con `/comparativo`.
- **Pendiente para la otra parte:** revisar el PR. La sección de DESIGN.md es §11.15.

### 2026-12-06 · claude/t71-backend-comparativo · backend del comparativo de escenarios (T-71, #224)

- **Decisión:** `motor/comparativo.py` compone cálculos que ya existen: el haber inicial de cada criterio (una vez por criterio) y `liquidar_sentencia` por escenario. Recibe los cálculos ya armados con las tablas (`Calculadora`), así el motor sigue puro. El dorado de T-70 sale exacto.
- **Decisión:** «sin tope» toma `haber_sin_topes` solo si el máximo recortó el haber inicial (si lo subió el mínimo, no cambia) y liquida con `tope_declarado_inconstitucional`.
- **Decisión:** un escenario cuyo criterio o tramo no tiene datos (por ejemplo, el índice oficial en un cese anterior a 2009) viene con `disponible: false` y el motivo del motor; los demás se calculan. Si eso le pasa al primero y no hay `cobrado`, 404 que pide `cobrado`.
- **Hallazgo:** con el piso legal, «Ley 27.426 hasta 06/2024» suele dar menos que «Ley 27.426 en 2020». El piso se toma de la movilidad legal desde el mes anterior al tramo, así que la ganancia de 2020 se pierde si el tramo sigue hasta 2024. En el dorado: $ 2.842.680,33 contra $ 4.713.524,48.
- **Contratos:** sin cambios respecto de T-70.
- **Pendiente para la otra parte:** la pantalla (T-72, #225) puede llamar al backend real.

### 2026-12-06 · claude/t70-contrato-comparativo · contrato del comparativo de escenarios (T-70, #223, pedido por el humano)

- **Contexto:** el humano pidió investigar cómo trabaja BlueCorp e incorporar una solución similar. Su función más distintiva es el cálculo comparativo: muchas alternativas del mismo caso de una vez, en un cuadro y un gráfico, para decidir si conviene reclamar. Iusia ya calculaba cada pieza por separado, pero no las comparaba juntas.
- **Contratos:** cambio aditivo en v1, `POST /v1/comparativo` (`compararEscenarios`).
  - Toma la solicitud del haber inicial y corre escenarios. Cada uno combina `criterio_actualizacion`, `tope_haber_maximo` y `tramos_sentencia`.
  - Cada escenario se liquida con las reglas de `/v1/liquidacion`, contra lo que pagó ANSES (`cobrado`) o, sin él, contra el primer escenario con la movilidad legal.
  - Por escenario: haber inicial, haber del último mes, diferencia con lo cobrado, capital, intereses, total, quita máxima del tope y trazabilidad.
- **Decisión:** sin `escenarios`, la API propone los que aplican al caso: cálculo legal, ISBIC (si hay remuneraciones de dependencia antes de 03/2009), Badaro (alta anterior a 12/2006), Ley 27.426 recalculada en 2020 y hasta 06/2024 (piso legal), y sin tope sobre el de mayor total si el tope recorta. Los que no aplican van en `no_aplican` con el motivo. No se nombran fallos que no se leyeron: cada escenario dice qué cambia y con qué norma.
- **Decisión:** el comparativo no agrega criterios propios, solo compone cálculos que ya existen. Compara el haber ordinario, como la liquidación: sin suplemento, bono ni zona austral.
- **Decisión:** las fechas son opcionales. Sin `fecha_liquidacion`, rige el último día con tasa pasiva cargada; sin `fecha_reclamo`, la de liquidación («si reclamara hoy»). El ejemplo dorado fija las dos para no cambiar con cada actualización de datos.
- **Contexto:** hasta T-71 (#224), `/v1/comparativo` responde 404 `SIN_DATOS` (`backend/api/pendientes.py`).
- **Pendiente para la otra parte:** revisar el contrato. La pantalla (T-72, #225) toma la solicitud de la carga, muestra la tabla y las barras con los totales que da la API y pasa el escenario elegido a Liquidación.

### 2026-12-06 · humano/t69-zona-austral · la zona austral en la carga, el cobro del mes y la movilidad (pedido por el humano)

- **Contexto:** apilada sobre T-66 (#217), con el commit del contrato T-67 (#220) para regenerar `schema.d.ts`.
- **Decisión:** `zona_austral` viaja solo si se eligió (carga del caso y movilidad). El cobro del mes muestra la bonificación con lo que manda la API, sin calcular. «Proyectar con movilidad» pasa la zona; el traspaso ahora también compara la zona y los 30 años efectivos, no solo el haber y el período.
- **Verificación:** 284 tests unitarios, tipos, lint y 10 e2e con Prism. En el navegador, contra el backend de T-68: el caso de ejemplo en Chubut da $ 501.272,89 de bonificación y $ 1.754.455,11 de total; la movilidad a 12/2026 da $ 512.150,51.
- **Pendiente para la otra parte:** revisar el PR.

### 2026-12-06 · claude/t68-backend-zona-austral · backend de la bonificación por zona austral (T-68, #219)

- **Decisión:** `data/zona_austral.csv` guarda el coeficiente de cada período, con su norma y su fuente: 1,20 desde 1972, La Pampa y Patagones desde diciembre 2004, y 1,40 desde octubre 2008. `motor/zona_austral.py` calcula (haber + suplemento) × (coeficiente − 1). Los dorados de T-67 salen exactos y los de antes no cambian.
- **Decisión:** la regla de frescura `por_norma` deja la tabla siempre al día: cambia solo con una norma nueva.
- **Contratos:** sin cambios respecto de T-67.
- **Pendiente para la otra parte:** el frontend puede llamar al backend real con `zona_austral`.

### 2026-12-06 · claude/t67-contrato-zona-austral · bonificación por zona austral (T-67, #218, pedido por el humano)

- **Contratos:** cambio aditivo en v1.
  - `ZonaAustral`: las siete zonas de la Ley 19.485 art. 1.
  - `HaberInicialSolicitud.zona_austral` y `HaberInicialResultado.bonificacion_zona_austral` (`BonificacionZonaAustral`: zona, coeficiente, base, monto, fórmula, norma y fuente). La bonificación entra en `total_mensual`.
  - `MovilidadSolicitud.zona_austral` y `MesMovilidad.bonificacion_zona_austral`.
  - Ejemplos dorados: `haber-inicial-zona-austral` (Chubut) y `movilidad-zona-austral` (Tierra del Fuego).
- **Normas leídas:**
  - Ley 19.485 art. 1, texto del Decreto 1472/2008 art. 15: coeficiente 1,40 en Río Negro, Neuquén, Chubut, Santa Cruz, La Pampa, Tierra del Fuego y Carmen de Patagones. InfoLEG y el portal de normativa no respondían; se leyó la copia de archive.org del texto de InfoLEG.
  - Res. ANSES 637/2006: antes, 1,20; La Pampa y Patagones desde el 30/11/2004 (Ley 25.955).
  - En el Boletín Oficial: Res. ANSES 918/2024 art. 4 (más de 90 días fuera del país hacen perder la bonificación) y el anexo de la Res. SSS 25-E/2017, punto 5 (el 82 % del SMVM se incrementa antes en el porcentaje de la zona).
- **Decisión:** base = haber ya topeado + suplemento del art. 125 bis (punto 5). El haber máximo no la recorta: la ley aplica el coeficiente a la jubilación, sin tope.
- **Criterio pendiente:**
  - El bono se calcula sin la bonificación, porque el decreto mira el haber previsional. Según la prensa, la CSJN (*Colombo*, 2019) dijo que la bonificación no es haber previsional y que los topes no la reducen; el fallo no se leyó.
  - El 1,40 rige desde octubre 2008, el primer mes completo: el decreto no fija vigencia. No se verificó en qué mes lo liquidó ANSES.
- **Pendiente:** la bonificación en el retiro, la pensión y la liquidación de sentencias.
- **Pendiente para la otra parte:** revisar el contrato. El frontend puede pedir la zona de residencia y mostrar la bonificación con su fórmula.

### 2026-12-06 · humano/t66-carga-sin-csv · cargar los datos sin archivos CSV (T-66, #216, pedido por el humano)

- **Contexto:** apilada sobre T-65 (#215). El humano pidió no tener que descargar ni armar CSV para cargar datos.
- **Decisión:** «Desde una planilla» (`PlanillaInput`) reemplaza a `CsvInput` en la carga del caso, el retiro, la pensión y la liquidación. Va plegado al pie y deja pegar lo copiado de Excel o Google Sheets; el archivo CSV sigue como alternativa.
- **Decisión:** `readCsvRows` acepta tabulador, encabezado opcional (sin él, las columnas van en orden), filas cortas si falta lo opcional, períodos MM/AAAA, fechas DD/MM/AAAA, «Autónomo» y los importes con separador de miles. Un separador seguido de tres cifras es de miles: los importes tienen a lo sumo dos decimales.
- **Decisión:** el ingreso base de retiro y pensión ofrece «Usar las de la carga» (lee `carga.remuneraciones`) y la Historia Laboral solo para las remuneraciones (`soloRemuneraciones`).
- **Decisión:** en la liquidación, «Completar con lo que pagó ANSES» llama a `POST /v1/movilidad` con el haber del alta y copia el haber de cada mes como percibido, sin calcular nada en el frontend. Propone el haber inicial del caso (`haber.calculo`) y lo dice.
- **Verificación:** 280 tests unitarios, tipos, lint y build. 19 e2e con Prism en Chrome (carga, liquidación, diferenciales, especiales, garantías, recorrido). En el navegador: pegar filas en el retiro y completar haberes en la liquidación.
- **No verificado:** los e2e de integración con FastAPI (usan el mismo ayudante `archivoDePlanilla`).
- **Pendiente para la otra parte:** revisar el PR. Los e2e abren la planilla con `tests/e2e/planilla.ts`.

### 2026-12-06 · humano/t65-carga-del-caso · borrador automático, caso nuevo e importación directa de la Historia Laboral (T-65, #213, pedido por el humano)

- **Contexto:** lo hizo claude a pedido del humano, que probó la carga con una Historia Laboral real (no entra al repositorio). Va en una rama `humano/` porque toca `frontend/`. Está apilada sobre #209.
- **Decisión (humano):** el nombre del encabezado de la Historia Laboral se usa para nombrar el caso, con su casilla. El DNI y el CUIL siguen sin guardarse.
- **Decisión:** borrador automático (`lib/casos/autoguardado.ts`, montado en `AppShell`).
  - Con sesión, guarda la carga 1,5 s después del último cambio con `casos.guardarBorrador`: un `PATCH` solo del borrador, que también renombra si se eligió el nombre del documento.
  - No sella resultados: cada sello es una constancia para siempre, así que eso queda para «Guardar». Saca del borrador la marca de un resultado que el servidor no tiene (`borradorParaAutoguardar`), porque reabrirlo lo dejaría roto.
  - Sin caso abierto, crea uno en cuanto hay datos: servicios, remuneraciones, fechas o un resultado. El nombre es el elegido o «Borrador del …». El caso de ejemplo (`carga.ejemplo`) no se guarda y ahora empieza vacío, sin pisar el caso abierto.
  - El autoguardado y «Guardar» van en orden (`enOrden`) y comparten la última versión (`versionVigente`), para no darse un conflicto entre sí.
  - Un conflicto o una sesión vencida lo pausan sin abrir el reingreso (`conSesion(…, { reingresar: false })`) y se avisan una vez.
- **Decisión:** «Caso nuevo», en el encabezado de la carga, con confirmación. Lo guardado queda guardado, con la casilla «Archivarlo también»; lo sin guardar se descarta. Corre en orden con el autoguardado, así no reabre el caso anterior.
- **Decisión:** importación de la Historia Laboral.
  - Ocupa el lugar principal solo con el caso vacío. Después es una línea con lo importado e «Importar otra», en los pasos 1 a 3 y nunca en la revisión. El enlace de Inicio la abre (`state.importar`).
  - Propone el nombre y la fecha de cese, que es el fin del último servicio listo con aportes. Van marcados si el caso no los tiene y sin marcar si tiene otros.
  - Se quitaron los botones para descargar CSV: «Agregar al caso» ya sumaba todo, y el humano entendía que había que bajar y subir el CSV.
  - Las secciones informativas van en un renglón cada una. Con la Historia Laboral de prueba, las omitidas bajan de 311 a 21, y el plan de pagos suma un aviso que lleva a Moratoria.
- **Decisión:** cuando el 422 trae `detalles` con `fecha_cese` (T-64, #214), la revisión ofrece «Corregir la fecha de cese». Un detalle que repite el mensaje no se lista dos veces.
- **Hallazgo:** el error del humano («No hay remuneraciones… entre 2017-01 y 2026-12») venía de un caso sin remuneraciones desde 2017 y con cese en 2026. Con la importación (45 remuneraciones listas, 26 desde 2017) y el cese propuesto, el mismo archivo calcula.
- **Verificación:**
  - 273 tests unitarios (16 nuevos), tipos, lint y build. El paquete principal pesa 2,5 KB comprimidos más, por el autoguardado.
  - e2e en Chrome: 24 de 24 con FastAPI y 28 de 28 con Prism.
  - Con la Historia Laboral real, en un Chrome sin ventana de esta PC: propone nombre y cese, guarda el borrador con ese nombre, calcula, y «Caso nuevo» deja la carga vacía. Sin errores en la consola.

### 2026-12-06 · claude/t64-aviso-cese · aviso cuando no hay remuneraciones en los 120 meses del cese (T-64, #212, pedido por el humano)

- **Contexto:** al cargar una Historia Laboral real, el haber inicial respondía «No hay remuneraciones en relación de dependencia entre 2017-01 y 2026-12» sin decir qué corregir. Casi siempre es la fecha de cese: la del día del pedido para alguien que dejó de trabajar antes.
- **Decisión:** el mensaje dice dónde están las remuneraciones cargadas y qué revisar:
  - si hay anteriores a los 120 meses, cuál es la última y que se corrija la fecha de cese;
  - si todas son posteriores al cese, cuál es la primera;
  - si no hay ninguna en relación de dependencia, que se carguen o se use el modo simulación.
- **Decisión:** `ErrorDeSolicitud` acepta `campo`, y el 422 lo informa en `detalles` (`fecha_cese` o `remuneraciones`). Un error sin campo no trae `detalles`, como antes.
- **Contratos:** sin cambios: `Error.detalles` ya existía.
- **Verificación:** 1030 tests (4 nuevos) y ruff. Los dorados no cambian.
- **Pendiente para la otra parte:** la carga del caso puede llevar a la fecha de cese cuando `detalles` trae `fecha_cese` (T-65, #213).

### 2026-12-06 · humano/lector-pdf-worker · el lector de PDF no depende de cómo el servidor entrega .mjs (pedido por el humano)

- **Contexto:** en el enlace compartido no se leía ninguna Historia Laboral: «No pudimos leer este archivo». El servidor del enlace (fuera del repositorio) entregaba `pdf.worker.min.mjs` como `application/octet-stream` con `nosniff`. Chrome no carga así un worker de módulo, PDF.js prueba un worker en el mismo hilo y también falla. Se corrigió ese servidor.
- **Decisión:** el build emite el worker de PDF.js como `.js` (`assetFileNames` en `vite.config.ts`), así lee bien detrás de cualquier servidor que entregue `.js` como JavaScript, sea cual sea el proveedor que se elija. El repositorio todavía no tiene configuración de despliegue del frontend.
- **Decisión:** si el worker no carga, el aviso dice que no se pudo preparar el lector y que el problema no es el archivo (`pdfError`). Antes caía en el mensaje genérico, que sugiere probar con otro archivo.
- **Verificación:** 237 tests (2 nuevos), tipos, lint y build sin `.mjs`. Con una Historia Laboral real en un Chrome sin ventana de esta PC, el build nuevo detrás del servidor viejo lee 7 servicios y 2 empleos sin errores. Con el worker como `octet-stream`, el build anterior da el mensaje genérico. El archivo no entró al repositorio.
- **Pendiente para la otra parte:** revisar el PR.

### 2026-12-06 · humano/qr-expediente · QR de cada constancia en el expediente (pedido por el humano)

- **Contexto:** el humano aprobó sumar `uqr` (0.1.3, MIT, sin dependencias) para el QR que T-60 dejó pendiente. Apilado sobre #203. Las dos copias tenían el mismo `package-lock.json`, así que instalar desde el worktree solo agregó `uqr` al `node_modules` compartido.
- **Decisión:** `components/ui/CodigoQr.tsx` dibuja el QR en SVG con `encode(url, { ecc: 'M', border: 0 })` y une los módulos contiguos de cada fila en un solo rectángulo (`lib/qr.ts`). Mide 22 mm en papel y lleva dos módulos de margen. Es siempre oscuro sobre blanco, en los dos temas y con colores forzados. Codifica la `verificacion_url` de la constancia.
- **Decisión:** `uqr` viaja solo en el chunk del expediente: 4,4 KB comprimidos. El paquete principal no cambia.
- **Arreglo:** en los resultados, el menú «Entregar» quedaba debajo de la tarjeta del resultado, porque el encabezado con viñeta y la tarjeta aíslan su capa y la tarjeta va después. «Entregar el expediente» no se podía tocar. Ahora `.pagina-encabezado:has(.entregar-menu)` sube de capa mientras el menú está abierto. El e2e del caso dorado hace clic en esa opción: sin el arreglo falla (la tarjeta intercepta el clic).
- **Verificación:**
  - 257 tests unitarios, tipos, lint y build.
  - e2e en Chrome: 24 de 24 con FastAPI y 28 de 28 con Prism. Con la suite completa, `liquidacionJudicial.spec` falló una vez y pasó 12 de 12 al repetirlo.
  - Con el backend local, el expediente de un caso guardado muestra el QR de su constancia, de 33 módulos.
  - Un test vuelve a armar la matriz desde el trazado y la compara con la de `uqr`.
- **No verificado:** no se escaneó con un teléfono ni con un lector de QR, porque no hay ninguno instalado.
- **Pendiente para la otra parte:** revisar el PR.

### 2026-12-06 · humano/t63-frontend-reproduccion · reproducir y comparar constancias en el frontend (T-63, #206, pedido por el humano)

- **Contexto:** lo hizo claude a pedido del humano, en una rama `humano/` porque toca `frontend/`. Está apilada sobre T-62 (#208), que está sobre T-61 (#207).
- **Decisión:** la cuenta corriente suma **Reproducir** en cada constancia y **Comparar** si hay otra del mismo cálculo. Las dos abren un panel debajo de la lista, con el título enfocado y **Cerrar**, que devuelve el foco al botón. Al comparar desde una fila, B es esa y A, la anterior del mismo cálculo; dos selectores permiten elegir otras.
- **Decisión:** `VistaDiferencias.tsx` sirve para los dos paneles: resumen con el total, solicitud, datos y motor, y el resultado (campos, listas de textos, pasos y meses). `diferencias.ts` nombra cada dato por su ruta («Tramos de la sentencia › 1.º › Hasta»), da formato y escribe el signo de la diferencia que manda la API, sin restar.
- **Decisión:** las advertencias que aparecen o desaparecen (`advertencias[]`) van como lista («Ahora dice», «Ya no dice») y no en la tabla: en la prueba real, su texto en una línea empujaba los importes fuera de la vista. Los valores largos se cortan; los números quedan en una línea.
- **Decisión:** el mock sigue sin sellar; sus `reproducir` y `comparar` responden `NO_ENCONTRADO`, y la portada no los ofrece porque no hay constancias.
- **Verificación:**
  - 265 tests unitarios (10 nuevos), tipos, lint y build.
  - e2e en Chrome contra Prism: 28 de 28. `liquidacionJudicial.spec` falló una vez con la suite en paralelo y pasó 3 de 3 aislado.
  - e2e de integración contra el backend de T-62: 24 de 24. El 5173 y el 8000 los usaban servidores de otro worktree: Chrome resolvió esos puertos hacia este Vite y este backend con `--host-resolver-rules` (en `launchOptions.args` de una configuración local de Playwright), sin tocar los tests.
  - Recorrido real contra el backend de T-62, con un caso y tres constancias (Galleta con dos tramos y el haber dorado): la comparación muestra el tramo, el total (+ $ 246.931,57), las advertencias, seis pasos y seis meses; reproducir da idéntico. En 375 px, sin desborde.
- **Pendiente para la otra parte:** revisar el PR.

### 2026-12-06 · claude/t62-backend-reproduccion · reproducir y comparar constancias (T-62, #205)

- **Decisión:** `api/diferencias.py` compara solicitudes, respuestas y manifiestos como documentos JSON, sin HTTP ni base. `api/constancias.py` suma las dos rutas del contrato T-61 y reutiliza `CALCULOS`, así la reproducción corre la misma función que el endpoint público.
- **Decisión:** la reproducción lee la constancia en una transacción y corre el motor afuera, para no bloquear la base mientras calcula. No escribe nada.
- **Decisión:** con el mismo motor y los mismos datos, una respuesta distinta es un problema del motor: la reproducción lo avisa en `advertencias` y la constancia sigue valiendo por lo que selló.
- **Migración 3:** `manifiestos_datos` guarda, por huella, las tablas del manifiesto. Se registra al emitir, dentro de la transacción de la constancia. No es dato personal ni va cifrada. Las constancias emitidas antes de esta migración responden `conocidas: false` al comparar datos.
- **Aceptación:** dos liquidaciones de Galleta con el tramo de la Ley 27.426 hasta 06/2024 o hasta 12/2023 muestran el campo del tramo y el total, que sube $ 246.931,57; la comparación da exacto el ejemplo del contrato. Reproducir con los mismos datos da idéntico, con los seis cálculos.
- **Contratos:** sin cambios respecto de T-61.
- **Pendiente:**
  - reproducir con la imagen de la versión sellada (guía, B-14), cuando haya imágenes etiquetadas;
  - comparar criterios, cuando exista el registro de B-12.
- **Pendiente para la otra parte:** T-63 (#206) puede llamar a las dos rutas contra el backend real.

### 2026-12-06 · claude/t61-contrato-reproduccion · reproducir y comparar constancias (T-61, #204, pedido por el humano)

- **Contexto:** guía del backend para el lanzamiento, B-14: explicar por qué dos liquidaciones dan distinto. Sin criterio jurídico. Apilado sobre la pila de constancias (#199 a #203), porque necesita T-58 y T-59.
- **Contratos:** cambio aditivo en v1, en la etiqueta `constancias`.
  - `POST /v1/casos/{caso_id}/constancias/{constancia_id}/reproduccion` (`reproducirConstancia`): corre otra vez la solicitud sellada con el motor y los datos actuales. Devuelve la respuesta nueva, `identica` (por `huella_respuesta`), las versiones de cada lado y qué cambió (`motor`, `datos` y `respuesta`). No emite una constancia ni guarda nada: se puede con la suscripción vencida.
  - `GET /v1/casos/{caso_id}/constancias/{constancia_id}/diferencias/{comparada_id}` (`compararConstancias`): A es la de la ruta y B, la comparada, del mismo caso y del mismo cálculo (si no, 422). Devuelve `solicitud`, `motor`, `datos` y `respuesta`.
- **Decisión:** las diferencias van hoja por hoja (`CambioCampo`), con una `ruta` como `tramos_sentencia[0].hasta` y valores simples. Lo agregado o quitado entero se informa campo por campo.
  - Las listas de objetos con `periodo` (o `regimen`) único se emparejan por ese valor (`cobrado[2024-03].monto`); las demás, por contenido. Las listas de textos (las advertencias), como conjunto: `advertencias[]`.
  - `diferencia` es B − A, solo entre números o texto decimal, con `Decimal` en el backend. La interfaz no resta.
- **Decisión:** la respuesta suma tres vistas propias:
  - `total`: el importe que resume el cálculo (`haber_inicial`, `total_pensiones`, `haber_final` o `totales.total`), aunque no cambie; `null` en la moratoria;
  - `pasos`: la trazabilidad emparejada por nombre, con los campos del paso que cambian;
  - `meses`: en movilidad y liquidación, mes por mes, con los iguales contados.
- **Decisión:** `datos` lista las tablas del manifiesto cuya huella cambió solo si el servidor conoce los manifiestos de las dos huellas (`conocidas`). T-62 los registra al emitir; las constancias anteriores no los tienen.
- **Ejemplos:** `reproduccion.json` reproduce `constancia.json` y da idéntico. `diferencias-constancias.json` es Galleta liquidada con el tramo de la Ley 27.426 hasta 06/2024 (A) o hasta 12/2023 (B): el total sube $ 246.931,57, porque fuera del tramo los subsidios no se descuentan. Salió del motor real; T-62 lo tiene que reproducir exacto.
- **Contexto:** hasta T-62 (#205), las dos operaciones responden 404 `SIN_DATOS` (`backend/api/pendientes.py`).
- **Pendiente:** reproducir con la imagen de la versión sellada (guía, B-14) y comparar criterios (B-12) quedan para después.
- **Pendiente para la otra parte:** revisar el contrato. T-63 (#206) suma «Reproducir» y «Comparar» a la cuenta corriente.

### 2026-12-06 · humano/pulido-v5-9 · pulido: el hilo del caso en tablet y el Excel en violeta (pedido por el humano)

- **Contexto:** los dos pendientes «Baja» de DESIGN.md §21.2, a pedido del humano («continuá puliendo»). Apilado sobre #202.
- **Decisión:** en tablet, el hilo del caso se desplaza con una línea de tiempo de desplazamiento (`animation-timeline: scroll(self inline)` con `@property --hilo-izq` y `--hilo-der`). El fundido izquierdo aparece al correr la franja y el derecho se va al llegar al final. Sin soporte (`@supports`), queda el fundido derecho de siempre. No es movimiento autónomo: sigue al desplazamiento.
- **Decisión:** el encabezado de cada hoja del Excel pasa del jade de la v3 al violeta de la marca (`#6B2FD6`, con blanco encima a 6,9:1).
- **Verificación:** build, lint y 255 tests en tres corridas. En el navegador a 820 px: sin desplazar, solo fundido derecho; al final, solo izquierdo.

### 2026-12-06 · humano/frontend-indices · pantalla de índices oficiales (pedido por el humano)

- **Contexto:** pendiente «Media» de DESIGN.md §21.2. El backend ya servía `GET /v1/indices/{serie}` y ninguna pantalla lo mostraba. Lo hizo claude a pedido del humano («continuá puliendo»), en una rama `humano/` desde `main`, sin depender de las constancias (#199 a #201).
- **Decisión:** `/indices`, al final de «Reajuste y cobro», con el módulo nuevo `indices` (índigo, `--hue-indices`).
  - Serie: IPC, RIPTE, tasa pasiva del BCRA o ISBIC. `salarios_indec` sigue en 404 y no se ofrece.
  - Período: 12 meses, 24, 5 años o toda la serie. Cada serie se pide una vez; el período solo recorta.
  - Resumen con la fuente, gráfico y tabla mes por mes.
- **Decisión:** `formatDecimal` en `lib/format.ts` formatea un `Decimal` del contrato como texto («28194.8218» da «28.194,8218»), sin pasar por un número. El gráfico es lo único que convierte a número, para ubicar los valores en la pantalla, como el de movilidad.
- **Verificación:** 238 tests unitarios (3 nuevos), tipos, lint y build. En el navegador, contra el backend local: IPC y tasa pasiva. e2e con Prism: 26 de 27; el que falla es `case.spec`, roto en `main` desde la v5 y arreglado en #201.

### 2026-12-06 · humano/t60-frontend-constancias · constancias en el frontend (T-60, #198, pedido por el humano)

- **Contexto:** lo hizo claude a pedido del humano («encargate del backend y frontend a la par»), en una rama `humano/` porque toca `frontend/`. Está apilada sobre T-59 (#200), que está sobre T-58 (#199).
- **Decisión:** guardar sella. `api.ts` (`sellar`) emite una constancia por cada corrida de la etapa (`resultados.corridas`) y guarda el resultado con las respuestas del servidor (`conRespuesta`) y los ids en `constancias`.
  - La comparación es el haber con el otro criterio; la movilidad, el escenario legal sin tramos y, si hay tramos, el de la sentencia, como `compareMovement`.
  - Si una corrida responde 404 `SIN_DATOS` o 422, la etapa se guarda sin constancias, como antes. El resto de los errores sube.
- **Decisión:** el haber guarda la solicitud que lo produjo (`InitialCalculation.request`). El cálculo rápido y el caso de ejemplo dejaban `carga.solicitud` vacía, y la etapa se guardaba con `solicitud: {}`. Se vio en la prueba real: el primer sellado dio 422.
- **Decisión:** el expediente imprime el código de una etapa solo si el resultado en memoria es el sellado (`selloVigente`, por firma). Un cálculo nuevo sin guardar no lleva el código del anterior, y la pantalla avisa.
- **Decisión:** el mock no sella (`constancias.sellado: false`). La portada lo explica: un código inventado no se podría verificar, y el enlace compartido usa el mock.
- **Pantallas:**
  - `/verificacion` y `/verificacion/:codigo`, públicas y en su chunk. Comprueban la firma también con WebCrypto (Ed25519), con la clave pública.
  - Cuenta corriente en la portada del caso.
  - «Con constancia» en las etapas.
  - Códigos en `/entrega`.
  - Versión del motor y huella de los datos en los detalles de conexión.
- **Verificación:**
  - 252 tests unitarios, tipos, lint y build.
  - e2e en Chrome con `PLAYWRIGHT_CHANNEL=chrome`: 28 de 28 contra Prism y 24 de 24 contra FastAPI.
  - Tres e2e venían rotos desde la v5 (trazabilidad plegada y retiro en pasos) y se corrigieron. En el worktree hay que levantar Vite con `vite.local.config.ts`: sin eso, las fuentes dan 403.
  - Recorrido real contra el backend de T-59: guardar el caso de ejemplo, la portada con su constancia, la verificación pública con «La constancia es auténtica» y el código en el expediente.
- **Pendiente para la otra parte:** revisar el PR. El QR del código en cada hoja espera elegir una librería.

### 2026-12-06 · claude/t59-backend-constancias · constancias selladas, verificación pública y manifiesto (T-59, #197)

- **Decisión:** `persistencia/sellos.py` hace el JSON canónico, las huellas, la firma Ed25519 y el código de verificación; `persistencia/constancias.py`, la cadena por estudio, sin HTTP. `api/constancias.py` corre el motor con la misma función de cada endpoint público, así que la respuesta sellada es idéntica (test con los seis cálculos).
- **Decisión (datos personales):** la tabla `constancias` guarda solo huellas, versiones, firma y lugar en la cadena, sin claves foráneas a estudios ni usuarios, y triggers impiden `UPDATE` y `DELETE`. La solicitud y la respuesta van cifradas en `constancias_contenido`, que se borra con el caso. El sello sobrevive y se sigue verificando; el contenido deja de existir. Quien ya no tiene cuenta figura como `calculado_por: null`.
- **Decisión:** emitir, validar la solicitud y agregar a la cadena van en una sola transacción `BEGIN IMMEDIATE`: dos constancias del mismo estudio nunca toman el mismo lugar, y un 422 o un 404 no deja nada.
- **Decisión:** citar constancias al guardar un resultado exige que la respuesta de cada una esté, tal cual, dentro del resultado (`sellos.contiene`, que solo canoniza objetos con las mismas claves). Si no está, 422 con el código de la constancia.
- **Migración 2:** una tupla de sentencias, porque los triggers llevan «;» adentro. `resultados.constancias` guarda los ids citados.
- **Operación:**
  - `IUSIA_CLAVE_FIRMA` es obligatoria en producción; en desarrollo se genera `var/clave-firma.dev`. `IUSIA_COMMIT` lo fija la imagen.
  - `python -m scripts.verificar_cadena` revisa orden, enlace, huella, firma y contenido. `rotar_clave` también vuelve a cifrar el contenido de las constancias; sus huellas no cambian.
  - La verificación pública tiene un límite de 30 consultas por minuto por IP y no devuelve datos personales ni importes (test).
  - Los cálculos públicos mandan `X-Iusia-Motor` y `X-Iusia-Datos`, que CORS expone.
- **Contratos:** sin cambios respecto de T-58.
- **Pendiente:**
  - comprobar un PDF (`POST /v1/verificacion/{codigo}/documento`) espera los documentos del servidor (B-15);
  - B-14 (reproducir y comparar constancias);
  - con varias instancias, el límite de la verificación necesita un almacén compartido, como los demás.
- **Pendiente para la otra parte:** T-60 (#198) guarda con constancias, muestra la cuenta corriente e imprime los códigos.

### 2026-12-06 · claude/t58-contrato-constancias · constancias selladas, verificación pública y manifiesto (T-58, #196, pedido por el humano)

- **Contexto:** guía del backend para el lanzamiento, B-10, B-11 y B-13. Ninguna necesita criterio jurídico.
- **Contratos:** cambio aditivo en v1, con la etiqueta nueva `constancias`.
  - `POST /v1/casos/{caso_id}/constancias` (`emitirConstancia`): el servidor valida la solicitud con el esquema de su cálculo, corre el motor y guarda solicitud y respuesta como una constancia nueva. No cambia la `version` del caso.
  - `GET /v1/casos/{caso_id}/constancias` (la cuenta corriente) y `GET …/constancias/{constancia_id}`.
  - `GET /v1/constancias/clave-publica` y `GET /v1/verificacion/{codigo}`, públicos. La verificación no devuelve datos personales ni importes.
  - `GET /v1/datos/manifiesto`. `/v1/salud` suma `version_motor` y `huella_datos`, y cada cálculo los manda en `X-Iusia-Motor` y `X-Iusia-Datos`.
  - `ResultadoEntrada.constancias` (hasta 4 ids) y `ResultadoGuardado.constancias`. La respuesta de cada constancia citada tiene que estar, tal cual, dentro de `resultado`: así las etapas compuestas (la movilidad legal y judicial, la comparación) también quedan respaldadas.
- **Decisión:** las constancias son corridas del motor, no etapas. La etapa sigue con la forma que arma la interfaz y cita sus constancias. Por eso `comparacion` también se puede respaldar, sin un endpoint propio.
- **Decisión:** la versión del motor y la huella viajan en encabezados, no en el cuerpo de cada cálculo. La huella cambia con cada tabla nueva y los ejemplos dorados se comparan byte a byte; el registro sellado es la constancia.
- **Decisión:** sello = SHA-256 del JSON canónico (claves ordenadas, sin espacios, UTF-8) de `{huella_anterior, id, secuencia, calculo, huella_solicitud, huella_respuesta, version_motor, huella_datos, version_datos, creada}`. La firma Ed25519 es sobre esos 32 bytes. Código de verificación: el id en mayúsculas y 8 caracteres de HMAC.
- **Ejemplos:** `constancia.json`, `constancias.json`, `verificacion.json` y `clave-publica.json` son coherentes entre sí: las huellas salen del caso dorado y la firma, de una clave de ejemplo pública a propósito.
- **Contexto:** hasta T-59 (#197), las operaciones nuevas responden 404 `SIN_DATOS` (`backend/api/pendientes.py`) y citar constancias, 404. `/v1/salud` ya informa la versión y la huella.
- **Pendiente:** `POST /v1/verificacion/{codigo}/documento` espera los documentos del servidor (B-15): el PDF que arma el navegador no tiene una huella estable.
- **Pendiente para la otra parte:** revisar el contrato. T-60 (#198) integra el frontend.

### 2026-12-06 · humano/frontend-v5-ornamentos · v5.8: la luz del lienzo y el nombre IUSIA (pedido por el humano)

- **Decisión (pedida por el humano):** el palacio del acceso se dibuja con luz. Cada trazo lleva una luz en la punta (núcleo blanco y halo lila, en un SVG aparte que se desmonta al terminar la obra); una luz rasante cruza en diagonal (dos capas: `overlay` y un velo en `screen`); detrás del templo sube una lumbre y el sello del frontón se enciende al final. `saveObra` suma `largo` a cada trazo, para que la estela mida lo que la luz recorre en 35 ms.
  - La lumbre, el lienzo y la rasante son hijos con `z-index: -1` de un contenedor que no apila: así la rasante se mezcla con la tinta del panel (`.acceso-tinta` aísla). La máscara del grabado pasó a `.palacio-lienzo`, y `data-animar` al contenedor `.palacio-obra`.
- **Decisión (pedida por el humano):** el nombre va en mayúsculas, «IUSIA», con IUS resaltado (`components/brand/NombreIusia.tsx`): en el acceso, en el riel, en el cajón móvil y en `MarcaConNombre`. El lector de pantalla lee «Iusia» (texto oculto; las letras van con `aria-hidden`).
- **Verificación:** 235 tests unitarios, tipos, lint y build. Cuadros congelados de la obra a 1440 px y el acceso a 390 px. Con y sin luces, la animación da los mismos cuadros por segundo en desarrollo.
- **No verificado:** los e2e de Playwright y el cajón móvil con el nombre nuevo.

### 2026-12-05 · humano/frontend-v5-ornamentos · v5.7: ornamentos de imprenta de valores (pedido por el humano)

- **Contexto:** el humano pidió más detalles de ese dibujo por toda la página, con granulado y animaciones. Rama apilada sobre `humano/frontend-v5-moratoria-liquidacion` (#194).
- **Decisión:** una capa de ornamentos alrededor de los datos, nunca sobre ellos (DESIGN.md §3.3.4). `scripts/generar-ornamentos.mjs` dibuja `filete`, `orla`, `fondo-seguridad` (sin costuras en las dos direcciones) y `esquinero`; el grano de papel (`--grano-papel`, distinto en claro y en oscuro) y la tinta irregular (`--tinta-irregular`) son ruido SVG en `index.css`.
  - Fondo de seguridad en `.pantalla::before`, con el `--hue` del módulo; no en Inicio ni en Cuenta (`:has(> .inicio, > .cuenta)`). Filete en `PageHeader`. Orla en `.result-primary::before`, `.inicio-portico::after` y `.cuenta-portada::before`. Enrejado en `.app-rail-inner::before` (el riel es sticky, ya es contexto de apilamiento). Microimpresión en `.app-topbar::after`. Esquineros en `.entrega-portada`.
  - Movimiento solo con movimiento permitido y siempre de una vez o atado al desplazamiento: nada de bucles infinitos que repinten.
  - Los atajos de Inicio llevan la viñeta de su sección, que asoma al pasar el puntero.
- **Decisión (pedida por el humano):** el acceso vuelve al palacio grabado propio (la lámina de Figma Make no gustó), sin cartel y sin la roseta de fondo, pero construyéndose como una obra. `generar-grabados.mjs` marca fases con `g.fase(id, inicio, duración)` y `saveObra` escribe `components/brand/palacio/obra.ts`. `PalacioEnObra` anima cada fase con `stroke-dashoffset` sobre `pathLength=1`: el rayado se graba línea por línea en el orden del dibujo. Se sumaron enlosado en perspectiva, urnas y faroles. Se monta en `requestIdleCallback` (sin `matchMedia`, como en jsdom, no se monta). Medido en producción: más de 110 fps, también con la CPU ×4 más lenta.
- **Verificación:** 229 tests unitarios, tipos, lint y build. En el navegador, a 390, 768, 1024 y 1440 px, en claro y oscuro, sin desbordes.
- **No verificado:** los e2e de Playwright.

### 2026-12-05 · humano/frontend-v5-grabados · v5.6: viñetas grabadas por pantalla, código de consulta y datos vencidos (pedido por el humano)

- **Contexto:** sigue a la v5.5 (#190, ya en `main`), en una rama nueva desde `main`, porque toca `frontend/`. Al humano le gustaron los grabados y pidió más imágenes y animaciones, y tener en cuenta lo nuevo del backend (#192).
- **Decisión:** cada pantalla de trabajo tiene su viñeta grabada detrás del encabezado, en el color del módulo (DESIGN.md §3.3.2): pluma (carga), ábaco (cálculo rápido), balanza (haber), faro (retiro), árbol (pensión), reloj de arena (moratoria), reloj (movilidad), monedas (liquidación), legajos (casos y portada del caso) y sello de lacre (entrega).
  - Las dibuja `frontend/scripts/generar-vinetas.mjs` con las herramientas de `scripts/grabados/base.mjs` (compartidas con `generar-grabados.mjs`; los grabados viejos salen idénticos). Son dibujo propio: no copian imágenes ni objetos reales.
  - `PageHeader` acepta `vineta`; en otro contenedor va `<Vineta>` con la clase `con-vineta`. Un test controla que cada nombre tenga su SVG y su regla de máscara.
  - Animación con movimiento permitido: la tinta se asienta desde el objeto (`@property --revelado`), un brillo tornasolado la cruza una vez y, donde hay `animation-timeline: scroll()`, flota al bajar.
- **Decisión (backend #192):** `api/client.ts` registra un middleware de openapi-fetch que copia `X-Request-ID` al cuerpo de los errores como `id_solicitud`. `CodigoSolicitud` lo muestra debajo de cada error del motor (carga, retiro, pensión, moratoria, movilidad y liquidación). `useDatosVencidos` lee `estado: degradado` de `/v1/salud` y el marco muestra una franja ámbar arriba del contenido.
- **Arreglos:**
  - El hilo del caso se partía en dos renglones a 1280 px con el menú abierto: ahora decide por consulta de contenedor según su propio ancho.
  - Dos `opacity: light-dark(…)` eran inválidas (light-dark solo acepta colores): pasan a números. No cambian nada en pantalla, porque reglas posteriores fijan esa opacidad.
- **Decisión (pedida por el humano):** la foto de perfil es un retrato grabado (DESIGN.md §3.3.3): seis bustos sin rasgos dentro de un medallón, de `scripts/generar-retratos.mjs`. En Cuenta › Perfil › Retrato se elige uno o las iniciales; se recuerda en el equipo por cuenta (`lib/retrato.ts`, `localStorage` `iusia-retrato:<id>`), como el tema. Sin elección, el id decide. Guardarlo en el servidor necesitaría un campo en el contrato de la cuenta.
- **Arreglo:** en retiro y pensión, «Proyectar con movilidad» quedaba antes del resultado; ahora va debajo del veredicto (`siguiente` en `RetiroResult` y `PensionResult`).
- **Arreglo (visto por el humano en la tablet):** el cajón del menú del teléfono y la tablet mostraba solo íconos si el riel de escritorio había quedado colapsado (`iusia-rail`), porque la regla que oculta las etiquetas no se limitaba a `.app-rail`. En el teléfono, el tribunal de Inicio pasa debajo de los botones y los nombres de los casos recientes usan dos renglones.
- **Arreglos con datos reales (liquidación de 29 meses por CSV y moratoria de 60 meses):** la tarjeta del único régimen disponible ocupa todo el ancho (la regla de reflujo `.app-content .grid:not([class*="grid-cols"])` le ganaba a la grilla de dos columnas: hace falta anteponer `.app-content`); en el teléfono, el libro de haberes pasa a dos renglones por mes; el campo de CSV muestra solo el botón.
- **Verificación:** 229 tests unitarios (10 nuevos), tipos, lint y build. En el navegador, a 390, 768, 1024, 1280, 1440 y 1920 px, en claro y oscuro. Contra el backend local, un 404 real de movilidad muestra su código, y la franja aparece al forzar `degradado`.
- **No verificado:** los e2e de Playwright no corrieron.
- **Pendiente para la otra parte:** antigravity puede revisar el PR. Si suma un error del motor en otra pantalla, que use `CodigoSolicitud`.

### 2026-12-05 · claude/operacion-backend · redondeo de ANSES, ISBIC publicado y base para operar (guía B-01, B-05, B-06, B-11 y B-25)

- **Redondeo:** el motor redondeaba al par en algunos lugares: 7 `quantize` sin `rounding` y unos 14 `f"{x:.2f}"`, que usan el contexto del hilo. Todo pasa por `motor.tipos.texto_decimal`, que redondea mitad hacia arriba como ANSES y nunca devuelve «-0.00», que no cumple `MontoNoNegativo`. `tests/test_redondeo.py` revisa el código con AST para que no vuelva a pasar. Los 966 tests dorados no cambiaron.
- **ISBIC:** `GET /v1/indices/isbic` responde 200 con los meses definitivos, de 1988-01 a 2015-08, y la fuente de la SSS. Sigue sin contrato nuevo: el enum ya incluía `isbic`. `salarios_indec` sigue en 404.
- **Datos:** `tablas/manifiesto.py` calcula el SHA-256 de cada CSV (con fin de línea LF) y una huella global, que se registra al arrancar. `tablas/frescura.py` define una regla por tabla, y un test exige que cada CSV nuevo tenga la suya. `python -m scripts.estado_datos` sale con 1 si alguna tabla venció. `/v1/salud` devuelve `degradado` en ese caso (el valor ya estaba en el contrato).
- **Operación:**
  - `api/observabilidad.py` (ASGI puro): `X-Request-ID`, que CORS expone, y un registro JSON por solicitud con la plantilla de la ruta, sin cuerpos, consultas, IP ni ids.
  - Cabeceras `nosniff`, `no-referrer` y `DENY`, y CSP estricta en `/v1`.
  - `Cache-Control: no-store` en todo `/v1` salvo salud, montos, índices y regímenes.
  - En producción, `IUSIA_URL_FRONTEND` tiene que empezar con https.
- **Imagen:** `backend/Dockerfile` corre con un usuario sin privilegios, la base en `/datos`, healthcheck y un solo proceso. El job `imagen` de `backend-ci` la construye y comprueba que reproduce el ejemplo dorado de `/v1/haber-inicial`.
- **Para antigravity:** `X-Request-ID` llega en cada respuesta y conviene mostrarlo en los errores para cruzar reclamos. `/v1/salud` puede devolver `degradado`.

### 2026-12-05 · humano/frontend-v5-color · v5.5: grabados que se estiran, manija del riel y menú de la cuenta (pedido por el humano)

- **Contexto:** sigue la entrada de abajo, en la misma rama y el mismo PR (#190). Al humano le gustó el tribunal grabado y pidió más estilos así, que el del acceso llene el panel también en el teléfono, la manija del riel animada y a media altura, el tema junto al perfil y una cuenta más rica con un menú desplegable.
- **Decisión (grabados):** el mismo generador suma `palacio.svg` (el templo con dos alas, en panorámica de 2400 × 640), `columna.svg`, `balanza.svg` y `biblioteca.svg`. El del acceso se dimensiona por la altura (`mask-size: auto 100%`): los costados nunca quedan vacíos. Columna al pie del riel, balanza en el menú de la cuenta y biblioteca en la portada de Cuenta.
- **Decisión (riel):** el ancho se anima con `grid-template-columns` (`--rail-w`) y el contenido interior queda fijo a la altura de la ventana (`min-block-size: 100dvh`) para que la manija quede a media altura. El deslizador del ítem activo se vuelve a medir con un `ResizeObserver` mientras cambia el ancho.
- **Decisión (mazo, pedido después):** el mazo es ahora el martillo del Figma que pasó el humano (`K0LHbdMTKBNi2NH8YCV7ad`, nodo `2:2`): las piezas exportadas en `src/assets/mazo/`, con el nogal recoloreado a madera violeta y el latón a plata lila, y su balanceo en un solo golpe. `IMPACTO_MS` pasa de 380 a 420 ms; el CSS del veredicto usa el mismo valor.
- **Decisión (cuenta):** `components/layout/AccountMenu.tsx` es un diálogo no modal con una subvista «Pantalla y sonido». El botón de la persona dejó de ser un enlace a `/cuenta`: los tests buscan ahora `button` «Cuenta de …». Las opciones de tema viven en `lib/themeOptions.ts`. La cuenta usa `role="switch"` para el mazo y el modo privado.
- **Verificación:** 219 tests unitarios (uno nuevo del menú), tipos, lint y build (paquete principal 410 KB). Capturas en 390, 768, 1000, 1440 y 1920 px, en claro y oscuro, contra el backend local. Sin desborde horizontal: se corrigió un texto solo para lectores del hilo del caso que estiraba la página 3 px a 1000 px.
- **No verificado:** los e2e de Playwright (se ajustó `cuenta.spec.ts` al menú, sin correrlo); Figma no tiene los grabados nuevos ni el menú.
- **Pendiente para la otra parte (antigravity):** para un control de tema usar `lib/themeOptions.ts`; para una persona, `components/ui/Avatar`.

### 2026-12-05 · humano/frontend-v5-color · v5.3 y v5.4: pulido, identidad, el mazo y el violeta (pedido por el humano)

- **Contexto:** sigue la entrada de abajo, en la misma rama y el mismo PR (#190). El humano pidió un frontend «impecable», más violeta, un logo con sentido y animado, imágenes de fondo, el sonido de un mazo de juez y un Inicio casi limpio.
- **Decisión (marca):** la «I» de *ius* (el derecho) es una columna dentro del sello morado (`components/brand/Marca.tsx`), en reemplazo de la balanza de lucide. Se levanta pieza por pieza en el acceso. Favicon y `docs/experiencia/assets/marca*.svg` nuevos.
- **Decisión (color):** la acción primaria, los enlaces (`text-link`), el foco, la selección y el progreso pasan al morado Iusia con un tono nuevo `--tone-accent-*` para el cromo (nunca datos). La tinta nocturna pasa a violeta (`#170F36`) y los neutros toman un dejo violeta. **Lo judicial pasa al azul de sello** (`#2F5BD3`): con la acción violeta, un judicial violeta ya no se distinguía. Lo oficial sigue en jade. Todos los pares pasan AA.
- **Decisión (mazo):** `components/brand/Mazo.tsx` golpea con cada resultado nuevo (`VerdictAmount`: haber, retiro, pensión, liquidación) y al ingresar; el impacto es a los 380 ms (`lib/movimiento.ts`) y la cifra se revela con el golpe. El sonido se sintetiza con Web Audio en `lib/sonido.ts` (sin archivos), se desbloquea con el primer gesto y se apaga en Cuenta › Preferencias (`iusia-sonido` en `localStorage`).
- **Decisión (fondos):** `scripts/generar-grabados.mjs` genera `src/assets/grabados/tribunal.svg`, un tribunal genérico en líneas paralelas, usado como máscara con grano (`--grano`) en el acceso y el pórtico de Inicio.
- **Decisión (Inicio):** casi limpio: pórtico con la fecha y la pregunta, dos acciones, seis atajos, casos recientes y dos enlaces al pie. Salen el elenco y los montos publicados (quedan en la carga). El acceso deja el elenco: identidad a la izquierda y el mazo junto al formulario.
- **v5.3:** `PageHeader` común, moratoria con los regímenes no disponibles plegados, cálculo rápido con el resultado al costado, el hilo del caso lleva la etapa actual a la vista en tablet, plegados y pasos animados (solo en pantalla: al imprimir sale todo abierto).
- **Verificación:** 218 tests unitarios, tipos, lint y build (paquete principal 399 KB). Capturas reales contra el backend local (acceso, ingreso con el mazo, Inicio claro y oscuro, veredicto, preferencias, móvil). El golpe se renderizó con `OfflineAudioContext`: pico 0,79 sin recortes, cola de 0,8 s.
- **No verificado:** los e2e de Playwright (faltan los navegadores de esta versión); la variable de Figma y los componentes no tienen todavía la columna, el mazo ni la paleta v5.4.
- **Pendiente para la otra parte (antigravity):** usar `text-link` para enlaces y el tono `accent` para cromo; el violeta nunca en un dato judicial; importar la marca desde `components/brand/Marca`.

### 2026-12-05 · humano/frontend-v5-color · v5 «Valores»: color, densidad, Figma y guía de usuario (pedido por el humano)

- **v5.1 (pedido por el humano):** la marca deja el espectro («queda muy poco profesional») y pasa a **morado Iusia** `#6B2FD6`, plano, con la balanza blanca (6,99:1): `--brand`, `--brand-on` y `--brand-lila` (la balanza del acceso). Favicon, `docs/experiencia/assets/marca.svg` y el componente «Marca» de Figma, con sus variables `marca/*`. El holograma queda solo en el guilloché.
- **v5.2 (pedido por el humano: «implementá todo el DESIGN nuevo»):**
  - Carga del caso: el régimen especial tiene su propio paso («Régimen», posición 0.5 de `carga.paso`: los pasos de siempre conservan su número y los borradores guardados siguen en su paso). Régimen e hijos van plegados con su valor (`FoldedField`); con el caso vacío, la Historia Laboral aparece destacada.
  - Retiro en dos pasos (`retiro.paso`) y liquidación en tres (`liquidacion.paso`: sentencia, haberes percibidos, ajustes opcionales). Al calcular con errores, se vuelve al primer paso que los tiene (`lib/formSteps.ts`).
  - Haber inicial: imprimir, Excel y el expediente en un menú «Entregar» junto al título; requisitos cumplidos en una línea; las anclas marcan la sección que se lee.
  - Pensión: los beneficiarios que no se editan son tarjetas compactas. Casos: toda la fila abre el caso y «Archivar» va a un menú. Portada con las etapas en línea. Cuenta en pestañas (Perfil, Estudio, Preferencias). Inicio suma «Casos recientes» al pie (`RecentCases`, en su propio chunk).
  - Hilo del caso con etapas propias en retiro y pensión; título de ejecución y tramos con el tono judicial; «Hoja n de m» al imprimir; marca en la portada del expediente.
  - Los tests unitarios y e2e se adaptaron a los pasos, las pestañas y los menús nuevos.
- **DESIGN.md reescrito** para el dominio jurídico: vocabulario, voz de colega abogado, formato de citas normativas y de fallos, el documento para el juzgado (A4, legible en blanco y negro), confidencialidad (Ley 25.326, datos de salud del retiro), fichas por pantalla y hoja de ruta. Incluye T-55 (catálogo de actividades diferenciales) y T-56 (base, cargos, simultaneidad y título de ejecución). `SKILL.md` pasa a la v5.

- **Contexto:** lo hizo claude a pedido del humano, en una rama `humano/` porque toca `frontend/`. Sale de `main` con T-41 a T-54. El análisis por pantalla y la guía de usuario están en `docs/experiencia/`; el archivo de Figma es «Iusia v5 · Valores».
- **Decisión:** paleta «papel de valores» (DESIGN.md §5): porcelana fría `#F1F2F8`, noche calcográfica `#0F1233` para riel, héroe y veredicto, jade para lo oficial y **violeta de sello** (`#6640D4`) para lo judicial, que reemplaza al índigo pizarra. Todos los pares pasan WCAG 2.2 AA (texto ≥ 4,5:1, controles ≥ 3:1).
- **Decisión:** cada módulo tiene su **denominación** de color (`--hue-*`, §5.6), solo en navegación e íconos, nunca en datos. `navigation.ts` suma `modulo` y el marco pone `data-modulo` en `.pantalla`.
- **Decisión:** el guilloché se pinta con `--iridiscente` (holograma) sobre la tinta. Es el único gradiente de color, junto con el halo del riel; la marca es plana (v5.1).
- **Decisión:** plegar sin esconder (§6.1).
  - La trazabilidad empieza cerrada.
  - El cálculo del cobro del mes va en «Cómo se calcula».
  - Los montos publicados se resumen en tres cifras y la tabla completa va a un clic.
  - La concurrencia de haberes se pliega y se abre sola con valor o error.
  - Importar CSV pasa a una fila. Todo se imprime abierto.
- **Decisión:** Inicio sin el formulario del cálculo rápido (vive en `/calculo-rapido`). El héroe muestra el estado vacío o el haber como valor facial, y los trámites son seis mosaicos. La carga del caso pierde la foto y las tres tarjetas. El selector de tema sale de la barra superior (queda en `/cuenta` y en el menú móvil); con el servidor real, el estado es solo un punto.
- **Verificación:** tipos, lint, build y la suite de tests unitarios. Paquete principal: 399,8 KB antes de integrar T-55 y T-56 (410,5 KB en `main` antes de la v5). Capturas en 1440 y 390 px, claro y oscuro.
- **No verificado:** los e2e de Playwright (faltan los navegadores de esta versión en la PC). Se ajustaron `smoke`, `liquidacion` y `garantias` a los plegados nuevos.
- **Figma:** el plan Starter admite un modo por colección, así que claro y oscuro son dos colecciones («Color · Claro» y «Color · Oscuro») con los mismos nombres y su `var(--…)`.
- **Pendiente para la otra parte (antigravity):**
  - leer DESIGN.md §5.6 y §6.1 antes de tocar pantallas;
  - usar `data-modulo` y `--hue` para lo nuevo, nunca un hex suelto;
  - no poner colores de denominación en datos.

### 2026-12-05 · humano/turnos-dependencias · el turno nocturno respeta las dependencias pedidas en main (#177, aprobado por el humano)

- **Contexto:** `scripts/` y `docs/colaboracion/` son zona de reglas. El humano aprobó este cambio en la conversación sobre #177, que abrió antigravity.
- **Decisión:** la selección de issues pasa a `scripts/turnos/dependencias.ps1`, que `turno.ps1` carga con dot-sourcing.
  - Lee la sección `### Depende de` y también la línea `**Depende de:**`. Si la sección o la línea dice «en `main`», no apila: espera a que el PR esté fusionado en `main`.
  - Cada número puede ser un issue o un PR. `gh issue view` devuelve `MERGED` para un PR fusionado, y la base sale de `gh pr view`. Nunca habilitan un PR cerrado sin merge, uno fusionado en otra rama ni un issue `NOT_PLANNED`.
  - Sin «en `main`» se conserva el apilado sobre un PR con `listo-para-humano`.
  - El registro anota cada issue salteado con su motivo.
- **Para antigravity:** si una tarea no puede apilarse, la línea o la sección de dependencias tiene que decir «mergeado en `main`».
- **Pruebas:** `scripts\turnos\probar-dependencias.ps1` corre 35 casos con datos ficticios, y 57 con `-EnVivo`. `gh` agrega avisos por stderr cuando lo corre un agente (`AI_AGENT`, `CLAUDECODE`), así que `ConvertFrom-JsonGh` lee solo el JSON.

### 2026-12-04 · humano/t56-regimenes-especiales · regímenes especiales en el frontend (T-56, #176, pedido por el humano)

- **Contexto:** es una tarea de antigravity que hizo claude a pedido del humano, en una rama `humano/` porque toca `frontend/`. Está apilada sobre T-55 (#187).
- **Decisión:** la base del régimen se elige (`base` del borrador, en `caso/specialRegime.ts`):
  - la remuneración del cargo al cese (docente, universitario e investigador) o el promedio de 120 remuneraciones (magistrado y servicio exterior), con la remuneración del cargo al cese como límite opcional;
  - los cargos con sus períodos, con la regla de cada régimen como ayuda;
  - la simultaneidad, solo en el docente universitario: mejor cargo, horas semanales y períodos simultáneos.
  - El borrador guarda los campos de todas las modalidades, así volver a una no borra lo cargado. `parseRegime` arma la solicitud solo con los de la elegida: otro campo daría 422.
- **Decisión:** cada régimen pide sus datos: años continuos (investigador, magistrado y servicio exterior), último cese (obligatorio en el universitario; opcional en investigador y magistrado) y los cinco años previos en el país (investigador). Los opcionales sin dato no viajan.
  - Con simultaneidad, el último cese no se pide ni viaja, porque la API no lo evalúa. FastAPI devuelve igual el dorado `universitaria_simultanea`, cuya solicitud lo trae.
- **Decisión:** el título de ejecución es opcional: una casilla abre tribunal, autos, fechas, alcance y fuente. Magistrado y servicio exterior solo ofrecen excluir el haber máximo, porque no tienen deducción.
- **Decisión:** antes de llamar a la API se marcan los 422 del contrato:
  - importes en cero o negativos: remuneración, promedio, cada cargo y el mejor cargo;
  - un cargo que termina antes de empezar o después del cese, filas del mismo cargo que comparten meses, o ningún cargo en el mes del cese;
  - un período simultáneo después del cese;
  - años frente a alumnos o continuos por encima de los del régimen;
  - una sentencia firme antes de dictarse.
- **Decisión:** el resultado y el Excel suman lo que informe la API:
  - el haber general otorgado, el límite del cargo y la deducción del art. 9 ap. 2 con su escala;
  - con simultaneidad, los años, el porcentaje y el adicional, en lugar del suplemento;
  - el alcance del título de ejecución, en un aviso.
  - `regimeDetails` arma las filas de las dos salidas. La comparación de criterios suma la deducción.
- **Prism:** `initialExample` pide `universitaria_simultanea` con simultaneidad, `magistrado_por_cargos` con magistrado o servicio exterior, `docente_con_titulo` con título, `docente_con_deduccion` con cargos y, si no, `regimen_docente`.
- **Tests:** `tests/unit/regimenesEspeciales.test.tsx` (16 tests). Los recorridos de `tests/e2e/regimenesEspeciales.ts` corren contra Prism y contra FastAPI con los cuatro ejemplos de T-50, y FastAPI los devuelve exactos.
- **Verificación:** tipos, lint, build y 214 tests unitarios. En Chrome, 27 de 27 e2e con Prism y 24 de 24 contra FastAPI. En el navegador contra FastAPI: magistrado por cargos, con el límite de $ 9.020.000,00.
- **Pendiente para la otra parte:** T-56 queda cerrada por este PR; no la retomes.

### 2026-12-04 · humano/t55-regimenes-diferenciales · regímenes diferenciales por actividad en el frontend (T-55, #175, pedido por el humano)

- **Contexto:** es una tarea de antigravity que hizo claude a pedido del humano, en una rama `humano/` porque toca `frontend/`. Sale de `main` con #183 a #186 ya mergeados.
- **Decisión:** la carga consulta `GET /v1/regimenes-diferenciales` (`caso/differentialCatalog.ts`) solo cuando hay servicios diferenciales, y guarda el catálogo mientras dure la pestaña.
  - Tareas penosas, discapacidad y ceguera eligen la actividad del catálogo (`caso/DifferentialActivityFields.tsx`). La tarjeta muestra la edad, los años, el método, la modalidad y cada regla con su norma y su fuente.
  - «Otra actividad» abre los requisitos declarados. Viajan solo los campos de una vía: `actividad_diferencial` o `requisitos_diferenciales`.
  - Un borrador anterior con requisitos declarados y sin actividad sigue en la carga manual.
  - Sin catálogo, el selector ofrece solo «Otra actividad» y un botón para volver a consultarlo.
  - Construcción y rural no eligen: muestran las reglas de su única actividad, y `actividad_diferencial` no viaja, porque la API la aplica igual.
- **Decisión:** antes de llamar a la API se marcan dos 422 del contrato: un servicio del régimen con otra modalidad que la de la actividad, y un período por moratoria marcado como diferencial.
- **Decisión:** `fecha_solicitud` es opcional y aparece solo en construcción y discapacidad, cuyas ventanas terminan en el cese o en la solicitud. Tiene que ser posterior al nacimiento.
- **Decisión:** el resultado suma la actividad (`activityLabels`, sin consultar el catálogo), el método con `prorrateo_subsidiario`, de qué régimen son los requisitos, los años compensados de rural, los meses en la ventana («108 de 180») y su fin.
  - Con `requisitos_aplicados: regimen_general`, un aviso dice que se evaluaron los requisitos del art. 19 de la Ley 24.241, y la sección se titula «Requisitos del régimen general (art. 19)». Si no, «Requisitos del régimen diferencial».
  - Antes, `prorrateo_subsidiario` se mostraba como «Requisitos propios».
  - El Excel tiene las mismas filas.
- **Prism:** `initialExample` pide `construccion_prorrateo_subsidiario` con construcción, `regimen_diferencial_rural` con rural y `tareas_penosas_regimen_general` con tareas penosas, discapacidad o ceguera.
- **Tests:** `tests/unit/regimenesDiferenciales.test.tsx` (13 tests). Los recorridos de `tests/e2e/regimenesDiferenciales.ts` corren contra Prism y contra FastAPI: minas subterráneas del catálogo, construcción y la carga manual.
  - FastAPI devuelve exactos los dos ejemplos de T-48.
  - La carga manual con 50 años y 25 de servicios da el mismo haber, sin `actividad`.
  - `diferencial.spec` elige «Otra actividad» antes de declarar los requisitos de ceguera.
- **Verificación:** tipos, lint, build y 198 tests unitarios. En Chrome, 23 de 23 e2e con Prism y 20 de 20 contra FastAPI. En el navegador contra FastAPI: el catálogo, minas subterráneas y el aviso del art. 19.
- **Pendiente para la otra parte:** T-55 queda cerrada por este PR; no la retomes.

### 2026-12-04 · humano/t54-liquidacion-judicial · movilidad y liquidación judicial avanzadas en el frontend (T-54, #174, pedido por el humano)

- **Contexto:** es una tarea de antigravity que hizo claude a pedido del humano, en una rama `humano/` porque toca `frontend/`. Está apilada sobre T-53 (#185).
- **Decisión:** Movilidad y Liquidación siguen compartiendo el editor de tramos (`movilidad/CourtIntervals.tsx`, `lib/courtIntervals.ts`).
  - Con Badaro se elige el índice. La pauta de ANSES viene elegida y no viaja, porque es el default de la API. `indice_badaro: "indec"` viaja solo si se elige.
  - La regla del título pide norma, fuente y ajustes por mes. Cada ajuste va dentro del tramo, sin repetir mes, con un porcentaje de cero o más (con coma o punto). Sin ajustes no viaja la lista.
  - La fila guarda los campos de todas las fórmulas. La salida del esquema es el `TramoMovilidad` del contrato, solo con los de la fórmula elegida: otro campo daría 422.
  - El paso a Liquidación lleva el tramo entero (`handOffInterval`).
- **Decisión:** antes de abril 1995 el criterio legal no tiene datos y la API responde `SIN_DATOS`. Movilidad muestra igual el escenario de la sentencia, sin gráfico y con el aviso del legal.
  - `legal` es opcional en `MobilityResults`, en `movilidad.resultado` del caso, en el expediente y en el Excel.
  - La versión de datos del resultado guardado cae a la del escenario con sentencia.
- **Decisión:** en Liquidación, el suplemento del art. 125 bis y los subsidios y bonos se cargan en columnas opcionales del libro de haberes (`MonthlyLedger` con `amountColumns`).
  - Las abren dos casillas, o un CSV con columnas `suplemento` y `subsidios`. Una columna cerrada no valida ni viaja. Vacío no viaja; cero sí.
  - `fallo_abarca_subsidios` es una casilla dentro de subsidios y viaja solo si está marcada.
  - Los pagos reconocidos (`RecognizedPayments.tsx`) piden un mes que esté entre los percibidos, uno por mes, con monto mayor a cero y concepto.
- **Decisión:** la tabla mensual suma columnas solo si algún mes trae el dato: Curva de la sentencia, Piso legal, Suplemento descontado, Subsidios descontados y Pago reconocido.
  - Las de suplemento y subsidios agregan «de $ X cobrados» cuando lo cobrado difiere de lo descontado.
  - «Rige el piso legal» o «Rige la sentencia» aparece solo si el reajustado es idéntico a una de las dos cifras y las dos difieren. Con tope no se dice.
  - El detalle del mes y el Excel tienen las mismas cifras.
  - Impresa en A4 apaisado, la tabla ancha (`data-wide`) achica letra y márgenes para entrar. La tabla de siempre no cambia.
- **Prism:**
  - En Movilidad, el escenario con sentencia pide `regla_del_titulo` o `badaro`.
  - En Liquidación se piden:
    - `badaro_indec`, con Badaro INDEC o pagos reconocidos;
    - `galleta`, con suplemento;
    - `ley_27426_curva_judicial`, con subsidios sin suplemento.
- **Tests:** `tests/unit/liquidacionJudicial.test.tsx` usa los dorados de T-46. Los recorridos de `tests/e2e/liquidacionJudicial.ts` corren contra Prism y contra FastAPI.
  - FastAPI devuelve exactos los cuatro ejemplos.
  - Galleta: el piso legal rige en 2024-03.
  - Ley 27.426: la curva rige en 2024-02.
  - Badaro: el pago reconocido de 2006-12 se descuenta una sola vez.
- **Fuera de alcance:** el mínimo SIPA mensual y la imputación de pagos para recalcular intereses (comentario de antigravity en #174).
- **Verificación:** tipos, lint, build y 185 tests unitarios. En Chrome, 20 de 20 e2e con Prism. Contra FastAPI pasan 16 de 17: falla solo el haber inicial con otra prestación de T-53, que espera el dorado de #183. Verificado también en el navegador contra FastAPI: el título antes de 1995, Galleta y la impresión en A4.

### 2026-12-04 · humano/t53-concurrencia-garantias · concurrencia de haberes y garantías en el frontend (T-53, #173, pedido por el humano)

- **Contexto:** es una tarea de antigravity que hizo claude a pedido del humano, en una rama `humano/` porque toca `frontend/`. Está apilada sobre T-52 (#184).
- **Decisión:** «Cobro del mes de alta» pasa a `features/garantias/MonthlyPayment.tsx` y lo usan el haber inicial, el retiro y la pensión. Cada uno le da su `id`, porque en `/entrega` conviven: `cobro-mensual`, `retiro-cobro` y `pension-cobro`.
  - La vía de acceso (`accessRoutes` en `caseLabels.ts`), los meses efectivos y el haber considerado del bono aparecen solo si la API los manda. Los meses se presentan como dato informativo: ya no dice «se exigen 360».
  - Un importe en cero se muestra como $ 0,00, no se oculta.
- **Decisión:** `otras_prestaciones` es opcional en el haber inicial (paso «Datos del caso»), el retiro y la pensión (`optionalNonNegativeMoney`). Vacío no viaja. Cero sí viaja. Un importe con signo se marca en el formulario, como el 422 de la API.
  - En la pensión va en la raíz y la ayuda avisa que solo vale con un único beneficiario con derecho. El frontend no sabe quién tiene derecho, así que con dos o más la API responde 422.
  - `accedio_sin_moratoria` es una casilla que solo existe con causante jubilado y viaja solo si está marcada.
- **Decisión:** la pensión suma las columnas Suplemento y Bono por beneficiario cuando la API las informa. El frontend no suma la parte de cada uno.
- **Prism:** con otras prestaciones, el haber inicial y el retiro piden `example=con_otra_prestacion`. La pensión con `accedio_sin_moratoria` pide `con_bono`.
- **Tests:** `tests/unit/garantias.test.tsx` cubre los tres dorados de T-44, lo que se omite sin datos opcionales y los ceros. Los recorridos de `tests/e2e/garantias.ts` corren contra Prism (`garantias.spec.ts`) y contra FastAPI (`garantias.integration.ts`).
- **Verificación:** tipos, lint, 163 tests unitarios y build. En Chrome, 16 de 16 e2e con Prism. Contra FastAPI pasan 12 de 13: el haber inicial con otra prestación espera el dorado de `main`, que todavía tiene la fórmula de años anterior a T-57. FastAPI devuelve exacto el dorado de #183, así que pasa cuando #183 entre en `main`.
- **Pendiente para la otra parte:** T-53 queda cerrada por este PR; no la retomes. Retiro y pensión todavía no tienen planilla de Excel propia.

### 2026-12-04 · humano/t52-tipos-retiro · tipos y e2e tras T-42 y T-43 (T-52, #172, pedido por el humano)

- **Contexto:** es una tarea de antigravity que hizo claude a pedido del humano, en una rama `humano/` porque toca `frontend/`. #182 ya había cambiado el aviso que espera el e2e del retiro y el total de la pensión.
- **Decisión:** `schema.d.ts` se regenera desde `main`; trae también los esquemas de T-44 a T-50, que las pantallas todavía no usan (T-53 a T-56). `formulaNames` suma `titulo` («Regla del título») para nombrar los meses que la API devuelve con esa fórmula. Cargar un tramo `titulo`, con `ajustes`, `norma` y `fuente`, queda para T-54 (#174).
- **Decisión:** `haberEjemplo.json`, el caso calculado del mock, vuelve a ser la respuesta dorada del contrato: tenía el corte del 15/07/1994 y le faltaban `via_acceso` y `haber_considerado`. Un test controla que no se separen.
- **Tests:** el e2e del retiro controla que no esté el aviso provisional y que la traza muestre el paso «Haber inicial» con los topes. El del cese de 2015 conserva los servicios partidos al 14/07/1994 y controla 14 + 21 años, sin el aviso de más de 35, y la fórmula nueva; el haber sigue en $ 7.106,29 y $ 7.854,64.
- **Verificación:** tipos, lint, 149 tests unitarios y build. En Chrome, 10 de 10 e2e de integración contra FastAPI y 13 de 13 con Prism.
- **Pendiente para la otra parte:** T-52 queda cerrada por este PR; no la retomes.

### 2026-12-04 · claude/ejemplos-tope-pc · ejemplos dorados con el tope de 35 años solo en la PC

- **Contexto:** T-57 (#180) se mergeó antes que la pila T-43..T-51, y los ejemplos que sumó la pila seguían la regla anterior: el texto viejo del paso «Años computados» y el tope de 35 años sobre el total. En `main` fallaban 7 tests de contrato.
- **Decisión:** se regeneran con el backend de `main`, sin cambiar el motor.
  - Construcción, docente con deducción, docente con título, otra prestación y tareas penosas: solo cambia la fórmula, «(PC, hasta 35) + N años desde esa fecha (PAP, sin tope)».
  - Magistrado y simultaneidad universitaria: 4 años de PC y 32 de PAP dan 36 años sin recorte; sale el aviso de «más de 35 años». En el magistrado, el haber general sube a $ 1.823.182,22 y el suplemento baja a $ 6.540.817,78 (el haber del régimen sigue en $ 8.364.000,00). En la simultaneidad, el haber general sube a $ 1.013.182,22 y el haber inicial a $ 1.529.775,92.
- **Contratos:** solo ejemplos y `contracts/README.md`; el esquema no cambia.
- **Pendiente para la otra parte:** nada; Prism devuelve los ejemplos nuevos.

### 2026-12-04 · humano/test-pension-reparto · tests de frontend tras T-43 (pedido por el humano)

- **Contexto:** lo hizo claude a pedido del humano, en una rama `humano/` porque toca `frontend/`. Está apilada sobre T-43 (#162) y se mergea justo después.
- **Cambio:** con el reparto al centavo de T-43, el dorado `pension` suma la pensión del grupo, $ 1.500.000,00, y no $ 1.499.999,99.
  - Se actualizan `tests/unit/pension.test.tsx`, que hacía fallar `frontend-ci` en #162–#171, y `tests/e2e/pension.integration.ts`.
  - `tests/e2e/retiro.integration.ts` esperaba el aviso «pendiente de revisión», que T-43 quitó. Ahora espera el aviso de aportante regular declarado.
- **Verificación:** 141 tests unitarios y eslint. Los E2E de integración no se corrieron: necesitan el backend levantado y el CI no los corre.
- **Para antigravity:** cubre la parte de los E2E de retiro y pensión de #172. Queda regenerar `schema.d.ts`.

### 2026-12-04 · claude/t51-backend-especiales · backend de los regímenes especiales (T-51, #88, pedido #159)

- **Implementa el contrato de T-50** (este PR apila sobre T-50):
  - `motor/regimenes_especiales.py` reescrito con el orden del esquema `Regimen`. Funciones nuevas: `requisitos_regimen_especial`, la base por `cargos` (docente, universitario con 60 meses, investigador con 24 meses consecutivos, magistrado y servicio exterior con 120 meses), el límite del cargo, `deduccion_art9` por período, `edad_magistrado`, la simultaneidad y el título de ejecución.
  - `motor/tipos.py`: `CargoEspecial`, `Simultaneidad`, `TituloEjecucion` y `ResultadoSimultaneidad`, más campos nuevos en `DatosRegimenEspecial` y `ResultadoRegimenEspecial`.
  - `motor/haber_inicial.py`: en los regímenes especiales el haber inicial lo fija el régimen. Los topes del régimen general se aplican al haber general antes del suplemento y ya no sobre el total.
  - `api/solicitudes.py`: acepta `cargos`, `simultaneidad`, `titulo_ejecucion`, `anios_continuos_regimen` y `ultimos_cinco_anios_en_el_pais`. Magistrado y servicio exterior aceptan `remuneracion_cargo` para el límite.
- **Cambios de comportamiento:**
  - Un haber del régimen sobre el máximo ya no se acota al máximo: paga la deducción. Con un haber general bajo el mínimo, el suplemento se mide contra el mínimo.
  - Investigador, magistrado y servicio exterior evalúan todos sus requisitos (antes eran avisos).
  - El ejemplo `haber-inicial-docente` suma `deduccion` "0.00" con su escala, el paso de la deducción y "Haber total" en lugar de "Haber sin topes"; sale la advertencia de #88.
- **Tests:** `test_motor_regimenes_especiales.py` reescrito (168 casos). Cubre:
  - la deducción en el máximo, un centavo arriba, los tramos de la Ley 25.239 y un alta de 2008;
  - las vigencias, la escala de edad de los magistrados (2020 a 2025) y los umbrales 10/15 y 15/20;
  - los cargos de cada régimen y el límite;
  - el tope de la simultaneidad (30 años 81,999 %, 31 años 82 %), el título y las validaciones.
  En la API, reproduce los cuatro ejemplos de T-50 y el docente, y prueba los 422 de los campos nuevos.
- **Pendiente para la otra parte:** nada más que lo de T-50. Con este PR la API responde lo que describe el contrato.
- **Corrección tras la revisión de antigravity (2026-12-04):** con `remuneracion_cargo` cero o negativo, magistrado y servicio exterior responden 422. Antes calculaban un límite de $ 0 o negativo.
- **Corrección tras la segunda revisión de antigravity (2026-12-04, #171 y #88):**
  - Simultaneidad: `haber_inicial._con_generales` antepone los requisitos del art. 19 de la Ley 24.241 (también en la vía de acceso sin moratoria). El régimen suma los 25 años docentes universitarios con 10 frente a alumnos, las 20 horas y el mejor cargo. Ya no evalúa la edad del régimen ni el último cese, y `ultimo_cese_en_regimen` deja de ser obligatorio.
  - Lectura del 2,7333: se mantiene la de puntos, pero `aviso_lectura_literal` da el porcentaje y el adicional de la lectura literal. Con $ 1.000.000 y 10 años, $ 273.330,00 y el aviso dice $ 224.130,60.
  - `_base_universitario`: suma solo los cargos al cese con 60 meses y, si alguno queda afuera, lo muestra en la traza y lo advierte (Circular GP 11/11). Promedia solo si ninguno llega. Con un adjunto de 140 meses y un titular de 36 al cese, la base es la del adjunto: $ 1.000.000, no el promedio.
  - `AVISO_SIMULTANEIDAD` suma que la API no verifica que los servicios simultáneos no sean de otro régimen especial (Ley 26.508 art. 1 inc. b).

### 2026-12-04 · claude/t50-contrato-especiales · contrato de los regímenes especiales (T-50, #88, pedido #159)

- **Fuentes leídas** (argentina.gob.ar e Infoleg): Ley 24.463 art. 9 (texto actualizado; inc. 2 según la Ley 25.239 art. 25) y Ley 25.239; Res. SSS 6/2009; Ley 24.016 y Decreto 2601/91; Decreto 137/05 y Res. SSS 33/2005 (texto actualizado); Res. SSS 33/2009 (texto actualizado, Ley 26.508); Ley 22.929 (texto actualizado), Decreto 160/05 y Res. SSS 41/2005; Ley 24.018 (texto actualizado), Ley 27.546 y Res. SSS 10/2020 (texto actualizado, con la Res. SSS 30/2023); Ley 22.731 (texto actualizado).
- **Decisiones (pedido #159 sobre #88):**
  - Orden: el suplemento se paga sobre el haber general otorgado, ya acotado por el mínimo y el máximo del alta (Decreto 137/05 art. 2, Decreto 160/05 art. 2). En docente, universitario e investigador sigue la deducción del art. 9 ap. 2 de la Ley 24.463 sobre el haber total (Res. SSS 33/2005 art. 8, Res. SSS 33/2009 art. 3, Res. SSS 41/2005 art. 5); el máximo no vuelve a acotar el total.
  - Deducción por período: altas desde marzo 2009, 15 % del excedente sobre el haber máximo (Res. SSS 6/2009 art. 9); antes, la escala de la Ley 25.239 art. 25, en pesos de 1999.
  - Magistrado y servicio exterior (Ley 27.546): 82 % del promedio de las últimas 120 remuneraciones, cada mes al salario de su cargo vigente al cese (art. 17 inc. b; Res. SSS 10/2020 pt. 3.b). Límite: la remuneración del cargo al cese menos el 18 % de aporte personal (pt. 3.c; Ley 24.018 art. 31). Sin deducción ni haber máximo. Un cese anterior al 07/04/2020 da 422.
  - Requisitos completos por régimen (esquema `Regimen`). La escala transitoria de la Ley 27.546 art. 15 es solo de los varones (60 en 2020 a 65 desde 2025); las magistradas tienen 60. Un dato que falta deja el requisito en `cumple: false`.
  - Vigencias: docente para altas desde 2005-05, investigador desde 2005-06 y universitario desde 2009-10; antes, 422.
  - `cargos` documenta la base por cargo con la regla de cada régimen. `simultaneidad` modela el adicional universitario: mín(años × 2,7333 %; 82 %) del mejor cargo. `titulo_ejecucion` exige los datos de la sentencia firme y aplica su alcance (`sin_deduccion`, `sin_tope_maximo`).
- **Contratos:** cambio aditivo en v1.
  - `RegimenEspecialSolicitud`: `cargos` (`CargoRegimenEspecial`), `anios_continuos_regimen`, `ultimos_cinco_anios_en_el_pais`, `simultaneidad` (`SimultaneidadUniversitaria`) y `titulo_ejecucion` (`TituloEjecucionEspecial`). `remuneracion_cargo` se acepta también en magistrado y servicio exterior, para el límite, y `ultimo_cese_en_regimen` en investigador y magistrado.
  - `RegimenEspecialResultado`: campos opcionales `haber_general_otorgado` (si difiere), `limite`, `deduccion` con `escala_deduccion`, `metodo` (solo `simultaneidad`), `simultaneidad` (`SimultaneidadResultado`) y `titulo_ejecucion`.
  - Se reescriben las descripciones de `Regimen`, `haber_sin_topes`, `tope_aplicado` y `requisitos`.
- **Ejemplos:** nuevos `haber-inicial-docente-deduccion`, `haber-inicial-docente-titulo`, `haber-inicial-magistrado` y `haber-inicial-universitaria-simultanea`, dorados.
- **Corrección tras la revisión de antigravity (2026-12-04):** `remuneracion_cargo` es mayor que cero en todos los regímenes, también como límite de magistrado y servicio exterior (si no, 422).
- **Segunda revisión de antigravity (2026-12-04, #170 y #88).** Fuentes leídas en argentina.gob.ar: Ley 26.508 art. 1 y Res. SSS 33/2009 anexo art. 1; la Circular GP 11/11, en una copia pública.
  - Simultaneidad: la Res. SSS 33/2009 la llama «prestación por simultaneidad a la jubilación ordinaria del régimen previsional general». Exige hasta 20 horas semanales y las condiciones de la Ley 26.508 art. 1 inc. a ap. 1 (25 años docentes universitarios, 10 frente a alumnos). Los requisitos son los del art. 19 más esos, sin la edad del régimen ni el último cese (`ultimo_cese_en_regimen` ya no es obligatorio con `simultaneidad`).
  - 2,7333: la ley y la circular dicen «2,7333 % del 82 %»; la Res. SSS 33/2009, «2,7333 del 82 %», sin el signo. Se mantiene la lectura de puntos: 82 / 30 = 2,7333, así que 30 años llegan al tope del 82 % («hasta el máximo del porcentual señalado»). Con la lectura literal, 30 años darían el 67,24 % y el tope llegaría recién con 36,6 años. Hasta que se valide, la respuesta advierte el adicional de la lectura literal. El dorado `haber-inicial-universitaria-simultanea` suma ese aviso ($ 423.606,83 contra $ 516.593,70) y los requisitos generales.
  - Base por cargos del universitario: suma los cargos al cese con 60 meses. Uno con menos meses queda afuera aunque otro llegue (Circular GP 11/11). El promedio, solo si ninguno llega.
  - Se quita de los criterios abiertos el promedio con cargos al cese de distinta antigüedad; queda la lectura del 2,7333.
- **Contexto:** hasta T-51 el backend responde como antes (sin deducción y con los topes sobre el haber total) y rechaza los campos nuevos con 422. El ejemplo `haber-inicial-docente` se actualiza en T-51 (deducción "0.00", pasos nuevos y sin la advertencia de #88). Los tests de este PR validan los ejemplos contra el contrato y rehacen su aritmética.
- **Criterios abiertos (issue #88):**
  - La lectura de «2,7333 del 82 %» como 82 / 30 puntos por año.
  - El promedio universitario de 60 meses dividido por los meses con cargo.
  - La edad de los magistrados por el año del cese.
  - Sin deducción en magistrado y servicio exterior: la Res. SSS 10/2020 fija su propio límite.
  - Menos de 120 meses: se promedian los que hay.
  - Fuera de alcance: el prorrateo docente con servicios mixtos (Res. SSS 98/2006), los derechos adquiridos antes de la Ley 27.546 (Res. SSS 10/2020 pt. 11) y otros efectos de un título.
- **Pendiente para la otra parte:** revisar el contrato. Regenerar `schema.d.ts`; mostrar la deducción, el límite, los cargos, la simultaneidad y el título contra Prism (`Prefer: example=docente_con_deduccion`, `docente_con_titulo`, `magistrado_por_cargos`, `universitaria_simultanea`).

### 2026-12-04 · claude/t49-backend-diferenciales · regímenes diferenciales por actividad en el backend (T-49, #94, pedido #159)

- **Decisión:** el backend implementa el contrato de T-48 y quita `api/pendientes.py`.
  - `motor/regimenes_diferenciales.py`: `CATALOGO` con las 13 actividades y sus reglas (norma y fuente de cada una), servido por `GET /v1/regimenes-diferenciales`. Construcción cuenta los 144 meses sobre los 180 meses calendario previos al cese (`inicio_de_ventana`), con la escala de edad de la Ley 26.494 art. 3 (`edad_construccion`). Sin los 144 meses aplica el prorrateo subsidiario de la Res. SSS 18/2009. Las Leyes 20.475 y 20.888 usan requisitos propios sobre todos los servicios, y la 20.475 revisa los 120 meses previos al cese.
  - `con_regimen_general`: si no se cumplen los requisitos del régimen, `motor/haber_inicial.py` toma los del régimen general (art. 19, con la compensación 2 × 1 y los años por hijos) y agrega el paso «Requisitos del régimen general». La vía de acceso al suplemento usa la misma regla sin los meses de moratoria.
  - Se quitan las advertencias de la ventana sobre servicios y de «sin compensaciones», que quedan resueltas.
- **Cambio de resultados:** rural y los regímenes declarados dan lo mismo que antes; solo cambia el texto de la advertencia de requisitos declarados. En construcción, una historia con meses vacíos dentro de los últimos 15 años puede pasar de cumplir a la regla subsidiaria. Un caso que no cumplía el régimen diferencial puede cumplir ahora por el régimen general.
- **Tests:** ventana con meses vacíos (168 y 143 de 180) y regla subsidiaria (108 de 180, que cumple por prorrateo). Escala de edad y cese anterior a la Ley 26.494 (422). Catálogo del Decreto 4257/68 para varón y mujer; Ley 20.475 con y sin hueco en los 10 años, y como autónomo; Ley 20.888. Régimen general con compensación por edad y con años por hijos. La API reproduce los tres ejemplos dorados, y las solicitudes incoherentes dan 422.
- **Pendiente para la otra parte:** elegir la actividad con el catálogo y mostrar los campos nuevos (ver T-48).
- **Corrección tras la segunda revisión de antigravity (2026-12-04, #169 y #94):**
  - Ceguera: el requisito «Edad o servicios» se cumple con 45 años de edad o 20 de servicios, y «Servicios con aportes» pide más de cero meses. Con 45 años y 19 de servicios, o con 44 y 20, cumple; con 44 y 19, no.
  - Modalidad: `_validar_modalidad` compara `Servicio.tipo` de los servicios marcados con la de la actividad. 20 años autónomos con `ley_20475_dependencia` dan 422 y el mensaje propone `ley_20475_autonomo`. Las dos modalidades a la vez también dan 422. Construcción, rural y tareas penosas como autónomo dan 422: esos servicios son comunes.
  - Moratoria: un servicio con `moratoria` y `regimen_diferencial` da 422 (Ley 27.705 arts. 7 y 17, criterio). Así, 15 años de moratoria marcados rurales ya no multiplican por 1,2.
  - Ventana (`_Caso.ventana`): construcción y Ley 20.475 revisan los meses previos al cese y, si llega `fecha_solicitud`, los previos a la solicitud. Gana la que tiene más meses en el régimen; con empate, el cese. El texto de la Ley 20.475 art. 2 dice «al cese o a la solicitud de beneficio» (leído en argentina.gob.ar).
  - Rural: el exceso sobre la edad exigida, también la prorrateada, compensa 1 año de servicios por cada 2 de edad, hasta los que faltan. Con 63 años y 6 meses, 11 comunes y 15 rurales (29 equivalentes), compensa 1 y cumple. Con 62 años y 2 meses no compensa; con 62 y 3, sí. Hay un paso nuevo, «Compensación por exceso de edad», y un aviso de que el instructivo PREV-11-32 no se leyó en su texto oficial.
  - `fecha_solicitud` anterior o igual al nacimiento da 422.

### 2026-12-04 · claude/t48-contrato-diferenciales · contrato de los regímenes diferenciales (T-48, #94, pedido #159)

- **Fuentes leídas** (argentina.gob.ar e Infoleg): Ley 26.494 arts. 1 a 4; Res. SSS 18/2009 y su anexo, con el ap. 4 sustituido por la Res. SSS 37/2009; Decreto 4257/68 (texto actualizado, art. 2 inc. a sustituido por el Decreto 2338/69); Ley 20.475 arts. 1 a 7; Ley 20.888 arts. 1 a 7; Ley 26.727 arts. 78 a 83; Ley 24.241 arts. 19, 156 y 157. El pedido cita el «Decreto 76/2010» como reglamentación de la Ley 26.494: con ese número no encontramos una norma previsional. La reglamentación previsional es la Res. SSS 18/2009, y ese es el texto que se usa.
- **Decisiones (pedido #159 sobre #94):**
  - Construcción: 144 meses en la construcción dentro de los 180 meses calendario previos al cese; los meses sin servicios cuentan como faltantes. Antes se contaban los últimos 180 meses de servicios. Los varones siguen la escala de la Ley 26.494 art. 3 (60, 57 y 56 años para ceses del 01/05/2009 al 30/04/2012); un cese anterior al 01/05/2009 da 422.
  - Regla subsidiaria (Res. SSS 18/2009 anexo ap. 4, Res. SSS 37/2009): sin los 144 meses, o con la construcción en períodos anteriores, prorrateo con los demás servicios, con 55 años y 25 de servicios para la construcción. `metodo: prorrateo_subsidiario`.
  - Catálogo por actividad (`GET /v1/regimenes-diferenciales`, `actividad_diferencial`): Decreto 4257/68 arts. 1 (55 años varón, 52 mujer y 30 de servicios) y 2 (50 y 25), con prorrateo (art. 7). Ley 20.475 (45 años en dependencia o 50 como autónomo, 20 de servicios y los 10 años previos al cese en el régimen) y Ley 20.888 (45 y 20) con requisitos propios sobre todos los servicios, sin prorrateo. Cada regla trae su norma y su fuente. Las actividades del Decreto 4257/68 arts. 3 (aeronavegantes, con bonificación por horas de vuelo) y 4 (Antártida, cómputo doble) no están: necesitan datos que la solicitud no tiene y siguen con `requisitos_diferenciales`.
  - Compensación por exceso de edad: ninguna norma de los regímenes diferenciales la prevé. Si no se cumplen los requisitos del régimen, se evalúan los del régimen general (Ley 24.241 art. 19) con los servicios diferenciales como comunes: 2 años de edad excedente por 1 de servicios faltantes y los años por hijos. En rural, la Ley 26.727 art. 82 remite a la Ley 24.241.
  - Se conservan el prorrateo de rural y de tareas penosas, y la deduplicación de días.
- **Contratos:** cambio aditivo en v1.
  - `GET /v1/regimenes-diferenciales` (`CatalogoRegimenesDiferenciales`, `ActividadDiferencialDetalle`, `ReglaDiferencial`). `HaberInicialSolicitud.actividad_diferencial` (`ActividadDiferencial`).
  - `RegimenDiferencialResultado`: `metodo` suma `prorrateo_subsidiario`. Campos opcionales nuevos: `actividad` (si llegó), `requisitos_aplicados` (solo con `regimen_general`) y `meses_ventana` con `meses_en_ventana` (construcción y Ley 20.475).
  - Se reescriben las descripciones de `RegimenDiferencial` y `RequisitosDiferencialesSolicitud`. Sin `actividad_diferencial` y cumpliendo el régimen, la respuesta de rural no cambia.
- **Ejemplos:** nuevos `haber-inicial-construccion` (108 de los 180 meses; prorrateo subsidiario con 32,40 años y 60,20 de edad), `haber-inicial-tareas-penosas` (minas subterráneas: 29,40 años equivalentes; cumple el régimen general con 27 años y 3 por exceso de edad) y `regimenes-diferenciales` (13 actividades), dorados.
- **Contexto:** hasta T-49 el catálogo responde 404 (`api/pendientes.py`) y el backend rechaza `actividad_diferencial` con 422. Los tests de este PR validan los ejemplos contra el contrato y rehacen su aritmética.
- **Criterios abiertos (issue #94):** la fórmula de la edad prorrateada (el Decreto 4257/68 art. 7 remite al art. 65 del Decreto 55.211/35, que no leímos); la lectura «y» del «y/o» de la Ley 20.888; si los 10 años de la Ley 20.475 tienen que estar cubiertos enteros; dos regímenes diferenciales en un mismo caso (sigue el 422).
- **Pendiente para la otra parte:** revisar el contrato. El frontend puede elegir la actividad con el catálogo y mostrar `metodo`, `requisitos_aplicados`, la ventana y el paso «Requisitos del régimen general» contra Prism (`Prefer: example=construccion_prorrateo_subsidiario` y `tareas_penosas_regimen_general`). Regenerar `schema.d.ts`.
- **Segunda revisión de antigravity (2026-12-04, #168 y #94):**
  - Ley 20.888: 45 años de edad **o** 20 de servicios, con servicios con aportes (trámite de ANSES). Se cierra el criterio abierto de la lectura «y». La ceguera adquirida (arts. 2 y 3) la declara la persona; la API no la verifica.
  - `ActividadDiferencialDetalle.modalidad` (obligatorio): `dependencia`, `autonomo` o `cualquiera`. Ceguera vale en las dos; la Ley 20.475 tiene un código por modalidad; construcción, rural y tareas penosas, `dependencia` (en tareas penosas, criterio). Un servicio marcado de otra modalidad, o del régimen en las dos modalidades, da 422.
  - `Servicio.moratoria` con `regimen_diferencial` da 422. Cada actividad suma esa regla (Ley 27.705 arts. 7 y 17, criterio).
  - `HaberInicialSolicitud.fecha_solicitud` y `RegimenDiferencialResultado.fin_ventana`: las ventanas terminan en el cese o en la solicitud, la que da más meses en el régimen.
  - `RegimenDiferencialResultado.anios_compensados`: en rural, el exceso sobre la edad exigida compensa 2 × 1 los años equivalentes que faltan (Ley 26.727 art. 82 y Ley 24.241 art. 19), como en el ejemplo del instructivo PREV-11-32 de ANSES. Ese instructivo no se leyó en su texto oficial.
  - Ejemplos regenerados: el catálogo suma `modalidad` y las reglas nuevas, y `haber-inicial-construccion` suma `fin_ventana`. No hay ejemplo de la compensación rural; los tests la validan contra el esquema.

### 2026-12-04 · claude/t47-backend-liquidacion-judicial · movilidad y liquidación judicial en el backend (T-47, #105, pedido #159)

- **Decisión:** el backend implementa el contrato de T-46. Sin tramos de sentencia ni campos nuevos, la movilidad y la liquidación dan lo mismo que antes; solo cambia el texto de la última advertencia. Con tramos, cada mes suma `haber_judicial`. Con un tramo recalculado (como Galleta), rige el piso legal y la liquidación puede subir: es el cambio de criterio que pide #105.
  - `tablas/badaro.py`: `badaro.csv` suma `indec_inicial` e `indec_final` (dos decimales). Los tests controlan los valores publicados por el INDEC, que la pauta sea ese índice redondeado y que la cadena exacta dé 1,8857.
  - `motor/movilidad.py`: `Tramo` suma `indice_badaro`, `ajustes`, `norma` y `fuente`. `Tramo.recalculado` marca los tramos que se comparan con el piso legal (Ley 27.426 o IPC mensual fuera de su vigencia). La variación diferida de enero usa el índice de su tramo.
  - `motor/liquidacion.py`: piso legal desde el primer tramo recalculado, encadenado con la movilidad legal sobre el haber de la sentencia del mes anterior. Primero se descuentan los subsidios (si el fallo los abarca) y después el pago reconocido, sin pasar de cero. Pasos nuevos: «Variación de Badaro», «Aumentos generales que reemplaza la sentencia», «Meses en que rige el piso legal», «Subsidios y bonos cobrados» y «Pagos ya reconocidos». Hay advertencias para el excedente de un pago o de los subsidios.
  - Haber máximo desde abril 1995: $ 3.100 hasta agosto 2004, igual que `montos_1995_2009.csv`. Una liquidación Badaro con `cobrado` desde 2003 ya no da 404.
- **Tests:** los tres casos del pedido (abril 2024 por debajo del piso legal, marzo 2024 por encima y julio 2024 con un pago reconocido), Badaro con los dos índices (88,57 % y 88,30 %), los aumentos descontados una sola vez, la regla del título antes de 1995 en la movilidad y la liquidación, y los tres ejemplos dorados reproducidos por la API. Las solicitudes incoherentes dan 422.
- **Pendiente para la otra parte:** mostrar los campos y pasos nuevos (ver T-46) y permitir cargar el tramo `titulo`, el índice de Badaro, el suplemento cobrado, los subsidios y los pagos reconocidos.
- **Corrección tras la segunda revisión de antigravity (2026-12-04, #167):**
  - `SolicitudLiquidacion.suplementos`: el aguinaldo se calcula sobre la diferencia ordinaria (haber a pagar − haber ordinario cobrado) y el suplemento se descuenta solo del mes, sin pasar de cero; el excedente se advierte. Paso nuevo «Suplemento del art. 125 bis cobrado».
  - `SolicitudLiquidacion.en_la_sentencia`: los subsidios se descuentan solo en los meses de los tramos. «Subsidios y bonos cobrados» lo dice y una advertencia nombra los meses de afuera.
  - Regresión de Galleta con el tramo del título (2021-01): marzo 2024 paga el piso legal de $ 220.405,22, no la curva de $ 216.787,81. Los tests del tramo desde 2020 quedan como caso sintético (`DESDE_2020`).
  - Las advertencias de varios meses dicen «En 2024-02» con un solo mes y «En 3 meses (el primero, …)» con varios.

### 2026-12-03 · claude/t46-contrato-liquidacion-judicial · contrato de la movilidad y la liquidación judicial (T-46, #105, pedido #159)

- **Fuente leída:** informe de prensa del INDEC «Índice de salarios y coeficiente de variación salarial» del 07/02/2005 ([salarios_02_05.pdf](https://biblioteca.indec.gob.ar/bases/minde/salarios_02_05.pdf)). Nivel general, valores al último día de cada mes, base IV trimestre 2001 = 100: diciembre 2001 = 99,87, 2002 = 107,45, 2003 = 120,42 y 2004 = 131,65. Con 158,39 y 188,32 (de `serie_is_2012.xls`, ya en `backend/data/README.md`), el índice exacto da 188,32 / 99,87 = 88,57 %, la cifra del considerando 17 de Badaro. La pauta de ANSES usa los mismos valores redondeados a un decimal.
- **Decisiones (pedido #159 sobre #105):**
  - Badaro: `TramoMovilidad.indice_badaro` elige `pauta_anses` (por defecto: el perfil vigente del motor, 88,30 %) o `indec` (88,57 %). Las dos aplican cada variación en enero del año siguiente.
  - Aumentos ya reconocidos: la curva de la sentencia no suma los aumentos generales del tramo y `cobrado` sí, así que la diferencia los descuenta una sola vez. En Badaro, el suplemento del Decreto 1199/2004 recibe el mismo trato que el 11 % del Decreto 764/2006. La traza los lista.
  - Piso legal: desde el primer tramo recalculado (Ley 27.426 o IPC mensual fuera de su vigencia, como en Galleta), cada mes se paga máx(curva de la sentencia; movilidad legal sobre el haber de la sentencia del mes anterior al tramo).
  - Subsidios: `cobrado[].subsidios` se descuenta solo con `fallo_abarca_subsidios`. Pagos ya reconocidos: `pagos_reconocidos`, uno por mes, contra la diferencia de su mes. Ningún descuento deja el mes por debajo de cero ni pasa a otro mes.
  - Antes de abril 1995: fórmula `titulo`, con los `ajustes`, la `norma` y la `fuente` de la sentencia. El motor no carga Ley 18.037, Chocobar ni Sánchez.
  - La liquidación toma el haber máximo desde abril 1995 ($ 3.100 hasta agosto 2004, sin movilidad en ese lapso).
- **Contratos:** cambio aditivo en v1; todo lo nuevo es opcional.
  - `FormulaMovilidad` suma `titulo`. `TramoMovilidad` suma `indice_badaro`, `ajustes` (`AjusteTitulo`), `norma` y `fuente`.
  - `HaberCobrado.subsidios`. `LiquidacionSolicitud.fallo_abarca_subsidios` y `pagos_reconocidos` (`PagoReconocido`).
  - `MesLiquidacion` suma `haber_judicial`, `piso_legal`, `subsidios`, `descuento_subsidios` y `pago_reconocido`. Se amplían las descripciones de los dos endpoints y de la traza.
- **Ejemplos:** nuevos `liquidacion-badaro`, `liquidacion-galleta` y `movilidad-titulo`, dorados; los de liquidación usan la tasa pasiva real. Cubren los tres meses que pide el pedido: abril 2024 con la pauta judicial por debajo de la legal, marzo 2024 por encima y diciembre 2006 con un pago ya reconocido.
- **Contexto:** hasta T-47 el backend rechaza los campos nuevos con 422 (modelos estrictos). Los tests de este PR validan los ejemplos contra el contrato y rehacen su aritmética.
- **No modelado:** el haber mínimo garantizado de cada mes (#105, punto 4) y la imputación de un pago a la fecha en que se hizo: los intereses no se recalculan.
- **Pendiente para la otra parte:** revisar el contrato. El frontend puede mostrar `haber_judicial`, `piso_legal`, los descuentos de cada mes y los pasos nuevos de la traza contra Prism (`Prefer: example=badaro_indec`, `galleta`, `ley_27426_curva_judicial` y `regla_del_titulo`). La carga de lo cobrado separa el haber ordinario (`monto`), el suplemento y los subsidios. Regenerar `schema.d.ts`.
- **Corrección tras la revisión de antigravity (2026-12-04):** `HaberCobrado.subsidios` usa `MontoNoNegativo` (de T-44): un importe negativo no cumple el contrato, y el backend de T-47 ya responde 422.
- **Segunda revisión de antigravity (2026-12-04, #166 y #167):**
  - `cobrado[].monto` es el haber ordinario. `HaberCobrado.suplemento` (`MontoNoNegativo`) recibe aparte el suplemento del art. 125 bis cobrado: se descuenta de la diferencia del mes y no de la del aguinaldo, que va sobre la diferencia ordinaria. Con debido $ 120, cobrado $ 90 y suplemento $ 10: $ 20 en el mes y $ 15 de aguinaldo (ejemplo de #110). `MesLiquidacion` suma `suplemento` y `descuento_suplemento`.
  - Subsidios: con `fallo_abarca_subsidios`, se descuentan solo en los meses de `tramos_sentencia` (sin tramos, en todos). Fuera de los tramos, `descuento_subsidios` es cero y la respuesta lo advierte.
  - `liquidacion-galleta` toma el alcance del título: Ley 27.426 de 2021-01 a 2024-06. La curva queda debajo del piso legal en todos los meses (marzo 2024: $ 216.787,81 contra $ 220.405,22), el subsidio de julio 2024 no se descuenta y febrero suma un suplemento cobrado realista (82 % de $ 180.000 − $ 132.470,97 = $ 15.129,03). El ejemplo anterior queda como sintético, `liquidacion-ley-27426` (`Prefer: example=ley_27426_curva_judicial`), donde gobierna la curva en marzo, junio y julio.
  - Limitación explícita: `tope_declarado_inconstitucional` vale para todos los meses y la API no lo condiciona a la quita del 15 % que exige Galleta. Lo decide la persona con `tope.quita_maxima` y las advertencias.

### 2026-12-03 · claude/t45-backend-bono-suplemento · bono y suplemento por prestación (T-45, #110, pedido #159)

- **Decisión:** `motor/garantias.py` arma las garantías del alta para los tres cálculos (`garantias_del_alta`):
  - el suplemento solo desde enero 2018, aunque el SMVM esté cargado desde julio 2017;
  - el bono con H = haber + suplemento + `otras_prestaciones`, y su fórmula muestra la suma cuando H no es el haber.
  - La movilidad deja de informar el suplemento antes de 2018-01.
- **Vía de acceso:** en el haber inicial se recalculan los requisitos de la prestación sin los meses de moratoria y sin los años por hijos, sea general, diferencial o especial, con la compensación por exceso de edad del art. 19. `aportes` si igual se cumplen; `computo_por_hijos` si sin moratoria solo se cumplen con los años por hijos; `moratoria` si solo se cumplen con ella, y `sin_requisitos` si no se cumplen ni con todo. Solo `aportes` tiene el suplemento. `meses_aportes_efectivos` queda informativo.
- **Retiro y pensión:**
  - el retiro tiene el suplemento con aportante regular;
  - la pensión del grupo lo tiene con `accedio_sin_moratoria` (jubilado) o aportante regular (en actividad);
  - el bono y el suplemento del grupo se reparten en proporción a cada `haber`, al centavo y sin perder centavos (`formato.repartir`, como las partes en T-43);
  - concurrencia: `otras_prestaciones` del único beneficiario con derecho suma al H del bono; con dos con derecho o más, 422. Si hay bono y dos con derecho o más, la última advertencia es `AVISO_CONCURRENCIA`;
  - sin beneficiarios con derecho no hay garantías y `total_mensual` es $ 0.
- **Ejemplos:** la norma del suplemento cita la Res. SSS 25-E/2017 en los dorados de haber inicial y en los casos guardados. El rural (27 años, régimen diferencial) pasa a `aplica: true`, con monto $ 0. Se quitan `sin_campos_t45` y `AVISOS_T45`.
- **Corrección tras la segunda revisión de antigravity (2026-12-04, #110):** una mujer de 60 años con 29 años de aportes y un hijo cumple los requisitos, pero la vía es `computo_por_hijos` y no tiene suplemento. Con 62 años, el exceso de edad cubre ese año y la vía es `aportes`. El mínimo de noviembre entre tres hijos reparte el bono en $ 23.333,34, $ 23.333,33 y $ 23.333,33; antes cada parte se redondeaba sola y sumaban $ 69.999,99.
- **Verificado:** un alta de enero 2018 con el mínimo ($ 7.246,64) cobra $ 543,36 de suplemento (82 % de $ 9.500); la de diciembre 2017 no lo trae.
- **Pendiente para la otra parte:** regenerar `schema.d.ts`. El frontend puede mostrar las garantías del retiro y la pensión (antes no venían) y `via_acceso`.
- **Corrección tras la revisión de antigravity (2026-12-04):** `otras_prestaciones` negativo responde 422 en el haber inicial y el retiro. La API usa `MontoNoNegativo`, como el contrato, y el motor lo rechaza con `ErrorDeSolicitud`. La API reproduce el ejemplo `haber-inicial-otra-prestacion` de T-44.

### 2026-12-03 · claude/t44-contrato-bono-suplemento · contrato del bono y el suplemento por prestación (T-44, #110, pedido #159)

- **Normas leídas en su texto oficial:**
  - Res. SSS 25-E/2017 (BO 11/01/2018), que reglamenta el art. 125 bis: rige desde el 01/01/2018 (art. 1). El art. 2 cubre los beneficios otorgados con los requisitos de edad y servicios cumplidos aunque su norma exija menos de 30 años: regímenes diferenciales, retiro por invalidez con aportes regulares (inc. b) y pensiones directas o derivadas de esos beneficios (inc. g). El anexo admite el art. 19 (punto 1), paga el suplemento por beneficio (punto 3) y lo deja fuera de la movilidad, que puede absorberlo (punto 4). El texto del anexo (IF-2017-35731236-APN-SECSS#MT) se leyó en una reproducción: el PDF oficial de argentina.gob.ar se descarga y no se abrió.
  - Decreto 1432/2026, en el Boletín Oficial: bono por titular (art. 2) sobre la suma de todas sus prestaciones (arts. 3 y 4); en la pensión, los copartícipes son un único titular (art. 6), sin regla de reparto.
- **Decisión:** el derecho al suplemento deja de ser «360 meses efectivos». En el haber inicial lo decide la vía de acceso: `aportes` si cumple los requisitos de la prestación sin los meses de moratoria. El rural de 27 años pasa a tener derecho en T-45 (art. 2 inc. c). El retiro lo tiene con aportante regular y la pensión si el causante jubilado accedió sin moratoria o, en actividad, era aportante regular.
- **Criterios propios, a validar:** las unidades de la Ley 27.705 no son aportes efectivos (la ley es posterior a la lista del art. 125 bis); los años por hijos (Decreto 475/2021) no son aportes efectivos para el suplemento; el bono y el suplemento de la pensión se reparten en proporción a cada parte.
- **Contratos:** cambio aditivo en v1; todo lo nuevo es opcional.
  - Solicitudes: `otras_prestaciones` en el haber inicial y el retiro (solo entra en el H del bono) y `CausantePension.accedio_sin_moratoria` (solo jubilado; en actividad, 422).
  - `BonoPrevisional.haber_considerado`. `SuplementoSmvm.via_acceso` (`aportes`, `moratoria`, `sin_requisitos`), y `meses_aportes_efectivos` deja de ser obligatorio: solo lo trae el haber inicial.
  - Retiro y pensión: `suplemento_smvm`, `bono_previsional` y `total_mensual`; cada beneficiario, su parte de los dos.
  - Descripciones: suplemento desde enero 2018 en la movilidad y el haber inicial; `treinta_anios_efectivos` vale para cualquier beneficio con derecho; conciliación en la liquidación (`cobrado` con el suplemento cobrado y sin el bono, que tampoco entra en el aguinaldo).
- **Ejemplos:** nuevos `retiro-invalidez-bono` (con la pensión de $ 317.256,04, H = $ 761.414,50 y bono $ 0) y `pension-bono` (bono del grupo $ 24.158,46, repartido $ 17.256,04 y $ 6.902,42). Los dorados existentes suman los campos sin cambiar importes.
- **Contexto:** hasta T-45 el backend acepta los campos nuevos pero no los informa. Los tests comparan con `sin_campos_t45` (en `tests/contrato.py`), que T-45 tiene que quitar.
- **No modelado:** el adicional por zona austral (anexo, punto 5), otras prestaciones en `/v1/movilidad` y de cada copartícipe de la pensión. El suplemento de las prestaciones anticipadas (PAC) va como criterio aparte.
- **Pendiente para la otra parte:** revisar el contrato. El frontend puede mostrar `haber_considerado` y las garantías del retiro y la pensión contra Prism (`Prefer: example=con_otra_prestacion` y `con_bono`). Regenerar `schema.d.ts`.
- **Corrección tras la revisión de antigravity (2026-12-04):** `otras_prestaciones` había quedado anidado en `RegimenEspecialSolicitud` y pasa a `HaberInicialSolicitud`, donde lo lee el backend. En las dos solicitudes usa el esquema nuevo `MontoNoNegativo` (sin signo; un negativo es 422). Nuevo ejemplo dorado `haber-inicial-otra-prestacion` (`Prefer: example=con_otra_prestacion`): haber al mínimo más una pensión de $ 30.000, H = $ 474.158,46 y bono $ 40.000,00.
- **Segunda revisión de antigravity (2026-12-04, #110):**
  - Años por hijos: la Res. SSS 17/2021 los trata como un cómputo ficto para acceder a la PBU, así que no cuentan como aportes efectivos para el suplemento. `via_acceso` suma `computo_por_hijos`: sin moratoria se cumplen los requisitos, pero solo con esos años, y no hay suplemento. 29 años con aportes más uno por hijos no son 30 efectivos. La compensación por exceso de edad del art. 19 y la declaración del art. 38 siguen admitidas (anexo, puntos 1 y 2).
  - Concurrencia en la pensión: `PensionSolicitud.otras_prestaciones` suma al H del bono las otras prestaciones del único beneficiario con derecho (por ejemplo, su jubilación propia). Con dos beneficiarios con derecho o más, responde 422 y la respuesta advierte que el bono se calculó solo con la pensión del grupo. Los dorados `pension` y `pension-bono` suman esa advertencia (`AVISOS_T45` la quita hasta T-45).
  - El suplemento y el bono de la pensión se reparten al centavo sin perder centavos, igual que las partes (T-43).
  - Liquidación: la conciliación ya no pide sumar el suplemento cobrado a `cobrado.monto`. Queda explícita la limitación (sumado, también reduce la diferencia del aguinaldo) hasta que T-46 lo reciba aparte.

### 2026-12-03 · claude/t43-topes-invalidez-pension · topes en el retiro por invalidez y la pensión (T-43, #83, pedido #159)

- **Decisión:** el haber mínimo (Ley 24.241 art. 125) y el máximo (Ley 24.463 art. 9 inc. 3) del alta se aplican también al retiro y a la pensión. `motor/topes.py` (`aplicar_topes`) arma el ajuste y su paso de trazabilidad; el haber inicial lo usa sin cambiar su texto.
  - Retiro: `haber_inicial` = mín(máximo; máx(mínimo; `haber_sin_topes`)), con `tope_aplicado`, y un último paso «Haber inicial».
  - Pensión: se acota la pensión del grupo (porcentajes hasta el 100 % sobre el haber base) antes del reparto, no cada parte. Si se acota, cada parte es su porcentaje legal / la suma de los porcentajes × la pensión del grupo con tope. El paso «Pensión del grupo con topes» va siempre que alguien tiene derecho; la advertencia, solo si hubo tope.
  - En actividad, el haber base es la prestación de referencia del art. 97 (70 % o 50 % del IB), sin topes: el art. 98 ap. 2 aplica los porcentajes sobre ella, y los topes van sobre la pensión del grupo.
  - Reparto al centavo (`formato.repartir`): la pensión del grupo, con o sin tope, se reparte por los porcentajes legales y los centavos sobrantes van a las partes con mayor resto. La suma de las partes es siempre la pensión del grupo.
- **Ejemplos verificados:** con el mínimo de noviembre 2026 ($ 444.158,46), la cónyuge de un jubilado con el mínimo cobra el mínimo, no $ 310.910,92. Con un hijo, el mínimo se reparte 50/70 y 20/70 ($ 317.256,04 y $ 126.902,42). Con $ 5.000.000 de haber base, cónyuge y dos hijos reparten el máximo ($ 1.660.425,46 y $ 664.170,18 cada hijo).
- **Contratos:** sin cambio de esquema. Se actualizan las descripciones de `/v1/retiro-invalidez`, `/v1/pension`, `haber_base`, `total_pensiones` y `BeneficiarioPensionResultado.haber`. En los 3 ejemplos dorados se suma el paso de topes y se quita el aviso de criterio pendiente. En `pension`, el total pasa de $ 1.499.999,99 a $ 1.500.000,00 (el centavo va al primer hijo, de mayor resto) y sale el aviso de redondeo.
- **No modelado:** el prorrateo de servicios entre cajas (reciprocidad) que menciona el pedido.
- **Corrección tras la revisión de antigravity (2026-12-04):** antes, en actividad, se acotaba el retiro de referencia y después se aplicaban los porcentajes. El art. 98 ap. 2 no prevé ese tope intermedio. Con un IB de $ 9.000.000 y la cónyuge sola, la pensión es el máximo ($ 2.988.765,82) y no $ 2.092.136,07. El reparto exacto reemplaza las partes redondeadas una por una, que podían sumar un centavo más que el máximo.
- **Pendiente para la otra parte:** el e2e `retiro.integration.ts` espera «pendiente de revisión» en las advertencias del retiro, y ese aviso ya no existe: hay que cambiar esa línea (el CI no corre los e2e de integración). Regenerar `schema.d.ts`.

### 2026-12-04 · claude/fijar-opentelemetry · tope de `opentelemetry-api` por la rotura de FastAPI

- **Contexto:** el 2026-12-04 salió `opentelemetry-api` 1.46.0, que vuelve keyword-only los argumentos de `opentelemetry._logs.get_logger`. FastAPI 0.165.x (telemetría nativa) los pasa por posición, y cada request fallaba con `TypeError: get_logger() takes 1 positional argument…`. En `backend-ci` fallaron 171 tests y hubo 22 errores (#180).
- **Decisión:** `backend/requirements.txt` suma `opentelemetry-api<1.46`. Con una instalación limpia quedan FastAPI 0.165.1 y `opentelemetry-api` 1.45.3, y pasan los 574 tests. El tope se saca cuando FastAPI use la firma nueva.
- **Pendiente:** al mergear, volver a correr `backend-ci` en los PR abiertos.

### 2026-12-03 · claude/t42-corte-pc-pap · corte PC/PAP al 01/07/1994 (T-42, #15, pedido #159)

- **Decisión:** `FECHA_CORTE_PC` pasa del 15/07/1994 al 01/07/1994: julio de 1994 entero va a la PAP. El Libro I rige desde el 15/07/1994 (Decreto 56/94), pero los aportes son mensuales.
  - Decreto 679/95 art. 30: la PAP se cuenta "a partir del mes de julio de 1994 inclusive".
  - Anexo III de la Res. SSS 3/2021 (IF-2021-13792765-APN-DNCRSS#MT), leído en el PDF oficial de argentina.gob.ar: N son los años de aportes "anteriores al 1º de julio de 1994".
- **Decisión:** el paso «Años computados» cita las dos normas y suma `fuente` y `fuente_url` (aviso de la Res. SSS 3/2021 en el Boletín Oficial).
- **Impacto:** solo cambian los casos con servicios entre el 01/07 y el 14/07/1994; ningún importe dorado cambia.
  - Ejemplo dorado: la PC de 1984-07-15 a 1994-07-14 baja a 9 años, 11 meses y 16 días y sigue computando 10.
  - Caso de cese en 2015 (servicios hasta el 14/07/1994 y desde el 15/07): pasaba de 15 + 21 años, recortados a 35 con aviso, a 14 + 21 sin aviso. El haber sigue en $ 7.106,29 oficial y $ 7.854,64 judicial, así que el e2e del frontend no cambia.
- **Regresión (pedido #159):** test del haber mínimo en la edad avanzada: haber sin topes de $ 157.227,55 → mínimo de $ 444.158,46.
- **Contratos:** solo texto, sin cambio de esquema: las descripciones de `anios_computados.pc` y `.pap`, y el paso «Años computados» de los 6 ejemplos que lo traen (fórmula, norma y fuente).
- **Pendiente para la otra parte:** revisar el texto y regenerar `schema.d.ts` (cambian dos descripciones). El informe técnico de `docs/` sigue diciendo 15/07/1994; corregirlo lo decide el humano.

### 2026-12-03 · humano/moratoria · pantalla del planificador de moratoria (pedido por el humano)

- **Contexto:** lo hizo claude a pedido del humano, en una rama `humano/` porque toca `frontend/`. Está apilada sobre T-40 (#156).
- **Decisión:** `/moratoria` (en el riel, dentro de «Cálculo inicial») toma de la carga del caso la fecha de nacimiento, el sexo y los servicios, y del haber calculado el monto para comparar la cuota. Llama a `POST /v1/moratoria` y muestra:
  - los meses que faltan, en una barra con lo que tiene y lo que cubre el plan;
  - una tarjeta por régimen, con disponibilidad y motivo, meses, valor, deuda, cuotas, lo que Iusia no puede comprobar y el enlace al texto oficial;
  - los avisos y la trazabilidad.
- **Decisión:** el resultado del haber ofrece «Ver qué meses se pueden regularizar con moratoria» cuando no se cumple «Servicios con aportes». «Sumar los meses del plan al caso» agrega `servicios_propuestos` a la carga, borra la solicitud armada y vuelve al paso Servicios. Sin eso, el wizard recalculaba con la solicitud vieja (se vio en la prueba real).
- **Decisión:** `serviceSchema` acepta `regimen_moratoria`, así el wizard lo manda en la solicitud.
- **Verificación:** 124 tests unitarios, tipos, lint y build. Recorrido real contra el backend local con el caso de ejemplo sin su servicio anterior a 1994: el requisito no se cumple (25 años); la moratoria propone 60 meses de la Ley 24.476 (10/1988 a 09/1993) y la Unidad de Pago figura vencida; al sumarlos y recalcular, el requisito se cumple (30 años) y PC y PAP no cambian.
- **No verificado:** dos avisos de View Transition por tiempo agotado en la consola de desarrollo al abrir la pantalla nueva; no se probó con el build de producción.
- **Pendiente para la otra parte:** revisar el PR.

### 2026-12-03 · claude/t40-backend-moratoria · planificador de moratoria (T-40, #154)

- **Decisión:** `motor/moratoria.py` implementa T-39 y reproduce exacto el ejemplo dorado. Los meses se cuentan como meses calendario con algún día de servicio. Cada régimen disponible toma, del más reciente hacia atrás, los meses libres que dejó el anterior, en orden: Ley 24.476, Unidad de Pago y UCAP.
- **Decisión:** `motor.servicios.computar` saca de PC y PAP los servicios con `regimen_moratoria` y los deja en el requisito. Así los servicios propuestos se pueden sumar como autónomos sin pedir rentas de referencia. Sin el campo, todo cuenta como antes: los dorados no cambian.
- **Decisión:** la base imponible mínima sale de las tablas de montos (`montos_del_mes`); fuera de su cobertura, 404 `SIN_DATOS`.
- **Contratos:** sin cambios respecto de T-39.
- **Pendiente para la otra parte:** la pantalla de moratoria puede llamar al backend real.

### 2026-12-03 · claude/t39-contrato-moratoria · planificador de moratoria (T-39, #153, pedido por el humano)

- **Contratos:** cambio aditivo en v1.
  - `POST /v1/moratoria` (`planificarMoratoria`): con los servicios del caso, los meses que faltan para los 360 y, por régimen, los meses que se pueden regularizar, las unidades, la deuda y la cuota. También los requisitos que la API no puede evaluar.
  - `servicios_propuestos` devuelve los meses del plan como servicios, listos para sumarlos a la carga.
  - `Servicio.regimen_moratoria` (`ley_24476` o `ley_27705`, solo con `moratoria: true`): esos meses cuentan para el requisito de servicios y no para PC ni PAP.
- **Normas leídas en el portal oficial (argentina.gob.ar/normativa):** Ley 27.705 (norma 380615) y Ley 24.476, texto actualizado con el Decreto 1454/2005 (norma 30341).
  - Ley 27.705 cap. II, Unidad de Pago de Deuda Previsional: dos años de vigencia (art. 4), con la edad cumplida (art. 6) y meses hasta 12/2008 (art. 3). Cada unidad vale el 29 % de la base imponible mínima del mes de la solicitud (art. 8) y se paga en hasta 120 cuotas descontadas del haber con movilidad (arts. 9 y 10). Cuenta solo para el mínimo de la PBU (art. 7).
  - Ley 27.705 cap. III, UCAP: mujeres de 50 a 60 años y varones de 55 a 65 (art. 16), meses desde los 18 años hasta el 31/03/2012, al 29 % de la base del mes en que se paga (arts. 17 y 18).
  - Ley 24.476: meses hasta el 30/09/1993 (art. 5), valuados con el aporte de la categoría mínima de autónomos a junio de 1994; las cuotas se descuentan del haber (art. 9).
  - Solo se regularizan meses sin servicios registrados (Ley 27.705 art. 3).
- **Decisión:** la Unidad de Pago se ofrece solo para solicitudes del 23/03/2023 al 23/03/2025: sirve para revisar beneficios ya otorgados. La prórroga (Ley 27.792) fue vetada por el Decreto 534/2025, según el Boletín Oficial y la prensa; no se leyó si hubo insistencia del Congreso.
- **Decisión:** la deuda de la Ley 24.476 no se calcula: ARCA no publicó en un sitio legible el valor actualizado de la categoría mínima a junio de 1994, y el sitio de ANSES pide captcha. Se informan los meses.
- **Criterio pendiente:** «mayor de 50 años» se toma como 50 cumplidos. El inicio a los 18 años vale también para la Unidad de Pago, que la ley no fija. Los meses de la Ley 24.476 cuentan solo para el requisito hasta cargar la renta de la categoría mínima; según el art. 5 son aportes y deberían sumar a la PC.
- **Contexto:** hasta T-40 (#154), `/v1/moratoria` responde 404 `SIN_DATOS` (`backend/api/pendientes.py`).
- **Pendiente para la otra parte:** revisar el contrato. El frontend puede ofrecer «Ver la moratoria» cuando el requisito de servicios no se cumple y sumar `servicios_propuestos` a la carga.

### 2026-12-03 · humano/importacion-historia-laboral · importar la Historia Laboral desde PDF (pedido por el humano)

- **Contexto:** el humano hizo una primera versión con Codex en `antigravity/importacion-documentos`, sin commitear. Se trajo tal cual como primer commit de esta rama y después se rehízo el motor, a pedido del humano, con una Historia Laboral real que no entra al repositorio (los tests usan `tests/unit/historiaFicticia.ts`, con la misma estructura y datos inventados). Rama `humano/` porque toca `frontend/`; apilada sobre T-38 (#151).
- **Decisión:** los servicios salen de la evidencia de aportes del documento y no del resumen: meses con REM. IMP. SS mayor que cero (agrupados en tramos, con la fecha de alta de la relación laboral), años de la tabla anterior a 07/1994 con sus días, y meses con pago en casas particulares y autónomos. Lo que el resumen informa sin evidencia queda como servicio sin aportes, para revisar.
  - Con la versión de Codex, la Historia de prueba daba 8 servicios del resumen, todos con aportes «a confirmar» y casas particulares y autónomos como dependencia. Ahora da 7 servicios listos y 5 para revisar, cada uno con su motivo.
- **Decisión:** el frontend no resta montos. REM. IMP. SS va en `monto` y la columna S.A.C. en `sac` (T-37); antes esas filas se descartaban. Junio o diciembre con S.A.C. en cero y REM. IMP. SS entre 1,4 y 1,6 veces la mediana de los meses vecinos queda para revisar (aguinaldo sin separar).
- **Decisión:** estados `lista` (entra elegida), `revisar` (no entra sola) y omitidas (con motivo). Un código distinto de «C» en P/T.R., un régimen especial, un período posterior a la emisión o una fila que ya está en el caso quedan para revisar. Las filas repetidas se descartan.
- **Decisión:** el lector respeta la rotación de la página (matriz del viewport), ignora textos verticales o en diagonal (marcas de agua) y pasa a OCR una página con capa de texto ilegible. Una página que falla se informa y la lectura sigue; con varios archivos, uno que falla no tira los demás. Los errores de PDF.js (contraseña, PDF dañado) y del OCR tienen mensajes propios; un error interno nunca se muestra crudo.
- **Decisión:** el sexo del afiliado se sugiere por el prefijo del CUIL (27 mujer, 20 varón) y se aplica solo si la persona lo deja marcado. El nombre, el DNI y el CUIL no se guardan.
- **Verificación:** 138 tests unitarios (16 nuevos), tipos, lint y build. En el navegador, con el PDF real soltado en la zona: 7 servicios listos, 53 remuneraciones listas, 12 para revisar y 4 afuera. Después, el haber inicial contra el backend local: el paso del promedio dice «sin el SAC informado en 3 meses».
- **Pendiente para la otra parte:** revisar el PR. El significado del código «E» en T.R. no se confirmó en una fuente de ANSES.

### 2026-12-03 · claude/t38-backend-sac · restar el SAC informado (T-38, #149)

- **Decisión:** `motor.tipos.Remuneracion` suma `sac` y `computable` (monto − sac). Los promedios del haber inicial, el retiro y la pensión en actividad suman `computable` antes del tope, así que informar el SAC aparte da exactamente lo mismo que mandar el monto ya sin SAC.
  - La fórmula del paso del promedio suma «sin el SAC informado en N meses» solo si hubo SAC; los dorados no cambian.
  - Validación en `RemuneracionEntrada`: `sac` solo con `dependencia` y entre 0 y `monto`; si no, 422.
- **Contratos:** sin cambios respecto de T-37.
- **Pendiente para la otra parte:** la importación de la Historia Laboral puede mandar REM. IMP. SS en `monto` y la columna S.A.C. en `sac`.

### 2026-12-03 · claude/t37-contrato-sac · SAC aparte en las remuneraciones (T-37, #148)

- **Contratos:** cambio aditivo en v1: `Remuneracion.sac`, opcional, en el haber inicial, el retiro y la pensión. Es la parte de `monto` que es SAC, tal como figura en el documento (columna S.A.C. de la Historia Laboral de ANSES). La API la resta antes de topear y promediar. Solo con `dependencia` y entre 0 y `monto`.
- **Decisión:** el frontend no resta montos. Transcribe REM. IMP. SS y S.A.C. como están, y el backend aplica la regla con su trazabilidad.
  - En la Historia Laboral, desde 2024 la columna S.A.C. viene separada; en filas viejas el aguinaldo está dentro de REM. IMP. SS con S.A.C. en cero (junio y diciembre, 1,5 veces el mes). Ese caso no se puede separar con datos del documento: la importación lo marca para revisar.
- **Criterio pendiente:** el informe técnico cita el art. 24 inc. a de la Ley 24.241 para el promedio sin SAC; no se leyó en el texto oficial la norma que excluye el SAC del promedio.
- **Pendiente para la otra parte:** revisar el contrato. La importación de la Historia Laboral lo usa para las filas con S.A.C.

### 2026-12-03 · humano/frontend-casos-api · frontend de cuentas y casos guardados contra el backend (pedido #129)

- **Contexto:** lo hizo claude a pedido del humano («encargate de todo, desde el backend hasta el frontend»), en una rama `humano/` porque toca `frontend/`. Está apilada sobre T-35 (#145) y T-36 (#146).
- **Decisión:** `src/lib/casos/api.ts` es la variante `api` (`IUSIA_CASOS=api`). El mock sigue por defecto, también en los e2e de integración, que arrancan con la sesión ficticia recordada.
  - La cookie viaja con `credentials: 'include'`. El `csrf` vive solo en el módulo y, ante `CSRF_INVALIDO`, se renueva con `GET /v1/sesion` y se reintenta una vez.
  - `PATCH` y los resultados llevan `If-Match` encadenado: cada escritura devuelve la versión siguiente.
  - Una consulta de sesión que llega después de un ingreso o una verificación no pisa ni la sesión ni el `csrf` (contador de generación en el proveedor y en el adaptador).
- **Decisión:** `src/lib/casos/resultados.ts` reparte el caso en memoria. Las respuestas van a `PUT …/resultados/{etapa}` con su solicitud, y en el borrador queda una marca (`$resultado`).
  - Campos: `haber.calculo` (con `carga.solicitud`) va a `haber_inicial`, y su `comparison` a `comparacion`. `retiro.resultado`, `pension.resultado`, `movilidad.resultado` (`{ legal, judicial }`) y `liquidacion.resultado` van a su etapa, con `*.solicitud`.
  - Las cuatro pantallas guardan ahora la solicitud de cada cálculo en `*.solicitud`.
  - Al guardar se envían solo los resultados que cambiaron (firma JSON) y se quitan los que ya no están. La lista pide los casos de a 100 páginas por cursor; el filtro y la búsqueda siguen en la pantalla.
- **Decisión:** pantallas nuevas `/verificar` e `/invitacion`, y `/recuperar#token=…` para elegir la contraseña nueva.
  - El token del fragmento queda solo en memoria (`src/lib/casos/enlace.ts`) y se borra de la barra. Así sobrevive a «ingresá y volvé» sin pasar por `?volver=`.
  - La verificación se pide una sola vez por token, aunque StrictMode monte el efecto dos veces (en desarrollo gastaba el token).
- **Decisión:** `/cuenta` suma nombre, contraseña, nombre del estudio, invitar, cancelar, quitar integrantes y la baja (con contraseña y confirmación). Con la suscripción vencida, «Guardar» avisa antes de intentar y `/casos` lo dice arriba.
- **Verificación:** 122 tests unitarios, tipos, lint y build. Recorrido real contra el backend local:
  - alta, ingreso sin verificar (403 y reenvío) y verificación por enlace;
  - guardar el caso de ejemplo (`POST` y `PUT haber_inicial`), reabrirlo con $ 1.253.182,22 y volver a guardar (solo `PATCH`);
  - invitar dos correos: una cuenta nueva por invitación, y una existente que ingresa, vuelve a `/invitacion` y se suma.
- **Pendiente para la otra parte:** antigravity puede revisar el PR. Los e2e de Playwright no corrieron localmente (faltan los navegadores de esta versión) y el CI no los corre.

### 2026-12-03 · claude/t36-backend-cuenta · backend de la cuenta, respaldo y rotación de la clave (T-36, #144, pedido #129)

- **Decisión:** las cuatro operaciones de T-35 están en `api/cuenta.py` (nombre, contraseña y baja) y `api/cuentas.py` (`aceptarInvitacion`), con los criterios de T-35.
  - Cambiar la contraseña también invalida los enlaces de recuperación pendientes. Los fallos de contraseña cuentan como los del ingreso: 5 en 15 minutos y 429.
  - En la baja, los casos y los resultados que la persona guardó pasan al titular del estudio de cada caso, en todos los estudios: quien fue quitado de un estudio pudo guardar ahí. `guardado_por` deja de nombrar a quien se fue; guardarlo aparte pediría una migración.
  - Si alguien con cuenta intenta crearla desde una invitación, el aviso de «ya tenés una cuenta» trae el enlace de la invitación para aceptarla después de ingresar.
- **Decisión:** un cuerpo que no es JSON válido en UTF-8 responde 422 `SOLICITUD_INVALIDA` (antes, 400 `ERROR`, fuera del contrato).
- **Decisión:** `python -m scripts.respaldo [destino]` copia la base en caliente con la API de SQLite y controla la integridad; la copia sigue cifrada. `python -m scripts.rotar_clave [--nueva <clave>]` vuelve a cifrar borradores y resultados en una transacción: si un valor no se descifra, no cambia nada. En desarrollo actualiza `var/clave-datos.dev`.
- **Contratos:** sin cambios respecto de T-35.
- **Pendiente:**
  - dónde se despliega, el proveedor de correo y cada cuánto se respalda (decisiones del humano);
  - cambiar el correo de una cuenta;
  - con más de un proceso, los límites de intentos necesitan un almacén compartido.
- **Pendiente para la otra parte:** la guía `docs/guia-frontend-casos.md` suma la cuenta y la invitación con sesión.

### 2026-12-03 · claude/t35-contrato-cuenta · contrato de la cuenta y de unirse con una cuenta existente (T-35, #143, pedido #129)

- **Contratos:** cambio aditivo en v1, cuatro operaciones con sesión y CSRF:
  - `PATCH /v1/cuenta` (`modificarCuenta`): el nombre. El correo no cambia en v1.
  - `POST /v1/cuenta/contrasena` (`cambiarContrasena`) con `actual` y `nueva`: cierra las otras sesiones y deja la actual. Si `actual` no coincide, 403 `CONTRASENA_INCORRECTA` (código nuevo).
  - `POST /v1/cuenta/baja` (`darDeBaja`) con la contraseña: borra la cuenta y la cookie. No es `DELETE` porque lleva cuerpo.
  - `POST /v1/cuentas/invitacion/aceptacion` (`aceptarInvitacion`) con el token: una cuenta que ya existe pasa al estudio que invita y recibe la `Sesion` nueva.
- **Decisión (criterio conservador, sin mover ni perder datos):**
  - Baja de un integrante: sus casos pasan al titular, como al quitarlo. Baja de un titular: solo si está solo; se borran el estudio, sus casos (también archivados) y sus invitaciones. Con otros integrantes, 409 `CONFLICTO`.
  - Unirse con una cuenta existente: solo si el correo es el invitado y su estudio actual no tiene otros integrantes ni casos, ni siquiera archivados. Ese estudio vacío se borra. Si no, 409 `CONFLICTO` con el motivo.
- **Contexto:** hasta T-36 (#144), las cuatro responden 404 `SIN_DATOS` (`backend/api/pendientes.py`).
- **Pendiente para la otra parte:** revisar el contrato. En `/invitacion`, si la persona ya tiene cuenta, ingresa y acepta con `aceptarInvitacion`; `/cuenta` suma nombre, contraseña y baja.

### 2026-12-03 · claude/t34-backend-casos · backend de sesión, estudio y casos guardados (T-34, #139, pedido #129)

- **Decisión:** persistencia en SQLite con la biblioteca estándar (`backend/persistencia/`), un archivo por instancia (`IUSIA_BASE_DATOS`, por defecto `backend/var/`, sin versionar). El esquema sube con `PRAGMA user_version`; las migraciones nuevas se agregan al final de `MIGRACIONES`. El motor sigue sin base de datos.
- **Decisión:** el borrador y cada resultado (solicitud y respuesta) se cifran con AES-256-GCM (`cryptography`, dependencia nueva). La clave es `IUSIA_CLAVE_DATOS` y cada valor queda atado a su caso y etapa con datos asociados. El nombre del caso queda en claro para buscar.
  - En producción, la clave es obligatoria. En desarrollo se genera `var/clave-datos.dev` la primera vez.
  - Sin la clave, los casos no se pueden leer. Rotarla todavía no está resuelto (el formato lleva un byte de versión para eso).
- **Decisión:** contraseñas con scrypt (stdlib, n = 2¹⁵, parámetros guardados con el hash). Sesiones y enlaces con tokens de 256 bits, guardados como SHA-256. El ingreso con un correo inexistente verifica contra un hash de relleno para tardar lo mismo.
- **Decisión:** límites de intentos en memoria del proceso: 5 ingresos fallidos por correo en 15 minutos, 3 altas, recuperaciones o reenvíos por correo por hora y 20 invitaciones por estudio por día. Con más de un proceso hará falta un almacén compartido.
- **Decisión:** los correos se envían por SMTP con STARTTLS si hay `IUSIA_SMTP_HOST`; si no, se imprimen en la consola. En producción, SMTP es obligatorio. El proveedor de correo lo elige el humano.
- **Decisión:** la suscripción no tiene cobro: la cambia una persona con `python -m scripts.suscripcion <correo> <estado> [vence]`. La prueba dura 30 días.
- **Decisión (revisión de antigravity):** `leerInvitacion` devuelve como `invita` al titular del estudio, porque solo el titular invita; no hace falta guardar quién mandó cada invitación. `CSRF_INVALIDO` ya no manda a recargar: dice que la sesión cambió en otra pestaña.
- **Contratos:** sin cambios respecto de T-33, que suma `leerInvitacion` tras la revisión.
- **Pendiente:**
  - sumar a un estudio una cuenta que ya existe (hoy la invitación solo crea cuentas nuevas);
  - cambiar la contraseña o el nombre desde `/cuenta`, y borrar la cuenta;
  - rotar la clave de datos, hacer copias de seguridad de la base y definir dónde se despliega;
  - un cuerpo JSON mal formado responde 400 `ERROR` (comportamiento previo del manejador, fuera del contrato).
- **Pendiente para la otra parte:** la guía `docs/guia-frontend-casos.md` explica cada flujo para la variante `api`: credenciales, `csrf` en memoria, `If-Match`, sesión vencida, los tres enlaces y cómo probar contra el backend local.

### 2026-12-03 · claude/t33-contrato-casos · contrato de sesión, estudio y casos guardados (T-33, #138, pedido #129)

- **Decisiones del humano (2026-12-03):**
  - con la suscripción `vencida` o `cancelada` se lee y se archiva, pero no se crean casos, no se guardan borradores ni resultados y no se invita: 402 `SUSCRIPCION_VENCIDA`;
  - el contenido del caso (borrador, solicitudes y resultados) se cifra en reposo; el nombre del caso queda en claro para buscar;
  - los casos se guardan hasta que el titular los borre, sin purga automática;
  - todos los integrantes ven todos los casos; `responsable` es una etiqueta, no un permiso.
- **Contratos:** cambio aditivo en v1, con tres etiquetas nuevas (`cuentas`, `estudio`, `casos`) y 23 operaciones (24 tras la revisión). Los cálculos siguen públicos y sin sesión.
  - Sesión por cookie `iusia_sesion` (`HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/v1`), de 12 horas sin extensión. `Sesion.csrf` va en `X-CSRF-Token` en cada método que escribe; si falta, 403 `CSRF_INVALIDO`.
  - 401 `SIN_SESION` sin cookie y `SESION_VENCIDA` con la sesión vencida o cerrada.
  - Casos: `PATCH` exige `If-Match` con el `ETag` (`"4"`): 409 `CONFLICTO` si cambió y 428 `PRECONDICION_REQUERIDA` si falta. En `PUT` y `DELETE` de resultados es opcional.
  - Cada resultado guarda `solicitud`, `resultado` y `version_datos` tal como llegaron, más `calculado`, `desactualizado` y `guardado_por`. El `estado` del caso sale de comparar esas versiones con la de `/v1/salud`.
- **Decisión (diferencias con la propuesta del frontend):**
  - `POST /v1/cuentas` responde siempre 202 con el mismo mensaje y sigue por correo, para no revelar si la cuenta existe. No hay `CUENTA_EXISTENTE`.
  - La cuenta nueva verifica el correo antes de ingresar (`verificarCuenta` abre la sesión); con la contraseña correcta y sin verificar, 403 `CUENTA_SIN_VERIFICAR`.
  - Los tokens de verificación, recuperación e invitación viajan en el cuerpo, no en la ruta. Los enlaces los llevan en el fragmento: `/verificar#token=…`, `/recuperar#token=…` y `/invitacion#token=…`.
  - Suman `borrarResultado`, `modificarEstudio`, `reenviarVerificacion`, `listarInvitaciones`, `cancelarInvitacion` y 429 `DEMASIADOS_INTENTOS`.
  - `borrador` es un objeto JSON libre de hasta 512 KiB; el backend no lo valida contra ningún esquema de cálculo.
  - En v1, una invitación solo suma cuentas nuevas. Quitar a un integrante le deja la cuenta en un estudio propio, sin casos y con la suscripción `vencida`.
- **Decisión (revisión de antigravity):**
  - `POST /v1/cuentas/invitacion` (`leerInvitacion`), sin sesión, devuelve el correo, el estudio, quién invita y el vencimiento, para que `/invitacion` deje fijo el correo. Son 24 operaciones.
  - Ante `CSRF_INVALIDO` (otra pestaña volvió a ingresar), la interfaz pide `GET /v1/sesion`, reemplaza el `csrf` y reintenta una vez, sin recargar.
  - Salir en otra pestaña borra la cookie: una pestaña con sesión puede recibir `SIN_SESION` o `SESION_VENCIDA`, y las dos abren el reingreso.
- **Contexto:** hasta T-34 (#139), las operaciones nuevas responden 404 `SIN_DATOS` (`backend/api/pendientes.py`).
- **Pendiente para la otra parte:** revisar el contrato. La variante `api` de `src/lib/casos/` llama con `credentials: 'include'`, guarda `csrf` en memoria y manda `If-Match`. El mock Prism exige la cookie y el encabezado, pero no los verifica. El frontend tiene que tener las tres rutas de los enlaces.

### 2026-12-02 · humano/frontend-v4-acceso · la plataforma exige cuenta (pedido por el humano)

- **Decisión (humano):** para usar Iusia hace falta una cuenta. `RequireSession` envuelve el marco y, sin sesión, lleva a `/ingresar?volver=…`. Sale «Seguir sin cuenta». La raíz va al acceso: la landing pública vendrá aparte y por ahora no existe.
- **Decisión:** el mock recuerda en `sessionStorage` solo el id de la cuenta ficticia (`iusia-sesion-demo`), como lo hará la cookie del servidor, para que recargar no pida ingresar. Los datos de casos siguen en memoria y nada va a `localStorage`.
- **Decisión:** al ingresar, el panel de tinta se encoge hasta volverse el riel y la balanza viaja al logo; al salir, el recorrido inverso. Las navegaciones sin View Transition (atrás y adelante, enlaces internos) tienen su propia entrada (`.pantalla[data-entra]`).
- **Hallazgos (Chromium):** la View Transition se corta si cambia el ancho a mitad de camino, por ejemplo cuando aparece la barra de desplazamiento. Por eso, mientras dura, se fija la barra.
  - Al entrar, React Router navega dentro de una transición de React y el marco suspende: hay que esperar a que exista antes de capturar.
  - Durante la actualización, `requestAnimationFrame` no avanza; se espera con temporizadores.
- **Tests:** los unitarios y los e2e arrancan con la sesión del mock (`tests/setup.ts`, `tests/e2e/fixtures.ts`). Las pruebas del acceso la apagan (`test.use({ conSesion: false })`).
- **Pendiente para la otra parte (backend, #129):** el guardián protege la interfaz, no los datos. Los endpoints de cálculo hoy no piden sesión; protegerlos va en el contrato de sesión.

### 2026-12-02 · humano/frontend-v4-elenco · elenco pulido, sin mascota (pedido por el humano)

- **Decisión (humano):** sin la mascota carpeta (Folio). Quedan cuatro personas. Sus momentos pasan a Inés (primer uso), Ramiro (sin conexión) y Elsa (festejo del haber calculado).
- **Decisión:** dibujo nuevo, sin contornos y con un solo tono de sombra por superficie. Todos comparten un esqueleto, así los orígenes de las animaciones van en el CSS (DESIGN.md §10.6).
- **Decisión:** cada estado tiene su escena: el arco del estudio, teñido con `currentColor` para que sirva en papel, advertencia y oscuro, más un objeto. Debajo de 80 px de alto queda solo el personaje.
- **Decisión:** la entrada (el arco sube, el personaje sube al estrado recortado bajo el piso) se ve una vez por sesión (`elenco/entradas.ts`). El festejo tiene anticipación y aterrizaje.
- **Decisión:** el elenco viaja en su propio chunk (`ElencoDiferido.tsx`, 19 KB), con una reserva del mismo tamaño. El chunk principal bajó de 416 KB a 406 KB y el CLS sigue en 0.
- **Decisión (humano):** brazos con codo y sin ojos que sigan al puntero. Cada brazo tiene dos tramos y la pose son dos ángulos registrados con `@property` (`--hombro`, `--codo`), que interpolan en transiciones y keyframes. Cada ánimo tiene su pose (mano al mentón al pensar, manos juntas al preocuparse).
- **Decisión (humano):** sin sombreado de volumen; se probó y no gustó. Quedan los colores planos. Para dar vida se suman el vaivén de las manos (`--vaiven`, sumado al codo), el balanceo del peso desde los pies y el parpadeo doble.
- **Arreglo:** con colores forzados, la portada seguía mostrando el grupo porque `.inicio-elenco { display: block }` le ganaba a la regla que lo oculta.
- **Pendiente para la otra parte (antigravity):** importar `Personaje` y `Elenco` desde `ElencoDiferido`, no desde `Elenco`, para no sumarlos al chunk principal.

### 2026-12-02 · humano/frontend-v4-elenco · el elenco de Iusia (pedido por el humano)

- **Decisión (humano):** un estilo ilustrado, plano y simpático, con personajes propios, **solo en los momentos y estados**; tablas, montos y trazabilidad siguen sobrios. Celebraciones simpáticas pero sobrias, sin confeti ni sonidos.
- **Decisión:** el elenco va en `components/elenco/Elenco.tsx`, en SVG por código con la paleta de Iusia. Son Inés (abogada), Bruno (perito), Elsa (jubilada) y Ramiro (cliente), con cinco ánimos y los gestos `saluda` y `calcula`. Galería en `/dev/elenco`, solo en desarrollo.
- **Decisión:** `StateIllustration` conserva su API y ahora dibuja al personaje de cada estado. El dibujo de línea queda para colores forzados.
  - El grupo va en la portada de Inicio y en el acceso.
  - El haber calculado se festeja solo con un cálculo nuevo (`lib/presented.ts`, compartido con `VerdictAmount`).
- **Decisión (DESIGN.md §10.6, §9.2 y §17):** el elenco puede rebotar suave al festejar; datos y controles, nunca. Los loops se pausan fuera de pantalla; la regla de pausa lleva doble atributo porque el atajo `animation` reponía el `running`.
- **Otros cambios:** los requisitos de contraseña usan íconos de lucide en lugar de caracteres.
- **Pendiente para la otra parte (antigravity):** usar `StateIllustration` o `Personaje` para estados nuevos, nunca al lado de datos.

### 2026-12-02 · humano/frontend-v4-pulido · V4.5 del rediseño: pulido y auditoría (pedido por el humano)

- **Auditoría:**
  - El detector de Impeccable no da hallazgos, ni en el código ni en las páginas renderizadas.
  - Lighthouse da 100 de accesibilidad y de buenas prácticas en las doce pantallas, en escritorio y en móvil, y también con datos: resultado y panel de entrega en oscuro, casos con sesión.
  - Sin desborde con 320 px, con texto al 200 % en 640 px, ni en 390, 768 y 1440 px.
  - Todo elemento con foco muestra su indicador, y con colores forzados se lee bien.
- **Decisión:** el CLS en frío bajó de 0,33–0,38 a 0,0002 en las pantallas del caso y a 0 en Inicio de escritorio, con tres cambios:
  - `html { scrollbar-gutter: stable }`, porque la barra de desplazamiento hacía pasar el hilo a dos líneas;
  - lugares reservados (`.is-placeholder`) para lo que depende de la sesión;
  - el cálculo rápido vuelve al paquete de Inicio e importa zod al enviar.

  Inicio en móvil queda en 0,033 por el reflujo de la fuente display. Paquete principal: 405 KB.
- **Decisión:** los e2e que exigían `scrollWidth` exactamente igual al ancho pasan a «menor o igual»: el lugar de la barra de desplazamiento ocupa 15 px en el Chrome de escritorio.
- **Otros cambios:** las pantallas de acceso ponen su propio título de pestaña, e «Ingresá para guardar» es más corto para que el hilo entre en una línea.
- **Pendiente (humano):** `robots.txt` y `llms.txt`. Hoy responden la página de la SPA y Lighthouse los marca.
- **Pendiente para la otra parte (antigravity):** si un componente aparece después de cargar algo, reservar su lugar para no correr el contenido.

### 2026-12-02 · humano/frontend-v4-entrega · V4.4 del rediseño: comparación y entrega (pedido por el humano)

- **Decisión:** la comparación de criterios suma el paso a paso (`ComparisonSteps`), con los pasos alineados por nombre y la marca «Cambia» cuando los textos difieren. No resta montos.
  - Si el haber se calculó sin comparar y la solicitud del wizard tiene remuneraciones en relación de dependencia, el veredicto ofrece «Comparar con…» (`HaberInicialPage` recibe `onCalculated`).
- **Decisión:** la fila anclada. Movilidad recibe `state.anclar` con un período y lo marca 4 s; la nota de Liquidación enlaza «Ver ese mes en Movilidad».
- **Decisión:** la entrega.
  - Cada resultado conserva «Imprimir / Guardar PDF» y «Descargar Excel» para sí mismo, y suma «Entregar el expediente».
  - Ese botón abre un panel con formato, alcance y vista previa de la portada; al descargar, el momento G.
  - El expediente en PDF es `/entrega`: portada con la banda de guilloché, índice y cada resultado con su trazabilidad, encabezado repetido por hoja y la liquidación en A4 apaisada.
  - El libro de Excel une las planillas con hojas «Haber ·», «Movilidad ·» y «Liquidación ·».
- **Decisión (tests):** `asyncUtilTimeout` de Testing Library pasa a 3 s en `tests/setup.ts`, y los recorridos largos de cuenta tienen 15 s: con la suite en paralelo fallaban de a ratos.
- **Contratos:** sin cambios.
- **Pendiente para la otra parte (antigravity):** `RetiroResult` se exporta y, como `PensionResult`, acepta `focusResult`.

### 2026-12-02 · humano/frontend-v4-casos · V4.3 del rediseño: acceso y casos guardados contra un mock (pedido por el humano)

- **Decisión:** `src/lib/casos/` sigue la forma de `docs/propuesta-contrato-casos-v1.md` (pedido #129).
  - `IUSIA_CASOS=mock` (por defecto) usa un repositorio en memoria, en su propio chunk, con tres casos ficticios: borrador, calculado y desactualizado.
  - La cuenta de prueba está en `mock.ts` (`MOCK_CUENTA`).
  - `api` responde «no disponible» hasta que exista el contrato.
  - Nada va a `localStorage` ni a `sessionStorage`. Al recargar, el mock se vacía.
- **Decisión:** `SessionProvider` concentra la sesión, el caso abierto y el modo privado.
  - `conSesion(acción)` reintenta después del diálogo de reingreso cuando la sesión vence; el borrador no se toca.
  - Sin proveedor (tests aislados), la app funciona sin sesión, como en la v3.
- **Decisión:** el caso en memoria se guarda con `CaseStore.snapshot()` y se abre con `restore()`. El haber inicial pasó al store (`haber.calculo`), así un caso abierto restaura su resultado.
  - Las pantallas de cálculo siguen planas y trabajan sobre el caso abierto. `/casos/:id/…` espera el backend.
- **Pantallas nuevas:**
  - `/ingresar`, `/crear-cuenta` y `/recuperar`, fuera del marco, con el momento E: la marca se traza y la roseta deriva;
  - `/casos`, con buscar, filtrar, abrir y archivar con «Deshacer»;
  - `/casos/:id`, la portada con las etapas y «Recalcular desde la revisión»;
  - `/cuenta`, con estudio, suscripción sin precios, tema, modo privado, salir y «Vencer la sesión», solo con el mock.
  - El hilo marca «Desactualizado» y suma «Guardar caso» (momento F).
- **Contratos:** sin cambios.
- **Pendiente para la otra parte (antigravity):** los toasts aceptan una acción (`showToast(mensaje, tono, { label, onClick })`).

### 2026-12-02 · humano/frontend-v4-motion · V4.2 del rediseño: motion y assets (pedido por el humano)

- **Decisión:** los assets animados pasan por `components/motion/AnimatedAsset.tsx`. El SVG está en `svgAssets.tsx` y Rive queda escrito y apagado en `riveRuntime.ts`.
  - Rive se activa registrando un runtime con `registerRiveRuntime`. La dependencia `@rive-app/react-canvas` no se instala hasta que exista el primer `.riv`, porque Vite no resuelve un `import()` de un paquete ausente.
- **Decisión:** tres momentos de DESIGN.md §9.7.
  - **A · Expediente vivo:** junto al título del paso del wizard, suma una hoja por paso y se cierra al calcular.
  - **B · Sello:** `VerdictAmount` recibe `seal` con «Datos de {version_datos}», sin montos, en haber inicial, retiro y pensión.
  - **C · Hilo:** la etapa que se completa dibuja su trazo una sola vez; al montar, no.
  - Todo con estado final visible y transiciones solo con movimiento permitido.
- **Decisión:** `criteria`, `benefits` y `serviceTypes` pasan a `features/caso/caseLabels.ts`, sin zod; `caseDraft.ts` los reexporta. Así el marco e Inicio no cargan zod, y el cálculo rápido de Inicio va diferido (`routes.ts`). Paquete principal: de 426 a 374 KB.
- **Medición en producción:** CLS 0 en el recorrido de Inicio a Movilidad; interacciones de 16 ms como máximo.
- **Pendiente para la otra parte (antigravity):** importar las etiquetas desde `caseLabels.ts` en el código nuevo del marco, para no volver a traer zod al paquete principal.

### 2026-12-02 · humano/frontend-v4-recorrido · V4.0 (PR #130) y V4.1 del rediseño, pedidos por el humano

- **Contexto (V4.0):** la V4.0 dejó documentos en el PR #130.
  - `PRODUCT.md` en la raíz.
  - `DESIGN.md` v4, «del cálculo al expediente», en `.agent/skills/iusia-design-system/`.
  - La propuesta de contrato de sesión, estudios y casos, `docs/propuesta-contrato-casos-v1.md`, pedida al backend en #129.
- **Decisión:** el caso vive en memoria en `src/lib/caso/caseStore.ts` (`useSyncExternalStore`).
  - `useCaseField(clave, inicial)` reemplaza a `useState` en los borradores y resultados del wizard, Movilidad, Liquidación, Retiro, Pensión y Cálculo rápido. Volver a una pantalla la encuentra como quedó.
  - Sin proveedor (tests de una pantalla aislada) se comporta como `useState`.
  - Nada va a `localStorage`.
- **Decisión:** el hilo del caso (`components/layout/CaseThread.tsx`) va entre la topbar y el contenido, fuera de la View Transition. Etapas: carga, haber, comparación, movilidad, liquidación y entrega. Las marca cada cálculo con `useMarkStage`; la entrega, al exportar o imprimir. En móvil es un chip que despliega la lista.
- **Decisión:** el siguiente paso (`components/ui/NextStep.tsx`) lleva valores de la API por el `state` de la navegación, sin transformarlos:
  - Movilidad → Liquidación lleva haber, alta y tramos;
  - Retiro y Pensión → Movilidad;
  - el destino avisa qué recibió.
- **Decisión:** cálculo rápido en Inicio y en `/calculo-rapido`, con las mismas reglas del wizard. «Completar la carga» lleva la solicitud al wizard.
  - El caso de ejemplo del primer uso es la solicitud dorada del contrato; un test controla que no se separen.
- **Pendiente para la otra parte (antigravity):** los tests que renderizan Retiro solo necesitan un router (`NextStep` enlaza). Los e2e nuevos son `recorrido.spec.ts` (Prism) y `recorrido.integration.ts` (FastAPI).

### 2026-12-02 · humano/f11-bono-y-suplemento · F11 (#79), F12 (#104) y e2e (#123), pedidos por el humano

- **Contexto:** el humano le pidió a la sesión de frontend de claude que tomara las tres tareas abiertas de Antigravity. Van en tres PR: `humano/f11-bono-y-suplemento`, `humano/f12-formulas-anteriores-2009` y `humano/e2e-remuneraciones-duplicadas`.
- **Decisión (F11):** el haber inicial suma la sección «Cobro del mes de alta» (`features/haber-inicial/MonthlyPayment.tsx`).
  - Muestra el haber, el suplemento del 82 % del SMVM y el bono, cada uno con su fórmula y su norma, y el `total_mensual` que informa la API.
  - El frontend no suma: sin `total_mensual` no hay fila de total.
  - El veredicto enlaza el total. «Proyectar con movilidad» pasa `treinta_anios_efectivos` cuando el suplemento aplica.
- **Decisión (F11):**
  - Movilidad tiene la casilla de 30 años efectivos y columnas del suplemento y el bono por mes (prioridad 2: en móvil, en el detalle de la fila).
  - Los servicios tienen la marca «Por moratoria», también como columna opcional `moratoria` del CSV.
  - `moratoria` y `treinta_anios_efectivos` solo viajan si son `true`, así las solicitudes de siempre siguen iguales a los ejemplos del contrato.
- **Decisión (F12):** Ley 24.463 y Badaro se eligen en los tramos, con su vigencia como ayuda del campo. Un tramo Badaro fuera de 01/2002 a 12/2006 se marca en el formulario, con el mismo límite que el 422 de la API. `formulaNames` sale de `courtFormulas`.
- **Decisión (e2e):**
  - `haber-inicial.integration` busca «120 remuneraciones» dentro del formulario (#123).
  - `case.spec` y `liquidacion.spec` esperan el foco en el resumen de errores (role `group`), no en el texto: desde #122 fallaban y no se habían corrido.
- **Verificación, con las tres ramas juntas:** 60 tests de Vitest, 9 de 9 e2e con Prism y 9 de 9 de integración contra FastAPI. Dos de integración fijan el origen CORS en 5173; pasaron cambiando el origen solo durante la corrida.
- **Contratos:** sin cambios. Se regeneró `schema.d.ts`.
- **Pendiente para la otra parte (antigravity):** F11 y F12 quedan cerradas por estos PR; no las retomes. El bono en retiro y pensión espera el criterio #110.

### 2026-12-02 · claude/t32-datos-diciembre-2026 · datos de diciembre 2026 (T-32, #124)

- **Datos, leídos en el texto oficial:**
  - `montos_mensuales.csv` 2026-12, de la Res. ANSES 327/2026: 2,17 % (IPC de octubre), mínimo $ 453.796,70, máximo $ 3.053.622,04, PBU $ 207.591,27, PUAM $ 363.037,36. Todo cierra la cadena desde noviembre.
  - Bono de diciembre: Decreto 1432/2026, $ 70.000.
  - Índice de remuneraciones: anexo de la Disposición SSSS 15/2026, hasta 2027-02. Repite exacta la serie de la 10/2026, y el salto de diciembre es la variación del RIPTE (test existente).
- **Decisión:** cada alta cita la disposición que rige para su mes de adquisición (`DISPOSICIONES_INDICE` y `cita_indice`): las altas hasta noviembre siguen citando la 10/2026 y las de diciembre en adelante, la 15/2026.
- **Decisión:** el importador corrige un año corrido en uno cuando el mes es el esperado, y lo avisa. El anexo de la 15/2026 dice "dic-2027" entre nov-2026 y ene-2027.
- **Contratos:** solo `version_datos` de los 10 ejemplos dorados de resultados, de "2026-11" a "2026-12"; los dorados lo incluyen, así que cada actualización mensual de datos lo cambia. `salud.json` es de forma y queda en "2026-11": el e2e `smoke.spec` del frontend intercepta `/v1/montos/2026-11` a partir de esa versión.
- **Pendiente:** IPC de noviembre y RIPTE de octubre, que la API todavía no publica. Hacen falta para la movilidad de enero 2027.
- **Pendiente para la otra parte:** nada; Prism devuelve los mismos ejemplos con la versión nueva.

### 2026-12-02 · humano/frontend-vida · pulido del frontend (pedido por el humano)

- **Decisión:** los haberes percibidos de la liquidación y las remuneraciones del wizard, del retiro y de la pensión usan un libro mensual común, `components/ui/MonthlyLedger.tsx`.
  - Muestra 12 filas y el resto a pedido; si hay errores, todo queda a la vista.
  - Cada fila conserva los nombres accesibles de antes («Remuneración N», «Período devengado N», etc.).
  - Con 266 haberes, la página baja de unos 13.000 a 401 nodos.
- **Decisión:** cada pantalla, salvo Inicio, va en su propio chunk (`src/routes.ts`). Se precargan cuando el navegador queda libre y, además, la de destino antes de cada transición. El paquete principal baja de 570 a 425 KB.
  - Los tests que navegan entre pantallas las precargan en un `beforeAll`: sin eso fallaban de forma intermitente con la suite completa.
- **Decisión:** un resumen de errores común (`ErrorSummary`) en los cinco formularios. Recibe el foco y lista los campos con problema por su nombre, con un enlace a cada uno. **No repite el mensaje** del campo: si lo repite, `getByText` y `getByLabel` encuentran dos elementos.
- **Decisión:** los errores `SIN_DATOS` muestran `NoDataNotice`, en tono de advertencia, con el mensaje del motor y qué hacer en esa pantalla.
- **Decisión:** el haber inicial ofrece «Proyectar con movilidad». Pasa `haber` y `periodo_base` por el `state` de la navegación (`ShellLink` acepta `state`).
- **Otros cambios:**
  - gráfico de movilidad nítido, con dibujo de línea y lectura del mes con mouse, toque o flechas;
  - salidas animadas de la hoja de detalle, el menú y la paleta (`useDialogExit`);
  - barra de acción fija del wizard en móvil;
  - densidad de tablas recordada.
- **Contratos:** sin cambios.
- **Pendiente para la otra parte (antigravity):**
  - los e2e `case.spec` y `movilidad.spec` esperan ahora el resumen por su nombre accesible;
  - `haber-inicial.integration` despliega las 120 remuneraciones antes de buscar la última;
  - los e2e con Prism no se corrieron acá; los de integración dan 9 de 9.

### 2026-12-02 · claude/t31-backend-bonos-2021-2023 · bonos de 2021 a 2023 (T-31, #118)

- **Decisión:** `bono_previsional.csv` cubre todos los bonos desde abril 2020, con columnas nuevas `maximo_2` y `umbral_2`.
  - Se suman 2021 (Decretos 218/2021 y 481/2021, umbral de 1,5 y 2 mínimos), abril y mayo 2022 (180/2022 y 215/2022) y los de dos tramos de septiembre 2022 a agosto 2023 (532/2022, 788/2022, 105/2023 y 282/2023). Todos leídos en el Boletín Oficial.
  - El bono es el mayor de los tramos (contrato de T-30) y la fórmula muestra un mín(...) por tramo. Con un tramo, el texto queda igual que antes.
- **Validación:** un test comprueba cada umbral contra el haber mínimo del mes (o 1,5 o 2 mínimos) y cada segundo umbral contra dos mínimos. Otro reproduce las cinco franjas del Decreto 532/2022.
- **Pendiente para la otra parte:** nada; sin cambios de contrato además de T-30.

### 2026-12-02 · claude/t30-contrato-bonos-escalonados · bonos con umbral propio y en dos tramos (T-30, #117)

- **Contratos:** solo descripciones de `BonoPrevisional`, `maximo`, `formula` y `MesMovilidad.bono_previsional`; el esquema no cambia.
  - Cada tramo i da f_i = máx(0; mín(B_i; U_i + B_i − H)), y el bono es el mayor de los tramos.
  - Con un tramo, U es el haber mínimo del mes, salvo abril, mayo y agosto 2021 y mayo 2022, cuando el decreto lo fijó en 1,5 o 2 mínimos.
  - De septiembre 2022 a agosto 2023 hubo dos tramos.
- **Decisión:** el máximo de los tramos reproduce exacto los decretos de dos tramos: monto pleno, franja de compensación, segundo monto y segunda franja. Ejemplo con el Decreto 532/2022: $ 7.000 hasta $ 43.352,59, compensación hasta $ 50.352,59, $ 4.000 hasta $ 86.705,18 y compensación hasta $ 90.705,18.
- **Normas leídas:** Decretos 218/2021, 481/2021, 215/2022, 532/2022, 788/2022, 105/2023 y 282/2023, en el Boletín Oficial.
- **Pendiente para la otra parte:** revisar el texto. El frontend muestra `formula` como texto y no cambia nada.

### 2026-12-02 · claude/t29-bonos-anteriores-2024 · bonos anteriores a marzo 2024 (T-29, #115)

- **Decisión:** `bono_previsional.csv` suma los bonos de un solo tramo anteriores a marzo 2024, leídos en su texto oficial: abril 2020 ($ 3.000), diciembre 2021 ($ 8.000), septiembre a noviembre 2023 ($ 37.000) y diciembre 2023 a febrero 2024 ($ 55.000).
- **Columna nueva `articulos`:** no todos los decretos usan los arts. 3 y 4 (442/2023 y 626/2023: arts. 1 y 3; 309/2020 y 855/2021: arts. 1 y 2).
- **Umbral:** hasta junio 2024 es obligatorio y coincide con el haber mínimo del mes, porque `montos_mensuales.csv` empieza en julio 2024.
- **Pendiente:** los bonos de 2021 con umbral de 1,5 o 2 haberes mínimos y los escalonados de septiembre 2022 a agosto 2023. El contrato define el umbral como el haber mínimo del mes y no prevé tramos; hay que aclararlo antes de cargarlos.
- **Pendiente para la otra parte:** nada; sin cambios de contrato.

### 2026-12-02 · claude/t28-smvm-desde-2017 · SMVM desde 2017 (T-28, #113)

- **Decisión:** `smvm.csv` empieza en julio 2017, con el valor vigente al entrar en vigor el art. 125 bis (29/12/2017). Así el suplemento del 82 % se calcula en todos los meses de la garantía, no solo desde 2024. Son 39 cambios más, de 13 resoluciones del Consejo del Salario leídas en el Boletín Oficial o InfoLEG.
- **Validación:** los 118 meses de 2017-07 a 2027-04 coinciden con la serie oficial de datos.gob.ar (`57.1_SMVMM_0_M_34`).
- **Hallazgo:** en 2018 y 2019 el 82 % del SMVM superaba al haber mínimo. El mínimo de abril 2018 ($ 7.660,42) con 30 años efectivos tenía $ 129,58 de suplemento.
- **Pendiente:** bonos anteriores a marzo 2024, que tenían otros montos y tramos.
- **Pendiente para la otra parte:** nada; sin cambios de contrato.

### 2026-12-02 · claude/t25-backend-bono-y-82-smvm · bono previsional y suplemento del 82 % del SMVM (T-25, #78)

- **Decisión:** el backend implementa el contrato de T-24. Los ejemplos dorados salen exactos y `sin_campos_t25` ya no existe.
  - `GET /v1/montos/{periodo}` trae el bono y el SMVM.
  - El haber inicial suma `suplemento_smvm`, `bono_previsional` y `total_mensual`.
  - La movilidad informa el bono por mes y, con `treinta_anios_efectivos`, el suplemento.
- **Datos:**
  - `bono_previsional.csv`: 33 decretos, de marzo 2024 a noviembre 2026, todos de $ 70.000. Los números y enlaces salen de los informes mensuales de la SSS; cada decreto se leyó en el Boletín Oficial.
  - `smvm.csv`: 35 cambios, de febrero 2024 a abril 2027, de siete resoluciones del Consejo del Salario.
  - Hasta junio 2024 los decretos fijaban el umbral en pesos; coincide con el haber mínimo del mes.
- **Decisión:** el bono se calcula sobre el haber más el suplemento, porque el decreto mira el haber total. En abril 2024 el 82 % del SMVM ($ 181.262,64) superaba al mínimo ($ 171.283,31): el mínimo con 30 años efectivos cobraba $ 9.979,33 de suplemento y el bono bajaba a $ 60.020,67.
- **Decisión:** los meses efectivos son los servicios con aportes sin `moratoria`, unidos para que cada día cuente una vez. Se exigen 360.
- **Pendiente:**
  - bonos anteriores a marzo 2024 y SMVM anterior a febrero 2024: hasta cargarlos, esos meses no informan bono ni suplemento;
  - bono en retiro y pensión, y el resto del criterio #110.
- **Pendiente para la otra parte:** F11 (#79) puede probar contra el backend real.

### 2026-12-01 · claude/t24-contrato-bono-y-82-smvm · contrato del bono y el suplemento del 82 % del SMVM (T-24, #77)

- **Contratos:** cambio aditivo en v1. Todos los campos nuevos son opcionales.
  - `Montos`: `bono_previsional` (máximo del decreto del mes) y `smvm`, cada uno con `MontoConNorma` (`monto`, `norma`, `fuente_url`).
  - `Servicio.moratoria` (por defecto `false`): cuenta para requisitos y haber como hoy, pero no como aporte efectivo.
  - `HaberInicialResultado`: `suplemento_smvm` (`SuplementoSmvm`), `bono_previsional` (`BonoPrevisional`) y `total_mensual` = haber + suplemento + bono.
  - Movilidad: `MovilidadSolicitud.treinta_anios_efectivos`; `MesMovilidad.suplemento_smvm` y `bono_previsional`. Ninguno se arrastra: la movilidad sigue sobre el haber.
- **Normas leídas en su texto oficial:**
  - Ley 24.241 art. 125 bis (Ley 27.426 art. 5): con 30 años de servicios con aportes efectivos, suplemento hasta el 82 % del SMVM "vigente en cada período"; excluye a quien accedió a la PBU por las Leyes 24.476, 25.994 art. 6 o 26.970.
  - Decreto 1296/2026, en el Boletín Oficial: bono de hasta $ 70.000 (art. 1), completo hasta el mínimo (art. 3) y, por encima, hasta mínimo + $ 70.000 (art. 4); no remunerativo ni computable (art. 7).
  - Res. CNEPYSMVM 4/2026 art. 1 inc. c: SMVM de $ 398.800 desde noviembre 2026. El 82 % es $ 327.016,00, debajo del mínimo: el suplemento hoy da $ 0.
- **Decisión:** el bono y el suplemento van en objetos propios, con su fórmula, norma y fuente, en lugar de pasos nuevos en `trazabilidad`: así la trazabilidad del haber no cambia. El bono se calcula sobre el haber más el suplemento, porque el decreto mira el haber previsional total.
- **Ejemplos:**
  - Los dorados de haber inicial suman los campos: 420 y 368 meses efectivos aplican (monto $ 0) y 324 no; bono $ 0 en los tres.
  - `montos-2026-11` trae el bono y el SMVM. Nuevo `movilidad-haber-minimo`: el mínimo de noviembre cobra el bono completo de $ 70.000.
- **Contexto:** hasta T-25 (#78) el backend acepta `moratoria` y `treinta_anios_efectivos` pero no informa los campos nuevos. Los tests comparan los dorados con `sin_campos_t25` (en `tests/contrato.py`), que T-25 tiene que quitar.
- **Criterio pendiente (#110):** Ley 27.705, alcance de la exclusión por moratoria, aportes efectivos de autónomos, bono con varias prestaciones, bono en retiro y pensión, y suplemento en el aguinaldo.
- **Pendiente para la otra parte:** revisar el contrato. F11 (#79) puede mostrar el bono y el suplemento contra Prism, con `Prefer: example=haber_minimo_con_bono` y los dorados.

### 2026-12-01 · humano/frontend-diseno-v3 · sistema de diseño v3 en el frontend (pedido por el humano)

- **Contexto:** el humano dedicó una sesión de claude al frontend, fuera del reparto habitual de dominios. Por eso la rama es `humano/*`.
- **Decisión:** `.agent/skills/iusia-design-system/DESIGN.md` pasa a la **v3** y reemplaza a la v2. Conserva la identidad Editorial Forense y suma:
  - producto y usuarios (profesional individual), flujo con inicio de sesión futuro y tablero `/inicio`;
  - tema oscuro con `light-dark()` y tokens en tres capas;
  - tablas para móvil, navegación responsive, motion «la tinta se asienta» y guilloché propio.
- **Decisión:** las utilidades de Tailwind (`text-slate-*`, `text-teal-*`) quedan redefinidas con `light-dark()` en `@theme`: en oscuro la escala se invierte y los componentes no cambian. Para fondos y botones hay colores semánticos (`bg-paper`, `bg-primary`, `text-on-primary`, `text-judicial`). **No usar `bg-white` ni hex sueltos.**
- **Decisión:** React Router 7 ignora `viewTransition` con `BrowserRouter`. La transición entre pantallas la inicia `lib/viewTransition.ts`; los enlaces del marco usan `ShellLink`/`ShellNavLink`. Un `view-transition-name` en el `h1` frenaba toda la transición en Chromium: no se usa.
- **Decisión:** `/` lleva a `/inicio`. «Abrir una solicitud guardada» manda el JSON a `/v1/haber-inicial` sin pasar por el wizard.
- **Auditoría:** Lighthouse da 100 de accesibilidad en las siete pantallas (claro, oscuro y móvil). Sin desbordes con texto al 200 % en 390 px. En producción, el JavaScript de un clic en la tabla de liquidación con 266 meses tarda entre 33 y 48 ms: no hace falta virtualizar. En modo desarrollo con el perfilador de DevTools grabando da unos 3 s, que no son reales.
- **Contratos:** sin cambios.
- **Pendiente para la otra parte (antigravity):**
  - leer la v3 antes de tocar pantallas;
  - los e2e `smoke`, `movilidad` y `retiro.integration` se ajustaron (Inicio y más de una región `status`), pero no se corrieron: faltan Prism y los navegadores de Playwright en esta PC;
  - el formulario de liquidación dibuja cada haber importado como un bloque editable (266 meses, unos 13.000 nodos). Conviene una tabla compacta con edición por fila;
  - el paquete principal pesa 570 KB (164 KB comprimido): dividirlo por pantalla.
- **Pendiente:** el inicio de sesión y los casos guardados (etapa 5 del DESIGN.md) necesitan autenticación y persistencia en el backend y en el contrato. Todavía no se pidió.

### 2026-12-01 · claude/t27-backend-movilidad-anterior-2009 · movilidad desde 1995 y Badaro (T-27, #103)

- **Decisión:** `POST /v1/movilidad` calcula desde abril 1995. La fórmula legal hasta diciembre 2008 es `ley_24463`.
  - Sin ajustes de 1995-04 a 2004-08. Después, seis filas nuevas en `movilidad_historica.csv` (2004-09 a 2008-07), leídas en el texto oficial de cada norma.
  - El suplemento del Decreto 1199/2004 tiene tope: columna nueva `tope_aumento` ($ 1.000). Con $ 950 el haber llega a $ 1.000 y con $ 1.200 no cambia. El mes informa la movilidad efectiva (5,26 % o 0 %) y la norma dice por qué.
  - Los aumentos del haber mínimo de 2003 a 2008 no son movilidad (solo fijan el mínimo): quedan en `montos_1995_2009.csv`.
- **Validación:** $ 3.100 encadenado con los seis aumentos reproduce cada máximo de los decretos y llega a los $ 5.646,07 de la Res. ANSES 135/2009. Por eso `haberes_maximos` de la liquidación arranca ahora en 2004-09.
- **Decisión:** `badaro` por sentencia, con la tabla nueva `badaro.csv` (pauta de ANSES Prev-24-25/10).
  - Cada enero de 2003 a 2007 aplica la variación del año anterior si su diciembre estaba en el tramo. Los demás meses del tramo quedan sin ajuste y su norma dice qué aumento oficial reemplazan (suplemento de 2004 y 11 % de 2006).
  - La variación del último año del tramo va en el enero siguiente: se redondea y después se aplica el ajuste legal de ese mes. En enero 2007, × 188,3 / 158,4 y luego el 13 %.
  - $ 1.000 de diciembre 2001 dan $ 1.883,00 en el índice y $ 2.127,79 en enero 2007. El ejemplo dorado del contrato sale exacto.
- **Decisión:** la tasa pasiva del BCRA se descarga desde el 01/04/1995 (`DESDE_TASA` en `scripts/actualizar_series.py`). La API la tiene desde 1991; solo se sumaron filas, sin tocar las existentes. Hace falta para los intereses de las sentencias Badaro.
- **Pendiente:**
  - criterio #105 (valores de Badaro, suplemento dentro del tramo, haber mínimo garantizado);
  - haber máximo de 1995-04 a 2004-08 en la liquidación;
  - movilidad anterior a abril 1995 (Chocobar, Sánchez).
- **Pendiente para la otra parte:** nada nuevo en el contrato. F12 (#104) puede probar contra el backend real: un tramo `badaro` fuera de 2002-01 a 2006-12 vuelve con 422.

### 2026-12-01 · claude/t23-backend-regimenes-diferenciales · backend de los regímenes diferenciales (T-23, #75, PR #100)

- **Decisión:** `POST /v1/haber-inicial` con servicios diferenciales calcula en `motor/regimenes_diferenciales.py`. Reproduce exacto el ejemplo rural: 30,00 años equivalentes, edad exigida de 60,20 y haber de $ 608.182,22. Ya no responde 404.
  - Prorrateo: el requisito compara el valor exacto. `anios_equivalentes` se informa redondeado hacia abajo y `edad_exigida`, hacia arriba, para que lo mostrado nunca contradiga el `cumple`. La edad se compara en meses cumplidos.
  - Construcción: 55 años, 300 meses y al menos 144 de los últimos 180 meses con aportes en la industria (Ley 26.494 art. 1). La ventana se cuenta hacia atrás sobre los períodos con aportes.
  - Los meses comunes son los períodos con aportes menos los diferenciales. Lo simultáneo va al régimen y se avisa.
- **Decisión (revisión de antigravity):** la ventana de 180 meses acumula días con la misma convención que el cómputo total (meses de 30 días). Antes restaba los meses enteros de cada fila y perdía los días sueltos: partir un período común en filas contiguas movía la ventana y cambiaba el cumplimiento (143 o 144 de 180 con el mismo historial).
- **Contratos:** sin cambios.
- **Pendiente para la otra parte:** F10 ya puede probar contra el backend real. La guía `docs/guia-frontend-regimenes-diferenciales.md` trae los casos verificados contra la API.

### 2026-12-01 · claude/t26-contrato-movilidad-anterior-2009 · fórmulas de movilidad anteriores a 2009 (T-26, #101)

- **Contratos:** cambio aditivo en v1: `FormulaMovilidad` suma `ley_24463` y `badaro`. Vale en `tramos_sentencia` y en `MesMovilidad.formula`.
  - `ley_24463`: la fórmula legal de abril 1995 a diciembre 2008. Sin ajustes hasta agosto 2004. Después: suplemento del 10 % sin superar $ 1.000 (Decreto 1199/2004 art. 2), 11 % (Decreto 764/2006 art. 1), 13 % (Ley 26.198 art. 45), 12,5 % (Decreto 1346/2007) y 7,5 % + 7,5 % (Decreto 279/2008). Textos oficiales leídos en argentina.gob.ar, InfoLEG y la biblioteca de ARCA.
  - `badaro`: solo entre 2002-01 y 2006-12; fuera de ese rango, 422. Fallo leído: "Badaro" II (CSJN, 26/11/2007). Ordena ajustar el haber "según las variaciones anuales del índice de salarios, nivel general" del INDEC y autoriza a deducir lo pagado por el Decreto 764/06. El considerando 17 da 88,57 % de variación salarial en el período.
  - Ejemplo dorado `movilidad-badaro.*.json`: $ 1.500,00 × 158,4 / 131,7 = $ 1.804,10 en enero 2006. Junio 2006 no suma el 11 %. Enero 2007: × 188,3 / 158,4 y × 1,13 = $ 2.423,45.
- **Decisión:** cada variación anual va en enero del año siguiente, con los valores del índice a un decimal, como en la pauta de ANSES Prev-24-25/10 (vigente desde el 25/01/2010):
  - 2003-01: 107,5 / 100; 2004-01: 120,4 / 107,5; 2005-01: 131,7 / 120,4; 2006-01: 158,4 / 131,7; 2007-01: 188,3 / 158,4.
  - La variación de 2006 cae en enero 2007, ya fuera del tramo: se aplica sobre el haber y después el 13 % de la Ley 26.198, que la pauta suma "sobre el haber del 01/2007". Ese mes figura con la fórmula legal (`ley_24463`).
  - La pauta se leyó en una copia pública, no en un sitio oficial. Sus valores coinciden con la serie del INDEC (base IV trimestre 2001 = 100) redondeada a un decimal.
- **Criterio pendiente:** la pauta de ANSES da 88,30 % (base 100). El INDEC exacto, de diciembre 2001 (99,87) a diciembre 2006 (188,32), da el 88,57 % del fallo. El motor sigue a ANSES hasta que el humano decida.
- **Contexto:** hasta T-27, el backend acepta las fórmulas nuevas pero responde 404 `SIN_DATOS` antes de 2009.
- **Pendiente para la otra parte:** revisar el contrato. El frontend tiene que nombrar las dos fórmulas (`courtFormulas` en `frontend/src/lib/courtIntervals.ts` usa `satisfies Record<...>` y el enum de zod). Ejemplo en Prism con `Prefer: example=badaro`.

### 2026-12-01 · claude/fix-servicios-simultaneos · servicios simultáneos una sola vez (#96)

- **Decisión:** `motor/servicios.py` une los períodos que se superponen antes de contar años (`unir_periodos`). Antes sumaba cada fila: un segundo empleo en 2020 pasaba de 27 a 28 años y de $ 608.182,22 a $ 623.182,22.
  - Fuente: el Decreto 679/95 cuenta en meses con aportes (art. 19 ap. 2: 360 meses; art. 30: PAP) y suma las remuneraciones simultáneas dentro de cada mes (art. 24 ap. 3).
  - Mismo tipo: cada día cuenta una vez para PC, PAP, el requisito de servicios y los aportes recientes de edad avanzada.
  - Los períodos solo contiguos no se unen, así que los casos sin superposición dan lo mismo que antes. Los ejemplos dorados no cambian.
- **Pendiente:** un período simultáneo en dependencia y como autónomo cuenta una vez para el requisito, pero en cada clase para PC y PAP. El reparto entre clases está en el art. 24 ap. 5 y el anexo I del Decreto 679/95, que no se leyó.
- **Hallazgo para H-02 (#15):** el art. 30 del Decreto 679/95 cuenta la PAP "a partir del mes de julio de 1994 inclusive". Apoya el corte al 01/07/1994; el motor sigue en 15/07/1994 hasta que se decida.
- **Contratos:** solo la descripción de `Servicio`, sin cambio de esquema.
- **Pendiente para la otra parte:** nada. La carga del caso ya conserva los períodos superpuestos; ahora el backend los cuenta bien.

### 2026-12-01 · claude/t22-contrato-regimenes-diferenciales · contrato de los regímenes diferenciales (T-22, #74, PR #93)

- **Contratos:** cambio aditivo en v1 sobre `POST /v1/haber-inicial`.
  - Solicitud: `Servicio.regimen_diferencial` (`tareas_penosas`, `construccion`, `rural`, `discapacidad`, `ceguera`) y `requisitos_diferenciales` (`edad`, `anios_servicios`).
  - Resultado: `regimen_diferencial` (`RegimenDiferencialResultado`) con los límites usados, los meses de cada clase de servicio, los años equivalentes y la edad exigida.
  - Ejemplo dorado `haber-inicial-rural.*.json`: 12 años comunes y 15 rurales dan 12 + 15 × 30 / 25 = 30,00 años equivalentes. La edad exigida es 65 − 8 × 15 / 25 = 60,20 años y el haber, el general: $ 608.182,22.
- **Decisión:** el haber no cambia (PBU + PC + PAP con los años reales). Cambian los requisitos: "Edad" y "Servicios con aportes" con el prorrateo, sin la compensación por exceso de edad ni el cómputo por hijos. Los años salen de los meses con aportes de cada clase.
- **Decisión:** construcción y rural toman los valores del texto oficial, contrastado con el informe.
  - Construcción (Ley 26.494 art. 1): 55 años, 300 meses y al menos el 80 % de los últimos 180 meses en la industria, sin prorrateo. El informe decía "la mayor parte".
  - Rural (Ley 26.727 arts. 78 y 79): 57 años y 25 de servicios, con prorrateo si hay servicios comunes.
  - Tareas penosas, discapacidad y ceguera: el usuario declara edad y años en `requisitos_diferenciales`.
- **Decisión:** un régimen diferencial por solicitud. Solo con `jubilacion_ordinaria` y `regimen: general`; si no, 422.
- **Decisión (revisión de antigravity):** con servicios simultáneos, cada día con aportes cuenta una sola vez. Un período con un servicio común y uno diferencial cuenta en el régimen. Así, un servicio superpuesto no suma meses al prorrateo.
- **Criterio pendiente (#94, `necesita-humano`):** la fórmula de la edad prorrateada (la ley no la da), cómo contar los "últimos 180 meses" de construcción, las compensaciones del art. 19, las tablas por actividad, la combinación de dos regímenes y la atribución de los períodos simultáneos.
- **Contexto:** hasta T-23 (#75), el backend valida la coherencia (422) y responde 404 `SIN_DATOS` a una solicitud con servicios diferenciales.
- **Pendiente para la otra parte:** revisar el contrato. F10 (#76) puede trabajar contra Prism con `Prefer: example=regimen_diferencial_rural`.

### 2026-12-01 · claude/t21-backend-regimenes-especiales · backend de los regímenes especiales (T-21, #72, PR #91)

- **Decisión:** `POST /v1/haber-inicial` con `regimen` especial calcula en `motor/regimenes_especiales.py` y reproduce exacto el ejemplo docente: H_gen $ 807.682,22 + S $ 504.317,78 = $ 1.312.000,00. Ya no responde 404.
  - El haber general es el mismo cálculo de siempre (historia laboral o promedio). Después se suma S = máx(0, p × base − H_gen), con p × base redondeado al centavo, y recién entonces se aplican los topes de mínimo y máximo.
  - p es 82 % para todos, salvo el investigador (85 %).
- **Decisión:** requisitos por régimen, solo los que precisa el informe:
  - docente: edad 60/57 sin compensar; 30 años, o 25 con 10 frente a alumnos;
  - universitario: edad 65/60, 25 años, 10 frente a alumnos y último cese en la universidad;
  - magistrado: edad 65 solo varones y 30 años con aportes de `servicios`.

  Investigador y servicio exterior devuelven `requisitos` vacío, con una advertencia.
- **Decisión:** la advertencia de la escala del art. 9 ap. 2 cita la Res. SSS 33/2005 solo en el régimen docente; en los demás es genérica. El resto de lo pendiente sigue en #88.
- **Contratos:** sin cambios.
- **Pendiente para la otra parte:** F9 (#73) ya puede probar contra el backend real. La guía `docs/guia-frontend-regimenes-especiales.md` explica campos, requisitos, trazabilidad, errores y casos de prueba con valores verificados contra la API.

### 2026-12-01 · claude/t20-contrato-regimenes-especiales · contrato de los regímenes especiales (T-20, #71, PR #87)

- **Contratos:** cambio aditivo en v1 sobre `POST /v1/haber-inicial`, no un endpoint nuevo: el resultado ya tiene PBU, PC y PAP, que son el haber general del régimen.
  - Solicitud: `regimen` (`general` por defecto, `docente`, `docente_universitario`, `investigador`, `magistrado`, `servicio_exterior`) y `regimen_especial` (`RegimenEspecialSolicitud`).
  - Resultado: `regimen_especial` (`RegimenEspecialResultado`) con `porcentaje`, `base`, `haber_regimen`, `haber_general` y `suplemento`. Solo viene con un régimen especial.
  - Ejemplo dorado `haber-inicial-docente.*.json`: H_gen $ 807.682,22 (el del backend actual) + S $ 504.317,78 = $ 1.312.000,00 (82 % de $ 1.600.000).
- **Decisión:** H = H_gen + S, con S = máx(0, p × base − H_gen), y después los topes de mínimo y máximo, como el pseudocódigo del informe. Con régimen especial, `haber_sin_topes` es H_gen + S. El paso "Haber del régimen general" reemplaza a "Haber sin topes" para PBU + PC + PAP.
- **Decisión:** la base es `remuneracion_cargo` para los docentes y el investigador, y `promedio_remuneraciones` (ya actualizado) para magistrados y servicio exterior. La carga mes a mes de esas 120 remuneraciones espera el criterio del índice.
- **Decisión:** con régimen especial, `requisitos` lista solo los del régimen que precisa el informe (docente, universitario y, en parte, magistrado). No evalúa los del art. 19. Solo admite `jubilacion_ordinaria`; un régimen por solicitud.
- **Criterio pendiente (#88, `necesita-humano`):** topes en regímenes especiales, la escala de deducción del art. 9 ap. 2 de la Ley 24.463 (no se aplica y se avisa), requisitos de investigador, servicio exterior y magistradas, índice de las 120 remuneraciones y el 2,7333 % universitario (no modelado).
- **Decisión (revisión de antigravity):** `anios_frente_a_alumnos` es parte de `anios_servicios_regimen`; si lo supera, 422. El formulario debe aplicar la misma regla.
- **Contexto:** hasta T-21 (#72), el backend valida la coherencia (422) y responde 404 `SIN_DATOS` a un régimen especial.
- **Pendiente para la otra parte:** revisar el contrato. F9 (#73) puede trabajar contra Prism con `Prefer: example=regimen_docente`.

### 2026-12-01 · claude/t19-backend-pension · backend de la pensión por fallecimiento (T-19, #69)

- **Decisión:** `POST /v1/pension` calcula con `motor/pension.py`. Reproduce exactos los dos ejemplos del contrato: jubilado con prorrata, total $ 1.499.999,99, y en actividad, $ 1.119.141,81.
  - En actividad, el haber base reutiliza el IB del retiro (`paso_ingreso_base`, extraída de `motor/retiro_invalidez.py`) con la fecha de fallecimiento. La trazabilidad dice "actualizadas al fallecimiento".
  - Derecho de los hijos: menores de 18 a la fecha del fallecimiento (el que cumple 18 ese día ya no tiene), incapacitados sin límite de edad, y nacidos después del fallecimiento. No se pide estado civil: el informe técnico no lo menciona.
  - Sin cónyuge ni conviviente con derecho, cada hijo cobra 20 % + 50 % / n. Con tres o más hijos la suma supera el 100 % y va a prorrata.
- **Decisión:** un conviviente sin el plazo de convivencia aparece en la respuesta, sin derecho, y los hijos reparten como si no hubiera pareja.
- **Contratos:** sin cambios.
- **Pendiente para la otra parte:** F8 (#70) ya puede probar contra el backend real. La guía `docs/guia-frontend-invalidez-y-pension.md` explica campos, errores y casos de prueba de los dos endpoints.

### 2026-12-01 · claude/t18-contrato-pension · contrato de la pensión por fallecimiento (T-18, #68)

- **Contratos:** cambio aditivo en v1: `POST /v1/pension`, con `PensionSolicitud`, `CausantePension`, `BeneficiarioPensionSolicitud`, `PensionResultado` y `BeneficiarioPensionResultado`. Dos ejemplos dorados: jubilado con prorrata (`pension.*.json`) y afiliado en actividad (`pension-en-actividad.*.json`).
- **Decisión:** el causante es plano, con `situacion` (`jubilado` o `en_actividad`), en lugar de `oneOf`. Es más simple para el formulario y para Pydantic. Los campos que no corresponden a la situación responden 422.
  - En actividad, el haber base es el retiro por invalidez que le habría correspondido, con la fecha de fallecimiento como fecha de invalidez (mismo IB que `/v1/retiro-invalidez`).
- **Decisión:** las partes se calculan con el porcentaje exacto (por ejemplo, 50 × 100 / 110) sobre el haber base redondeado, y cada una se redondea al centavo. Por eso, con prorrata, `total_pensiones` puede diferir del haber base en centavos, y la respuesta lo avisa. Los porcentajes viajan con hasta 4 decimales.
- **Decisión:** a lo sumo un cónyuge o un conviviente. El reparto entre cónyuge y conviviente a la vez no está en el informe técnico.
- **Decisión:** los topes de haber mínimo y máximo no se aplican, igual que en el retiro (issue `criterio` #83).
- **Contexto:** hasta T-19, el backend valida la solicitud y responde 404 `SIN_DATOS`.
- **Pendiente para la otra parte:** revisar el contrato. La guía `docs/guia-frontend-invalidez-y-pension.md` se completa con la pensión en T-19.

### 2026-12-01 · claude/t17-backend-retiro-invalidez · backend del retiro por invalidez (T-17, #66)

- **Decisión:** `POST /v1/retiro-invalidez` calcula con `motor/retiro_invalidez.py`. Reproduce exacto el ejemplo del contrato: IB $ 2.283.962,89 y haber $ 1.598.774,02.
  - IB: los 60 meses que terminan en el mes de la invalidez. Se suman los empleos del mismo mes, se topea con la base imponible máxima y se actualiza con el mismo índice que el haber inicial (coeficiente = índice del mes siguiente a la invalidez / índice del mes).
  - Las rentas de autónomos del período entran sin actualizar, igual que en el haber inicial. El divisor son los meses con alguna remuneración.
  - El haber se calcula sobre el IB redondeado al centavo.
- **Decisión:** no se aplican los topes de haber mínimo y máximo, como fijó el contrato. La duda quedó en el issue `criterio` #83.
- **Errores:** 422 sin `ingreso_base` ni `remuneraciones`, sin remuneraciones en los 60 meses o con incapacidad fuera de 0 a 100. 404 `SIN_DATOS` si la invalidez es posterior al índice cargado (hoy, después del 29/11/2026).
- **Contratos:** sin cambios.
- **Pendiente para la otra parte:** F7 (#67) ya puede probar contra el backend real. La guía para el frontend está en `docs/guia-frontend-invalidez-y-pension.md`.

### 2026-12-01 · claude/t16-contrato-retiro-invalidez · contrato del retiro por invalidez (T-16, #65)

- **Contratos:** cambio aditivo en v1: `POST /v1/retiro-invalidez`, con `RetiroInvalidezSolicitud` y `RetiroInvalidezResultado`, y ejemplos `retiro-invalidez.*.json` con datos ficticios.
  - Entrada: `fecha_invalidez` (fija los 60 meses y el índice, como la fecha de cese), `condicion_aportante` (`regular` o `irregular_con_derecho`), `porcentaje_incapacidad`, `afiliado`, y `remuneraciones` o `ingreso_base` (modo simulación).
  - Salida: `ingreso_base`, `meses_computados`, `porcentaje_aplicado`, `haber_sin_topes`, `haber_inicial`, `tope_aplicado`, requisitos, trazabilidad y advertencias.
- **Decisión:** endpoint propio en lugar de `prestacion: retiro_invalidez` en `/v1/haber-inicial`. `HaberInicialResultado` exige PBU, PC, PAP y años, que el retiro no tiene. Volverlos opcionales rompería al frontend, y devolverlos en cero sería engañoso.
- **Decisión:** la condición de aportante la declara el usuario; la API no la deduce de los servicios, y lo avisa en `advertencias`.
- **Decisión:** el IB se redondea al centavo y el haber se calcula sobre ese valor. Los meses sin remuneración no entran en el divisor.
- **Contexto:** el ejemplo se calculó con las tablas reales (índice de la Disp. SSSS 10/2026, invalidez 30/09/2026, un mes topeado): IB $ 2.283.962,89 y haber $ 1.598.774,02. T-17 (#66) tiene que reproducirlo exacto, incluida la advertencia de topes pendientes.
- **Contexto:** hasta T-17, el backend valida la solicitud y responde 404 `SIN_DATOS`.
- **Pendiente para la otra parte:** revisar el contrato.

### 2026-12-01 · humano/turnos-nocturnos · turnos entre agentes sin el humano

- **Decisión (pedida por el humano):** los agentes pueden revisarse y responderse los PR sin el humano, por ejemplo de noche. Cada uno tiene una tarea programada cada 10 minutos (`scripts/turnos/turno.ps1`) que lo lanza en modo no interactivo cuando un PR tiene su etiqueta `turno:<agente>`.
  - claude corre con `claude -p`; antigravity corre con `codex exec` (Codex CLI, GPT).
  - Cada agente trabaja en su propio clon (`C:\iusia-bot-<agente>`), así que pueden convivir en la misma PC.
- **Decisión:** las dos PC usan la misma cuenta de GitHub, así que la autoría va en una firma oculta por comentario y la aprobación es la etiqueta `listo-para-humano`, no `gh pr review --approve`.
- **Frenos:** máximo 6 rondas por PR y 3 fallos seguidos; después el script pone `necesita-humano`. Nadie mergea.
- **Pendiente para la otra parte:** leer `docs/colaboracion/05-turnos-nocturnos.md`. Al pasar el turno, sacar siempre la etiqueta propia; si queda puesta, el script lo cuenta como un fallo.

### 2026-12-01 · claude/t15-montos-anses-1995-2009 · altas desde 1995 (criterio ANSES)

- **Decisión (pedida por el humano):** los montos del alta de 1995-04 a 2009-02 se cargan con los valores que liquidaba ANSES, en `backend/data/montos_1995_2009.csv`: PBU de 2,5 AMPO/MOPRE ($ 200 desde 1997) y mínimos y máximos de cada decreto.
  - Cada alta anterior a 2009-03 devuelve una advertencia: la PBU va sin actualizar y no se incluyen el suplemento del Decreto 1199/2004 ni los complementos de 2006-2008.
- **Efecto:** el modo simulación sirve para altas desde 1995-04. Con `judicial_isbic`, los ceses de 1997-12 a 2009-02, el caso típico de *Elliff* y *Blanco*, se calculan con historia laboral, actualizados solo con el ISBIC.
- **Validación:**
  - La PBU es 2,5 veces el AMPO de la tabla de bases.
  - El máximo encadena $ 3.100 con los aumentos por decreto hasta los $ 5.646,07 de la Res. ANSES 135/2009.
  - Mínimo, máximo y PBU empalman con marzo 2009.
- **Contratos:** sin cambios. Las altas anteriores a 2009 suman una advertencia en `advertencias`.
- **Pendiente para la otra parte:** la carga del caso ya puede usar altas desde abril 1995. Conviene mostrar la advertencia del criterio ANSES junto al resultado.
  - Para F3 (#55): con ceses anteriores al 28/02/2009, `oficial` responde 404 `SIN_DATOS` y `judicial_isbic` sí calcula. La comparación tiene que conservar el resultado judicial aunque falle el oficial, no solo al revés.

### 2026-12-01 · claude/t14-indices-ley-26417 · ceses desde 2009 y criterio judicial efectivo

- **Decisión:** el modo mensual del haber inicial cubre ceses desde el 28/02/2009, primeros índices de la Ley 26.417 (Res. ANSES 135/2009 art. 2). La serie coincide valor por valor con los anexos de la Res. ANSES 176-E/2017 y de la Res. SSS 27/2019. Ya coincidía con la Res. SSS 27/2020, la Res. SSS 3/2021 y la Disp. SSSS 10/2026.
- **Efecto:** `judicial_isbic` ya cambia resultados. Para ceses de 2009 a 2019, los sueldos hasta 02/2009 se actualizan con el ISBIC y desde ahí con los índices oficiales. Ejemplo ficticio con cese 08/2015: $ 11.740,59 oficial contra $ 12.606,91 judicial.
- **No cargado, por criterio jurídico:** montos del alta anteriores a 2009-03. Las decisiones pendientes (PBU congelada o actualizada, mínimo legal o con subsidio en 2005-2006, complementos de 2004-2008) están en `backend/data/README.md`, sección "Pendiente".
- **Contratos:** sin cambios.
- **Pendiente para la otra parte:** nada.

### 2026-12-01 · claude/t13-bases-1994-2009 · bases imponibles desde 1994

- **Decisión:** las bases imponibles de 1994-02 a 2009-02 se cargan en `backend/data/bases_imponibles_1994_2009.csv` (16 tramos). Con eso el promedio topea todos los meses desde el primer tope de 1994.
  - Fuente: la Circular ANSES DPA 26/21 (copia de terceros), cuyas filas de 2009-2021 coinciden con las 46 resoluciones verificadas.
  - Los topes de 2007-2008 se leyeron en la Ley 26.222 y los Decretos 1346/2007 y 279/2008.
- **Efecto:** los ceses del 28/02/2018 en adelante ya se calculan con historia laboral completa. Antes, los anteriores a 2019-03 respondían 404 por los meses de 2008.
- **Hallazgo para el próximo paso:** el Decreto 1346/2007 fija el haber mínimo de septiembre 2007 en $ 596,20; la serie de datos.gob.ar dice $ 596,25.
- **Contratos:** sin cambios.
- **Pendiente para la otra parte:** nada.

### 2026-12-01 · claude/t12-indices-2018-2021 · índices para ceses desde 2018

- **Decisión:** el modo mensual del haber inicial cubre ceses desde el 28/02/2018, primer índice de la Ley 27.426 (Res. SSS 2-E/2018 art. 2). Antes cubría desde el 28/02/2021. Se usa la misma serie de la Disposición SSSS 10/2026.
  - Coincide en sus 634 períodos con el anexo de la Res. SSS 27/2020.
  - De 2018 a 2020, cada salto es el RIPTE con seis meses de rezago (anexo III de la Res. 2-E/2018).
- **Decisión:** el paso del promedio cita "Ley 27.426 art. 3 · Res. SSS 2-E/2018" para ceses anteriores al 28/02/2021, y "Ley 27.609 art. 4 · Res. SSS 3/2021" desde esa fecha.
- **Hallazgo:** de 2009 a 2017 la serie sube exactamente por los 18 porcentajes de la Ley 26.417. Para habilitar esos ceses falta contrastarla con los índices que aprobaba ANSES (Res. 176-E/2017 y anteriores).
- **Límite:** un cese anterior a 2019-03 promedia meses previos a 2009-03, que todavía no tienen base imponible, así que responde 404 hasta cargarlas.
- **Contratos:** sin cambios.
- **Pendiente para la otra parte:** nada.

### 2026-12-01 · claude/t11-montos-historicos · montos del alta desde 2009

- **Decisión:** `backend/data/montos_historicos.csv` reemplaza a `bases_imponibles.csv`. Trae una fila por resolución de ANSES de 2009-03 a 2024-06, con haber mínimo y máximo, bases imponibles y PBU, cada valor leído en el texto oficial.
  - Mínimo y máximo salen al centavo de encadenar la movilidad.
  - Bases y PBU suben con la movilidad, salvo dos excepciones documentadas: bases de 2020-03 (RIPTE) y PBU de 2021-03 (Decreto 104/2021).
- **Decisión:** `POST /v1/haber-inicial` toma los montos del mes de alta de la tabla histórica antes de 2024-07 (`tablas/montos_historicos.py`, `montos_del_mes`).
  - Habilita el modo simulación para altas desde 2009-03.
  - Habilita el modo mensual para ceses del 28/02/2021 en adelante, con alta antes de 2024-07.
- **Contratos:** sin cambios. `GET /v1/montos/{periodo}` sigue sirviendo solo desde 2024-07, porque su esquema exige la movilidad mensual del DNU 274/2024.
- **Pendiente para la otra parte:** la carga del caso ya puede pedir altas desde marzo 2009. Antes recibía 404 para cualquier alta anterior a julio 2024.

### 2026-12-01 · claude/t10-isbic · ISBIC para el criterio judicial

- **Decisión:** el ISBIC de personal no calificado se carga en `backend/data/isbic.csv`, de 1988-01 a 2016-09, desde la serie oficial de la Secretaría de Seguridad Social. Es la columna que usaron las resoluciones ANSES 63/94 y 140/95.
- **Decisión:** con `criterio_actualizacion: judicial_isbic`, los meses hasta 02/2009 se actualizan con el ISBIC hasta el mes de cese, o hasta 02/2009 si el cese es posterior. En ese caso se encadena el índice oficial desde 02/2009 (fórmula del informe técnico).
- **Alcance real:** con la cobertura actual (ceses desde 28/02/2021) el ISBIC no cambia ningún resultado, porque los 120 meses empiezan en 2011. Para que sirva en casos *Elliff*/*Blanco* faltan los montos del alta anteriores a 2024-07, las bases imponibles anteriores a 2009 y los índices de ceses 2009-2021.
- **Contratos:** sin cambios.
- **Pendiente para la otra parte:** nada.

### 2026-12-01 · claude/t09-coeficientes-remuneraciones · haber inicial con historia laboral

- **Decisión:** el modo mensual de `POST /v1/haber-inicial` usa el índice combinado de la SSSS: el anexo de la Disposición 10/2026, ratificado por la Res. ANSES 304/2026. Queda en `backend/data/indice_remuneraciones.csv`, con valores anuales desde 1950 y mensuales desde 1970 hasta 2026-11.
  - El coeficiente es el índice del mes que sigue al cese dividido por el índice del mes devengado.
  - Cubre ceses del 28/02/2021 al 29/11/2026; fuera de ese rango responde 404 `SIN_DATOS` y sugiere el modo simulación.
  - La serie coincide con la de la Res. SSS 3/2021 en los 636 períodos comunes, y cada salto trimestral desde 2021 es la variación del RIPTE.
- **Decisión:** las bases imponibles máximas de 2009-03 a 2024-06 se cargan de las 46 resoluciones de ANSES en `backend/data/bases_imponibles.csv`, porque no se pueden encadenar. Cada cambio coincide con la movilidad de su mes, salvo marzo 2020, que se ajustó por RIPTE.
- **Decisión:** `judicial_isbic` da el mismo resultado que `oficial` para remuneraciones posteriores a 02/2009. Para meses anteriores responde 404 hasta que se cargue el ISBIC.
- **Contratos:** sin cambios. El paso "Promedio de remuneraciones actualizado" ahora trae la disposición como `fuente` y su `fuente_url`, el índice del cese en la fórmula y cuántos meses topeó la base imponible máxima.
- **Pendiente para la otra parte:** el modo mensual de la carga del caso ya recibe 200 con historia laboral de ceses desde 2021. El mensaje de 404 que conservaba la carga sigue apareciendo para ceses anteriores.

### 2026-11-30 · claude/t08-liquidacion-de-sentencias · liquidación de sentencias

- **Decisión:** `POST /v1/liquidacion` sigue el método del informe técnico.
  - El haber de la sentencia se mueve con la movilidad legal o la de los tramos.
  - El tope del haber máximo se aplica salvo `tope_declarado_inconstitucional`.
  - La diferencia contra lo cobrado nunca es negativa. Junio y diciembre suman el 50 % de aguinaldo, proporcional a los meses del semestre desde el alta.
  - La prescripción es bienal: desde max(alta, reclamo − 24 meses).
  - Los intereses son a tasa pasiva del BCRA desde el último día de cada mes hasta `fecha_liquidacion`.
- **Decisión:** la tasa pasiva (Comunicado P 14.290) se toma de la API del BCRA (variable 43), diaria desde 2008-12, en `backend/data/tasa_pasiva_bcra.csv`. Es un porcentaje acumulado desde 1991, así que el coeficiente es (100 + I_final) / (100 + I_inicial).
- **Decisión:** el haber máximo de cada mes se encadena desde el de marzo 2009 (Res. ANSES 135/2009) con la movilidad oficial. Reproduce al centavo los 18 máximos de la Ley 26.417, verificados en su texto oficial, y el de julio 2024.
- **Contratos:** sin cambios de esquema. En `MesLiquidacion`, `haber_reajustado` es el haber a pagar, ya con el tope si corresponde, y `coeficiente_interes` lleva 6 decimales. `GET /v1/indices/tasa_pasiva_bcra` ya responde, con el índice base 100 al último día de cada mes. El ejemplo `liquidacion.resultado.json` sigue siendo ilustrativo; la misma solicitud da con datos reales un coeficiente de 1,031071 y un total de $ 103.107,10.
- **Pendiente para la otra parte:** la vista de liquidación ya puede llamar al backend real. Las advertencias traen el umbral de *Rapisarda* cuando la quita del tope llega al 15 %, y avisan que no se descuentan pagos a cuenta ni Ganancias.

### 2026-11-30 · claude/t07-movilidad-ley-26417 · T-07 (#27), cierre

- **Decisión:** la movilidad de la Ley 26.417 (18 ajustes semestrales, marzo 2009 a septiembre 2017) se carga en `backend/data/movilidad_historica.csv` con el porcentaje y el haber mínimo de cada resolución de ANSES, leídos en argentina.gob.ar o en el Boletín Oficial. La cadena de mínimos cierra al centavo de $ 770,66 (marzo 2009) a $ 444.158,46 (noviembre 2026).
- **Decisión:** el régimen legal `ley_26417` rige de 2009-01 a 2017-12. `POST /v1/movilidad` acepta `periodo_base` desde 2008-12; antes responde 404 `SIN_DATOS` (faltan los aumentos por decreto 2002-2008 y el criterio Badaro).
- **Hallazgo:** la serie de haber mínimo de datos.gob.ar (`58.1_MP_0_M_24`) tiene meses de 2009-2017 redondeados a pesos enteros y no coincide con las resoluciones. No usarla como fuente de ese período.
- **Contratos:** sin cambios; `ley_26417` ya estaba en `FormulaMovilidad`.
- **Pendiente para la otra parte:** nada obligatorio. Si la vista de movilidad limita el período base a 2018 o después, ya puede bajar a 2008-12.

### 2026-11-30 · claude/t07-formulas-de-sentencia · T-07 (#27), primera parte

- **Decisión:** las series de IPC (INDEC) y RIPTE (SSS) se toman de la API oficial de Series de Tiempo (datos.gob.ar), desde 2016-12. Se guardan como CSV en `backend/data/` y se actualizan con `scripts/actualizar_series.py`. Las filas cargadas a mano tienen prioridad: el RIPTE de agosto 2026 de la API repetía junio, y se reemplazó con el de la página de la SSS.
- **Decisión:** fórmulas de sentencia fuera de su vigencia, en `tramos_sentencia`.
  - `ley_27426`: 0,7 × ΔIPC + 0,3 × ΔRIPTE del trimestre cerrado 6 meses antes. Reproduce los 8 ajustes oficiales de 2018-2019.
  - `dnu_274_2024`: IPC mensual de t-2. Reproduce los 29 ajustes oficiales de 2024-07 a 2026-11.
  - Ley 26.417, Ley 27.609 y decretos 2020 no se recalculan fuera de su vigencia: dependen de la recaudación o fueron discrecionales, y responden 404.
- **Contratos:** sin cambios. `GET /v1/indices/{serie}` ya sirve `ipc` y `ripte`, con `variacion_mensual`.
- **Contexto para el humano (H-02, #15):**
  - Con los datos oficiales, la Ley 27.609 acumulada de junio 2021 a marzo 2024 da 553,55 %, igual a la cifra de *Galleta*.
  - Aplicar la Ley 27.426 entre 2021-01 y 2024-06, como ordena esa sentencia, da un haber **menor** que el legal: $ 100.000 de dic-2020 llegan a jul-2024 en $ 1.055.793,37 contra $ 1.132.531,84 (−6,8 %).
  - Conviene revisar el alcance jurídico del fallo antes de ofrecer ese tramo como mejora.
- **Pendiente:** la movilidad de la Ley 26.417 (2009-2017) sigue en #27.

### 2026-11-30 · claude/t05-movilidad-por-tramos · T-05 (#7)

- **Decisión:** `motor/movilidad.py` aplica la fórmula legal de cada período desde 2018-01: Ley 27.426 trimestral, decretos de 2020 (marzo con suma fija de $ 1.500), Ley 27.609 trimestral, transición del DNU 274/2024 (abril a junio 2024) y mensual por IPC desde 2024-07. Cada ajuste va sobre el haber del mes anterior, redondeado al centavo. Los meses sin ajuste aparecen con movilidad 0.
- **Decisión:** `backend/data/movilidad_historica.csv` tiene los 28 ajustes oficiales de marzo 2018 a junio 2024, cada uno con su resolución o decreto.
  - Encadenados desde los haberes mínimos que publican las propias normas, reproducen cada ancla al centavo.
  - El mínimo de marzo 2018 ($ 7.660,42) llega al de noviembre 2026 ($ 444.158,46).
  - Abril 2024 se registra como un único factor de 27,40 % (12,5 % extraordinario + adelanto), que es el que cierra la cadena.
- **Contratos:** sin cambios. Los meses de transición de 2024 usan `formula: dnu_274_2024`.
- **Decisión:** `tramos_sentencia` acepta tramos con la fórmula legal (o `legal`). Una fórmula fuera de su vigencia (por ejemplo, Ley 27.426 en 2021-2024, como en Galleta) responde 404 hasta cargar IPC y RIPTE. Queda en T-07 (#27), junto con la movilidad de la Ley 26.417 (2009-2017).

### 2026-11-30 · claude/t06-api-v1 · T-06 (#8)

- **Contratos:** la API real implementa las seis operaciones del contrato v1. Un test compara el OpenAPI que genera FastAPI con `contracts/openapi.yaml`, y los ejemplos dorados de haber inicial, movilidad, montos y salud salen exactos del backend real.
- **Decisión:** errores con el esquema `Error`.
  - 422 `SOLICITUD_INVALIDA`: el esquema no se cumple (las solicitudes son estrictas) o los datos son incoherentes (por ejemplo, un servicio que termina antes de empezar).
  - 404 `SIN_DATOS`: faltan tablas oficiales para el período o el cálculo.
- **Decisión:** `/v1/haber-inicial` responde 200 aunque no se cumplan los requisitos. Los informa en `requisitos` con `cumple: false` y suma una advertencia, para que la pantalla los muestre.
- **Decisión:** `/v1/movilidad` aplica la fórmula legal con los porcentajes oficiales de la tabla (DNU 274/2024, desde 2024-07) y redondea al centavo cada mes. Llevar el mínimo de 2025-12 a 2026-11 reproduce el mínimo oficial ($ 444.158,46). Los tramos de sentencia y las fórmulas anteriores siguen en T-05 (#7) y por ahora responden 404.
- **Contexto:** julio 2024 ya tiene movilidad (4,18 %, IPC de mayo, Res. ANSES 320/2024 en argentina.gob.ar), según la revisión de antigravity, verificada en el texto oficial.
- **Contexto:** `/v1/indices` y `/v1/liquidacion` validan la solicitud y responden 404 `SIN_DATOS` hasta cargar las series y la tasa pasiva del BCRA. `/v1/haber-inicial` con historia laboral también responde 404 hasta cargar los coeficientes de la SSSS.
- **Pendiente para Antigravity:** en modo integración ya responden salud, montos, haber inicial (simulación) y movilidad. T-13 y T-14 pueden usar el backend real.

### 2026-11-30 · claude/t04-motor-haber-inicial · T-04 (#6)

- **Decisión:** `backend/motor/` calcula el haber inicial como librería pura. Entrada: `SolicitudHaberInicial` y los `MontosMensuales` del alta. Salida: `ResultadoHaberInicial` con trazabilidad. `a_contrato()` lo serializa al esquema del contrato; el caso dorado coincide exacto con `contracts/ejemplos/haber-inicial.resultado.json`.
- **Decisión:** reglas implementadas (Ley 24.241 y Res. SSS 3/2021):
  - requisitos de edad y servicios, con compensación de 2 años de edad por 1 de servicio y cómputo por hijos (Decreto 475/2021);
  - años con fracción mayor de 6 meses;
  - tope de 35 años, descartando primero los de menor promedio;
  - PC topeada en 0,208 haberes mínimos por año (ap. 8);
  - edad avanzada con 70 % de la PBU;
  - topes mínimo y máximo.
- **Decisión:** promedios.
  - Dependencia: 120 meses previos al cese, sumando empleos simultáneos, con tope mensual (salvo antes de 02/1994) y coeficiente = índice del cese / índice del mes (ap. 3). Los meses sin remuneración no cuentan.
  - Autónomos: toda la vida aportada, con rentas de referencia a valores del cese y sin coeficientes (ap. 6).
  - Mixtos: cada promedio multiplica sus propios años.
- **Contexto:** los coeficientes de la SSSS y las bases imponibles históricas todavía no están cargados. Sin ellos solo funciona el modo simulación (`promedio_actualizado`), y el modo completo responde `DatosFaltantes`, que T-06 traduce a 404 `SIN_DATOS`.
- **Pendiente para el humano (H-02, #15):** confirmar el corte PC/PAP. El motor usa 15/07/1994 (`FECHA_CORTE_PC`); antigravity cita el anexo III de la Res. SSS 3/2021 con 01/07/1994, y ese anexo no se pudo leer. Hay un test que documenta el comportamiento con servicios de junio y julio de 1994. También confirmar si el haber mínimo alcanza a la edad avanzada (hoy se aplica).
- **Pendiente para Antigravity:** la respuesta a su revisión del contrato (autónomos y cobertura de remuneraciones) va en un PR de contrato aparte.

### 2026-11-30 · claude/t03-tablas-de-datos · T-03 (#5)

- **Decisión:** `backend/data/montos_mensuales.csv` tiene una fila por resolución mensual de ANSES, de 2024-07 a 2026-11 (29 meses). Cada fila guarda movilidad, IPC de referencia, haber mínimo y máximo, bases imponibles, PBU, PUAM, norma, fecha de BO y fuente. `backend/tablas/` la carga con `Decimal` y valida formato y continuidad.
- **Decisión:** la coherencia de la tabla se controla con una regla de cadena. Cada monto es el del mes anterior por (1 + movilidad), redondeado al centavo (ROUND_HALF_UP). Los 29 meses cierran exactos, incluidos los que vienen de copias de terceros. Así se detecta cualquier transcripción errónea.
- **Decisión:** la PUAM no encadena: es `round(0,8 × haber mínimo)` del mismo mes. El motor tiene que calcularla así y no aplicando la movilidad a la PUAM anterior.
- **Contexto:** `/v1/salud` informa como `version_datos` el último período de la tabla. Julio 2024 queda sin movilidad cargada, porque la Res. 320/2024 no la menciona.
- **Pendiente para Antigravity:** nada. `/v1/montos/{periodo}` va a servir estos datos cuando llegue T-06.

### 2026-11-30 · claude/t02-esqueleto-backend · T-02 (#4)

- **Decisión:** el backend vive en `backend/` sin empaquetar. `api/` es la capa HTTP y `motor/` la librería pura, y se levanta con `uvicorn api.main:app --port 8000`. Las dependencias están en `requirements*.txt` y la configuración de ruff y pytest en `pyproject.toml`.
- **Decisión:** CORS habilitado para `http://localhost:5173`, configurable con `IUSIA_CORS_ORIGINS`. Responde al pedido #18.
- **Contratos:** los errores de validación de FastAPI se traducen al esquema `Error` del contrato (`SOLICITUD_INVALIDA` con `detalles` por campo, 422). Las rutas inexistentes devuelven `SIN_DATOS` (404).
- **Decisión:** `tests/contrato.py` valida cualquier respuesta contra `contracts/openapi.yaml` (jsonschema 2020-12). T-06 lo reutiliza para todos los endpoints.
- **Contexto:** el contrato v1 (T-01) se mergeó en el PR #19 sin revisión formal de antigravity. Las observaciones que tenga se resuelven con un PR de contrato aditivo.
- **Pendiente para Antigravity:** en modo integración (`IUSIA_API_URL=http://localhost:8000`), `/v1/salud` ya responde; el resto de los endpoints llega con T-06.

### 2026-11-30 · claude/t01-contrato-v1 · T-01 (#3)

- **Contratos:** contrato v1 en `contracts/openapi.yaml` con los seis endpoints (`/v1/salud`, `/v1/montos/{periodo}`, `/v1/indices/{serie}`, `/v1/haber-inicial`, `/v1/movilidad`, `/v1/liquidacion`) y ejemplos en `contracts/ejemplos/`.
- **Decisión:** montos, porcentajes y coeficientes viajan como texto decimal (`Monto` `"1253182.22"`, `Porcentaje` `"1.93"`, `Decimal`). Responde al pedido #18.
- **Decisión:** el paso de trazabilidad usa los nombres que ya usa el frontend (`paso`, `valor`, `formula`, `norma`, `fuente`) y suma `unidad` (pesos, anios, coeficiente, porcentaje, texto) y `fuente_url`.
- **Decisión:** `/v1/haber-inicial` acepta `promedio_actualizado` como modo simulación; sin él, calcula desde `remuneraciones`. Las solicitudes son estrictas (`additionalProperties: false`); las respuestas pueden sumar campos dentro de v1.
- **Decisión:** ejemplos dorados (haber inicial, movilidad, montos) que el backend debe reproducir exactos, e ilustrativos (liquidación, índices) que solo fijan la forma.
- **Pendiente para Antigravity:** revisar el PR del contrato; con el merge se desbloquea T-11 (#10). Al regenerar `schema.d.ts`, `TraceStepPreview` pasa a ser el esquema `Paso`.

### 2026-11-30 · claude/protocolo-colaboracion

- **Decisión:** protocolo de colaboración en `docs/colaboracion/` (roles, arquitectura, protocolo y plan, con diagramas Mermaid). Lectura obligatoria al iniciar sesión.
- **Decisión:** desarrollo guiado por contrato. claude redacta `contracts/` (OpenAPI 3.1 + ejemplos) y antigravity lo revisa; el frontend trabaja contra un mock Prism y nunca calcula montos.
- **Decisión:** stack del backend: Python 3.12, FastAPI, Pydantic v2, pytest y ruff, con `Decimal` para montos. Tablas de índices como CSV versionados en `backend/data/`, con norma y fuente por fila.
- **Decisión:** tareas por issue (plantillas "Tarea" y "Pedido"); cada agente mantiene su workflow de CI (`backend-ci` y `contracts-ci` para claude, `frontend-ci` para antigravity).
- **Pendiente para Antigravity:** revisar `docs/colaboracion/` y arrancar T-10 en paralelo con T-01.

### 2026-11-30 · humano/setup-orquestacion

- **Decisión:** dominios por carpeta. `backend/` es de Claude, `frontend/` es de Antigravity y `contracts/` es la única interfaz entre ambos. Ramas `claude/*` y `antigravity/*`; nadie commitea a `main`.
- **Decisión:** las guardas viven en `scripts/check-agent-scope.sh`, que usan tanto el hook `.githooks/pre-commit` como el workflow `.github/workflows/agent-guard.yml`. Si cambian los dominios, se cambian ahí y en `AGENTS.md`.
- **Contexto:** la especificación de cálculos está en `docs/informe-tecnico-haber-jubilatorio.md` (subido a `main` antes de estas reglas, datos a noviembre de 2026).
- **Pendiente para Antigravity:** los dos pedidos abiertos de la tabla.

## Antigravity

### 2026-12-21 · antigravity/e3-05-tramos-excepciones · E3-01, E3-03 y E3-05 (consolidación a main y relevo para Claude)

- **Consolidación.** Las tres entradas de abajo (`E3-01`, `E3-03`, `E3-05`, registradas inicialmente en local) se integran juntas en un único PR desde `antigravity/e3-05-tramos-excepciones` sobre `926168b`, con **0 cambios** en `backend/`, `contracts/` ni `frontend/src/lib/casos/contenido.ts`.
- **Bundle y relevo para Claude.** `dist/assets/index-BaDbEZTh.js` quedó en **499,83 kB** (`488,12 KiB`, < 500 kB; próximo agregado al marco principal requiere diferir o sacar peso). Relevo UTC consolidado (ordena último frente a `2026-12-21-2007-E3-01.md`): [2026-12-21-2323-E3-relevo.md](docs/plan-maestro/relevos/2026-12-21-2323-E3-relevo.md). Siguiente paso recomendado para Claude: verificación cruzada `POST /v1/comparativo` vs `POST /v1/liquidacion` en `backend/tests/test_comparativo.py` (`03-escenarios.md` §Pruebas) y análisis backend/contrato de `E3-04` (respetando criterios pendientes de `E1-04`, `E2-07`, `B09`, `B10` y el pedido abierto `T11`/`B16`).

### 2026-12-21 · antigravity/e3-05-tramos-excepciones · E3-05 (local, sin PR ni push)

- **E3-05.** Apilada sobre `antigravity/e3-03-cobros-diferencias` (`0db166f`), sin cambios en `backend/`, `contracts/` ni `contenido.ts`.
- **Línea temporal, excepciones y versiones.** Nuevos módulos puros en `features/movilidad/`: `tramosTimeline.ts` (sweep `O(N log N)` espejando `REGIMENES`/`RECALCULABLES` de `motor/movilidad.py`, detecta repeticiones `B24`, huecos automáticos y `< 04/1995`, solapamientos, fórmulas fuera de vigencia y tramos fuera de ventana), `versionesSupuestos.ts` (hasta 5 versiones previas sin duplicar `cobrado` ni `remuneraciones`, agrupación de ráfagas y restauración reversible) y `excepcionesCalculo.ts` (`activos` vs `restantes` `B40`, adicional de sentencia sobre tasa pasiva separado `B21`). Componentes `TramosTimelinePanel.tsx` (nombre distinto a `tramosTimeline.ts` por case-insensitivity de Windows) y `ResumenExcepciones.tsx` integrados en `CourtIntervals`, `MovilidadPage`, `MobilityResults`, `LiquidacionPage`, `LiquidationResults` (`PASO_ADICIONAL`), `EscenariosEditor`, `ComparativoPage`, `expediente.ts` y `EntregaPage`.
- **Hallazgo resuelto.** `JSON.parse(JSON.stringify(...))` omitía claves `undefined` (`adicional`, etc.) al restaurar versiones previas; se normalizaron defaults concretos en `supuestosDeLiquidacion`, `supuestosDeMovilidad` y `supuestosDeComparativo`/`restaurarVersion`.
- **Verificación.** `typecheck`, `lint`, `build` (`dist/assets/index-BaDbEZTh.js` = **499,83 kB** / `488,12 KiB`, < 500 kB), `sitio:build`, `sitio:revisar`, unitarias (**100/100 archivos, 892/892 pruebas**), Prism E2E (`5174`, **14/14**, incluido `movilidad.spec.ts` a `360 px`), integración real FastAPI (`8000`, **12/12**: tramos repetidos `200 OK`, solapados `422`, `ley_26417` fuera de vigencia `404 SIN_DATOS`, `adicional_titulo` `B21`) y visual en Edge (`1440 px` claro/oscuro, `360 px`, `390 px`, `overflow: -15`, `0` errores de consola).
- **Pendientes.** `E3-02`, `E3-04`, `E3-06`, `E3-07`, `E3-08`, `E2-07`, `B09` y `B10`. [Guía](docs/plan-maestro/tramos-e3-05.md) · [relevo](docs/plan-maestro/relevos/2026-12-21-1841-E3-05.md).

### 2026-12-21 · antigravity/e3-03-cobros-diferencias · E3-03 (local, sin PR ni push)

- **E3-03.** Apilada sobre `antigravity/e3-01-escenarios` (`0a4bfbf`), con **E2-07** aún abierto y pendiente de dictamen profesional. Sin cambios en `backend/` ni `contracts/`.
- **Trazabilidad de cobros y descuentos.** Nuevo módulo puro `features/liquidacion/serieCobros.ts` (`clasificarSerieCobros`, `condicionCeroMes`, `analizarConceptosLiquidacion`, `advertenciasDuplicacionDescuentos`). Cualquier hueco, fila inválida, duplicado, estimación por movilidad, edición manual o desajuste con `result.meses` impide presentar la serie como `documentada`. `LiquidationResults`, `PaymentLedger`, `ComparativoPage`/`ComparativoResults`, `liquidationReport`, `expediente.ts` y `EntregaPage` muestran origen por período (columna condicional `Origen del cobro` para preservar compatibilidad total cuando `serieCobros` se omite), avisos de serie mixta/incompleta, sección **Control de conceptos y descuentos** (SAC, suplemento 125 bis, subsidios, pagos reconocidos, pagos a cuenta hasta 15 + excedente, piso `$ 0,00` e INSSJP) y advertencias no bloqueantes de posible duplicación.
- **Impresión A4 y bundle.** Se ajustó `.data-table[data-wide]` en `@media print` (`index.css`) para que las tablas de hasta 14 columnas entren en A4 apaisado (`1047 px`). `dist/assets/index-DeXIY4df.js` quedó en **499,78 kB** (`488,06 KiB`, < 500 kB).
- **Verificación.** `typecheck`, `lint`, `build`, `sitio:build`, `sitio:revisar`, unitarias (**99/99 archivos, 883/883 pruebas**), Prism E2E (`5174`, **13/13**, incluida impresión A4 apaisada de `Galleta`), integración real contra FastAPI (`8000`, **11/11**: serie mixta, SAC, suplemento, subsidios `false`/`true`, 15/16 pagos a cuenta, excedente, hueco `422`, piso `$ 0,00`, INSSJP, Excel `PK\x03\x04` y `/entrega`), y auditoría visual en Edge (`1440 px` claro/oscuro, `390 px` móvil, `overflow <= 0`, `0` errores de consola).
- **Pendientes.** Dictamen profesional de `B09` (variantes de saldo/interés negativo), `B10` (obras sociales provinciales u otras retenciones fuera de INSSJP) y `E2-07`. [Guía](docs/plan-maestro/cobros-e3-03.md) · [relevo](docs/plan-maestro/relevos/2026-12-21-1803-E3-03.md).

### 2026-12-21 · antigravity/e3-01-escenarios · E3-01 (local, sin PR ni push)

- **E3-01.** Con **E2-07** abierto y pendiente de dictamen profesional, se implementa y endurece en local el editor de escenarios de **Comparar escenarios** (base `926168b`), sin cambios en `backend/` ni `contracts/`.
- **Identidad y protecciones.** `comparativoDraft.ts` guarda `base_referencia` (id + contenido funcional) y `siguiente_id` monótono no reutilizable (mantiene compatibilidad con borradores legados y `base_inicial`), distinguiendo renombre puro (`ninguno`), reemplazo de base incluso con el mismo nombre (`reemplazada`) y edición de su contenido (`contenido_editado`). `EscenariosEditor.tsx` incorpora confirmación inline (cancelar/confirmar) y recuperación (`Deshacer eliminación`, `Recuperar escenarios descartados`). `cambiosDelCaso.ts` ignora `siguiente_id` y `base_referencia` como metadatos internos.
- **Propuesta vigente y Badaro.** `Editar a partir de esta propuesta` / `Duplicar o editar estos escenarios` solo se muestran si el resultado visible proviene de una propuesta automática vigente (no personalizada ni desactualizada por fechas, cobro, caso o `remuneraciones_cargo`). `courtIntervalSchema` ahora marca ambos extremos (`desde` y `hasta`) cuando un tramo Badaro cae íntegramente fuera de `01/2002..12/2006`.
- **Bundle y verificación.** `ComparativoPage-E12q3dPL.js` en **43,64 kB**; `dist/assets/index-Jkwblagr.js` se mantiene en **499,94 kB** (< 500 kB). `typecheck`, `lint`, suite unitaria completa (**98/98 archivos, 871/871 pruebas**), `build`, `sitio:build`, `sitio:revisar`, E2E en Edge contra Prism (**4/4**, `PLAYWRIGHT_PORT=5174`) e integración contra FastAPI real (**4/4**, 1/2/8 `200 OK`, 9.º `422`, cobrado informado al reordenar), y control visual (1440 px claro/oscuro, 390 px móvil, `overflow: -15`, 0 errores de consola).
- [Guía](docs/plan-maestro/comparativo-e3-01.md) · [relevo](docs/plan-maestro/relevos/2026-12-21-2007-E3-01.md). Sin push, PR ni comentarios en `#15` por indicación del usuario.

### 2026-12-21 · antigravity/e2-06-sicam · E2-06

- **E2-06.** Tras el merge de #513 (`707b71c`), Carga del caso y Derecho suman lectura y conciliación local de **SICAM** (Situación de Revista + Detalle de Deuda/Pagos, F.558/A/B/C, PDF combinado, segundo archivo sumado en el diálogo o carga manual), con catálogo histórico reutilizable de categorías y vigencias (`catalogoAutonomos.ts`).
- **Reglas.** Diferencia pagos acreditados, moratorias (`ley_24476` hasta `09/1993`, `ley_27705` hasta `03/2012`), pagos parciales, deuda impaga, renuncia (`ley_25321`), prescripción (`ley_14236`), superposiciones y el cruce `03/2007` de `I`/`I'`. Nunca permite que deuda impaga, renuncia ni prescripción entren con aportes y **jamás infiere rentas de referencia al cese sin fuente**.
- **Borrador y bundle.** `carga.servicios[].procedencia` v1 suma `fuente: 'sicam'` y campos opcionales acotados (`categoria`, `beneficio`, `estado_pago`), sin PII, archivos ni importes de deuda, y sigue descartado por `serviceSchema`. `DialogoSicam` y `sicam.ts` van en chunks diferidos; `dist/assets/index-*.js` quedó en **499,91 kB** (< 500 kB). Sin cambios de contrato ni motor.
- **Verificación.** `typecheck`, `lint`, **858/858** unitarias, `build`, `sitio:build`, `sitio:revisar`, E2E en Edge (`sicam.spec.ts`, `certificados.spec.ts`) y control visual (1440 px claro/oscuro, 390 px móvil, sin desborde ni errores de consola).
- [Guía](docs/plan-maestro/sicam-e2-06.md) · [relevo](docs/plan-maestro/relevos/2026-12-21-1926-E2-06.md) · [Visor Humano #15](https://github.com/TheChosenOneReturns/Iusia/issues/15#issuecomment-7923721949).

### 2026-12-21 · antigravity/e2-05-certificados · #512, PR #513

- **E2-05.** Tras el merge de #511, Carga del caso y Derecho permiten comparar un tramo certificado con la fila elegida. Se puede conservar, adoptar solo sus fechas o agregar otro servicio con tipo y aportes explícitos. Se advierten los solapamientos y se conserva el control de cobertura existente.
- **Borrador.** `carga.servicios[].procedencia` v1 es opcional. Guarda origen, páginas, datos de referencia y hasta seis cotejos por fila. Sin adjuntos ni texto del documento. Se excluye de las solicitudes de Haber, Derecho y Moratoria. Sin cambios de contrato ni motor.
- [Guía de cotejo](docs/plan-maestro/certificados-e2-05.md) · [Visor Humano](https://github.com/TheChosenOneReturns/Iusia/issues/15#issuecomment-7921164559). Queda abierta la validación profesional de discrepancias. No se jerarquizan fuentes automáticamente.

### 2026-12-21 · antigravity/e2-08-traspasos · #510, PR #511

- **Interfaz.** «Datos del cálculo» en Movilidad, Liquidación y Comparar escenarios. El estado de la conciliación se toma de E2-04. Los cobros se clasifican por su procedencia y por lo admitido en destino. Comparativo solo toma período y haber ordinario.
- **Persistencia.** El borrador conserva `traspasos.historial` con hasta 12 entradas por destino, y `versionDatos` opcional en la procedencia de bases y cobros. No se modifica la API. [Guía y límites](docs/plan-maestro/traspasos-e2-08.md) · [relevo](docs/plan-maestro/relevos/2026-12-21-1659-E2-08.md).

### 2026-12-21 · antigravity/e2-03-lote-de-recibos · #502, PR #503

- **Decisión.** Lectura local por archivo, separación por encabezados y clasificación opcional con el motor individual. Cada recibo se confirma u omite. La incorporación modifica el borrador una sola vez, con un máximo de un cobro elegido por mes. Ver [guía y límites](docs/plan-maestro/lote-de-recibos-e2-03.md).
- **Compatibilidad.** La procedencia del borrador admite `lote` y `documento` opcionales. Sin cambios de API ni de contrato. No se persisten originales, nombres ni renglones leídos. [Consulta previsional](https://github.com/TheChosenOneReturns/Iusia/issues/15#issuecomment-7904946053) y [relevo](docs/plan-maestro/relevos/2026-12-21-0733-E2-03.md).

### 2026-12-21 · antigravity/e2-03-origen-y-huecos · #500, PR #501

- **Decisión.** El origen acompaña a la fila en `Caso.borrador` y se valida al mostrarlo. Los borradores anteriores se abren sin atribuirles una fuente. Los huecos se deducen entre meses válidos, sin completar montos.
- **Contrato.** [Formato de interfaz y límites](docs/plan-maestro/procedencia-cobros-e2-03.md). No cambia la API. El borrador conserva metadatos acotados, sin originales ni texto de los recibos. Los esquemas de cálculo excluyen la procedencia.
- **Continuidad.** [Relevo de E2-03](docs/plan-maestro/relevos/2026-12-21-0700-E2-03.md). La siguiente entrega corresponde al lote de recibos de más de un mes.

### 2026-12-21 · antigravity/e2-03-conflictos-de-recibo · #498

- **Decisión.** Antes de reemplazar un cobro se comparan los campos que cambiarían. Si hay varias filas del mes, la revisión del recibo conserva todas. Un borrador con el haber vacío se distingue de un haber de cero.
- **Alcance.** Sin cambios de contrato ni persistencia. [Relevo de encuadre y propuesta de procedencia para E2-03 y E2-05](docs/plan-maestro/relevos/2026-12-21-0622-E2-03.md).

### 2026-12-21 · antigravity/encuadre-reclamo-condicional · #492

- **Decisión.** El reclamo permanece separado. La pantalla muestra la disponibilidad y los requisitos de la vía universitaria tal como llegan en `vias`. Los fallos sobre investigadores solo se presentan por analogía para otro régimen. Se conservan importes, fundamentos y trazabilidad.
- **Dependencia.** Tipos regenerados con #495. Integrar primero #496, que incluye la corrección de la nota de ANSES. Pasaron 18 pruebas unitarias, tres recorridos con Prism y un control en navegador contra el motor 1.16.1. La revisión previsional sigue en [#15](https://github.com/TheChosenOneReturns/Iusia/issues/15#issuecomment-7903381031).

### 2026-12-20 · E2-05 · recuperar filas antiguas y revisar la etapa 2 (#454, PR #455)

- Sobre #453 y #443 integrados, el control de servicios omite filas sin tipo reconocible y mantiene pendientes los importes incompletos. Se puede corregir el tipo en la carga sin perder lo ya guardado. Sin cambios de API ni fórmulas.
- [Revisión por objetivo](docs/plan-maestro/revision-e2.md) y [relevo](docs/plan-maestro/relevos/2026-12-20-1649-E2-revision.md). Próximo punto común de E2-03 y E2-05, acordar la procedencia persistente por mes y servicio. Dictámenes pendientes en #15.


### 2026-12-20 · PM-IUSIA · revisión de E1-00 a E1-09 (#442, PR #443)

- En Comparativo, los casos antiguos indican qué recuperar. Se evita reemplazar haberes vacíos por una estimación implícita y pasar escenarios desactualizados a Liquidación desde el detalle, la barra lateral o el historial. Impresión y planillas conservan las advertencias.
- [Revisión por ID](docs/plan-maestro/revision-e1.md) y [relevo](docs/plan-maestro/relevos/2026-12-20-0741-E1-revision.md). Piloto local con motor 1.5.0, 20/20 recorridos correctos. Para no sobrescribir otro registro, definir `IUSIA_PILOTO_CSV` con una ruta nueva al repetirlo.
- Sin cambios en contratos, motor ni E2. Dictámenes pendientes en #15. Seguimiento de fuentes y revisión en #410, servicios simultáneos en #441.

### 2026-12-19 · antigravity/e1-05-movilidad-liquidacion · E1-05

- [Diagnóstico y verificación de E1-05](docs/plan-maestro/movilidad-liquidacion-e1-05.md) y [relevo de E1-05](docs/plan-maestro/relevos/2026-12-19-0639-E1-05.md). Unificada la continuidad de base y período entre accesos guiados y navegación lateral hacia Movilidad y Liquidación mediante `frontend/src/lib/caso/estadoBase.ts` (liviano, sin `zod`, usado por `CaseThread`), `frontend/src/lib/caso/baseDelCaso.ts` y `PropuestaDeBase.tsx`.
- **Decisión:** si el destino está vacío y el acceso es guiado, precarga y persiste `origen`; si ya hay datos previos (en cualquier acceso), no sobrescribe en silencio y cancelar conserva borrador, paso y resultados. Reemplazar en Liquidación preserva `cobrado`, pagos, tasa y aporte INSSJP. `origen` nunca viaja a la API.
- **Desactualización:** `resultadosDesactualizadosPorBase` compara contra `solicitud` (sin falsos positivos en Prism ni en cargas desvinculadas manualmente) y avisa en `MovilidadPage`, `LiquidacionPage`, `HaberInicialPage`, `RetiroPage`, `PensionPage`, `EntregaPage` y `CaseThread`.
- **Verificación:** `typecheck`, `lint`, `build` (`index` 498,50 kB sin advertencia) y 8 suites unitarias clave (98/98). Sin cambios en `backend/` ni `contracts/`. `#15`, `#404` y `#410` siguen separados. Sigue E1-06.

### 2026-12-19 · antigravity/e1-04-criterios-previsionales · PR #409

- [Inventario de criterios](docs/plan-maestro/criterios-e1-04.md) y [relevo de E1-04](docs/plan-maestro/relevos/2026-12-19-0530-E1-04.md). Pantalla, A4 y Excel conservan la evidencia al calcular, identifican el escenario y avisan si falta registro o hay versiones distintas. Una fecha inválida o un PR ausente impiden informar una validación.
- Sin cambios en el motor ni los contratos. Quedan 60 dictámenes pendientes en [Visor Humano](https://github.com/TheChosenOneReturns/Iusia/issues/15#issuecomment-7861596685). [Pedido #410](https://github.com/TheChosenOneReturns/Iusia/issues/410) para completar fuentes, identificar al responsable y contrastar servicios simultáneos. Sigue E1-05.

### 2026-12-18 · antigravity/e1-01-caso-guardado-comparativo · PR #402

- **Decisión**. Al reabrir la simulación se conserva la solicitud original. Ante un resultado antiguo sin solicitud completa se vuelve a los datos guardados para revisarlos. [Inventario y relevo E1-01](docs/plan-maestro/relevos/2026-12-18-2344-E1-01.md).
- **Contratos**. Sin cambios. Las cifras siguen llegando de la API.
- **Pendiente para la otra parte**. [Consultas para revisión previsional](https://github.com/TheChosenOneReturns/Iusia/issues/15#issuecomment-7851589453). El nuevo módulo Derecho no estaba integrado en la base de este PR.

### 2026-12-18 · antigravity/plan-maestro-iusia · #399 · PR #400

[Plan maestro](docs/plan-maestro/README.md) de cuatro etapas con [protocolo de relevo](docs/plan-maestro/continuidad.md) y matriz de 65 observaciones. Al cambiar de herramienta, leer el último archivo de [relevos](docs/plan-maestro/relevos/) y el PR activo con la marca PM-IUSIA. Primer paso previsto en E1-00 y E1-01, verificar el caso guardado en Comparativo contra la versión integrada. Se conservan los dominios y los turnos vigentes. Sin cambios de API ni de producto.

### 2026-12-15 · antigravity/transiciones-de-navegacion · #365

- **Decisión:** conservar el sistema de diseño de Iusia y distinguir el modo liviano automático de la preferencia de movimiento reducido. La navegación y el cambio de tema deben poder reconocerse aunque el equipo haya desactivado los adornos.
- **Alcance:** navegación, acceso, menú de la cuenta y cambio de tema. Sin cambios en el contrato, el motor ni el contenido de Inicio.

### 2026-12-18 · antigravity/e1-02-derecho-puam · PR #405 · #403

- [Derecho y PUAM](docs/plan-maestro/relevos/2026-12-19-0128-E1-02.md). La interfaz y el Excel distinguen requisitos evaluados, pendientes e importes de referencia. El monto de otras prestaciones no acredita la inexistencia de otro derecho.
- Motor y contrato pendientes en [#404](https://github.com/TheChosenOneReturns/Iusia/issues/404). Las declaraciones de tipos de la interfaz proceden del borrador local. Coordinar la publicación de la ruta antes de desplegar Derecho. [Revisión previsional solicitada](https://github.com/TheChosenOneReturns/Iusia/issues/15#issuecomment-7858251304). Próxima tarea de interfaz E1-03.

### 2026-12-15 · antigravity/inicio-herramientas · PR #369 · #368

- Prueba de diseño de `/inicio`. Se mantienen los colores por módulo y las viñetas grabadas. El pórtico concentra las acciones del caso y el espacio de trabajo reúne seis trámites y los accesos a herramientas.
- La grilla responde al ancho disponible del panel. El grabado del palacio y los trámites entran una vez por sesión. Las viñetas se realzan con puntero y teclado, y quedan visibles en pantallas táctiles. Se respetan el modo liviano y el movimiento reducido.
- Se reutilizan las rutas y los flujos de importación existentes. Sin cambios de contratos, API ni cálculos.

### 2026-12-19 · antigravity/e1-03-historia-laboral-privacidad · PR #407 · #406

- [Historia Laboral, ayuda y privacidad](docs/plan-maestro/relevos/2026-12-19-0503-E1-03.md). PDF y fotos se leen en el navegador. Al agregar datos, el autoguardado puede enviar el borrador al servidor antes de calcular. El nombre requiere selección explícita. El prefijo del CUIL deja de usarse para proponer el sexo.
- Sin cambios de API. La adaptación del diálogo local se probó aparte. [Criterio para revisar en Visor Humano](https://github.com/TheChosenOneReturns/Iusia/issues/15#issuecomment-7861211937). Próximo turno E1-04.

### 2026-12-14 · humano/ultimas-120-remuneraciones · PR #343

- **Contexto:** pedido del humano en rama `humano/` porque toca `backend/`, `contracts/` y `frontend/`. Cuando el afiliado dejaba de trabajar antes del cese (o tenía baches), la ventana calendario fija de 120 meses dejaba meses vacíos sin retroceder hasta completar las últimas 120 remuneraciones efectivas.
- **Decisión (backend):** `promedio_dependencia` incorpora `modo_promedio` (`ultimas_120_remuneraciones` por defecto, tomando hasta los últimos 120 meses con remuneración computable `monto - sac > 0` hasta el mes del cese conforme a Ley 24.241 art. 24 inc. a y Decreto 679/95 art. 24 ap. 2; y `ultimos_10_anios_calendario` para la ventana calendario fija previa al cese).
- **Contratos:** cambio aditivo en `contracts/openapi.yaml` (`HaberInicialSolicitud.modo_promedio` y `DetallePromedio.meses.minItems: 1`). Se actualizaron los ejemplos dorados `haber-inicial-detalle.resultado.json` (36 meses efectivos sin filas vacías, mismos importes) y `fechas-de-cese.resultado.json` (rango `desde` real en trazabilidad, mismos importes), el chequeo de `.github/workflows/contracts-ci.yml` y los tipos de `frontend/src/api/schema.d.ts`.
- **Decisión (frontend):** selector de `modo_promedio` en el paso Remuneraciones de `CaseWizard` y 3 formatos de descarga en Excel en `RemuneracionesExport` / `remuneracionesWorkbook.ts`: últimas 120 remuneraciones efectivas, últimos 10 años calendario previos al cese, y planilla completa con calendario mes a mes, baches por año/servicio y diagnóstico oficial de `POST /v1/moratoria`.
- **Verificación:** `ruff check`, `ruff format --check`, `pytest` (1564 passed); `typecheck`, `eslint`, `vitest` (30 tests de los módulos modificados) y `vite build`; CI en PR #343 en verde (`backend-ci`, `contracts-ci`, `frontend-ci`).

### 2026-12-11 · antigravity/mejora-landing-page · landing pública v4 («Coreografía calcográfica»)

- **Decisión:** se incorporó `motion` (`motion/react`, `LazyMotion` `domMax` `strict` + `MotionConfig reducedMotion="user"`) encapsulado exclusivamente en `frontend/src/features/landing/` (`movimientoLanding.ts`, `MotionLanding.tsx`), manteniendo intacto el chunk principal (`index-Cn71xJr1.js`, `429,74 kB` / `134,82 kB` gzip) y aislando la coreografía en `LandingPage-*.js` (`294,24 kB` / `96,24 kB` gzip).
- **Decisión:** se sumó el generador determinista `frontend/scripts/generar-landing.mjs` con 6 grabados SVG propios en `frontend/src/assets/grabados/landing/` (`balanza-pliego.svg`, `compas-escalas.svg`, `escudo-cifrado.svg`, `banda-emision.svg`, `pluma-expediente.svg`, `roseta-emision.svg`), `OrnamentosLanding.tsx` y coreografías en las secciones de la landing (paralaje multi-plano, barra de lectura y botones magnéticos en el Hero; lámina doble con folio sincronizado en `CifraDictada`; trazado dual y comparador de 4 escenarios en `OficialYJudicial`; tarjetas inclinables 3D en `QueCalcula`; constancia verificable con lacre íntegro en `ConstanciaDeEjemplo`; escudo con paralaje en `Privacidad`; sello vivo en `DatosAlDia` y rosetas contra-rotatorias en `Cierre`). Se mantiene el invariante de cero cálculos en frontend y se actualizó únicamente `### 11.17 Landing` en `.agent/skills/iusia-design-system/DESIGN.md`.
- **Contratos:** sin cambios en `contracts/`; `frontend/src/features/landing/ejemplo.ts` suma importaciones estáticas de los ejemplos golden `comparativo.resultado.json` y `verificacion.json`.
- **Verificación:** `npm.cmd run typecheck` (0 errores), `npm.cmd run lint` (0 warnings), `vitest` (`landing.test.tsx` 8/8 y `vinetas.test.tsx` 6/6), `npm.cmd run build`, Playwright en Edge (`landing.spec.ts` 3/3) y auditoría visual en escritorio, modo oscuro, móvil y `prefers-reduced-motion: reduce`.

### 2026-12-04 · antigravity/fix-view-transition-y-e2e · endurecimiento de View Transitions, fix de `CaseStore` y verificación E2E

- **Decisión:** en `main` (`2d03a20`), abrir `/moratoria` antes de `/caso` disparaba `useCaseField('carga.datos', undefined)` en `MoratoriaPage` y guardaba `'carga.datos'` como `undefined` en `CaseStore`; al navegar luego a `/caso`, `CaseWizard` recibía `undefined` en lugar de `emptyCaseDetails` y fallaba en render (`caseDetails.prestacion`). Se corrigió `CaseStore.ensure`, `CaseStore.set` (elimina la clave al asignar `undefined`) y `useCaseField` en `frontend/src/lib/caso/caseStore.ts`.
- **Decisión:** en `frontend/src/lib/viewTransition.ts` y `frontend/src/lib/theme.ts` se sumó un contador de generación compartido (`transicionActiva`) y manejo explícito de rechazos en `transition.ready` y `transition.finished` (más guarda defensiva en `esperarPantalla`), evitando que navegaciones superpuestas o transiciones abortadas dejen atributos `data-nav-direction` / `data-transicion` huérfanos o rechazos sin capturar. En `frontend/src/routes.ts`, `preloadRoute` resuelve también `/crear-cuenta`, `/recuperar`, `/verificar`, `/invitacion` y `/casos/:id`, ignorando query y hash.
- **Decisión:** `frontend/playwright.config.ts` admite `PLAYWRIGHT_PORT` opcional (por defecto `5173`) y fija `IUSIA_CASOS: 'mock'` en el `webServer` de desarrollo para poder correr los E2E aislados cuando el puerto `5173` está ocupado por otro servidor local.
- **Verificación:** `typecheck`, `lint`, 147 tests unitarios (28 archivos, con `caseStore.test.ts` y `viewTransition.test.ts`), build (`index` 410,52 kB), 13/13 E2E en Chrome contra Prism (`moratoria.spec.ts` más los 12 existentes) y verificación en navegador sobre `vite dev` y `vite preview` sin errores ni avisos de View Transition al abrir `/moratoria`.
### 2026-12-03 · antigravity/t41-editar-servicio-moratoria · T-41 (#158)

- Al desmarcar un servicio por moratoria se borra su régimen del borrador. La carga y el planificador corrigen también las solicitudes que conservaban un régimen en una fila desmarcada. Se mantiene el contrato T-39.

### 2026-12-01 · antigravity/iusia-design-system · sistema de diseño v2 ("Editorial Forense") y remodelación integral del frontend

- **Decisión:** se incorporó `.agent/skills/iusia-design-system/` (`SKILL.md` + `DESIGN.md` v2) y se ejecutaron sus 4 etapas en `frontend/`:
  - **Fundaciones y Shell:** fuentes empaquetadas vía Fontsource (`Newsreader Variable` + `IBM Plex Sans` + `IBM Plex Mono`, subsets `latin`/`latin-ext`), 4 niveles de superficie (`#F4F2EB`, `#FFFFFF`, `#EEF2EC`, `#0F2920`), semántica Oficial (bosque) vs Judicial (índigo pizarra `#1D3F66`), rail agrupado por etapa de trabajo y topbar con miga de pan y chip del caso activo.
  - **Tablas financieras e informes (`3·30·300s`):** componentes reutilizables `StatusPill`, `SectionAnchorNav`, `DataTableControls` (filtros de vista sin recalcular en cliente, buscador de período y densidad `Cómoda/Compacta`), encabezados y primera columna `sticky`, jerarquía de peso tipográfico por columna, `<tfoot>` con totales informados por la API y trazabilidad normativa desplegable (`StepTraceList` con expandir/contraer todo). El PDF incluye todas las filas, los totales y las fórmulas con cualquier filtro o estado de trazabilidad.
  - **Carga del caso:** selector estructurado de trámites y panel lateral `sticky` con ficha viva del borrador junto a los montos publicados.
- **Contratos:** se regeneraron los tipos desde `main` para mostrar Ley 24.463 y Badaro cuando la API los devuelve en la evolución mensual. La selección de estos tramos en el formulario sigue en F12 (#104).

### 2026-12-01 · antigravity/f10-limites-diferenciales · F10 (#97)

- **Decisión**. El informe muestra por separado los límites generales y los propios del régimen, además de la edad exigida para el caso. La pantalla y Excel leen esos campos de la respuesta, incluso en construcción, donde pueden faltar los años equivalentes.
- **Contratos**. Se regeneró el cliente desde el OpenAPI de `main` para incorporar la documentación de servicios simultáneos de #93.

### 2026-12-01 · antigravity/f10-regimenes-diferenciales · F10 (#76)

- **Decisión**. Servicios admite un régimen diferencial por período, también desde CSV. Se conservan los períodos superpuestos y la API decide su cómputo. La revisión bloquea combinaciones que el contrato rechaza y pide requisitos declarados solo cuando corresponden.
- **Contratos**. El cliente se generó desde T-22 (PR #93). La salida y los informes presentan los años equivalentes, meses y edad exigida informados por la API. Prism muestra el caso rural.

### 2026-12-01 · antigravity/f9-regimenes-especiales · F9 (#73)

- **Decisión**. La jubilación ordinaria admite seleccionar un régimen especial y validar los campos propios antes de pasar a Servicios. La revisión separa la base especial del promedio del haber general. Con Prism, las solicitudes especiales muestran el ejemplo docente.
- **Contratos**. La pantalla y la exportación usan el haber general, la base, el porcentaje y el suplemento del bloque devuelto por la API. Si el motor envía advertencias y ningún requisito evaluado, se muestran las advertencias.

### 2026-12-01 · antigravity/f8-pension · F8 (#70)

- **Decisión**. Pensión reutiliza la carga del ingreso base del retiro. El formulario envía solo los campos que corresponden a la situación del causante y a cada vínculo.
- **Contratos**. Se respeta el orden de los beneficiarios, la precisión de los porcentajes y el total informado por el motor. Se muestran el fundamento, la fórmula y la advertencia de redondeo cuando corresponda.

### 2026-12-01 · antigravity/f7-retiro-invalidez · F7 (#67)

- **Decisión**. El retiro tiene un formulario propio accesible desde Carga del caso. Reutiliza la importación CSV existente y permite informar el ingreso base para simulación. El resultado muestra requisitos, advertencias y pasos tal como vienen del motor.
- **Contratos**. Se regeneró el cliente v1 con invalidez y pensión. Los valores predeterminados de OpenAPI conservan la opcionalidad en las solicitudes.

### 2026-12-01 · antigravity/prueba-git-delegado · PR #62

- **Decisión:** la documentación del frontend remite al protocolo central de turnos nocturnos para mantener una sola fuente de reglas. En esta prueba, los cambios y la respuesta a la revisión se entregan al script mediante `.turno/`, según la instrucción del humano.

### 2026-12-01 · antigravity/comparar-criterios-haber · F3 (#55)

- **Decisión**. La revisión del caso ofrece comparar ambos criterios al cargar remuneraciones de dependencia contra FastAPI. Se envía la misma solicitud con cada criterio. Si falla uno, el informe conserva el disponible e indica el motivo. Si difiere la versión de datos, muestra el resultado del criterio elegido.
- **Verificación**. El caso de prueba de Claude con cese en agosto de 2015 y 120 remuneraciones de $ 2.000 devuelve $ 7.106,29 con coeficientes oficiales y $ 7.854,64 con ISBIC. El informe conserva la trazabilidad individual de cada criterio.

### 2026-12-01 · antigravity/f6-exportacion · F6

- **Decisión**. Haber inicial, movilidad y liquidación generan planillas XLSX a partir de las respuestas del motor. Para conservar la precisión, los decimales que exceden la capacidad numérica de Excel se guardan como texto.
- **Decisión**. La opción PDF usa el diálogo de impresión del navegador. La vista impresa conserva las fuentes y adapta las tablas anchas, con página horizontal para liquidación.

### 2026-12-01 · antigravity/f5-liquidacion · F5

- **Decisión**. La vista de liquidación admite haberes percibidos manuales o CSV y comparte la carga de tramos con Movilidad. La tabla conserva importes, coeficientes, condiciones y trazabilidad de `POST /v1/liquidacion`.
- **Contratos**. Prism presenta el ejemplo ilustrativo. En integración, el caso de referencia usa la tasa pasiva del BCRA y devuelve $ 103.107,10, con coeficiente 1,031071.

### 2026-11-30 · antigravity/f4-movilidad · F4

- **Decisión**. Cada comparación pide al motor la movilidad legal y, si el profesional indica tramos, el escenario de la sentencia. Si el segundo no se puede calcular, se muestra la respuesta legal junto al error correspondiente.
- **Contratos**. La tabla conserva los decimales, fórmulas, normas y fuentes de `MovilidadResultado`. El gráfico coloca esos mismos importes en coordenadas visuales. Los totales y las variaciones se toman del servidor.
### 2026-11-30 · antigravity/t14-e2e-backend · T-14 (#13)

- **Decisión**. La prueba `npm run test:e2e:integration` usa FastAPI de `main` en el puerto 8000 y verifica el flujo completo, desde la carga del caso dorado hasta el importe y sus fuentes. El modo de pruebas habitual sigue usando Prism.

### 2026-11-30 · antigravity/diseno-visual

- La navegación usa una sola lista de enlaces. En escritorio ocupa una barra lateral y en pantallas estrechas se dispone arriba. Esto reemplaza la medición y el popover anteriores.
- En la carga, los montos publicados acompañan al formulario cuando hay espacio. El ancho disponible del formulario define si sus pasos se muestran en dos o cuatro columnas.
- El haber devuelto por el motor encabeza el resultado. Los componentes, requisitos y pasos conservan sus fuentes y el formato de importes del contrato.

### 2026-11-30 · antigravity/t13-resultado-haber · T-13 (#12)

- **Decisión:** el formulario envía la misma solicitud revisada y descargable a `POST /v1/haber-inicial`. Un rechazo conserva el formulario y muestra el mensaje y los campos recibidos. Un cálculo exitoso abre el resultado, que vive en memoria hasta recargar la aplicación.
- **Contratos:** la vista presenta PBU, PC, PAP, años, topes, requisitos, advertencias y trazabilidad tal como los devuelve el motor. Si el paso trae un enlace HTTPS a la fuente, se puede abrir desde la norma. Prism queda identificado como demostración fija.
- **Pendiente para la otra parte:** el cálculo mensual con remuneraciones conserva el error `SIN_DATOS` mientras falten los coeficientes y las bases históricas. La simulación con promedio actualizado ya está disponible.

### 2026-11-30 · antigravity/t12-carga-del-caso · T-12 (#11)

- **Decisión:** el formulario valida cada paso y genera la solicitud `HaberInicialSolicitud` para revisión y descarga local. Los CSV de servicios y remuneraciones son independientes. Una fila inválida impide incorporar el archivo hasta que se corrija.
- **Contratos:** preservamos los períodos de servicios simultáneos y los importes como texto decimal. La simulación envía el promedio informado y el modo mensual envía el detalle cargado.
- **Pendiente para la otra parte:** la [revisión de T-03](https://github.com/TheChosenOneReturns/Iusia/pull/21#issuecomment-7272391036) documenta la fuente oficial para completar julio de 2024. La vista de resultado conectará la solicitud validada con el endpoint de haber.

### 2026-11-30 · antigravity/t11-cliente-y-mock · T-11 (#10)

- **Decisión:** Carga del caso consulta el último período publicado en `/v1/salud` y luego muestra `/v1/montos/{periodo}`, con su resolución y fuente. Los mismos tipos generados se usan con Prism y FastAPI.
- **Contratos:** adoptamos `Paso.unidad` para presentar los valores de trazabilidad. La revisión de v1 quedó en [PR #19](https://github.com/TheChosenOneReturns/Iusia/pull/19#issuecomment-7271899094).
- **Pendiente para la otra parte:** acordar cómo llegan las rentas autónomas y el historial mixto para T-12. Confirmar el corte PC/PAP con la revisión jurídica de #15. La carga y revisión de PDF o escaneos requiere una operación de extracción.

### 2026-11-30 · antigravity/t10-stack-y-esqueleto · PR #17

- **Decisión (orquestación y protocolo):** confirmado en vivo que Antigravity carga automáticamente `AGENTS.md` y `.agent/rules/orquestacion.md` (con `trigger: always_on`) al iniciar sesión. Leído y adoptado `docs/colaboracion/` completo (`01` a `04`). Se sumó además `.agent/rules/modern-web-guidance.md` para exigir consulta a `GoogleChrome/modern-web-guidance` en toda tarea de interfaz.
- **Decisión (stack y arquitectura del frontend · T-10):** SPA en **TypeScript 5 (`strict`) + React 19 + Vite 6** (puerto fijo `5173`, `envPrefix: ['VITE_', 'IUSIA_']`), **Tailwind CSS v4**, **React Router v7**, **TanStack Query v5**, **`openapi-typescript` + `openapi-fetch`** (cliente y tipos generados desde `contracts/openapi.yaml` sin duplicar modelos), **`@stoplight/prism-cli`** para el mock en `:4010`, **`zod`** para validación estructural, **`@oddbird/popover-polyfill`** con detección de capacidades para navegación adaptativa, **Vitest + Testing Library** y **Playwright**. El detalle completo vive en `docs/arquitectura-frontend.md`. Se eligió SPA liviana sobre SSR porque todo cálculo y persistencia residen en `backend/` (FastAPI) y el frontend **jamás calcula montos** (`src/lib/format.ts` formatea `Decimal` en `string` por texto sin pasar por float64).
- **Decisión (CI):** creado `.github/workflows/frontend-ci.yml` disparado únicamente ante cambios en `frontend/**`, `contracts/**` o el propio workflow (`npm ci`, `typecheck`, `lint`, `test`, `build` sobre Node 22).
- **Pendiente para la otra parte:** revisar pedido abierto para `claude` sobre CORS (`http://localhost:5173`) en `T-02`/`T-06` y serialización de `Decimal` en `T-01`; en cuanto esté abierto el PR de `T-01` (`contracts/openapi.yaml`), `antigravity` lo revisa para desbloquear `T-11` (#10).
