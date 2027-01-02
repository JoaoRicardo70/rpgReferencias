import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { novidadesDoGit } from './novidades-git.js';

// https://vitejs.dev/config/
export default defineConfig({
  // O site é hospedado na RAIZ do Firebase Hosting (rpg-referencias.web.app), não num
  // subcaminho como GitHub Pages — "base" tem que ser "/", senão os arquivos JS/manifest são
  // referenciados em /rpgReferencias/... (que não existe no servidor) e o rewrite de SPA do
  // Firebase (firebase.json) devolve index.html no lugar, quebrando o carregamento dos módulos.
  base: '/',
  // 🆕 "Quais as últimas mudanças?" da Sexta-Feira (src/core/novidades.js).
  define: { __NOVIDADES__: JSON.stringify(novidadesDoGit()) },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      // /desktop/ guarda o instalador do app desktop: o service worker não pode devolver o index.html no lugar.
      // 🔔 sw-notificacoes.js (public/): toque na notificação abre o app com a Sexta-Feira (e o push, quando houver).
      workbox: { navigateFallbackDenylist: [/^\/desktop\//], importScripts: ['/sw-notificacoes.js'] },
      // Ícones das classes e molduras prontas (core/classIcons.js): guardados no app instalado, aparecem sem internet.
      includeAssets: ['apple-touch-icon.png', 'sw-notificacoes.js', 'classes/*.webp', 'molduras/*.webp', 'molduras-camadas/carta-prata/*.webp'],
      manifest: {
        id: '/',
        name: 'Multiverso RPG Anime System',
        short_name: 'RPG System',
        description: 'Painel do Mestre e Fichas de Personagem Interativas',
        lang: 'pt-BR',
        start_url: '/',
        scope: '/',
        theme_color: '#050505',
        background_color: '#050505',
        display: 'standalone',
        icons: [
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          // Com margem: o Android recorta o ícone em círculo/quadrado sem cortar o desenho.
          { src: 'pwa-maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      }
    })
  ],
  build: {
    rollupOptions: {
      output: {
        // Separa as bibliotecas pesadas do código do app: three (só o Mapa 3D) e firebase carregam em chunks próprios e cacheáveis.
        manualChunks(id) {
          // ⚠️ Após upgrades do Vite, confira em dist/index.html que o three NÃO está no modulepreload (helpers vite/preload-helper e commonjsHelpers).
          // Helpers virtuais do Vite (preload de import dinâmico) ficam fora do chunk three, senão o index carregaria o three na abertura.
          if (id.includes('vite/preload-helper') || id.includes('commonjsHelpers')) return 'react-base';
          if (!id.includes('node_modules')) return undefined;
          if (/node_modules[\\/](react|react-dom|scheduler|react-is|use-sync-external-store|its-fine|zustand|immer)[\\/]/.test(id)) return 'react-base';
          if (/node_modules[\\/](three|@react-three|react-reconciler|suspend-react|debounce|react-use-measure)[\\/]/.test(id)) return 'three';
          if (/node_modules[\\/](@?firebase)[\\/]/.test(id)) return 'firebase';
          return undefined;
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
  }
});