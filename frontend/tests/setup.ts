import '@testing-library/jest-dom/vitest'

// jsdom no implementa el desplazamiento de la ventana.
window.scrollTo = () => {}

// jsdom no tiene canvas: los gráficos se prueban por su lectura accesible.
HTMLCanvasElement.prototype.getContext = (() => null) as typeof HTMLCanvasElement.prototype.getContext
