import { fileURLToPath } from 'node:url';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vite';

export default defineConfig({
  root: 'src/web',
  base: '/',
  publicDir: 'public',
  plugins: [svelte()],
  build: {
    outDir: '../../dist/web',
    emptyOutDir: true,
    assetsDir: 'assets',
    manifest: true,
    rolldownOptions: {
      input: {
        viewer: fileURLToPath(new URL('./src/web/viewer/index.html', import.meta.url)),
        admin: fileURLToPath(new URL('./src/web/admin/index.html', import.meta.url)),
      },
    },
  },
});
