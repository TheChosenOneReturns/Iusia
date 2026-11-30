# 01 · Roles y funciones

claude construye el motor que calcula, antigravity construye la experiencia que lo usa y el humano decide qué se hace y aprueba lo que entra a `main`. Ningún módulo tiene dos dueños.

## Perfiles

| | claude | antigravity | humano |
| --- | --- | --- | --- |
| Herramienta | Claude Code (terminal), PC 1 | Google Antigravity (IDE con navegador), PC 2 | GitHub |
| Fortaleza que se aprovecha | Razonamiento sobre normas y fórmulas, datos, tests exhaustivos | Interfaz, iteración visual, pruebas en navegador | Criterio jurídico y de producto |
| Dominio | `backend/` | `frontend/` | Todo el repositorio |
| Rama | `claude/<tema>` | `antigravity/<tema>` | `humano/<tema>` |

## Qué crea claude

| Id | Módulo | Contenido | Sección del informe técnico |
| --- | --- | --- | --- |
| B1 | Tablas de datos | Series fechadas: IPC, RIPTE, índice de salarios, ISBIC, coeficientes de la SSSS, montos de ANSES (mínimo, máximo, PBU, PUAM, bases), movilidad oficial, tasa pasiva del BCRA y bono. Cada fila con norma y fuente. | 4, 5 y 9 |
| B2 | Motor: haber inicial | Requisitos, promedio de remuneraciones actualizadas, PBU + PC + PAP, topes, autónomos y servicios mixtos | 3 y 4 |
| B3 | Motor: movilidad | Reajuste mensual encadenado por tramos normativos, de la Ley 26.417 al DNU 274/2024 | 5 |
| B4 | Motor: casos especiales | Edad avanzada, invalidez, pensión, PUAM, regímenes del 82 % y 85 %, diferenciales | 6 |
| B5 | Motor: liquidación de sentencias | Diferencias mensuales, prescripción, intereses a tasa pasiva, tope del 15 % | 8 |
| B6 | API REST | Endpoints del contrato, validación de entrada y errores con código y mensaje | 10 |
| B7 | Actualización mensual de datos | Script que incorpora los índices nuevos y abre un PR con la fuente citada | 9 |
| B8 | Tests del backend | Unitarios, casos dorados del informe y tests de contrato contra `contracts/ejemplos/` | 10 |
| B9 | Redacción del contrato | Propone el OpenAPI y los ejemplos; antigravity los revisa antes del merge | 10 |

## Qué crea antigravity

| Id | Módulo | Contenido |
| --- | --- | --- |
| F1 | Cliente del contrato | Tipos y cliente HTTP generados desde `contracts/openapi.yaml`, y modo mock para trabajar sin backend |
| F2 | Carga del caso | Formulario por pasos: régimen, fechas, servicios e historia laboral (carga manual e importación CSV) |
| F3 | Resultado del haber inicial | Desglose de PBU, PC, PAP y topes, con la fórmula y la norma de cada paso |
| F4 | Simulador de movilidad | Evolución mensual del haber y comparación de fórmulas, en gráfico y tabla |
| F5 | Liquidación de sentencias | Carga de la sentencia, tabla mensual de diferencias e intereses, total a cobrar |
| F6 | Exportación | Informe del caso en PDF y en planilla |
| F7 | Tests del frontend | Componentes y E2E en navegador, contra el mock y contra el backend real |
| F8 | Diseño y accesibilidad | Sistema visual y textos claros para usuarios no técnicos |

## Qué no hace cada uno

- **claude** no escribe interfaz, estilos ni tests E2E. Si a una pantalla le falta un dato, lo resuelve en el contrato.
- **antigravity** no calcula montos en el frontend: todo número que se muestra viene de la API, junto con su trazabilidad. Puede formatear, ordenar y graficar, pero no calcular.
- **Ninguno** mergea PRs, edita PRs del otro ni cambia las reglas (`AGENTS.md`, `docs/colaboracion/`, guardas) sin aprobación del humano.

## Matriz de responsabilidades

R = lo hace · A = aprueba · C = se le consulta antes · I = se le informa después.

| Área | claude | antigravity | humano |
| --- | --- | --- | --- |
| Contrato (`contracts/`) | R | C | A |
| Motor y API (`backend/`) | R | I | A |
| Datos e índices (`backend/data/`) | R | I | A (valida fuentes) |
| Interfaz (`frontend/`) | I | R | A |
| Tests E2E | C | R | A |
| CI de cada dominio | R (`backend-ci`, `contracts-ci`) | R (`frontend-ci`) | A |
| Reglas y guardas | C | C | R y A |
| `MEMORY.md` | R (su sección) | R (su sección) | I |
| Criterio jurídico (qué fórmula o índice aplica) | C (propone con norma y fallo) | I | R y A |
