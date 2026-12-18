import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In development the browser talks only to Vite, which forwards API and webhook
// requests to Express. The browser sees one origin, as it will in production.
// 3000 is the server's default PORT; change both together.
const SERVER_URL = 'http://localhost:3000';

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': SERVER_URL,
      '/hooks': SERVER_URL,
    },
  },
});
