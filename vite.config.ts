import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  base: './',
  build: { target: 'es2022' },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'Vocat · Vocabulary learner',
        short_name: 'Vocat',
        description: 'Practice vocabulary with offline flashcards and word packs.',
        start_url: './',
        scope: './',
        display: 'standalone',
        theme_color: '#fffaf2',
        background_color: '#fffaf2',
        icons: [192, 512].map(size => ({
          src: './icon-' + size + '.png',
          sizes: size + 'x' + size,
          type: 'image/png'
        }))
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2,webmanifest}'],
        // The link preview is for crawlers and never used in the offline UI.
        globIgnores: ['**/social-preview.png'],
        navigateFallback: 'index.html',
      },
    }),
  ],
})
