import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    host: true,
    port: 3000,
    open: true, // ブラウザを自動で開く
    hmr: true,  // Hot Module Replacement を明示的に有効化
    watch: {
      // ファイル監視の設定
      usePolling: true, // WSL環境での確実な監視
    },
  },
  build: {
    outDir: 'dist',
  },
});