import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

export default defineConfig({
  plugins: [vue()],
  server: {
    host: true,
    port: 7100,
    strictPort: false,
    // 开发模式下把 /api 代理到鉴权服务器（npm run dev:api，默认 7101）
    proxy: { '/api': 'http://localhost:7101' },
  },
});
