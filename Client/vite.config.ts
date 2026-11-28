import { defineConfig } from 'vite';

// The game is served from games.socrates.guru/ember/, so every asset path
// starts with /ember/. In development, websocket traffic is forwarded to the
// game server running on port 3101.
export default defineConfig({
  base: '/ember/',
  server: {
    port: 5173,
    proxy: {
      '/ember/ws': {
        target: 'ws://localhost:3101',
        ws: true,
      },
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
});
