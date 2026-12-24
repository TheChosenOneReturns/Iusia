// El sitio público de Iusia: HTML estático, sin framework en el navegador. Es un proyecto aparte de la aplicación:
// no importa nada de afuera de esta carpeta (README.md).
import sitemap from '@astrojs/sitemap'
import { defineConfig } from 'astro/config'

/**
 * Las direcciones se fijan al construir; sin valor, quedan las de desarrollo.
 * - PUBLIC_URL_SITIO: el dominio del sitio (dirección canónica, sitemap y robots.txt).
 * - PUBLIC_URL_APP: la aplicación, adonde llevan «Ingresar», «Crear cuenta» y «Verificar una constancia».
 */
const SITIO = process.env.PUBLIC_URL_SITIO || 'http://localhost:4321'
const APP = process.env.PUBLIC_URL_APP || 'http://localhost:5173'

if (process.argv.includes('build') && !(process.env.PUBLIC_URL_SITIO && process.env.PUBLIC_URL_APP)) {
  console.warn(`[sitio] Con direcciones de desarrollo: sitio ${SITIO}, aplicación ${APP}. Para publicar, definí PUBLIC_URL_SITIO y PUBLIC_URL_APP.`)
}

export default defineConfig({
  site: SITIO,
  trailingSlash: 'always',
  // Los estilos van adentro de cada página: pesan poco y así el primer dibujo no espera otro pedido.
  build: { format: 'directory', inlineStylesheets: 'always' },
  integrations: [sitemap({ filter: (pagina) => !/\/404\/?$/.test(pagina) })],
  server: { port: 4321 },
  devToolbar: { enabled: false },
  vite: {
    define: { 'import.meta.env.PUBLIC_URL_APP': JSON.stringify(APP.replace(/\/+$/, '')) },
    // Sin navegadores a los que apuntar, el compresor junta `animation-timeline` con `animation` y ningún navegador lo entiende:
    // el cielo del estudio, la barra de lectura y la biblioteca del final quedaban quietos.
    build: { cssTarget: ['chrome120', 'edge120', 'firefox121', 'safari17.4'] },
  },
})
