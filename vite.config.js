import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

const cacheFirst = (cacheName, urlPattern, maxEntries) => ({
  urlPattern,
  handler: 'CacheFirst',
  options: {
    cacheName,
    expiration: { maxEntries, maxAgeSeconds: 60 * 60 * 24 * 30 },
    cacheableResponse: { statuses: [0, 200] },
    rangeRequests: true
  }
});

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      includeAssets: ['favicon.ico', 'icons/*.png'],
      manifest: {
        name: 'RootFacts - AI Vegetable Fun Facts',
        short_name: 'RootFacts',
        description: 'Kenali sayuran lewat kamera dan dapatkan fun fact dari AI yang berjalan di peramban.',
        id: '/',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#ffffff',
        theme_color: '#10b981',
        lang: 'id',
        icons: [
          { src: 'icons/icon-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          { src: 'icons/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }
        ]
      },
      workbox: {
        // Model TensorFlow.js (.json + .bin) ikut di-precache agar deteksi tetap jalan offline.
        globPatterns: ['**/*.{js,css,html,ico,png,svg,json,bin}'],
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
        runtimeCaching: [
          // Transformers.js memuat runtime ONNX (~21 MB) dari CDN, terlalu besar untuk precache.
          cacheFirst('onnx-runtime', /^https:\/\/cdn\.jsdelivr\.net\/.*/i, 20),
          cacheFirst('hf-transformers-models', /^https:\/\/huggingface\.co\/.*/i, 60),
          cacheFirst('hf-cdn-models', /^https:\/\/cdn-lfs.*\.huggingface\.co\/.*/i, 60),
          cacheFirst('google-fonts', /^https:\/\/fonts\.(googleapis|gstatic)\.com\/.*/i, 20)
        ]
      },
      devOptions: { enabled: true, type: 'module' }
    })
  ],
  build: {
    chunkSizeWarningLimit: 4000
  },
  server: {
    port: 3001,
    host: true
  }
});
