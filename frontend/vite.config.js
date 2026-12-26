import { defineConfig, searchForWorkspaceRoot } from 'vite'
import react from '@vitejs/plugin-react'
import { env } from 'node:process'
import { fileURLToPath } from 'node:url'

const proxy = {
  '/api': {
    target: `http://127.0.0.1:${env.DRISHTI_BACKEND_PORT || '8000'}`,
    rewrite: (path) => path.replace(/^\/api/, ''),
  },
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    fs: {
      // The motion library is shared with FastAPI; allow only that extra directory.
      allow: [searchForWorkspaceRoot(fileURLToPath(new URL('.', import.meta.url))),
        fileURLToPath(new URL('../shared', import.meta.url))],
    },
    // Listen on 127.0.0.1 so every browser can open http://localhost:5173
    // (some reach localhost by IPv4 only). Still only this computer.
    host: '127.0.0.1',
    port: 5173,
    // The app calls /api/...; Vite passes those calls to the backend.
    proxy,
  },
  preview: { host: '127.0.0.1', proxy },
})
