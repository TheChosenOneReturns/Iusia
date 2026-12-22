# E3-03 · Cobros, diferencias y retroactivo (incremento de interfaz + verificación real)

**Estado:** implementado en rama local `antigravity/e3-03-cobros-diferencias` (apilada sobre `antigravity/e3-01-escenarios` `0a4bfbf`, sin push ni PR, a pedido del titular) · **Dominio:** Interfaz (`frontend/`)

**E2-07 · Lectura de sentencias** permanece abierto y pendiente de dictamen profesional (sin ediciones ni validación jurídica supuesta). Este incremento cubre la parte de **E3-03** (`B07`, `B09`, `B10`, `B48` en `docs/plan-maestro/matriz-2026-12-18.csv`) que no requiere modificar `backend/` ni `contracts/`.

## Qué se agregó

- **Módulo puro de procedencia y auditoría (`frontend/src/features/liquidacion/serieCobros.ts`):**
  - `clasificarSerieCobros`: alinea cada período (en borrador o contra `result.meses` / `solicitudGuardada.cobrado`, normalizando decimales con `contractMoney`) bajo la taxonomía de E2-08 (`Recibo confirmado`, `Planilla informada`, `Recibo cargado a mano`, `Edición manual`, `Cobro informado`, `Estimación por movilidad`, `Sin respaldo coincidente`).
  - Clasifica la serie en `vacia`, `documentada`, `informada`, `estimada`, `mixta` o `incompleta`. **Regla estricta de integridad:** cualquier hueco interno, fila inválida/pendiente, período duplicado, fila estimada, edición manual o desajuste con el resultado impide `esIntegramenteDocumentada` (`estado !== 'documentada'`).
  - `condicionCeroMes`: distingue meses vigentes con diferencia `$ 0,00` en `cobrado_superior` (`haber_cobrado > haber_reajustado`, piso `$ 0,00`), `absorbido` (descuentos de suplemento, subsidios o pago reconocido llevan la diferencia a cero) y `sin_diferencia`. Solo compara orden y presencia de descuentos: no calcula montos financieros.
  - `analizarConceptosLiquidacion`: reúne conteos enteros y pasos verbatim devueltos por la API (`Diferencias de aguinaldo`, `Suplemento del art. 125 bis cobrado`, `Subsidios y bonos cobrados`, `Pagos ya reconocidos`, `imputacion_pagos`, `aporte_inssjp`).
  - `advertenciasDuplicacionDescuentos`: advertencias no bloqueantes cuando en un mismo `AAAA-MM` coinciden `pagos_reconocidos` con `pagos_a_cuenta`, con `subsidios` (cuando `fallo_abarca_subsidios` está activo) o con `suplemento`.
- **Carga y libro de cobros (`PaymentLedger.tsx`, `PagosYAporte.tsx`, `LiquidacionPage.tsx`):**
  - Barra compacta `Estado de la serie de cobros` con pills por origen y advertencias explícitas para huecos, duplicados y series mixtas o estimadas.
  - Aviso no bloqueante **Revisá posibles descuentos duplicados** en el paso «Ajustes opcionales».
  - Nota transparente en `AporteInssjpSelector` (`B10`): otras obras sociales (como cajas provinciales) no se descuentan automáticamente en esta versión.
- **Resultado, Excel y expediente imprimible (`LiquidationResults.tsx`, `reportData.ts`, `expediente.ts`, `EntregaPage.tsx`, `index.css`):**
  - Pill de estado en el encabezado del veredicto y advertencia visible también en impresión cuando la serie es `mixta`, `estimada` o `incompleta` (y nota informativa cuando es `informada`).
  - Sección **Control de conceptos y descuentos** (`#liquidacion-conceptos`) resumiendo SAC, suplemento art. 125 bis, subsidios/bonos, pagos reconocidos, pagos a cuenta (hasta 15 + excedente), meses con piso `$ 0,00` (con salto al filtro `Piso $ 0`) e INSSJP (+ nota `B10`).
  - Columna condicional **Origen del cobro** (`col-p3`, visible con `Todas las columnas` o impresión) y entrada en `RowDetailSheet` junto con explicación de piso `$ 0,00` / absorción. Cuando `serieCobros` no se pasa, los encabezados de tabla y de `liquidationReport` quedan idénticos (100 % retrocompatible).
  - Nuevos filtros `Estimados` (en series mixtas) y `Piso $ 0` (cuando hay meses vigentes con diferencia cero).
  - `readCaseFile` lee también `liquidacion.borrador` y calcula `serieCobros` para que `/entrega` y el libro Excel del expediente completo conserven la trazabilidad tras guardar y reabrir (`separar` / `unir`).
  - Ajuste en `@media print` (`.data-table[data-wide]` en `frontend/src/index.css`) para que la tabla de 13 columnas (con `Origen del cobro`) entre en A4 apaisado (`1047 px`).
- **Comparar escenarios (`ComparativoPage.tsx`, `ComparativoResults.tsx`):**
  - La opción «Usar los haberes cargados en Liquidación» informa el estado y desglose exacto de la serie, con advertencia no bloqueante para series mixtas, estimadas o incompletas.
  - `ComparativoResults` reemplaza la etiqueta genérica por el estado real de la serie, agrega banner de advertencia si corresponde y aclara en «Lo que pagó ANSES» que suplemento art. 125 bis, subsidios/bonos, pagos reconocidos, pagos a cuenta e INSSJP se liquidan sin duplicaciones en Liquidación.

## Verificado contra FastAPI real (`http://localhost:8000`) y Prism

- `typecheck`, `lint` y `build`: exit `0`; `dist/assets/index-DeXIY4df.js` en **499,78 kB** (`488,06 KiB`, bajo el límite de `500 kB`).
- `sitio:build` y `sitio:revisar`: exit `0` (14 páginas indexables).
- Suite unitaria completa: **98/98** archivos existentes (**871/871** pruebas) + `cobrosDiferencias.test.tsx` (**12/12**) = **99/99 archivos, 883/883 pruebas**.
- E2E Prism en Edge (`PLAYWRIGHT_PORT=5174`, `--workers=2`): **13/13** (`cobrosDiferencias.spec.ts` 2/2, `liquidacion.spec.ts` 2/2, `liquidacionJudicial.spec.ts` 4/4 incluyendo impresión A4 apaisada de `Galleta`, `pagosACuenta.spec.ts` 1/1, `comparativo.spec.ts` 4/4).
- Integración real contra FastAPI (`8000`, `--workers=2`): **11/11** (`cobrosDiferencias.integration.ts` 2/2, `liquidacion.integration.ts` 1/1, `liquidacionJudicial.integration.ts` 4/4, `comparativo.integration.ts` 4/4), verificando en vivo:
  - Serie mixta (CSV + `Completar con movilidad`), **SAC** en junio (sin reducción por suplemento), **suplemento art. 125 bis**, **subsidios/bonos** (`fallo_abarca_subsidios: false` vs `true`), **pago reconocido**, **pago a cuenta**, **aporte INSSJP**, mes negativo (`2026-07` con `diferencia: "0.00"` e `interes: "0.00"`), descarga Excel (`PK\x03\x04`) y propagación a `/entrega`.
  - Contrato real: **15 pagos a cuenta** (`200 OK`), **16.º pago** (`422`), pago superior a la deuda (`saldo: "0.00"`, `excedente > 0`), y hueco interno en `cobrado` (`422`).
- Auditoría visual en Edge headless (`1440x900` claro/oscuro y `390x844` móvil) sobre `/liquidacion`, `/comparativo` y `/entrega`: `overflow <= 0`, `0` errores de consola.

## Límites y pendientes de validación profesional

- Sin cambios en `backend/` ni `contracts/`.
- **`B09` (meses negativos / saldos contra el beneficiario):** la plataforma aplica **piso `$ 0,00`** sin intereses ni saldos negativos. Eventuales variantes de compensación entre períodos quedan pendientes de dictamen profesional.
- **`B10` (retenciones distintas de INSSJP):** no se descuentan automáticamente obras sociales provinciales ni otras retenciones fuera del aporte al INSSJP (`general` / `ex_autonomo`).
- **`E2-07 · Lectura de sentencias`** continúa abierto y pendiente de revisión profesional.
