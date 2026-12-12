import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

export default defineConfig(() => {
  return {
    base: './',
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['icon.svg', 'apple-touch-icon.png', 'firebase-config.js', 'og-image.jpg'],
        manifest: {
          id: './',
          name: 'SheetToTask — simple task planner',
          short_name: 'SheetToTask',
          description:
            'Free, simple task planner with day, month and report views, repeating tasks, and CSV or calendar import.',
          theme_color: '#f4f2ee',
          background_color: '#f4f2ee',
          display: 'standalone',
          start_url: './',
          scope: './',
          icons: [
            {
              src: './pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: './pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: './pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
          globIgnores: ['**/assets/aistudio/**'],
        },
        devOptions: {
          enabled: true,
          type: 'module',
        },
      }),
      // Strip temporary uploaded session assets from build output & keep src/assets if needed
      {
        name: 'clean-build-output',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) return;
          for (const outName of ['dist', 'docs']) {
            const outDir = path.resolve(__dirname, outName);
            const tempUploads = path.join(outDir, 'assets', 'aistudio');
            if (fs.existsSync(tempUploads)) {
              fs.rmSync(tempUploads, {recursive: true, force: true});
            }
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.join(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
