---
name: iusia-design-system
description: >-
  Sistema de diseño oficial de Iusia v5 «Valores», una herramienta de derecho
  previsional argentino para abogados, gestores y peritos: marca de sello en
  morado Iusia, papel de valores (porcelana y noche calcográfica), oficial en
  jade y judicial en violeta de sello, denominaciones de color por módulo solo
  en la navegación, holograma de guilloché como único momento de lujo, plegar
  sin esconder, voz de colega abogado con citas normativas, regla 3-30-300,
  tablas densas, impresión A4 para el juzgado, confidencialidad de datos
  personales, cero emojis con lucide-react e invariante de cero cálculo en
  frontend. Usar en toda tarea que diseñe, remodele o modifique pantallas,
  tablas, formularios, textos, componentes, animaciones o estilos en frontend/.
---

# Sistema de Diseño de Iusia (v5 · Valores)

Antes de diseñar, crear o remodelar cualquier vista, tabla, animación o componente en `frontend/`:

1. Leé `PRODUCT.md` (raíz del repositorio) para saber para quién y para qué se diseña, y [DESIGN.md](./DESIGN.md) como fuente de verdad visual, de contenido, de recorrido y de motion. Su §0 indica qué secciones leer según la tarea. Cómo se usa cada pantalla está en `docs/experiencia/guia-de-usuario.md`.
2. Consultá `.agent/rules/modern-web-guidance.md` antes de implementar primitivas HTML/CSS/ARIA (tablas, `<details>`, `<dialog>`, popover, `sticky`, View Transitions, foco, contraste).
3. Respetá las invariantes:
   - **Cero cálculo en frontend** y **ninguna cifra inventada durante una animación**: todo importe viene de `backend/` (`contracts/openapi.yaml`).
   - **Oficial en jade, judicial en violeta de sello**, en los dos temas; los tonos de módulo nunca en datos.
   - **La marca es morada y plana** (`#6B2FD6`): nunca con el espectro ni con degradés.
   - **Cero emojis**: solo íconos `lucide-react`.
   - **Todo funciona en claro y oscuro, con movimiento reducido y en impresión A4.**
4. Toda animación nueva tiene que estar en el catálogo de DESIGN.md §15 o justificar qué estado, retroalimentación o continuidad explica. Los assets animados pasan por `AnimatedAsset` (§19).
5. Antes de entregar, capturá la interfaz con Playwright en **390, 768, 1280 y 1440 px**, en **claro y oscuro**, y con **movimiento reducido** (lista de verificación en DESIGN.md §23).
