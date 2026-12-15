import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // Root-relative assets on Netlify so nested SPA refreshes resolve cleanly;
  // relative "./" preserved for local/Electron file-based builds.
  base: globalThis.process?.env?.NETLIFY ? '/' : './',
})
