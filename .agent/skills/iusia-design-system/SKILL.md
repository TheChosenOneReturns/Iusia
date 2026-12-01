---
name: iusia-design-system
description: >-
  Sistema de diseño oficial de Iusia v3 (Editorial Forense, día y noche):
  producto y usuarios, flujo con inicio de sesión futuro, tokens en tres capas
  con tema claro y oscuro, regla 3-30-300, tablas financieras para móvil y
  escritorio, navegación responsive, motion "la tinta se asienta" con assets
  propios (guilloché e ilustraciones de línea), cero emojis con lucide-react,
  impresión A4 e invariante de cero cálculo en frontend. Usar en toda tarea que
  diseñe, remodele o modifique pantallas, tablas, componentes, animaciones o
  estilos en frontend/.
---

# Sistema de Diseño de Iusia (v3 · Editorial Forense, día y noche)

Antes de diseñar, crear o remodelar cualquier vista, tabla, animación o componente en `frontend/`:

1. Leé [DESIGN.md](./DESIGN.md) como fuente de verdad visual, de flujo y de motion. Su §0 indica qué secciones leer según la tarea.
2. Consultá `.agent/rules/modern-web-guidance.md` antes de implementar primitivas HTML/CSS/ARIA (tablas, `<details>`, `<dialog>`, popover, `sticky`, View Transitions, foco, contraste).
3. Respetá las invariantes:
   - **Cero cálculo en frontend** y **ninguna cifra inventada durante una animación**: todo importe viene de `backend/` (`contracts/openapi.yaml`).
   - **Oficial en verde bosque, judicial en índigo**, en los dos temas.
   - **Cero emojis**: solo íconos `lucide-react`.
   - **Todo funciona en claro y oscuro, con movimiento reducido y en impresión A4.**
4. Toda animación nueva tiene que estar en el catálogo de DESIGN.md §9 o justificar qué estado, retroalimentación o continuidad explica.
5. Antes de entregar, capturá la interfaz con Playwright en **390, 768, 1280 y 1440 px**, en **claro y oscuro**, y con **movimiento reducido** (lista de verificación en DESIGN.md §18).
