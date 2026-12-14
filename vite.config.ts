
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  resolve: {
    dedupe: ['firebase', '@firebase/app', '@firebase/firestore', '@firebase/component', '@firebase/util']
  },
  optimizeDeps: {
    include: ['firebase/app', 'firebase/firestore', 'xlsx', 'qrcode.react']
  },
  server: {
    port: 3000
  }
});
