import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base './' : le site fonctionne aussi bien sur Firebase Hosting que sur GitHub Pages (/marche/).
export default defineConfig({
  plugins: [react()],
  base: './',
  build: {
    rollupOptions: {
      output: {
        manualChunks: (id) => {
          if (id.includes('node_modules/firebase/functions') || id.includes('@firebase/functions')) return 'fb-functions';
          if (id.includes('@firebase/firestore') || id.includes('firebase/firestore')) return 'fb-firestore';
          if (id.includes('@firebase/auth') || id.includes('firebase/auth')) return 'fb-auth';
          if (id.includes('node_modules/react')) return 'react';
        },
      },
    },
  },
});
