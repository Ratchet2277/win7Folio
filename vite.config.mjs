/* eslint-disable import/no-extraneous-dependencies */
import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import path from 'path';
import { fileURLToPath } from 'url';
import replace from '@rollup/plugin-replace';
import files from './build/plugins/files.mjs';

export default defineConfig({
  server: {
    host: '0.0.0.0',
    port: 5173,
    strictPort: true,
    proxy: {
      '/api/documents': { target: 'http://documents:3000', changeOrigin: true },
      '/api/office': { target: 'http://documents:3000', changeOrigin: true },
      '/doom/': {
        target: 'http://doom-wasm',
        changeOrigin: true,
        rewrite: (requestPath) => requestPath.replace(/^\/doom/, ''),
      },
      '/onlyoffice': {
        target: 'http://onlyoffice',
        changeOrigin: true,
        ws: true,
        rewrite: (requestPath) => requestPath.replace(/^\/onlyoffice/, ''),
        configure: (proxy) => {
          const setForwardedHeaders = (proxyRequest, request) => {
            proxyRequest.setHeader('X-Forwarded-Host', `${request.headers.host}/onlyoffice`);
            proxyRequest.setHeader('X-Forwarded-Proto', request.headers['x-forwarded-proto'] || 'http');
          };
          proxy.on('proxyReq', setForwardedHeaders);
          proxy.on('proxyReqWs', setForwardedHeaders);
        },
      },
    },
  },
  plugins: [
    vue(),
    files(),
    replace({
      preventAssignment: true,
      values: {
        'process.env.NODE_ENV': JSON.stringify(process.env.NODE_ENV || 'development'),
      },
    }),
  ],
  resolve: {
    alias: {
      '@': path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'src/C:/Windows/system'),
    },
  },
});
