/** Un texto dentro de `content: "…"` en CSS: sin comillas, barras ni saltos que lo cierren antes. */
const comoTextoCss = (texto: string) => texto.replace(/["\\\n\r\f<>]/g, (c) => `\\${c.charCodeAt(0).toString(16)} `)

const fecha = new Intl.DateTimeFormat('es-AR', { dateStyle: 'long' })

/**
 * El encabezado que se repite arriba de cada hoja impresa (DESIGN.md §16.1, E1-08): el caso, de qué es y cuándo se
 * emitió. Va en el margen de la página (`@page`), así nunca tapa el contenido, aunque una tabla siga en otra hoja.
 */
export function EncabezadoDeHoja({ caso, titulo }: { caso?: string; titulo: string }) {
  const tipografia = 'font: 500 8pt "IBM Plex Sans", system-ui, sans-serif; color: #414868; vertical-align: bottom; padding-bottom: 3mm;'
  const margenes = `
    margin-top: 17mm;
    @top-left { content: "${comoTextoCss(`Iusia · ${caso ?? 'Caso sin guardar'}`)}"; ${tipografia} }
    @top-right { content: "${comoTextoCss(`${titulo} · emitido el ${fecha.format(new Date())}`)}"; ${tipografia} }`
  return <style>{`@media print { @page { ${margenes} } @page iusia-wide { ${margenes} } }`}</style>
}
