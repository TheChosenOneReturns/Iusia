# frontend/: dominio de Antigravity

Interfaz web de **Iusia** para estudios jurídicos y profesionales previsionales: carga guiada del caso e historia laboral (`F2`), desglose trazable del haber inicial (`F3`), simulador comparativo de movilidad (`F4`), liquidación de sentencias (`F5`) y exportación de informes (`F6`).

- **Arquitectura detallada:** [`docs/arquitectura-frontend.md`](../docs/arquitectura-frontend.md).
- **Regla de oro:** el frontend **no calcula montos**; renderiza los importes y pasos normativos devueltos por la API según `contracts/openapi.yaml`.
- **Stack:** TypeScript 5, React 19, Vite 6, Tailwind CSS v4, TanStack Query v5, React Router v7, `openapi-typescript` + `openapi-fetch`, Vitest y Playwright.

## Desarrollo local

```bash
cd frontend
npm install

# Desarrollo en http://localhost:5173 (usa IUSIA_API_URL, por defecto http://localhost:4010)
npm run dev

# En otra terminal: Prism sirve los ejemplos del contrato en http://localhost:4010
npm run mock:api

# Apuntar al backend FastAPI real en puerto 8000:
# PowerShell: $env:IUSIA_API_URL="http://localhost:8000"; npm run dev
```

En **Carga del caso**, la interfaz pide el último período disponible a `/v1/salud` y muestra los montos y su fuente desde `/v1/montos/{periodo}`. Con Prism se ve el ejemplo del contrato, correspondiente a noviembre de 2026.

## Verificación

```bash
npm run typecheck
npm run lint
npm test
npm run build

# Playwright inicia la interfaz y Prism
npx playwright install chromium
npm run test:e2e
```
