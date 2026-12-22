/** Un texto dentro de `content: "…"` en CSS: sin comillas, barras ni saltos que lo cierren antes. */
export const comoTextoCss = (texto: string) => texto.replace(/["\\\n\r\f<>]/g, (c) => `\\${c.charCodeAt(0).toString(16)} `)
