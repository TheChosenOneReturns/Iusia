# Análisis competitivo: Iusia frente a BlueCorp

Relevamiento del 05/12/2026. Compara el estado verificado de Iusia (rama `main`, commit `4ac9e5e`, más el frontend v5 que entró después en `ba2eeef`) con lo que BlueCorp publica de su producto y con lo que dicen sus usuarios. Termina con qué falta para salir a competir y en qué orden. El plan técnico de cada punto está en [`guia-backend-lanzamiento.md`](guia-backend-lanzamiento.md).

Lo que dice BlueCorp de sí mismo (usuarios, clientes, exactitud) es publicidad propia y no está verificado. Los precios son los del sitio, sin fecha, consultados el 05/12/2026.

## Veredicto

**Iusia tiene un motor más moderno y más trazable que el de BlueCorp, pero hoy no se puede salir.** Hay tres bloqueos que no son de cálculo:

1. **No está desplegada.** No hay contenedor, servidor, dominio, copias de seguridad automáticas, monitoreo ni actualización automática de las tablas oficiales.
2. **Nadie del oficio validó los resultados.** La validación de los casos dorados (#15) sigue abierta desde el arranque, igual que seis issues de criterio jurídico (#83, #88, #94, #105, #110 y #165).
3. **No se puede cobrar ni hay marco legal.** La suscripción se cambia a mano con un script, y faltan términos de uso, política de privacidad y el registro de la base de datos personales.

Además, a Iusia le faltan módulos que el mercado usa todos los días: altas de la Ley 18.037, reajuste de la PBU, autónomos por categoría, Ganancias, reconstrucción de haberes cobrados, escritos y PDF para el PJN.

**La ventaja que puede ganar el mercado es la trazabilidad certificada.** Ningún competidor entrega un cálculo que un juzgado pueda verificar y reproducir: cada número con su norma y su fuente oficial, un sello que prueba que no se tocó y un código para comprobarlo. Iusia ya tiene la mitad de eso: cada paso trae fórmula, norma y fuente. Le falta que el servidor selle el cálculo.

**La ventana es ahora.** El 13/11/2026 la Sala II de la CFSS declaró inconstitucional la Ley 27.609 (*Galleta*), y otras cámaras la siguieron con fórmulas de reemplazo distintas. Viene una ola de juicios de reajuste que necesitan liquidaciones de 2021 a 2024 con varias fórmulas. El primero que las ofrezca completas, explicadas y comparadas gana a los estudios que litigan en volumen.

## 1. BlueCorp

### Qué es

- **Producto:** software de cálculo previsional, hoy en la web (BluWeb, sobre Microsoft Azure, sin instalar nada). Viene de una versión de escritorio, y los casos viejos se migran.
- **Antigüedad:** en 2010 su publicidad hablaba de 18 años de trayectoria, así que el producto tiene más de 30 años.
- **Usuarios declarados:** «10.000 usuarios» y «1.000.000 de expedientes» en la portada, y «más de 4000 usuarios activos» en la página de BluWeb. Las cifras no coinciden entre sí.
- **Clientes institucionales declarados:** ANSES, la Cámara Federal de la Seguridad Social, juzgados federales, el Cuerpo de Peritos de la CSJN, colegios profesionales, cajas y sindicatos. Es una lista propia, sin verificar.
- **Canal:** el Colegio de Abogados de San Isidro lo ofrece gratis a sus matriculados. Según el Colegio, algunos juzgados federales de la seguridad social piden ese cálculo antes de correr traslado de la demanda.

### Qué calcula

| Área | Lo que ofrece |
| --- | --- |
| Derecho | Edad y servicios exigidos, con servicios especiales y diferenciales. Moratorias 24.476, 27.705 («Óptima») y UCAP. Carga automática de servicios. |
| Haber inicial | Ley 18.037, Ley 24.241 y leyes especiales. Ayuda paga para el haber de caja: si no coincide con ANSES, lo analiza una persona. |
| Haber reajustado | Combinaciones de índices propias o por fallo: ISBIC, *Elliff*, *Badaro*, aumentos generales de ANSES. Fallos *Vergara* (promedio de 60 meses de autónomos y de dependencia), *Marinati* y *Vargas* (reajuste de la PBU), *Liechtenstein* (autónomos y confiscatoriedad por renta), *Alaniz* (movilidad 2020), *Delaude* y *Fernández Pastor*. También el haber a diciembre de 2001. |
| Reajuste por movilidad | Desde un recibo de haberes, sin reconstruir el haber inicial. |
| Retroactivo | Ley 18.037, 24.241 y especiales. Haberes cobrados reconstruidos desde un haber actual. Ganancias sobre el retroactivo. |
| Topes | Tope del haber máximo (Ley 24.463 art. 9 inc. 3 y Ley 18.037 art. 55). Res. SSS 6/2009 con el criterio de *Actis Caporale* (15 %). |
| Intereses | Tasa pasiva (Comunicación 14.290), tasa pasiva más 1 % mensual y tasas de la AFIP (Res. 589/2019). |
| Comparativos | Alternativas con y sin topes, con y sin ajuste de la PBU, con y sin el art. 26 de la Ley 24.241, Ley 27.426, Reparación Histórica, índice dólar y los fallos *Betancur*, *Valtuille*, *Márquez* y *Cortes*. Tabla y gráfico de barras. |
| Escritos | Demanda y nota de reclamo (Ley 18.037 y 24.241). Escrito de movilidad *Badaro* para casos ya reajustados. |
| Herramientas | Cálculo de intereses, actualización de importes, haber mínimo y máximo de un período, bonos y saldos consolidados, búsqueda de renta de autónomos, cálculo de multas, conversión de moneda y fecha de cese según el coeficiente. |
| Datos de ANSES | Importa la Historia Laboral (PDF), el detalle del beneficio (PRPA, PDF), el SICAM de autónomos y los haberes cobrados desde Mi ANSES con el CUIL y la Clave de la Seguridad Social. |
| Gestión | Alta de clientes con su Clave de la Seguridad Social y control de expedientes cada 7 o 15 días. Control de recibos, etiquetas, casos borrados recuperables y cuenta corriente de cada caso (quién calculó y cuándo). |
| Entrega | Informe en PDF, Excel, «Generar PDF para PJN» y una Constancia de Cálculo. Esa constancia es un desglose de lo que costó cada cálculo, no una prueba de cómo se calculó. |

No encontré en su sitio cálculos propios de pensión ni de retiro por invalidez como módulos aparte (sí los nombra dentro del derecho), ni el suplemento del 82 % del SMVM, ni cajas provinciales.

### Cómo cobra

Cobra por cálculo, en BluCoins (BC). **1 BC = $ 30.737,98 + IVA.**

| Plan (facturación anual, por mes + IVA) | BC por año | Usuarios |
| --- | --- | --- |
| Inicial: $ 76.205 | 50 | 1 |
| Junior: $ 152.409 | 100 | 1 |
| Silver: $ 239.756 | 180 | 1 |
| Gold: $ 334.460 | 270 | 2 |
| Platinum: $ 413.487 | 360 | 4 |
| Elite: $ 535.692 | 485 | 5 |

Precio de algunos cálculos, con el descuento ya aplicado:

| Cálculo | BC | Pesos aproximados, sin IVA |
| --- | --- | --- |
| Haber Ley 24.241 | 0,8 | $ 24.590 |
| Reajuste por movilidad | 1,3 | $ 39.959 |
| Retroactivo | 1 | $ 30.738 |
| Ayuda en el haber inicial, consulta técnica o consulta previsional | 1,5 | $ 46.107 |
| Importar la Historia Laboral | 0,375 | $ 11.527 |
| Cada alternativa del cuadro comparativo | 0,1 | $ 3.074 |
| Generar PDF para el PJN | 0,1 | $ 3.074 |

**Recalcular también cuesta.** Sin cambiar datos, 0,2 BC. Con datos cambiados, entre 0,125 BC (dentro de las 48 horas) y 1 BC (después de dos años). Un caso de reajuste completo (importar la historia, haber, movilidad, retroactivo y dos comparativos) ronda los 3,5 a 4 BC: más de $ 110.000 + IVA.

### Qué les duele a sus usuarios

Los hilos públicos de foros de abogados son viejos: la mayoría de 2008 a 2010 y el más reciente de noviembre de 2021. No describen la versión actual, pero muestran dolores que el modelo de producto no resolvió:

- **No se entiende el resultado.** Usuarios que no saben distinguir haber inicial, reajustado y retroactivo, ni qué opción del menú elegir. Tienen que preguntar en un foro qué índices usó el cálculo.
- **Dos programas, dos resultados.** BlueCorp y Jáuregui dan cifras distintas sobre el mismo caso, y ninguno coincide con ANSES. El abogado no sabe cuál presentar ni cómo explicar la diferencia.
- **Los fallos llegan tarde.** *Badaro* no estaba cargado en la web meses después del fallo. Otros criterios, como *Bruzzo* para la PBU, había que pedirlos aparte.
- **El costo y el soporte.** Hay que pagar antes de calcular, recalcular cuesta, y cuando el operador que hizo la liquidación ya no está, el caso pasa a otro programa.

### Otros competidores

| Competidor | Qué es | Relevancia |
| --- | --- | --- |
| Jáuregui (Revista de Jubilaciones y Pensiones) | Programa de reajustes con índices numerados y modelos de demanda. Según los foros, más caro que BlueCorp, con buena posventa | El otro programa que los foros nombran para liquidar |
| Moreno, y la Asociación de Abogados Previsionalistas | Cálculos por encargo, cobrados por caso | Servicio, no software |
| RivoLegal | Gestión de causas con liquidación de haberes por RIPTE y movilidad, seguimiento en el PJN e IA. Desde $ 10.999 por usuario por mes | Gestión del estudio, cálculo superficial |
| Veredicta, Lex-Doctor, LITIS, MetaJurídico | Gestión de expedientes, plazos y escritos. Sin cálculo previsional propio | Complemento, no competidor directo |
| PrevisionAR | Proyecto libre (.NET, local), en estado MVP y sin validación profesional | Señal de que hay demanda de una alternativa transparente |

## 2. Iusia hoy

Estado verificado el 05/12/2026:

- **Backend:** 952 tests en verde y lint limpio. Siete cálculos (`/v1/haber-inicial`, `/v1/retiro-invalidez`, `/v1/pension`, `/v1/moratoria`, `/v1/movilidad`, `/v1/liquidacion` y los regímenes diferenciales) y datos (`/v1/montos`, `/v1/indices`). Además, sesión, cuentas, estudio y casos guardados con el contenido cifrado (AES-GCM).
- **Datos oficiales:** cada fila con norma y fuente. Hasta dónde llegan:

  | Tabla | Último dato cargado |
  | --- | --- |
  | Montos de ANSES | 2026-12 |
  | Bono | 2026-12 |
  | IPC | 2026-10 |
  | RIPTE | 2026-09 |
  | Índice de remuneraciones de la SSSS | Ceses hasta el 27/02/2027 |
  | SMVM | 2027-04 |
  | Tasa pasiva del BCRA | 02/12/2026 |

- **Contrato:** OpenAPI 3.1 con 94 ejemplos JSON verificados contra la API.
- **Frontend:** doce pantallas, entre ellas carga del caso, haber inicial, retiro, pensión, movilidad, moratoria, liquidación, casos y entrega.
  - Importa la Historia Laboral desde un PDF o una foto, con OCR, dentro del navegador: el archivo no sale del equipo.
  - Entrega un expediente A4 para imprimir y una planilla XLSX.
- **Despliegue:** ninguno.
- **Abierto:** los issues de criterio y el pedido #159. El frontend v5 «Valores» (PR #190) ya está en `main`: cambia la identidad, la densidad y los formularios en pasos, no las funciones de esta lista.

## 3. Comparación función por función

Prioridad: **P0** bloquea la salida; **P1**, paridad necesaria en los primeros meses; **P2**, diferencial o demanda menor.

| Función | BlueCorp | Iusia | Brecha |
| --- | --- | --- | --- |
| Haber inicial Ley 24.241, altas desde 04/1995 | Sí | Sí: modo mensual con historia laboral (ceses desde el 28/02/2009) y modo simulación; ISBIC judicial | Sin brecha. Iusia muestra el criterio oficial y el judicial lado a lado |
| Altas de 07/1994 a 03/1995 y régimen de la Ley 18.037 | Sí | No | **P1:** pensiones derivadas y reajustes viejos |
| Regímenes especiales (docentes, universitarios, investigadores, magistrados, servicio exterior) | «Ley especial» | Sí, con cargos, simultaneidad, límite, deducción de la escala y título de ejecución | **Ventaja Iusia** |
| Regímenes diferenciales | Edad y servicios | Sí, con edad prorrateada, catálogo de actividades y compensación | **Ventaja Iusia**, con criterio pendiente (#94) |
| Retiro por invalidez y pensión | Dentro del derecho | Endpoints propios, con garantías y concurrencia | **Ventaja Iusia**, con criterio pendiente (#83) |
| Suplemento del 82 % del SMVM y bono | Bonos y refuerzos | Sí, mes a mes, con norma | Sin brecha |
| Determinación del derecho | Sí, con servicios automáticos | Cómputo de servicios, moratoria y diferenciales, pero sin un resultado único de derecho. Fecha óptima de cese: el haber con cada cese de los últimos 12 meses, llevado a un mismo mes, con la mejor y la primera fecha con derecho (T-97 a T-99) | **P1:** endpoint de derecho |
| Moratorias | 24.476, 27.705 y UCAP | Planificador de 24.476, 27.705 y UCAP. La deuda de la 24.476 no se valúa por falta de tablas | **P2:** valuar la 24.476 |
| Autónomos por categoría (*Makler*, *Vergara*, *Liechtenstein*), con SICAM | Sí | Solo importes mensuales cargados a mano | **P1** |
| Movilidad: legal y *Badaro* | Sí | Sí, desde 1995, con la cadena oficial validada al centavo | Sin brecha |
| Movilidad: *Sánchez* (1991 a 1995) | Sí | No | **P1**, junto con la Ley 18.037 |
| Ley 27.609 y *Galleta* (Ley 27.426 entre 2021 y 2024) | Comparativo de la Ley 27.426 | Tramos `ley_27426` y `titulo` (porcentajes por mes) | **P0 comercial:** variantes con nombre y con parámetros (IPC, 50 % IPC y 50 % RIPTE, empalme de 2024) |
| Decretos de 2020 frente a la Ley 27.426 | *Alaniz*, *Delaude* | Tramo `ley_27426` recalculado en 2020 | Sin brecha de motor. Falta presentarlo como criterio con nombre |
| Reajuste de la PBU (*Vargas*, *Marinati*, *Bruzzo*) | Sí | No | **P1:** necesita criterio del humano |
| Cuadro comparativo de alternativas | Sí, cobrado por alternativa | Oficial frente a judicial en el haber inicial | **P1:** escenarios múltiples en una sola llamada |
| Liquidación: diferencias, aguinaldo, prescripción, tope con umbral del 15 %, tasa pasiva | Sí | Sí, completa | Sin brecha |
| Haberes cobrados reconstruidos desde un recibo | Sí (F8) | No: se cargan mes a mes | **P1** |
| Ganancias sobre el haber y el retroactivo | Sí | No (el resultado lo advierte) | **P2:** necesita criterio |
| Otras tasas de interés | Tasa pasiva + 1 %, AFIP | Solo tasa pasiva | **P2** |
| Herramientas sueltas: intereses, actualización, mínimo y máximo de cualquier período | Sí | `/v1/montos` solo desde 2024-07, aunque las tablas van desde 1995 | **P1:** barato, los datos ya están |
| Importar la Historia Laboral | Sí, cobrado | Sí, gratis, en el navegador y con OCR | **Ventaja Iusia:** privacidad |
| Importar PRPA, recibos y SICAM | Sí | No | **P1** |
| Conexión con Mi ANSES usando la clave del cliente | Sí | No | Iusia no debería pedir la clave. Ver oportunidades |
| Escritos (reclamo, demanda) | Sí | No | **P2:** plantillas redactadas por un abogado |
| PDF para el PJN | Sí | Impresión del navegador | **P1:** PDF del servidor, con el límite de 5 MB del PJN |
| Trazabilidad | Ayuda normativa con enlaces a un diario de terceros. La constancia es de costos | Fórmula, norma y fuente oficial por paso. El servidor no recalcula lo que guarda, no hay historial y nada está sellado | **P0 diferencial:** constancia sellada y verificable |
| Cuenta corriente del caso (quién calculó y cuándo) | Sí | Un resultado por etapa, que se pisa | **P0**, junto con la trazabilidad |
| Gestión de clientes y expedientes | Sí | Casos por estudio con invitaciones. Sin expedientes ni alertas | **P2:** integración con el PJN más adelante |
| Precio | Por cálculo, con recálculo cobrado | Suscripción decidida, sin precio | **P0:** definir el plan y cobrar |
| Despliegue y operación | SaaS en Azure con soporte | Nada | **P0** |
| Accesibilidad y uso en el celular | Chrome, celular | WCAG 2.2 AA, cálculo rápido de un minuto, A4 | **Ventaja Iusia** |

## 4. Lo que Iusia tiene más fuerte para salir

1. **Cada número se puede defender.** Cada paso del resultado trae fórmula, norma y fuente oficial (Boletín Oficial, ANSES, SSS, BCRA, INDEC). BlueCorp remite a un diario jurídico de terceros.
2. **Los datos se controlan solos.** Cada tabla trae su norma y su enlace, y los tests encadenan los montos mes a mes al centavo. Un número mal transcripto rompe la cadena.
3. **Cobertura de lo vigente.** DNU 274/2024 mes a mes, bono, suplemento del 82 % del SMVM, regímenes especiales con cargos y título de ejecución, diferenciales, invalidez, pensión, moratoria y liquidación con tasa pasiva diaria.
4. **Oficial y judicial, lado a lado.** El profesional ve el criterio de ANSES y el judicial sobre la misma historia, sin cargar dos veces.
5. **Privacidad.** La Historia Laboral se lee en el navegador, los casos se cifran en reposo y nunca se pide la clave de ANSES.
6. **Recalcular no cuesta.** El motor corre en milisegundos. Una suscripción con recálculos ilimitados ataca el punto más irritante del modelo de BlueCorp.
7. **Producto moderno.** Asistente de carga, cálculo rápido frente al cliente, accesible y usable en el celular.

## 5. Lo que falla hoy

| Falla | Por qué importa | Prioridad |
| --- | --- | --- |
| No hay despliegue, dominio, copias automáticas ni monitoreo | No hay producto que vender | P0 |
| Los cálculos guardados los manda el navegador y el servidor no los recalcula (`api/casos.py`) | Un resultado guardado no prueba nada: se podría alterar antes de guardarlo | P0 |
| Cada etapa guarda un solo resultado y lo pisa | No hay historial ni cuenta corriente del caso | P0 |
| Los endpoints de cálculo no piden sesión ni tienen límite de uso | Cualquiera usa el motor gratis y puede saturarlo | P0 |
| El limitador de intentos vive en memoria y la base es un SQLite local | Solo funciona con una instancia | P0 para el diseño, P1 para escalar |
| Las tablas se actualizan a mano. La tasa pasiva tiene que estar al día para liquidar a la fecha actual | Un mes sin actualizar deja altas o liquidaciones en `SIN_DATOS` | P0 |
| `SECURITY.md` es la plantilla de GitHub | Sin canal para reportar vulnerabilidades | P0 |
| Validación jurídica abierta: #15 y los issues de criterio | Sin una firma del oficio, un estudio no arriesga una demanda | P0 |
| Suscripción manual, sin pagos ni facturación | No se puede cobrar | P0 |
| Sin términos, privacidad ni registro de la base | Riesgo legal: se guardan datos de salud de la invalidez | P0 |

## 6. Oportunidades

1. **La ola de la Ley 27.609.** Ofrecer *Galleta* y las variantes de las otras cámaras como criterios con nombre, comparados en una sola pantalla, con el empalme del DNU 274/2024. Es el reajuste que más se va a liquidar en 2027.
2. **Recálculos ilimitados y precio transparente.** Un abono plano por estudio contra el BluCoin. Hoy un caso completo en BlueCorp pasa los $ 110.000 + IVA.
3. **Trazabilidad que un juzgado puede comprobar.** Constancia sellada, código QR, verificación pública sin datos personales y reproducción del cálculo. Ataca de frente el «dos programas, dos resultados».
4. **Explicar la diferencia con ANSES.** Una conciliación automática que descompone la diferencia (promedio, índice, años, PBU, topes) reemplaza la ayuda paga del haber de caja.
5. **Nunca pedir la clave.** BlueCorp guarda la Clave de la Seguridad Social del cliente para descargar datos. Iusia puede leer los PDF (Historia Laboral, PRPA, recibos) en el navegador y ofrecer la misma comodidad con menos riesgo.
6. **Planillas para peritos.** Un XLSX con fórmulas vivas que rehacen la cuenta, más una constancia: el perito verifica sin confiar en el software.
7. **Canal institucional.** Los colegios ya compran licencias para sus matriculados (el caso del CASI). Una licencia por colegio con verificación pública puede ser la puerta de entrada.
8. **API para terceros.** Peritos, sindicatos y estudios grandes que quieran integrar el motor.

## 7. Trazabilidad para competir abiertamente

Hoy cada paso dice qué fórmula, qué norma y qué fuente usó. Para que un cálculo de Iusia sea una prueba hace falta que el servidor lo certifique:

| Pieza | Qué resuelve |
| --- | --- |
| **Constancia de cálculo en el servidor.** El backend calcula, guarda solicitud y respuesta, la versión del motor y el manifiesto de datos, y sella el registro con un hash encadenado y una firma | Nadie puede alterar un resultado sin que se note |
| **Manifiesto de datos.** Hash y último período de cada tabla, informados en cada resultado | Se sabe con qué datos exactos se calculó |
| **Linaje por paso.** Cada paso lista los valores de tabla que usó (tabla, período, valor, norma, enlace) y el criterio aplicado, con su estado de validación | Se defiende número por número |
| **Registro de criterios.** Cada criterio jurídico con un identificador, su fundamento y si el humano lo validó | El resultado avisa cuando un criterio sigue en discusión |
| **Verificación pública.** Un código y un QR en el PDF. Cualquiera comprueba fecha, versiones y huella sin ver datos personales | El juzgado o la contraparte comprueban sin cuenta |
| **Reproducción y diferencias.** Volver a correr una constancia y comparar dos: qué cambió (datos, criterio, solicitud) y cuánto | Explica por qué dos liquidaciones difieren |
| **Conciliación con ANSES.** La diferencia contra el haber de ANSES, descompuesta por causa | Responde la pregunta que hoy se hace en los foros |

El diseño de cada pieza está en la guía del backend (B-10 a B-16).

## 8. Plan para salir

| Fase | Contenido | Sale cuando |
| --- | --- | --- |
| 0. Poder operar | Despliegue, base y copias, seguridad, monitoreo, tablas automáticas, cobro y legales | Hay una URL pública estable, con copia restaurada en un simulacro, alertas activas y un pago de prueba cobrado y facturado |
| 1. Validar | H-02 (#15) con un previsionalista. Banco de 30 a 50 casos ficticios comparados con ANSES y con otro programa. Cierre de los criterios bloqueantes | Cada diferencia contra el control se explica por criterio, y los criterios usados están validados o marcados como pendientes en el resultado |
| 2. Diferenciar | Constancia sellada, verificación, manifiesto, linaje y conciliación | Un PDF entregado se puede verificar por QR y reproducir |
| 3. Paridad | Variantes de la Ley 27.609, escenarios, haberes cobrados reconstruidos, herramientas sueltas, PRPA, autónomos, PBU, Ley 18.037 y *Sánchez* | Un caso típico de reajuste se resuelve entero en Iusia sin otro programa |
| 4. Crecer | Escritos, Ganancias, PDF para el PJN, gestión de expedientes, API para terceros y escala | Según la demanda |

Las fases 1 y 2 pueden correr en paralelo con la 0. El lanzamiento comercial necesita 0, 1 y la variante *Galleta* de la 3. Con eso alcanza para una beta paga con estudios elegidos.

## 9. Riesgos

- **Credibilidad:** un error en una liquidación presentada cuesta más que cualquier brecha funcional. Por eso la validación (fase 1) va antes que la publicidad.
- **Criterio jurídico:** los agentes no inventan criterios. Cada módulo nuevo que dependa de jurisprudencia necesita un issue `criterio` resuelto por el humano.
- **Dependencia de datos:** sin la disposición trimestral de la SSSS, los ceses posteriores al 27/02/2027 quedan sin coeficientes. Sin la resolución mensual de ANSES, el mes nuevo no tiene montos.
- **Inercia del mercado:** BlueCorp tiene décadas, convenios con colegios y la costumbre de los juzgados. La entrada es por precio, transparencia y la ola de la Ley 27.609, no por paridad total.
- **Datos personales:** Iusia guarda historias laborales y datos de salud. Una filtración termina el producto. El cifrado en reposo ya existe; faltan la operación segura y el marco legal.

## Fuentes

- BlueCorp: [portada](https://www.bluecorp.com.ar/), [servicios](https://www.bluecorp.com.ar/services.html), [BluWeb](https://www.bluecorp.com.ar/web-app.html), [planes](https://www.bluecorp.com.ar/pricing.html) y [precios por cálculo](https://www.bluecorp.com.ar/precios).
- Colegio de Abogados de San Isidro: [servicio de cálculo previsional](https://www.casi.com.ar/SERVICIO3).
- Foros de Portal de Abogados: [t=261108](https://portaldeabogados.com/foros/viewtopic.php?t=261108), [t=38328](https://www.portaldeabogados.com/foros/viewtopic.php?t=38328), [t=18946](https://portaldeabogados.com/foros/viewtopic.php?t=18946), [t=88806](https://portaldeabogados.com/foros/viewtopic.php?t=88806) y [t=111545](https://portaldeabogados.com/foros/viewtopic.php?t=111545).
- Otros: [PrevisionAR](https://github.com/Vartencito/PrevisionAR), [RivoLegal](https://rivolegal.com/soluciones/abogados-previsionales.html) y la [comparativa de Veredicta](https://veredicta.com.ar/blog/mejor-software-abogados-previsionalistas), que es de un proveedor.
- Presentaciones en el PJN (límite de 5 MB por archivo): [guía del PJN](https://servicios.pjn.gov.ar/formularios_externos/Importantes/Escritos.pdf).
- Jurisprudencia y normas: las de [`informe-tecnico-haber-jubilatorio.md`](informe-tecnico-haber-jubilatorio.md).
