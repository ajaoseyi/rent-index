import { defineConfig } from 'vite'

export default defineConfig({
  oxc: { jsx: { runtime: 'automatic', importSource: 'preact' } },
  build: {
    outDir: 'dist/client',
    manifest: true,
    target: ['es2020', 'chrome80'],
    cssTarget: 'chrome80',
    assetsInlineLimit: 0,
    modulePreload: { polyfill: false },
    rollupOptions: { input: { form: 'src/client/form.tsx', public: 'src/client/public.ts', admin: 'src/styles/admin.css' } },
  },
})
