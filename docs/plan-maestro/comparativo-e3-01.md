# E3-01 · Editor de escenarios en Comparar escenarios

**Estado:** implementado en rama local `antigravity/e3-01-escenarios` (sin push ni PR, a pedido del titular) · **Base:** `926168b` (`origin/main`) · **Dominio:** Interfaz (`frontend/`)

**E2-07 · Lectura de sentencias** permanece abierto y pendiente de dictamen profesional (sin ediciones ni validación jurídica supuesta). **E3-01** es el primer ítem de la [etapa 3](03-escenarios.md) completamente independiente de E2-07 y ya soportado por `POST /v1/comparativo` en el contrato vigente (`contracts/openapi.yaml` y `backend/motor/comparativo.py`).

## Qué se agregó

- **Modelo y validación (`frontend/src/features/comparativo/comparativoDraft.ts`):**
  - Campos aditivos y opcionales en `ComparativoBorrador`: `modoEscenarios?: 'automatico' | 'personalizado'`, `escenarios?: EscenarioBorrador[]`, `base_referencia?: BaseReferencia`, `siguiente_id?: number` y `base_inicial?: string` (legado, solo lectura). Los casos guardados anteriores siguen abriendo en modo `'automatico'` (o usando compatibilidad si tenían `base_inicial`).
  - **Identidad estable no reutilizable de la base:** `crearBaseReferencia` registra el `id` y el contenido funcional del 1.º escenario original (`criterio_actualizacion`, `tope_haber_maximo`, `tramos_sentencia`, `movilidad_regimen_especial`), y `siguiente_id` evita reutilizar IDs eliminados. `estadoBaseEstimada` distingue claramente:
    - `ninguno` (incluye renombrar la misma base sin cambiar su contenido: no genera falsa advertencia);
    - `reemplazada` (otra alternativa pasó al 1.º lugar, incluso si adopta el nombre anterior);
    - `contenido_editado` (cambió criterio, tope, tramos o movilidad especial de la misma base; al revertir vuelve a `ninguno`).
  - Helpers puros: `escenariosDesdeResultado`, `escenariosIniciales`, `sugerirNombreUnico`, `duplicarEscenario`, `agregarEscenario`, `moverEscenario`, `fijarComoBase`, `quitarEscenario`, `siguienteIdEscenario`, `serieCargoDesactualizada`, `tienePropuestaAutomaticaVigente`, `motivoSinPropuestaVigente`, `serializarEscenarios` y `escenariosDesactualizados`.
  - Validación completa antes de enviar: entre **1 y 8 escenarios** (`MAX_ESCENARIOS = 8`), nombres no vacíos, de hasta **80 caracteres**, únicos sin distinguir mayúsculas ni espacios (`normalizarNombreEscenario`), tramos de sentencia con `courtIntervalSchema` (que ahora marca **ambos** extremos `desde` y `hasta` si un tramo Badaro cae íntegramente fuera de `01/2002..12/2006`) y restricciones de `movilidad_regimen_especial`.
  - `cambiosDelCaso.ts` ignora `siguiente_id` y `base_referencia` como metadatos internos.
  - Serialización estricta al esquema `EscenarioSolicitud` (sin `id` internos ni campos ajenos a la fórmula). En modo `'automatico'`, omite `escenarios`.
- **Editor modular (`frontend/src/features/comparativo/EscenariosEditor.tsx`):**
  - Vive íntegramente en el chunk diferido de `ComparativoPage` (el paquete principal se mantiene en **499,94 kB**).
  - **Protección contra pérdida accidental:** confirmación inline con **Cancelar** / **Confirmar eliminación** al quitar cualquier escenario (con aviso específico si se quita la base y qué alternativa pasa a ser la nueva base estimada) y **Deshacer eliminación** (restaura el escenario con su mismo `id` y posición); confirmación inline antes de **Volver a la propuesta automática** más **Recuperar escenarios descartados**.
  - **Gating de propuesta automática vigente:** `Editar a partir de esta propuesta` y `Duplicar o editar estos escenarios` solo se muestran cuando el resultado visible corresponde a una propuesta automática vigente (no personalizada ni desactualizada por fechas, origen de cobro, caso o serie del cargo). En caso contrario se explica el motivo y `Personalizar escenarios` arranca limpio.
  - Permite partir de la propuesta automática vigente, duplicar (nombre único automático `(copia)` / `(copia 2)` sin desplazar la base), agregar hasta 8 (deshabilitando `Agregar escenario` y `Duplicar` en el máximo), quitar (conservando al menos 1), reordenar (`Subir`, `Bajar`, `Usar como base` / `Mover primero`), elegir criterio (`oficial` / `judicial_isbic`), activar/desactivar `tope_haber_maximo`, marcar `movilidad_regimen_especial` cuando aplica y editar `tramos_sentencia` con `CourtIntervals`.
- **Base estimada y neutralidad (`ComparativoPage.tsx`, `ComparativoResults.tsx`, `ComparativoChart.tsx`):**
  - Con `cobrado === 'estimado'`, identifica el 1.º escenario como **Base estimada** en el editor, la tabla y el gráfico, y muestra una advertencia explícita cuando se reemplaza o edita la referencia (incluyendo el efecto de usar ISBIC o tramos/sin tope).
  - Con `cobrado === 'liquidacion'`, reordenar no dispara advertencia de cambio de base y aclara que todos los escenarios se comparan contra los haberes cargados.
  - Si cambia el modo, el orden o algún campo de un escenario respecto de la última solicitud guardada, marca la comparación como desactualizada y oculta el pase a Liquidación hasta volver a comparar.
  - Separa explícitamente el **mayor importe calculado** de una recomendación profesional en el veredicto.
- **Reapertura y traspasos:** `comparativo.borrador` y `comparativo.solicitud` conservan los escenarios personalizados y el orden al pasar por `separar` / `unir`. El registro de traspasos (E2-08) anota la cantidad de escenarios y la base cuando se personalizan.

## Límites y pendientes

- No modifica `backend/` ni `contracts/`.
- No valida ni modifica criterios jurídicos pendientes en `#15`.
- Quedan para entregas siguientes de la etapa 3: **E3-02** (movilidad desde base confirmada, requiere contrato y revisión profesional), **E3-03** (cobros y serie mixta), **E3-04** (topes y quitas por mes y componente), **E3-05** (línea temporal de tramos y excepciones), **E3-06** (plantillas de criterios), **E3-07** (resumen cliente + anexo técnico A4) y **E3-08** (borradores de escritos).
- **E2-07 · Lectura de sentencias** sigue pendiente de dictamen profesional.
