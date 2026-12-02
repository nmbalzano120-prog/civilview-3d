/// <reference types="vitest" />
import { defineConfig, type Plugin } from 'vite';
import { minify } from 'terser';
import react from '@vitejs/plugin-react';

/**
 * The minified pdf.js worker embeds raw control bytes (ESC, etc.) in string literals, and the Artifact host
 * refuses text files containing them. Re-printing it with terser's ascii_only output writes them (and any non-ASCII) as escapes.
 */
function asciiWorker(): Plugin {
  return {
    name: 'ascii-pdf-worker',
    apply: 'build',
    async generateBundle(_, bundle) {
      for (const file of Object.values(bundle)) {
        if (file.type !== 'asset' || !/pdf\.worker/.test(file.fileName)) continue;
        const code = typeof file.source === 'string' ? file.source : new TextDecoder().decode(file.source);
        const out = await minify(code, { module: true, compress: false, mangle: false, format: { ascii_only: true, comments: false } });
        if (!out.code) throw new Error('terser produced no output for the pdf.js worker');
        if (/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(out.code)) throw new Error('pdf.js worker still contains control characters');
        file.source = out.code;
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), asciiWorker()],
  base: './',
  build: {
    chunkSizeWarningLimit: 2000,
    // pdf.js uses ES2022 syntax.
    target: 'es2022',
    rollupOptions: {
      output: {
        // The pdf.js worker ships as .mjs; publish it as .js so every host serves it with a JavaScript content type.
        assetFileNames: (a) => ((a.names?.[0] ?? a.name ?? '').endsWith('.mjs') ? 'assets/[name]-[hash].js' : 'assets/[name]-[hash][extname]'),
      },
    },
  },
  test: { include: ['tests/**/*.test.ts'], environment: 'node' },
});
