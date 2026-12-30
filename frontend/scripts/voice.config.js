import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  test: { include: ['scripts/voice.cases.jsx'], environment:'jsdom', testTimeout:120000 },
})
