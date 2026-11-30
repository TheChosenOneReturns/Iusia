# contracts/: interfaz entre frontend y backend

Zona compartida. Acá viven los esquemas que ambos módulos respetan (JSON Schema u OpenAPI).

- Se cambian solo en un PR propio, con entrada en `MEMORY.md` y la tabla "Contratos vigentes" actualizada.
- La otra parte revisa el PR antes del merge.
- Un cambio incompatible crea una versión nueva (`v2/`) sin borrar la anterior hasta que ambos lados migren.
