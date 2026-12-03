/** Requisitos de una contraseña nueva: los mismos al crear la cuenta, al recuperarla y al cambiarla. */
export const requirements = [
  { id: 'largo', label: 'Al menos 10 caracteres', test: (value: string) => value.length >= 10 },
  { id: 'letras', label: 'Letras y números', test: (value: string) => /[a-zñ]/i.test(value) && /\d/.test(value) },
]

export const passwordOk = (value: string) => requirements.every(({ test }) => test(value))
