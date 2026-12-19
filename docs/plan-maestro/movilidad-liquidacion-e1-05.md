# E1-05 · Continuidad de Movilidad, Liquidación, navegación lateral y accesos directos

[Plan de consolidación](01-consolidacion.md) · [Relevo anterior](relevos/2026-12-19-0530-E1-04.md) · [Cómo retomar](continuidad.md)

## Diagnóstico inicial

Antes de E1-05, la continuidad de base y período entre **Haber inicial / Retiro / Pensión**, **Movilidad** (`/movilidad`), **Comparar escenarios** (`/comparativo`) y **Liquidación de sentencias** (`/liquidacion`) dependía únicamente de `location.state` enviado por los botones guiados:

1. **Acceso por barra lateral / menú / barra inferior / hilo del caso** abría Movilidad o Liquidación sin `location.state`: no ofrecía la base ya calculada en el caso ni informaba su procedencia.
2. **Acceso guiado con datos previos** sobrescribía silenciosamente `haber`, `periodo_base`, `haber_inicial_judicial`, `periodo_alta`, `tramos_sentencia`, `tope_declarado_inconstitucional`, fechas o `regimen_especial` sin confirmación ni opción de cancelar.
3. **Procedencia efímera:** al salir y volver sin `location.state`, la nota `.handoff-note` desaparecía aunque los datos siguieran cargados.
4. **Desactualización invisible:** `CaseThread` solo marcaba `Desactualizado` por `version_datos` de `/v1/salud`, sin advertir cuando cambiaba la base, el período o los tramos después de calcular Movilidad, Comparativo o Liquidación.

## Qué se implementó (solo dominio `frontend/`)

Se centralizó la detección liviana (sin `zod` ni reglas de formularios) en [estadoBase.ts](../../frontend/src/lib/caso/estadoBase.ts), la continuidad de propuestas en [baseDelCaso.ts](../../frontend/src/lib/caso/baseDelCaso.ts) y los componentes reutilizables en [PropuestaDeBase.tsx](../../frontend/src/components/ui/PropuestaDeBase.tsx):

### Origen de base y período en ambos accesos

| Destino | Prioridad de origen en el caso | Acceso guiado (`location.state`) | Acceso lateral / menú (sin `state`) |
| --- | --- | --- | --- |
| **Movilidad** (`/movilidad`) | Prestación inicial vigente (`retiro.resultado`, `pension.resultado` sin régimen especial, o `haber.calculo`). Pensión especial se omite porque Iusia no proyecta su movilidad. | Si el destino está vacío, aplica de inmediato y guarda `origen`. Si ya tiene datos distintos, muestra `PropuestaDeBase`. | Si existe una base en el caso y no coincide con lo cargado, muestra `PropuestaDeBase` con los mismos datos y origen. |
| **Liquidación** (`/liquidacion`) | 1) `movilidad.resultado` (si es más reciente o no hay Comparativo). 2) Escenario `mayor_total` disponible de `comparativo.resultado`. 3) Prestación inicial (priorizando `judicial_isbic` si existe; si es oficial, advierte revisar si el fallo fijó otro haber). | Si el destino está vacío, aplica de inmediato y guarda `origen`. Si ya tiene datos distintos, muestra `PropuestaDeBase`. | Ofrece exactamente la misma base y período disponibles mediante `PropuestaDeBase`. |

### Política de cancelación y preservación

- **Cancelar y comenzar aparte** (destino vacío): deja los campos vacíos sin escribir nada y ofrece el botón *«Ver base disponible del caso»* dentro de `OrigenDeBase` para recuperarla más tarde.
- **Cancelar y conservar lo escrito** (destino con datos previos): mantiene intactos el borrador, el paso activo y cualquier resultado previo.
- **Reemplazar base y período** en Liquidación: actualiza la base, período de alta y (cuando corresponden) tramos, tope, fechas, zona austral, mínimo garantizado y régimen especial, pero **conserva** `cobrado`, `pagos_reconocidos`, `pagos_a_cuenta`, `aporte_inssjp`, `tasa` y `adicional`.
- **No contamina la API:** `origen` se guarda solo en el borrador para trazabilidad visual; `movementSchema` no lo incluye y `parseLiquidation` lo excluye explícitamente antes de enviar a `/v1/liquidacion`.
- **Edición manual:** si la persona cambia el haber o período después de importar una base, `OrigenDeBase` conserva la referencia y aclara *«Base editada manualmente a partir de …»*.

### Sugerencia en «Completar con lo que pagó ANSES»

En [CompletarConMovilidad.tsx](../../frontend/src/features/liquidacion/CompletarConMovilidad.tsx), cuando el haber principal se calculó con criterio `judicial_isbic` y existe la comparación `oficial`, se sugiere el importe oficial como haber administrativo otorgado por ANSES.

### Detección de resultados desactualizados por cambio de base

`resultadosDesactualizadosPorBase(store)` compara siempre contra la `solicitud` enviada (evitando falsos positivos con las respuestas fijas de Prism en modo demostración):

- **Haber inicial:** difiere `carga.solicitud` de `haber.calculo.request`.
- **Comparar escenarios:** cambió la solicitud del caso o los haberes percibidos en Liquidación cuando `cobrado === 'liquidacion'`.
- **Movilidad:** cambió `haber`, `periodo_base`, `periodo_hasta`, `tramos_sentencia`, régimen u opciones respecto de `movilidad.solicitud`, o cambió la prestación inicial origen.
- **Liquidación:** cambió `haber_inicial_judicial`, `periodo_alta`, `tramos_sentencia` o régimen respecto de `liquidacion.solicitud`, o cambió (incluso antes de recalcular) la base o los tramos en Movilidad, el escenario del Comparativo o la prestación inicial origen. Si la liquidación se desvinculó manualmente (`origen.fuente === 'manual'`), un cambio en otra etapa no genera falsos positivos.

Los avisos se muestran en `MovilidadPage`, `LiquidacionPage`, `HaberInicialPage`, `RetiroPage`, `PensionPage`, `EntregaPage` y en `CaseThread` (combinando desactualización por datos oficiales y por cambio de base).

## Cómo repetir la verificación

Desde `frontend/`:

```powershell
$env:NODE_OPTIONS='--no-experimental-webstorage'
npx.cmd vitest run --maxWorkers=2 tests/unit/continuidadBase.test.tsx tests/unit/recorrido.test.tsx tests/unit/comparativo.test.tsx tests/unit/movilidadEspecial.test.tsx tests/unit/invalidezPensionEspecial.test.tsx
npm.cmd run typecheck
npm.cmd run lint
npm.cmd run build
```

Recorrido guía verificado con **`$ 450.000,00` de `01/2025` a `12/2025`**:
1. Acceso guiado a Liquidación vacía: precarga `450000.00` y `2025-01`, muestra origen y lo conserva al volver sin `state`.
2. Acceso lateral a Liquidación vacía: ofrece la misma base; cancelar deja vacío y aplicar la carga con su origen.
3. Liquidación con datos previos (`$ 300.000,00`, `06/2024`, haberes percibidos y resultado previo): ningún acceso sobrescribe; cancelar conserva todo y reemplazar mantiene `cobrado`.
4. Cambio de base en Movilidad (`$ 450.000,00` → `$ 520.000,00`): advierte desactualización en Movilidad, Liquidación, `CaseThread` y `EntregaPage`.

## Alcance y pendientes separados

- No se modificaron `backend/`, `contracts/` ni criterios previsionales.
- El pedido de API/contrato de Derecho (`#404`), el seguimiento de catálogo/criterios (`#410`) y los dictámenes en Visor Humano (`#15`) continúan separados.
