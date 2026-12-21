import {readFileSync} from 'node:fs';
import {defineConfig} from 'vite';
import {engineBridge} from './scripts/engine-bridge.mjs';
import {libraryBridge} from './scripts/library-bridge.mjs';
import {phase1Bridge} from './scripts/phase1-bridge.mjs';

const workerManifest = JSON.parse(readFileSync(new URL('./public/worker-engine/manifest.json', import.meta.url), 'utf8'));

export default defineConfig({
  define: {
    __FLOWDOC_WORKER_CORE_VERSION__: JSON.stringify(workerManifest.coreVersion),
    __FLOWDOC_WORKER_FILES__: JSON.stringify(workerManifest.artifacts),
  },
  plugins: [engineBridge(), libraryBridge(), phase1Bridge()],
  server: {host: '127.0.0.1', port: 5173, strictPort: true},
  build: {
    rolldownOptions: {
      input: {
        index: 'index.html',
        library: 'library.html',
        'phase1-editor': 'phase1-editor.html',
        'flowdoc-ui-theme': 'src/ui-theme-entry.ts',
      },
      output: {
        // Service pages are rendered outside Vite and load the theme by URL.
        entryFileNames: chunk => chunk.name === 'flowdoc-ui-theme'
          ? 'assets/flowdoc-ui-theme.js'
          : 'assets/[name]-[hash].js',
      },
    },
  },
});
