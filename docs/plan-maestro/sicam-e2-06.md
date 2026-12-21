# E2-06 · SICAM (autónomos y monotributo)

Alcance implementado en la interfaz (`frontend/`), siguiendo [02-documentos.md](02-documentos.md) y los ítems `B47` y `T11` de la matriz. No se modifican el motor ni `contracts/openapi.yaml`.

## Qué resuelve

- **Catálogo histórico reutilizable (`catalogoAutonomos.ts`, T11):** normaliza categorías autónomas históricas (`A–J` y primas, hasta `02/2007`), esquema reformado del Decreto 1866/2006 (`I–V` y primas, desde `03/2007`) y Monotributo (códigos SICAM `10–19` y categorías `MT-A` a `MT-K`). Desambigua `I` / `I'` según el período y alerta cuando un tramo cruza `02/2007 → 03/2007` o queda fuera de vigencia.
- **Diferenciación Situación de Revista vs Detalle de Deuda/Pagos (`sicam.ts`, B47):** permite leer un PDF combinado (F.558/A, B, C), sumar un segundo archivo PDF o foto dentro del mismo diálogo, o cargar y corregir tramos manualmente. Detecta y deriva automáticamente impresiones de SICAM desde la entrada de Historia Laboral, sin confundirlas con `PS 6.2` ni con la Historia Laboral estándar.
- **Conciliación mes a mes:** separa tramos cuando parte de un período está pago y otra tiene deuda impaga, da precedencia conservadora a deuda/pago parcial, detecta superposiciones internas, simultaneidad con relación de dependencia (aviso por art. 24 inc. c) y superposición con autónomos ya cargados en el caso (posible duplicado en `revisar`).
- **Reglas de bloqueo y topes:**
  - `con_deuda` (deuda impaga): bloqueado como `con_aportes: true`; si se incorpora manualmente, entra sin aportes y explica qué falta regularizar.
  - `ley_25321` (renuncia) y `prescripcion_14236` (prescripción liberatoria Art. 16): nunca acreditan aportes; solo pueden figurar sin aportes.
  - `ley_24476` (hasta `09/1993`) y `ley_27705` (hasta `03/2012`): proponen `moratoria: true` con `regimen_moratoria`; fuera de tope pasan a `revisar`.
- **Sin inferencia de rentas al cese:** jamás crea ni infiere filas en `carga.remuneraciones`. Muestra explícitamente cuántos meses autónomos efectivos carecen de renta de referencia vigente al cese (desglosados por categoría) y se integra con `ControlDeServicios`.

## Privacidad y persistencia

- Toda la lectura ocurre localmente en el navegador (`useLectura` + `VisorDeDocumento`), sin pedir claves de ARCA ni Mi ANSES.
- `carga.servicios[].procedencia` se extiende de forma aditiva y retrocompatible (`version: 1`) con `fuente: 'sicam'` y los campos opcionales acotados `categoria`, `beneficio` y `estado_pago`.
- No se guardan archivos originales, nombres de archivo, texto crudo, CUIL/CUIT, razón social ni importes de deuda leídos.
- `serviceSchema` descarta `procedencia` antes de cualquier llamada a `/v1/haber-inicial`, `/v1/derecho` o `/v1/moratoria`.

## Rendimiento (bundle)

- `DialogoSicam` y `sicam.ts` se cargan bajo demanda (`React.lazy` / `import()` dinámico), manteniendo el paquete principal `dist/assets/index-*.js` en **499,91 kB** (< 500 kB, sin warning de Vite).

## Límites y dudas previsionales pendientes

- Iusia todavía no carga valores monetarios históricos de rentas de referencia vigentes al cese ni la tabla cuantitativa de equivalencias de la **Res. SSS 27/2007**. La carga monetaria queda como trabajo separado de datos/backend sujeto a validación profesional.
- Las cuatro dudas abiertas (pagos parciales/intereses, DDJJ Art. 3° Ley 24.476 y prescripción, equivalencias Res. SSS 27/2007 y Monotributo, y simultaneidad con dependencia) quedaron registradas en [Visor Humano #15](https://github.com/TheChosenOneReturns/Iusia/issues/15#issuecomment-7923721949).
