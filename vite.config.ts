import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The backend builds invite links as `${APP_BASE_URL}/join/<code>?t=<token>`
// and defaults APP_BASE_URL to http://localhost:5173, so keep this port.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true,
  },
  preview: {
    port: 5173,
    strictPort: true,
  },
});
