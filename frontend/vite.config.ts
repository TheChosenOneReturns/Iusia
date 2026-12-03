import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  envPrefix: ['VITE_', 'IUSIA_'],
  optimizeDeps: {
    include: ['write-excel-file/browser'],
  },
  build: {
    rollupOptions: {
      output: {
        // Tesseract agrega el nombre fijo del modelo al directorio de idioma.
        assetFileNames: ({ names }) => names.includes('spa.traineddata.gz')
          ? 'assets/ocr-[hash]/spa.traineddata.gz'
          : 'assets/[name]-[hash][extname]',
      },
    },
  },
  server: {
    port: 5173,
    strictPort: true,
  },
  preview: {
    port: 5173,
    strictPort: true,
  },
})
