import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    host: '127.0.0.1',
    proxy: {
      '/api/genlayer': {
        target: 'https://studio.genlayer.com',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/genlayer/, '/api'),
      },
      '/api/bradbury': {
        target: 'https://rpc.bradbury.genlayer.com',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/bradbury/, ''),
      },
    },
  },
});
