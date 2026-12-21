# E3-05 · Tramos y excepciones (incremento de interfaz + verificación real)

**Estado:** implementado en rama local `antigravity/e3-05-tramos-excepciones` (apilada sobre `antigravity/e3-03-cobros-diferencias` `0db166f`, sin push ni PR, a pedido del titular) · **Dominio:** Interfaz (`frontend/`)

**E2-07 · Lectura de sentencias** permanece abierto y pendiente de dictamen profesional (sin ediciones ni validación jurídica supuesta). Este incremento cubre **E3-05** (`B21`, `B24`, `B40` en `docs/plan-maestro/matriz-2026-12-18.csv`) sin modificar `backend/`, `contracts/` ni `frontend/src/lib/casos/contenido.ts`.

## Qué se agregó

- **Línea temporal antes de calcular (`tramosTimeline.ts` + `TramosTimelinePanel.tsx`, `B24`):**
  - Espeja exactamente `REGIMENES` y `RECALCULABLES` de `backend/motor/movilidad.py` mediante sweep de intervalos `O(N log N)`.
  - Muestra vigencias oficiales, intervalos automáticos de movilidad legal con sus fuentes, tramos de sentencia (incluyendo `recalculada` fuera de vigencia para `Ley 27.426` y `DNU 274/2024`, perfil de `Badaro`, y norma/fuente de `titulo`), **repeticiones** de una misma fórmula en segmentos no contiguos, huecos sin tabla (`< 04/1995`), fórmulas no recalculables fuera de su vigencia oficial, tramos fuera de la ventana analizada y **solapamientos** entre pares de tramos.
  - Se integra en `CourtIntervals.tsx` (compartido por **Movilidad**, **Liquidación** y **Comparar escenarios** vía `EscenariosEditor.tsx`). Cuando no hay tramos de sentencia cargados, la línea legal automática queda plegada en `<details>` para no recargar pantallas estrechas.
- **Resumen de excepciones activas y adicional separado (`excepcionesCalculo.ts` + `ResumenExcepciones.tsx`, `B40`, `B21`):**
  - Builders `resumenExcepcionesMovilidad`, `resumenExcepcionesLiquidacion` y `resumenExcepcionesComparativo` que separan **ajustes con efecto** (con efecto explicado, referencia y quién/cuándo los cambió en la sesión) de los **restantes por defecto** (en `<details>` bajo demanda).
  - Separa explícitamente el **adicional de la sentencia sobre la tasa pasiva (`B21`)** con porcentaje, sentencia, fecha `desde` y nota aclarando que es simple sin capitalizar y que no se afirma igualdad de redondeo con otras herramientas; también lo refleja como tarjeta dedicada en `ConceptosYDescuentos` (`LiquidationResults.tsx`) a partir de `PASO_ADICIONAL`.
  - `readCaseFile` y `EntregaPage.tsx` propagan las excepciones activas aplicadas a movilidad y liquidación al expediente imprimible.
- **Conservación y restauración de versiones previas (`versionesSupuestos.ts`):**
  - Guarda hasta **5 versiones previas** (`MAX_VERSIONES_SUPUESTOS = 5`) por pantalla (`movilidad.versiones`, `liquidacion.versiones`, `comparativo.versiones`) sin duplicar `cobrado` ni `remuneraciones`.
  - Agrupa ráfagas de edición sobre el mismo supuesto conservando el estado previo real, persiste al guardar/reabrir (`separar` / `unir`) y permite **restaurar en 1 clic** de forma reversible sin perder haberes percibidos ni base/fechas.
  - Incluye normalización de valores por defecto al capturar `supuestosDeLiquidacion`, `supuestosDeMovilidad` y `supuestosDeComparativo` para que claves opcionales omitidas (`undefined`) se reviertan correctamente tras `JSON.parse(JSON.stringify(...))`.

## Verificado contra FastAPI real (`http://localhost:8000`) y Prism

- `typecheck`, `lint` y `build`: exit `0`; `dist/assets/index-BaDbEZTh.js` = **499,83 kB** (`488,12 KiB`, bajo el límite de `500 kB`).
- `sitio:build` y `sitio:revisar`: exit `0` (14 páginas indexables).
- Suite unitaria completa: **99/99** suites existentes (**883/883**) + `tramosExcepciones.test.tsx` (**9/9**) = **100/100 archivos, 892/892 pruebas**.
- E2E Prism en Edge (`PLAYWRIGHT_PORT=5174`, `--workers=2`): **14/14** (`tramosExcepciones.spec.ts` 2/2, `movilidad.spec.ts` 2/2 incluyendo `360 px`, `liquidacion.spec.ts` 2/2, `liquidacionJudicial.spec.ts` 4/4, `comparativo.spec.ts` 4/4).
- Integración real contra FastAPI (`8000`, `--workers=2`): **12/12** (`tramosExcepciones.integration.ts` 3/3, `liquidacion.integration.ts` 1/1, `liquidacionJudicial.integration.ts` 4/4, `comparativo.integration.ts` 4/4), verificando en vivo:
  - Movilidad con dos tramos repetidos de `Ley 27.426` y huecos legales automáticos (`Ley 27.609` y `DNU 274/2024`).
  - Liquidación con `adicional_titulo` (`B21`, `PASO_ADICIONAL`) y tarjeta separada en `LiquidationResults`.
  - Contrato real: tramos solapados (`422`), `ley_26417` fuera de vigencia (`404 SIN_DATOS`), y tramos repetidos (`200 OK`).
- Auditoría visual en Edge headless (`1440×900` claro/oscuro, `360×800` y `390×844` móvil): `overflow: -15`, `0` errores de consola.

## Límites y pendientes

- Sin cambios en `backend/`, `contracts/` ni `contenido.ts`.
- Siguen abiertos en etapa 3: **E3-02** (movilidad desde base confirmada, requiere definición profesional y contrato), **E3-04** (topes y quitas por componente, requiere criterios revisados de E1-04 y motor/API), **E3-06** (plantillas de criterios), **E3-07** (resumen cliente + anexo técnico A4) y **E3-08** (borradores de escritos).
- También siguen pendientes de validación profesional: **`B09`**, **`B10`** y **`E2-07`**.
