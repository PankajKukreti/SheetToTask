import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Builds into docs/ so GitHub Pages can serve it straight from the main branch.
// base './' keeps every link relative, so it works under any repo name.
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  build: { outDir: 'docs', emptyOutDir: true },
});
