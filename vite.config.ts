import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    // Skip the gzip size report: it is only output, and on a small VM
    // (4 GB, no swap) it is where the build runs out of memory.
    reportCompressedSize: false,
  },
})
