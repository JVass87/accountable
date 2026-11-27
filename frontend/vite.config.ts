/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Ports come from the environment, so the end-to-end tests can run beside the app.
const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {}
const webPort = Number(env.ACCOUNTABLE_WEB_PORT || 5173)
const apiPort = Number(env.ACCOUNTABLE_API_PORT || 8000)

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: '127.0.0.1',
    port: webPort,
    strictPort: true,
    proxy: {
      '/api': { target: `http://127.0.0.1:${apiPort}`, changeOrigin: false },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test-setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    css: false,
    allowOnly: false, // a stray it.only would quietly skip every other test
  },
})
