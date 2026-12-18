import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

// Android packaging strips .gz suffixes. Ship the uncompressed language file.
const english = () => gunzipSync(readFileSync('node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz'))

export default defineConfig({
  plugins: [
    {
      name: 'presentation-assets',
      transformIndexHtml(html) {
        return process.env.VITE_LOCAL_PRESENTATION === 'true'
          ? html.replace(/<link [^>]*href="https:\/\/fonts\.[^>]*>/g, '') : html
      },
      configureServer(server) {
        server.middlewares.use('/ocr/eng.traineddata', (_, res) => res.end(english()))
      },
      generateBundle() {
        this.emitFile({ type: 'asset', fileName: 'ocr/eng.traineddata', source: english() })
      },
    },
    react(),
    tailwindcss(),
  ],
  server: {
    proxy: {
      '/api': {
        target: process.env.VITE_DEV_API_TARGET || 'http://localhost:3001',
        changeOrigin: true,
      },
    },
  },
})

