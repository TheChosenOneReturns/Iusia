# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Profesional independiente** (usuario principal): abogado previsionalista o gestor que trabaja solo. Carga casos largos en una computadora de escritorio y hace simulaciones de un minuto en el móvil, frente al cliente.
- **Estudios con varios usuarios:** varios profesionales que comparten casos. Compartir y asignar casos queda para cuando existan las cuentas.
- **Peritos contables:** liquidan sentencias para un juzgado y necesitan cada paso documentado y presentable.

Todos usan Iusia para un trabajo profesional con consecuencias: un monto mal calculado o sin respaldo normativo cuesta un reclamo, una sentencia o la credibilidad ante el juzgado.

## Product Purpose

Iusia calcula prestaciones previsionales argentinas y deja la prueba de cada número:

- el haber inicial (PBU, PC y PAP, con regímenes especiales y diferenciales);
- el retiro por invalidez y la pensión por fallecimiento;
- la movilidad desde 1995, con las fórmulas de las sentencias;
- la liquidación de sentencias con intereses;
- el bono previsional y el suplemento del 82 % del SMVM.

El éxito es que un profesional cargue un caso una sola vez, lo lleve de punta a punta (haber, reajuste, liquidación) y entregue al cliente o al juzgado un informe donde cada monto se puede verificar contra su norma y su fuente oficial.

## Positioning

- **Trazabilidad completa:** cada monto llega con su fórmula, su norma y la fuente oficial, listo para presentar.
- **Criterio oficial y judicial sobre la misma historia:** coeficientes de ANSES frente a ISBIC, Badaro y los tramos que fija una sentencia.
- **Todo el ciclo del caso en un lugar:** haber inicial, movilidad, liquidación de sentencia y exportación.
- **Datos oficiales al día:** tablas cargadas del texto oficial de cada norma (resoluciones de ANSES, decretos, disposiciones de la SSS, BCRA e INDEC), actualizadas cada mes, con la versión de datos en cada resultado.

## Operating Context

- Se trabaja con documentos reales del afiliado: historia laboral, servicios, remuneraciones mes a mes y sentencias. Llegan como CSV, como solicitudes JSON guardadas o se cargan a mano.
- La entrega es una planilla XLSX o un PDF A4 para el cliente, el expediente o el juzgado.
- El profesional puede estar en una computadora compartida y a veces muestra la pantalla al cliente.
- La especificación funcional está en `docs/informe-tecnico-haber-jubilatorio.md`. La interfaz entre frontend y backend es `contracts/openapi.yaml`.

## Capabilities and Constraints

- **El frontend no calcula montos.** Muestra lo que devuelve la API, con su trazabilidad; ninguna animación inventa cifras intermedias.
- Montos en pesos con dos decimales, nunca abreviados; fechas `AAAA-MM-DD`; períodos `AAAA-MM`.
- Datos ficticios en el repositorio, ejemplos y pruebas. Sin datos personales del caso en el almacenamiento local del navegador.
- Términos del dominio sin traducir: haber, PBU, PC, PAP, movilidad, tope, liquidación.
- Stack: React 19, Vite, TypeScript y Tailwind v4 en el frontend; Python 3.12 y FastAPI en el backend.
- **Decisiones abiertas:**
  - cuentas, inicio de sesión y casos guardados (no existen todavía en el backend);
  - cómo se comparten y asignan casos en un estudio;
  - cuánto tiempo se guardan los casos;
  - los criterios jurídicos pendientes en los issues `criterio` (#15, #83, #88, #94, #105 y #110).

## Brand Commitments

- Nombre: Iusia.
- Voz en español rioplatense, profesional y directa, con voseo en las acciones. Los errores dicen qué pasó, por qué y qué hacer.
- Sin emojis.

## Evidence on Hand

- Ejemplos dorados verificados contra la API en `contracts/ejemplos/`.
- Normas y fuentes oficiales citadas en `backend/data/` y en `MEMORY.md`.
- **No hay** clientes, testimonios, casos de éxito, métricas de uso ni precios. No se inventan.

## Product Principles

1. **Cada número se puede defender.** Si un monto no tiene fórmula, norma y fuente, no está terminado.
2. **El caso es el hilo.** Se carga una vez y acompaña cada cálculo, sin volver a tipear montos.
3. **Oficial y judicial, lado a lado.** El profesional elige el criterio y ve el otro.
4. **Volver nunca borra.** Un error, una navegación o una sesión vencida no pierden lo cargado.
5. **Rápido cuando hace falta.** Una simulación de un minuto vale tanto como un expediente completo.

## Accessibility & Inclusion

WCAG 2.2 AA como mínimo, con teclado completo, lectores de pantalla y reflow sin desplazamiento horizontal. La impresión A4 tiene que ser completa y legible.

## Business Model

Producto con suscripción para profesionales (decisión del humano, 2026-12-02). Precios y planes, sin definir. Hará falta una página pública de presentación, con su propio brief.
