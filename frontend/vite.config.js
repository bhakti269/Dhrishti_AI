import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { env } from 'node:process'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // Listen on 127.0.0.1 so every browser can open http://localhost:5173
    // (some reach localhost by IPv4 only). Still only this computer.
    host: '127.0.0.1',
    port: 5173,
    // The app calls /api/...; Vite passes those calls to the backend.
    proxy: {
      '/api': {
        target: `http://127.0.0.1:${env.DRISHTI_BACKEND_PORT || '8000'}`,
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
    },
  },
})
