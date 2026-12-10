import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// /api requests are proxied to FastAPI, so the browser only ever talks to :5173.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      // Override with API_TARGET=http://localhost:8001 npm run dev if port 8000 is taken.
      '/api': { target: process.env.API_TARGET || 'http://localhost:8000', changeOrigin: true },
    },
  },
})
