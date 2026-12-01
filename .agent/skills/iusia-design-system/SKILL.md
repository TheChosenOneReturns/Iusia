---
name: iusia-design-system
description: >-
  Sistema de diseño oficial de Iusia v2 (Editorial Forense): tokens de 4 niveles
  de superficie, semántica Oficial vs Judicial, arquitectura anti-pérdida
  3-30-300, tablas financieras con sticky y filtros de vista, trazabilidad
  progresiva, cero emojis con lucide-react, impresión A4 e invariante de cero
  cálculo en frontend. Usar en toda tarea que diseñe, remodele o modifique
  pantallas, tablas, componentes o estilos en frontend/.
---

# Sistema de Diseño de Iusia (v2 · Editorial Forense)

Antes de diseñar, crear o remodelar cualquier vista, tabla o componente en `frontend/`:

1. Leé completo [DESIGN.md](./DESIGN.md) como fuente de verdad visual y estructural.
2. Consultá `.agent/rules/modern-web-guidance.md` antes de implementar primitivas HTML/CSS/ARIA (tablas, `<details>`, `sticky`, foco, contraste).
3. Aplicá los tres pilares anti-pérdida de Iusia en toda vista con datos densos:
   - **Regla 3 · 30 · 300 segundos**: Veredicto arriba → Anclas/análisis y tablas inteligentes al centro → Trazabilidad normativa desplegable abajo.
   - **Tablas financieras escaneables**: `thead` y primera columna `sticky`, jerarquía de peso por columna (nunca todo en `font-semibold`), filtros de vista sin recalcular en cliente, toggle de densidad y `<tfoot>` con totales del motor.
   - **Diferenciación Oficial vs Judicial**: Verde Bosque (`teal`) para criterio oficial y Azul Índigo (`judicial`) para sentencias/ISBIC.
4. Respetá las invariantes absolutas del proyecto:
   - **Cero cálculo en frontend**: todo importe, total y porcentaje viene de `backend/` (`contracts/openapi.yaml`).
   - **Cero emojis en la interfaz**: solo íconos `lucide-react`.
   - **Escalado dinámico y accesibilidad**: `<meta name="text-scale" content="scale" />` (sin `font-size` en `html`/`:root`), `tabular-nums`, `prefers-reduced-motion`, `forced-colors` e impresión A4 / A4 apaisado.
5. Antes de entregar cada cambio visual, capturá e inspeccioná la interfaz en **escritorio (1280 px o más)** y **móvil (390 px)** con Playwright.
