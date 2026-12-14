import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const useMocks = env.VITE_USE_MOCKS === 'true';

  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        injectRegister: useMocks ? null : 'auto',
        includeAssets: [
          'images/logo-diaspo.png',
          'images/logo-diaspo-light.png',
          'icon.svg',
          'offline.html',
          'icons/icon-192.png',
          'icons/icon-512.png',
          'icons/icon-192.svg',
          'icons/icon-512.svg',
        ],
        manifest: {
          name: 'diaspo — Missions & Services au Pays',
          short_name: 'diaspo',
          description:
            'Commander, suivre et payer en séquestre FCFA des courses et services au pays sans jamais exposer ses contacts.',
          theme_color: '#f94e06',
          background_color: '#cce5cf',
          display: 'standalone',
          lang: 'fr',
          start_url: '/',
          icons: [
            {
              src: '/icons/icon-192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any maskable',
            },
            {
              src: '/icons/icon-512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any maskable',
            },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,svg,png,jpg,woff2}'],
          globIgnores: ['**/mockServiceWorker.js'],
          navigateFallback: '/index.html',
          navigateFallbackDenylist: [/^\/api\//, /^\/docs/],
          runtimeCaching: [
            {
              urlPattern: ({ url }) => url.pathname.startsWith('/api/v1/'),
              handler: 'NetworkFirst',
              options: {
                cacheName: 'relais-api-cache',
                networkTimeoutSeconds: 4,
                expiration: { maxEntries: 80, maxAgeSeconds: 86400 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
            {
              urlPattern: ({ request }) => request.destination === 'image',
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'relais-images-cache',
                expiration: { maxEntries: 60, maxAgeSeconds: 604800 },
              },
            },
          ],
        },
      }),
    ],
    build: {
      rollupOptions: {
        output: {
          manualChunks: {
            vendor: ['react', 'react-dom', 'react-router-dom'],
            query: ['@tanstack/react-query', 'zustand'],
            i18n: ['i18next', 'react-i18next'],
            forms: ['react-hook-form', '@hookform/resolvers', 'zod'],
          },
        },
      },
    },
    server: {
      port: 5173,
      watch: {
        ignored: ['**/public/mockServiceWorker.js', '**/tsconfig.app.tsbuildinfo'],
      },
      proxy: useMocks
        ? undefined
        : {
            '/api': 'http://localhost',
            '/app': { target: 'ws://localhost', ws: true },
          },
    },
    test: {
      environment: 'jsdom',
      globals: true,
      pool: 'forks',
      poolOptions: {
        forks: {
          singleFork: true,
        },
      },
      testTimeout: 30000,
      setupFiles: ['./src/test/setup.ts'],
      exclude: ['tests/e2e/**', 'node_modules/**'],
    },
  };
});
