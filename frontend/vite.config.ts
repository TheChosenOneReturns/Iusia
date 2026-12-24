import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  envPrefix: ['VITE_', 'IUSIA_'],
  optimizeDeps: {
    // Las que se descubren recién al abrir una pantalla: sin esto, el servidor de desarrollo recarga la página.
    include: ['write-excel-file/browser', 'motion', 'motion/mini'],
  },
  build: {
    rollupOptions: {
      output: {
        // Tesseract agrega el nombre fijo del modelo al directorio de idioma.
        // El worker de PDF.js sale como .js y no como .mjs: cualquier servidor entrega .js como JavaScript, y un
        // módulo con otro tipo (con «nosniff») no carga y deja sin leer todos los PDF.
        assetFileNames: ({ names }) => names.includes('spa.traineddata.gz')
          ? 'assets/ocr-[hash]/spa.traineddata.gz'
          : names.some((name) => name.endsWith('.mjs'))
            ? 'assets/[name]-[hash].js'
            : 'assets/[name]-[hash][extname]',
      },
    },
  },
  server: {
    port: 5173,
    strictPort: true,
    allowedHosts: true,
    proxy: {
      '/v1': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
      },
    },
  },
  preview: {
    port: 5173,
    strictPort: true,
  },
})
