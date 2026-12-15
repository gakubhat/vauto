import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Built into server/public/driver and served from the API origin at /driver/,
// so the session cookie is same-origin and no CORS is involved.
export default defineConfig({
  base: '/driver/',
  plugins: [react()],
  server: {
    port: 5174,
    proxy: { '/api': 'http://localhost:3000' },
  },
  build: {
    outDir: '../server/public/driver',
    emptyOutDir: true,
  },
});
