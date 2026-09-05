import { fileURLToPath, URL } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import vue from '@vitejs/plugin-vue';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');

  // Identidade do app instalado. O manifest é estático (gerado no build), então
  // cada instância define estes valores no ambiente antes de publicar.
  const nomeApp = env.VITE_APP_NOME || 'Loja';
  const corTema = env.VITE_APP_COR_TEMA || '#111111';
  const corFundo = env.VITE_APP_COR_FUNDO || '#FFFFFF';

  // A API fica em outra origem (Railway), então o cache de runtime precisa
  // casar com a origem dela, e não com a do site.
  const origemApi = (() => {
    try {
      return new URL(env.VITE_API_URL || 'http://localhost:3333').origin;
    } catch {
      return 'http://localhost:3333';
    }
  })();

  return {
    plugins: [
      vue(),
      VitePWA({
        registerType: 'prompt',
        includeAssets: ['icons/apple-touch-icon.png', 'icons/favicon-64.png'],
        manifest: {
          name: nomeApp,
          short_name: nomeApp.slice(0, 12),
          description: `Loja oficial ${nomeApp}`,
          lang: 'pt-BR',
          start_url: '/',
          scope: '/',
          display: 'standalone',
          orientation: 'any',
          background_color: corFundo,
          theme_color: corTema,
          categories: ['shopping'],
          icons: [
            { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
            { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
            {
              src: '/icons/icon-maskable-512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
          shortcuts: [
            { name: 'Sacola', short_name: 'Sacola', url: '/carrinho' },
            { name: 'Acompanhar pedido', short_name: 'Pedidos', url: '/rastrear' },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,woff2}'],
          cleanupOutdatedCaches: true,
          navigateFallback: '/index.html',
          runtimeCaching: [
            {
              // Catálogo: rede primeiro, cache como rede de segurança offline.
              urlPattern: new RegExp(
                `^${origemApi.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/api/(config|categorias|produtos|banners)`,
              ),
              handler: 'NetworkFirst',
              options: {
                cacheName: 'api-catalogo',
                networkTimeoutSeconds: 5,
                expiration: { maxEntries: 80, maxAgeSeconds: 60 * 60 * 24 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
            {
              // Fotos de produto no Cloudinary: imutáveis, cache primeiro.
              urlPattern: /^https:\/\/res\.cloudinary\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'imagens-produtos',
                expiration: { maxEntries: 300, maxAgeSeconds: 60 * 60 * 24 * 30 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.(googleapis|gstatic)\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'fontes',
                expiration: { maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 365 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
          ],
        },
        devOptions: {
          // Permite testar o comportamento instalado sem precisar de build.
          enabled: true,
          type: 'module',
        },
      }),
    ],
    resolve: {
      alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    },
    server: {
      port: 5173,
      host: true, // expõe na rede local, para testar em celular e tablet de verdade
    },
    build: {
      outDir: 'dist',
      sourcemap: false,
    },
  };
});
