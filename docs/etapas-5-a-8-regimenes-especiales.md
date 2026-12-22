# Regímenes especiales: qué falta (etapas 5 a 8)

**Para:** antigravity, y quien siga con el plan. **Fecha:** 2026-12-16. **Preparado por:** claude, a pedido del humano.

El plan tiene ocho etapas. Las cuatro primeras están en `main`, la 5, la 6 y la 7 están hechas y falta la 8. Este documento dice qué hay que hacer en cada una, qué falta leer antes y cuándo está terminada. La investigación completa, con fallos y fuentes, está en [`regimenes-especiales.md`](regimenes-especiales.md).

## 1. Dónde estamos

| Etapa | Qué | Estado |
| --- | --- | --- |
| 1 | Catálogo de 32 actividades penosas o insalubres | En `main` (#356) |
| 2 | Movilidad propia de los regímenes especiales | En `main` (#358) |
| 3 | Años diferenciales equivalentes, como reclamo posible | En `main` (#364) |
| 4 | Prorrateo docente con servicios comunes | En `main` (#375) |
| **5** | **Jubilación especial por VIH o hepatitis (Ley 27.675)** | **Hecha: contrato (#379), backend (#380) y pantalla (#381)** |
| **6** | **Aeronavegantes, Antártida y dos regímenes en un caso** | **Hecha: contrato (#391), backend (#392) y pantalla (#393)** |
| **7** | **Invalidez y pensión en los regímenes especiales** | **Hecha: contrato (#385), backend (#386) y pantalla (#387)** |
| **8** | **Derechos adquiridos y regímenes derogados** | **Falta. Textos anteriores leídos en parte** |

El motor está en la versión 1.4.0, con 60 criterios, todos pendientes de validación.

**Falta la 8**, que alcanza a pocos casos. La 7 se hizo antes que la 6 porque corregía un resultado equivocado: Iusia calculaba el retiro de un docente o de un magistrado como si fuera del régimen general.

## 2. Quién hace cada parte

Cada etapa lleva tres PR, en este orden. Los dominios son los de [`AGENTS.md`](../AGENTS.md):

| PR | Rama | Quién |
| --- | --- | --- |
| Contrato: `contracts/`, con ejemplos ficticios | `claude/…` | claude; lo revisa antigravity |
| Backend: motor, tablas y tests | `claude/…` | claude |
| Pantalla: `frontend/`, con sus tests | `antigravity/…` | antigravity |

**antigravity no puede escribir en `backend/`**: `agent-guard` rechaza el PR. Si el humano quiere que haga una etapa entera, tiene que pedirlo, y esa parte va en una rama `humano/…`.

## 3. Etapa 5: jubilación especial de la Ley 27.675

**Hoy:** la API la calcula con `prestacion: jubilacion_ley_27675`, y la carga del caso la ofrece como «Jubilación especial (Ley 27.675)».

### Qué dice la norma

- **Requisitos** ([Ley 27.675](https://www.argentina.gob.ar/normativa/nacional/norma-368130/texto) art. 25):
  - 50 años al pedirla;
  - 20 años de servicios en regímenes de la reciprocidad;
  - 10 años desde el diagnóstico, también al pedirla.
- **Hepatitis B o C:** solo si condiciona la vida o genera un impedimento (art. 24). El Ministerio de Salud se lo informa a ANSES ([Decreto 804/2022](https://www.argentina.gob.ar/normativa/nacional/norma-375863/texto), anexo pt. 1).
- **Haber:** PBU, PC y PAP (art. 25), con la movilidad general (art. 26).
- **Incompatible** con el trabajo en relación de dependencia (art. 27).
- **[Res. SSS 42/2022](https://www.argentina.gob.ar/normativa/nacional/norma-376498/texto):**
  - no se compensan servicios con exceso de edad, «a excepción de que se hubiera excedido la edad exigida por dicha ley para la obtención de la jubilación ordinaria» (art. 1 inc. a);
  - no valen los servicios por declaración jurada, y sí los planes de regularización (art. 1 incs. b y c);
  - es compatible con los suplementos de los regímenes especiales (art. 3).

> **Corrección al plan.** El diseño decía que nunca hay compensación por exceso de edad. Hay una excepción: pasada la edad ordinaria (60 la mujer, 65 el varón), sí.

### Qué hay que hacer

**Contrato**

- [x] `HaberInicialSolicitud.prestacion` suma `jubilacion_ley_27675`.
- [x] Campo nuevo `fecha_diagnostico`, obligatorio solo con esa prestación. `fecha_solicitud` ya existe y pasa a ser obligatoria en este caso.
- [x] Ejemplos dorados `haber-inicial-ley-27675` y `haber-inicial-ley-27675-hijos`, con su control en `contracts-ci.yml`.

**Backend**

- [x] `motor/ley_27675.py` con los tres requisitos. El haber lo calcula `calcular_haber_inicial`, como siempre.
- [x] La edad y los años desde el diagnóstico se miden a la `fecha_solicitud`, no al cese.
- [x] La compensación de 2 años de edad por 1 de servicios, solo desde la edad ordinaria.
- [x] Avisos: la incompatibilidad, la condición de la hepatitis, la declaración jurada y la prorrata si otra caja otorga el beneficio (Res. SSS 42/2022 art. 2).
- [x] Responder 422 si llega junto con un régimen especial o con servicios diferenciales, hasta resolver el punto 2 de «Para resolver».

**Pantalla**

- [x] «Jubilación especial (Ley 27.675)» en la lista de prestaciones de `CaseWizard.tsx`, con su nombre en `caseLabels.ts`. `haberLabels.ts` no cambia: nombra las otras vías, y la API nunca ofrece esta como alternativa.
- [x] La fecha del diagnóstico y la de la solicitud, solo con esa prestación.
- [x] No pedir qué enfermedad es: para el cálculo alcanza la fecha. Es un dato de salud y queda solo en el caso cifrado. La verificación pública de una constancia hoy no muestra la solicitud, y tiene que seguir así. El PDF sellado sí la lleva adjunta, con la fecha del diagnóstico: la carga lo avisa.

### Casos que tienen que andar (ficticios)

| Caso | Resultado |
| --- | --- |
| 52 años, 22 de servicios, diagnóstico hace 12 | Cumple |
| 49 años, 22 de servicios, diagnóstico hace 12 | No cumple la edad |
| 52 años, 22 de servicios, diagnóstico hace 9 | No cumple la antigüedad del diagnóstico |
| Varón de 64, 18 de servicios, diagnóstico hace 12 | No cumple: no pasó los 65 y no compensa |
| Mujer de 64, 18 de servicios, diagnóstico hace 12 | Cumple: pasó los 60 por 4 años, que compensan 2 |

### Para resolver

1. Si los años por hijos del Decreto 475/2021 cuentan para los 20 años. Las normas leídas no lo dicen en forma expresa. Iusia los cuenta, con un aviso y el criterio pendiente `HIJOS_EN_LA_LEY_27675`: el art. 22 bis de la Ley 24.241 los admite para llegar a la PBU, que integra esta jubilación.
2. Cómo se liquida junto con el suplemento de un régimen especial (art. 3 de la resolución).
3. El retiro y la pensión de estas personas (art. 4 de la resolución). Con 20 años de servicios son aportantes regulares; con 10, alcanzan 12 meses de aportes en los últimos 60. Resuelto en la etapa 7: la condición del aportante la declara el usuario, y la ayuda del campo le dice esta regla.

## 4. Etapa 6: aeronavegantes, Antártida y dos regímenes en un caso

**Hoy:** el catálogo tiene 34 actividades, con los arts. 3 y 4 del Decreto 4257/68. Cada servicio puede llevar su actividad, y la edad y los años se prorratean entre todas. Antes, la API respondía 422 a un caso con dos regímenes diferenciales.

### Qué dice la norma

[Decreto 4257/68](https://www.argentina.gob.ar/normativa/nacional/decreto-4257-1968-170834/actualizacion), releído el 2026-12-16:

- **Aeronavegantes (art. 3):** 50 años y 30 de servicios. El cómputo simple se bonifica con un año por cada:

  | Horas de vuelo | Quién |
  | --- | --- |
  | 400 | Trabajo aéreo (no entran taxi, propaganda ni fotografía) |
  | 600 | Instructor o inspector |
  | 620 | Piloto que actúa solo, o que no entra en el primer grupo |
  | 775 | Pilotos que alternan y demás aeronavegantes con función aeronáutica |
  | 1.000 | Personal auxiliar |

  - La bonificación no puede pasar del 50 % del total computado.
  - Las fracciones de más de 6 meses no cuentan como años enteros.
  - Solo valen las horas que certifica la autoridad aeronáutica.
- **Antártida e Islas del Atlántico Sur (art. 4):** 55 años y 30 de servicios. El tiempo se computa doble.
- **Los dos:** solo en relación de dependencia (art. 5), con el haber del régimen común (art. 6).
- **Con otras tareas (art. 7):** remite al art. 65 del Decreto 55.211/35.

### Lo que había que averiguar

- [x] **El art. 65 del Decreto 55.211/35.** Se leyó en el [Boletín Oficial del 29/01/1935](https://archive.org/details/Boletin_Oficial_Republica_Argentina_1ra_seccion_1935-01-29): se suma el porcentaje que cada tiempo es del que exige su régimen, y hay derecho desde el 100 %. Es la misma cuenta que el art. 16 del Decreto 8525/68, que además dice cómo baja la edad y de dónde se descuenta lo que sobra.
- [x] **Si los años bonificados o dobles suman en la PC y la PAP.** No suman, como en la etapa 4: el haber es el del régimen común (art. 6). Ninguna norma leída lo aclara, así que es un criterio pendiente.
- [x] **La edad de la Antártida.** Baja con los años dobles. El decreto no lo dice: también es un criterio pendiente.
- [x] **El tope del 50 % de los aeronavegantes.** Sigue el ejemplo de la Circular ANSeS (GP) 62/93, leído en un trabajo de Guillermo Jáuregui y no en el texto oficial. Con la letra del decreto, el tope es menor. Si el tope actúa, el resultado muestra los dos.

**El plan y lo que se hizo difieren en un punto:** no hay un campo `antartida`. Elegir la actividad del art. 4 ya dice que el tiempo vale doble.

### Qué hay que hacer

**Contrato**

- [x] `Servicio.horas_vuelo`: lista de `{ categoria, horas }`, con la actividad `decreto_4257_art3`.
- [x] `Servicio.actividad_diferencial`, por servicio, para mezclar actividades. La de la solicitud sigue valiendo.
- [x] `actividades` en el resultado: los meses trabajados, bonificados y computados de cada una.
- [x] Ejemplos dorados `haber-inicial-aeronavegante`, `haber-inicial-antartida` y `haber-inicial-dos-diferenciales`.

**Backend**

- [x] Las bonificaciones y el prorrateo, en `motor/computo_diferencial.py`. Los casos con varias actividades, en `motor/varias_actividades.py`.
- [x] El prorrateo con varias actividades, cada una con su edad E_i y sus años N_i:
  - años equivalentes = comunes + Σ n_i × 30 / N_i;
  - edad = E_gen − Σ (E_gen − E_i) × n_i / N_i, sin bajar de la menor E_i.
- [x] Criterios pendientes `BONIFICACION_HORAS_DE_VUELO`, `ANTARTIDA_CON_SERVICIOS_COMUNES` y `DOS_REGIMENES_DIFERENCIALES`.
- [x] El reclamo de la etapa 3 viene en la mezcla solo si las tareas penosas que exigen menos de 30 años exigen todas los mismos.
- [x] Con ninguno o un régimen, el resultado es idéntico al anterior: 20.000 casos ficticios comparados.

**Pantalla**

- [x] Las dos actividades en el selector. Cada una necesita su nombre en `activityLabels` (lo exige `tsc`) y su rubro en `activitySectors.ts` (lo exige el test).
- [x] Las horas por función, solo con aeronavegantes.
- [x] La actividad por servicio, sin complicar el caso común de una sola: aparece al marcar «Los servicios son de actividades distintas».

### Casos que tienen que andar (ficticios)

| Caso | Cuenta |
| --- | --- |
| Piloto que alterna, 22 años y 7.750 horas | 7.750 / 775 = 10 de bonificación; 32 años. El tope es 16: cumple los 30 |
| 6 años en la Antártida y 18 comunes | 6 × 2 + 18 = 30 años; edad 65 − 10 × 12 / 30 = 61 |
| Varón: 10 años de camionero (55 y 25), 10 en mina subterránea (50 y 25) y 6 comunes | 6 + 12 + 12 = 30 años; edad 65 − 4 − 6 = 55 |

### Lo que no cubre

- **Discapacidad o ceguera con otra actividad.** Responde 422: sus leyes miran todos los servicios y no prorratean.
- **La compensación con el exceso de edad**, desde la edad prorrateada. El Decreto 8525/68 art. 16 inc. d) la admite, pero Iusia la hace solo en rural y en docentes: ver la sección 7.
- **Criterios pendientes** (#94): `BONIFICACION_HORAS_DE_VUELO`, `ANTARTIDA_CON_SERVICIOS_COMUNES` y `DOS_REGIMENES_DIFERENCIALES`.

## 5. Etapa 7: invalidez y pensión en los regímenes especiales

**Hoy:** `/v1/retiro-invalidez` y `/v1/pension` reciben `regimen` y `regimen_especial`, y las dos pantallas piden el régimen del cargo. Antes, el retiro salía siempre como 70 % o 50 % del ingreso base, y la pensión de quien murió en actividad partía de esa misma cuenta.

**Ejemplo ficticio.** Una docente con un cargo de $ 1.600.000,00 se incapacita en funciones, con 12 años docentes.

- Ley 24.016 art. 6: 82 % × 1.600.000 = **$ 1.312.000,00**, aunque no llegue a los años.
- Iusia antes de esta etapa, con un ingreso base igual al cargo: 70 % × 1.600.000 = $ 1.120.000,00.

### Qué dice la norma

El plan pedía leer estas normas. Se leyeron el 2026-12-16 y son más claras de lo esperado:

| Régimen | Invalidez | Pensión |
| --- | --- | --- |
| Docente ([Ley 24.016](https://www.argentina.gob.ar/normativa/nacional/norma-415/texto); [Res. SSS 33/2005](https://www.argentina.gob.ar/normativa/nacional/norma-105932/actualizacion)) | En funciones: igual a la ordinaria, 82 % del cargo, aunque no reúna edad ni años (art. 6) | Régimen general en lo no previsto (art. 2) |
| Universitario ([Res. SSS 33/2009](https://www.argentina.gob.ar/normativa/nacional/resoluci%C3%B3n-33-2009-160604/actualizacion), art. 1 incs. f y g) | En actividad y con 66 % o más: igual a la ordinaria, sin los 60 meses en el cargo | Beneficiarios del art. 53 y porcentajes del art. 98 inc. 3 de la Ley 24.241, sobre el haber del causante |
| Investigador ([Ley 22.929](https://www.argentina.gob.ar/normativa/nacional/norma-47999/actualizacion)) | En actividad: igual a la ordinaria, 85 % del cargo, con cualquier edad o antigüedad (art. 8) | Normas generales en lo no previsto (art. 2) |
| Magistrado ([Ley 24.018](https://www.argentina.gob.ar/normativa/nacional/norma-417/actualizacion) arts. 30 y 32; [Res. SSS 10/2020](https://www.argentina.gob.ar/normativa/nacional/norma-337512/actualizacion) anexo I pts. 6 y 8) | En funciones: 82 % del promedio de 120 remuneraciones, o de las que haya. Definitiva desde el inicio | Arts. 53 y 98 de la Ley 24.241 |
| Servicio Exterior ([Ley 22.731](https://www.argentina.gob.ar/normativa/nacional/ley-22731-79746/actualizacion) arts. 5 y 5 bis; Res. SSS 10/2020 anexo II pts. 2 y 3) | Igual que el magistrado, por la categoría | Igual que el magistrado |

**Regularidad de los aportes:**

- universitario (invalidez), magistrado y Servicio Exterior: no se exige;
- docente en funciones: cuenta como regular para la invalidez y la pensión (Res. SSS 33/2005 art. 6);
- investigador: cuenta como regular si se incapacita o muere en actividad (Res. SSS 41/2005 art. 4).

### Lo que había que averiguar

- [x] **Cómo lo paga ANSES.** Como en la ordinaria: la prestación de la Ley 24.241 más un suplemento hasta el 82 % del cargo. En la pensión, las dos partes se multiplican antes por el porcentaje del grupo. Si el causante ya cobraba la jubilación docente, los porcentajes van sobre el haber y el suplemento. Es la circular PREV-11-51/16, leída en el [instructivo de UNTER](https://www.unter.org.ar/wp-content/uploads/2023/02/instructivo-jub_compressed.pdf) (págs. 24 a 26): una copia del sindicato, no del sitio de ANSES.
- [x] **Si es transitorio.** El del docente, como el general. El del magistrado y el del Servicio Exterior, definitivo desde el inicio (Res. SSS 10/2020 anexo I pt. 6.a). De universitarios e investigadores, las normas leídas no lo dicen, y el resultado lo avisa.
- [x] **Si se aplica el haber máximo.** En docentes, universitarios e investigadores, no: va la deducción del art. 9 ap. 2 de la Ley 24.463 (Res. SSS 33/2005 art. 8, 33/2009 art. 3 y 41/2005 art. 5). En magistrados y Servicio Exterior, ninguna norma leída lo aplica. Si el haber general ya alcanza al del régimen, rige el cálculo general, con su haber máximo.

**El plan y lo que se hizo difieren en tres puntos:**

- el régimen de la pensión va en el causante, no en la solicitud, porque es suyo;
- el esquema es propio (`RegimenEspecialContingencia`) y más chico que el de la ordinaria: no pide años ni edad, porque acá no se exigen;
- la ley de la pensión es la vigente a la muerte, así que un magistrado o un diplomático con invalidez o muerte anterior al 07/04/2020 responde 422, como en la ordinaria.

### Qué hay que hacer

**Contrato**

- [x] `RetiroInvalidezSolicitud` y `CausantePension` suman `regimen` y `regimen_especial`.
- [x] `en_funciones` dice si la persona estaba en funciones: de eso depende el haber especial. Lo declara el usuario.
- [x] Ejemplos dorados `retiro-invalidez-docente`, `retiro-invalidez-magistrado`, `pension-docente` y `pension-magistrado`.

**Backend**

- [x] `motor/especial_en_contingencia.py`, con las bases y la deducción que ya tenía `regimenes_especiales.py`.
- [x] En la pensión, la ley es la vigente a la fecha de la muerte (Ley 24.241 art. 161 inc. b).
- [x] Sin `regimen`, el resultado es idéntico al del motor de `main`: 16.000 casos ficticios comparados.

**Pantalla**

- [x] El régimen y sus campos en `RetiroPage.tsx` y `PensionPage.tsx`, con los componentes de la carga del caso (`SpecialRegimeFields.tsx`).
- [x] Los pasos, los avisos y los criterios, como vienen de la API.
- [x] El retiro sigue en Movilidad con su régimen. La pensión especial no se puede proyectar, y la pantalla lo dice.

### Lo que no cubre

- **La movilidad de una pensión especial.** Sigue a una parte de la remuneración del cargo, y la API solo mueve el haber entero.
- **La pensión de un docente, un universitario o un investigador jubilado sin el suplemento.** Responde 422.
- **La simultaneidad universitaria** en el retiro y la pensión.
- **Los 12 meses en el cargo** que pide la circular: ver la sección 7.
- **El Excel** del retiro y de la pensión, que no existe en ningún régimen.
- **Criterios pendientes** (#88): `SUPLEMENTO_EN_INVALIDEZ_Y_PENSION`, `DEDUCCION_EN_LA_PENSION_DEL_GRUPO`, `PENSION_ESPECIAL_SIN_MAXIMO`, `LIMITE_DEL_CARGO_SOLO_EN_LA_ORDINARIA` e `INVESTIGADOR_SIN_24_MESES`.

## 6. Etapa 8: derechos adquiridos y regímenes derogados

**Hoy:** con un cese anterior al 07/04/2020, un magistrado o un diplomático recibe 422: «rige el régimen previo, que no se modela».

### Qué dice la norma

- **Quién conserva el texto anterior** ([Res. SSS 10/2020](https://www.argentina.gob.ar/normativa/nacional/norma-337512/actualizacion) anexo I pt. 11 y anexo II pt. 7): quien al entrar en vigencia la Ley 27.546 ya tenía la edad y los años del régimen anterior. Lo respalda la Ley 24.241 art. 161, segundo párrafo.

> **Corrección al plan.** El diseño lo habilitaba solo para ceses anteriores al 07/04/2020. Lo que importa es haber cumplido los requisitos a esa fecha. Quien los cumplió en 2019 y cesó en 2023 también conserva el derecho, y hoy Iusia le calcula con el texto nuevo sin avisarle.

- **Textos anteriores,** leídos en su versión original:

| | Magistrado ([Ley 24.018](https://www.argentina.gob.ar/normativa/nacional/norma-417/texto) arts. 9 y 10) | Servicio Exterior ([Ley 22.731](https://www.argentina.gob.ar/normativa/nacional/ley-22731-79746/texto) arts. 3 y 4) |
| --- | --- | --- |
| Edad | 60 años, los dos sexos | 65 años, los dos sexos |
| Servicios | 30, con 20 de aportes; y 15 continuos o 20 discontinuos en la Justicia, con 5 en los cargos del art. 8, o los últimos 10 en esos cargos | 30, con 15 continuos o 20 discontinuos en el Servicio Exterior |
| Haber | 82 % de la remuneración del cargo al cese | 85 % de la categoría más alta, con 4 años en ella |

### Antes de programar

- [ ] Confirmar que esos artículos no cambiaron entre su sanción y abril de 2020.
- [ ] Verificar en una fuente oficial los fallos de la Ley 22.955 (*Cassella*, *Brochetta* y *Redondo de Negri*). Hoy salen de una nota periodística de 2010.
- [ ] Preguntarle al humano si la Ley 22.955 vale la pena: el 82 % llega hasta el 30/03/1995, y la movilidad de Iusia empieza en abril de 1995.

### Qué hay que hacer

- [ ] **Contrato:** `RegimenEspecialSolicitud.texto_anterior_ley_27546`, con un ejemplo dorado por régimen.
- [ ] **Backend:** controlar que los requisitos estén cumplidos al 07/04/2020, calcular con el texto anterior y sacar el 422 para esos casos.
- [ ] **Backend:** si los datos muestran que ya cumplía a esa fecha y no se pidió, avisarlo. Eso se puede adelantar a cualquier etapa.
- [ ] **Pantalla:** la opción, solo en magistrados y Servicio Exterior, con una ayuda que diga a quién le sirve.

## 7. Pendientes sueltos

No entran en ninguna etapa, pero conviene no perderlos.

**De los regímenes especiales**

- [x] **Docente sin otros servicios al que le faltan años.** Con 24 años docentes y 62 de edad, la Res. SSS 98/2006 le permite compensar. Hecho en T-184 a T-186, como criterio pendiente (`COMPENSACION_DOCENTE_POR_EDAD`).
- [x] **Magistrado al que le faltan años en el cargo.** La Ley 24.018 art. 10 bis le reconoce la diferencia en proporción a los servicios. Hecho en T-181 a T-183, como criterio pendiente (`PRORRATA_TEMPORE_MAGISTRADOS`).
- [ ] **Aviso por *Justo*.** La Corte admitió en la Ley 24.018 a un cargo que la Res. SSS 10/2020 excluía. El resultado no lo dice.
- [ ] **Discapacidad (Ley 20.475 art. 5).** Falta el 1 % por cada año que pasa de 20. Hay que averiguar cómo lo paga ANSES.
- [ ] **Fechas de cese.** Sigue respondiendo 422 en los regímenes especiales.
- [x] **Los 12 meses en el cargo.** La circular PREV-11-51/16 (acápite d) no los pide para acceder: si el cargo al cese no los tiene, toma el inmediato anterior. La Ley 24.016 art. 4 y la Res. SSS 33/2005 art. 7 no piden ese mínimo, así que el haber no cambia y el resultado avisa la otra base (T-184 a T-186, `DOCENTE_12_MESES_EN_EL_CARGO`).
- [ ] **La movilidad de una pensión especial**, con la parte del grupo (etapa 7).
- [ ] **La compensación desde la edad prorrateada.** El Decreto 8525/68 art. 16 inc. d) la admite para cualquier prorrateo. Sumarla a los diferenciales cambia resultados que ya existen.
- [ ] **Las fracciones de mes en la edad prorrateada.** El inc. e) las descarta. Con una sola actividad, Iusia las exige. También cambia resultados.
- [ ] **La edad de los aeronavegantes.** Un comentario de la UNLP (*Barone*) sostiene que son 55 años por la Ley 24.241 art. 157. Iusia usa los 50 del decreto.

**De validación: no los puede cerrar un agente**

- [ ] Un previsionalista tiene que validar los criterios. De estos regímenes hay 24: 15 remiten al #88 y 9 al #94. Los dos issues figuran cerrados, pero los criterios siguen pendientes en `backend/data/criterios.csv`.
- [ ] Comparar las etapas 2, 3, 4, 6 y 7 con una liquidación, una sentencia y un expediente reales. Hasta ahora todo se probó con casos ficticios, y esos datos no pueden ir al repositorio.

**De la pantalla (antigravity)**

- [x] **#366** se mergeó el 2026-12-16.
- [ ] **Siete recorridos de navegador fallan en `main` desde antes de la etapa 3:** 3 con la demostración y 4 contra el backend. Vienen de #355 y #343. Eran once: la etapa 7 arregló los de retiro y pensión, y otros dos pasan con el backend en el puerto 8000. Hay arreglos empezados y sin commitear en la rama `humano/e2e-al-dia`, en la PC de claude: coordinar antes de rehacerlos.
- [ ] **Las seis tarjetas de «Empezar un trámite», en Inicio, son enlaces sin nombre accesible.** Un lector de pantalla no dice adónde llevan. Pasa desde #355: el `<article>` de adentro del enlace corta el nombre (`InicioPage.tsx`). Con un `<div>` se resuelve.

## 8. Cómo se trabaja cada etapa

1. Partir de `origin/main` actualizado y leer los PR abiertos. La última tarea usada es T-141.
2. Abrir un issue por PR. Orden: contrato, backend, pantalla.
3. Si una norma no respalda el diseño, parar y avisarle al humano antes de programar. Si hay dos lecturas con respaldo, mostrar las dos, como en la etapa 3.
4. Todo criterio sin validar entra como `pendiente` en `backend/data/criterios.csv`, y el resultado lo avisa.
5. Si cambia algún resultado, subir `VERSION_MOTOR`, regenerar los ejemplos de constancias, salud y manifiesto, y actualizar en `contracts-ci.yml` la versión y la cantidad de criterios.
6. Comparar con el motor de `main`: los casos que ya andaban tienen que dar lo mismo.
7. El frontend no calcula montos: muestra lo que devuelve la API, con su fórmula, su norma y su fuente.
8. Solo datos ficticios en el repositorio.
9. Al cerrar, una entrada en `MEMORY.md` y el estado de la etapa en este documento y en el plan.

**Pruebas antes de abrir cada PR:**

| Parte | Comandos |
| --- | --- |
| Backend, en `backend/` | `ruff check .`, `ruff format --check .` y `pytest` |
| Pantalla, en `frontend/` | `npm run typecheck`, `npm run lint`, `npm run test` y `npm run build` |
| Navegador, en `frontend/` | `npm run test:e2e` (demostración) y `npm run test:e2e:integration` (backend en el puerto 8000) |
| Tipos del contrato, en `frontend/` | `npm run generate:api` |

**Una etapa está terminada** cuando los tres PR están en `main`, los ejemplos dorados salen exactos desde la pantalla, los casos de su tabla andan y lo que no se pudo verificar está escrito.
