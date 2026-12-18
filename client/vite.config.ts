import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Must match the server's PORT.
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
