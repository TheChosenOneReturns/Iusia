---
trigger: always_on
---

# Guía obligatoria de plataforma web moderna (modern-web-guidance)

Antes de implementar o modificar cualquier interfaz HTML/CSS, formulario, tabla, diálogo/popover, accesibilidad o lógica cliente en `frontend/`:

1. Buscá primero el patrón en `modern-web-guidance` (en Windows usá `npx.cmd`):
   ```powershell
   npx.cmd -y modern-web-guidance@latest search "<verbo + primitiva UI en inglés>"
   ```
2. Recuperá las guías aplicables y leelas completas (incluyendo estrategias de fallback):
   ```powershell
   npx.cmd -y modern-web-guidance@latest retrieve "<id1>,<id2>"
   ```
3. Respetá invariantes de `frontend/` en Iusia:
   - **Cero cálculo de montos en el frontend:** todo importe y paso normativo viene de `backend/` vía `contracts/openapi.yaml`.
   - **`<meta name="text-scale" content="scale" />` activo:** nunca fijar `font-size` en `html` o `:root`, usar `rem`/`em`, `line-height` sin unidad y `min-block-size` en lugar de alturas fijas.
   - **Números tabulares (`tabular-nums`)** en todo monto, coeficiente y tabla mensual, y tablas semánticas con `<caption>` y `<th scope="col"|"row">`.
