import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { VitePWA } from 'vite-plugin-pwa'
const base = process.env.APP_BASE || '/'
export default defineConfig({
  base,
  plugins: [
    vue(),
    {
      name: 'production-csp',
      apply: 'build',
      transformIndexHtml() {
        return [
          {
            tag: 'meta',
            attrs: {
              'http-equiv': 'Content-Security-Policy',
              content:
                "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'self'",
            },
            injectTo: 'head',
          },
          {
            tag: 'meta',
            attrs: { name: 'freedom-build', content: process.env.FREEDOM_BUILD_ID || '1.0.0' },
            injectTo: 'head',
          },
        ]
      },
    },
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      manifest: {
        id: base,
        name: 'Freedom 自由人生',
        short_name: 'Freedom',
        lang: 'zh-CN',
        display: 'standalone',
        theme_color: '#23775d',
        background_color: '#f5f7f6',
        scope: base,
        start_url: base,
        icons: [
          { src: base + 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: base + 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: base + 'icons/maskable.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,png,svg,woff2}'],
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
        cleanupOutdatedCaches: true,
        clientsClaim: true,
      },
    }),
  ],
})
