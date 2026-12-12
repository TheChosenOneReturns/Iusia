// El sitio público de Iusia (DESIGN.md §11.17): HTML estático por página, con islas de React que reusan frontend/src.
// Se construye desde frontend/ con `npm run sitio:build` (astro build --root sitio) y comparte sus node_modules.
import { fileURLToPath } from 'node:url'
import react from '@astrojs/react'
import sitemap from '@astrojs/sitemap'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'astro/config'

/**
 * Las direcciones se fijan al construir:
 * - PUBLIC_URL_SITIO: el dominio del sitio, para la dirección canónica, el sitemap y robots.txt.
 * - PUBLIC_URL_APP: la plataforma, adonde llevan «Ingresar» y «Crear cuenta».
 * - PUBLIC_URL_API: la API pública, solo para `/v1/salud`. Sin ella, la franja de los datos no aparece.
 * Sin valor, quedan las de desarrollo.
 */
const SITIO = process.env.PUBLIC_URL_SITIO || 'http://localhost:4321'
const APP = process.env.PUBLIC_URL_APP || 'http://localhost:5173'
const API = process.env.PUBLIC_URL_API || ''

if (process.argv.includes('build') && !process.env.PUBLIC_URL_SITIO) {
  console.warn(`[sitio] Sin PUBLIC_URL_SITIO: las direcciones canónicas y el sitemap apuntan a ${SITIO}.`)
}

const FRONTEND = fileURLToPath(new URL('..', import.meta.url))
const CONTRATOS = fileURLToPath(new URL('../../contracts', import.meta.url))

export default defineConfig({
  site: SITIO,
  trailingSlash: 'always',
  build: { format: 'directory' },
  integrations: [
    react(),
    // La página 404 no va al sitemap.
    sitemap({ filter: (pagina) => !/\/404\/?$/.test(pagina) }),
  ],
  server: { port: 4321 },
  devToolbar: { enabled: false },
  vite: {
    plugins: [tailwindcss()],
    define: {
      'import.meta.env.PUBLIC_URL_APP': JSON.stringify(APP),
      'import.meta.env.PUBLIC_URL_API': JSON.stringify(API),
    },
    // El sitio importa de frontend/src y los ejemplos dorados de contracts/ejemplos.
    server: { fs: { allow: [FRONTEND, CONTRATOS] } },
  },
})
