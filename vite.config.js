import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  build: {
    // Recharts alone is ~500 kB; keeping it in its own chunk means the React
    // runtime and the chart library stay cached across deploys and route changes.
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom', 'react-router-dom'],
          charts: ['recharts'],
          dates: ['date-fns'],
        },
      },
    },
    chunkSizeWarningLimit: 600,
  },
  // Vitest picks up this config; the suite only covers pure utils so Node is enough.
  test: {
    environment: 'node',
    include: ['src/**/*.test.{js,jsx}'],
  },
})
