import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: { proxy: { '/api': 'http://127.0.0.1:5000' } },
  build: {
    // Keep large libraries in separate cached chunks so table pages never pay
    // for Three.js or Recharts.
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom', 'react-router-dom'],
          charts: ['recharts'],
          dates: ['date-fns'],
          three: ['three'],
        },
      },
    },
    chunkSizeWarningLimit: 650,
  },
  // Vitest picks up this config; the suite only covers pure utils so Node is enough.
  test: {
    environment: 'node',
    include: ['src/**/*.test.{js,jsx}'],
  },
})
