import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// BASE_PATH : « /marche/ » pour GitHub Pages, « / » pour Firebase Hosting ou en local.
export default defineConfig({
  plugins: [react()],
  base: process.env.BASE_PATH || '/',
  build: {
    // Les polices restent des fichiers à part : seules celles utilisées sont téléchargées.
    assetsInlineLimit: (file) => (/\.woff2?$/.test(file) ? false : undefined),
    rollupOptions: {
      output: {
        manualChunks: (id) => {
          if (id.includes('@firebase/firestore') || id.includes('firebase/firestore')) return 'fb-firestore';
          if (id.includes('@firebase/auth') || id.includes('firebase/auth')) return 'fb-auth';
          if (id.includes('node_modules/react')) return 'react';
        },
      },
    },
  },
});
