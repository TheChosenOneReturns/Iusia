import type { APIRoute } from 'astro'

/** robots.txt del sitio público: todo se puede indexar y el sitemap está en la raíz. La plataforma tiene el suyo. */
export const GET: APIRoute = ({ site }) => {
  const sitemap = new URL('sitemap-index.xml', site ?? 'http://localhost:4321')
  return new Response(`User-agent: *\nAllow: /\n\nSitemap: ${sitemap.href}\n`, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  })
}
